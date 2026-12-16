/**
 * The Vim engine: modes, the command loop, registers, marks, dot-repeat,
 * macros and undo grouping, over a plain `{ text, cursor }` state. It knows
 * nothing about the DOM — the adapter feeds it key tokens and the current
 * text and selection, and applies what comes back (`Effects`).
 *
 * In insert mode the browser does the typing (IME, autocorrect and the
 * host's own autocomplete keep working); the engine only takes Esc, the
 * escape map and Ctrl-W, and reads what was typed back when insert ends, for
 * `.` and counts. Replaying (`.`, `@q`) types for itself.
 */

import { runEx, type ExResult, type Substitution } from './ex';
import { findChar, MOTIONS, type MotionEnv, type MotionResult } from './motions';
import {
  caseEdit,
  continuation,
  deleteEdit,
  joinEdit,
  putEdit,
  rangeText,
  shiftEdit,
  type CaseOp,
  type Edit,
  type OpRange,
} from './operators';
import { parse, type Cmd } from './parse';
import { Registers, type Register } from './registers';
import { findMatch, toRegExp, wordAt } from './search';
import { textObject } from './textobjects';
import {
  clampNormal,
  col,
  firstNonBlank,
  isBlank,
  lastCol,
  lineCount,
  lineEnd,
  lineIndex,
  lineStart,
  lineStartOf,
  posAt,
} from './text';

export type VimMode = 'normal' | 'insert' | 'visual' | 'visual-line' | 'replace';

export interface EngineOptions {
  /** Columns per `>`/`<`. Default 2. */
  shiftwidth?: number;
  /** Shift with spaces (default) or tabs. */
  expandtab?: boolean;
  /** Search case: ignorecase + smartcase by default, as LazyVim. */
  ignorecase?: boolean;
  smartcase?: boolean;
  /** Two keys typed quickly in insert mode that mean Esc, e.g. `'jk'`. */
  escapeMap?: string | null;
  /** How quickly the second key must follow, in ms. Default 300. */
  escapeTimeout?: number;
  /** j/k without a count move by display line, as LazyVim maps them. Default true. */
  displayLines?: boolean;
  /** `o`/`O` continue Markdown lists, task boxes and quotes. Default true. */
  markdown?: boolean;
  /** The host owns undo: `u`/Ctrl-R are reported as effects instead of done here. */
  externalUndo?: boolean;
  /** Yanks also go to the system clipboard (an effect). Default true. */
  clipboard?: boolean;
  now?: () => number;
}

/** What the host can tell the engine about the view. All optional. */
export interface EngineEnv {
  /** The first and last line in view (H, M, L). */
  visibleLines?(): [number, number] | null;
  /** Move by display line (gj/gk); `sticky` keeps the previous horizontal aim. Null: not available. */
  displayMove?(pos: number, dir: 1 | -1, count: number, sticky: boolean): number | null;
  /** How many lines fit in view (Ctrl-D, Ctrl-F). */
  pageLines?(): number;
}

export type ScrollRequest = { kind: 'align'; to: 'center' | 'top' | 'bottom' } | { kind: 'lines'; n: number };

export interface VimMessage {
  key: string;
  vars?: Record<string, string | number>;
  level?: 'info' | 'warn' | 'error';
}

export interface ClipboardRequest {
  before: boolean;
  count: number;
  after: boolean;
  visual: boolean;
}

/** What one key (or an accepted prompt) did, for the adapter to apply. */
export interface Effects {
  /** The key was the editor's: prevent the browser's default. */
  handled: boolean;
  /** The text changed. */
  changed: boolean;
  /** The `inputType` of the input event that reports the change. */
  inputType: string | null;
  /** A change is about to be made: a host undo stack should snapshot first. */
  beforeChange: boolean;
  /** Host-owned undo/redo steps to run (with `externalUndo`). */
  undo: number;
  redo: number;
  scroll: ScrollRequest | null;
  prompt: { kind: ':' | '/' | '?'; initial: string } | null;
  /** An ex command the engine does not know: the host's. */
  ex: { name: string; argv: string[]; line: string } | null;
  clipboardWrite: string | null;
  clipboardRead: ClipboardRequest | null;
  messages: VimMessage[];
  noh: boolean;
}

interface Snapshot {
  text: string;
  cursor: number;
}

interface Session {
  start: number;
  before: string;
  cmd: Cmd | null;
  repeat: number;
  /** For `o`/`O` counts: each repeat is a new line starting with this. */
  lineUnit: string | null;
  snapAtStart: boolean;
  /** Replace mode: what each typed character overwrote ('' when it was added). */
  originals: string[];
  typed: string;
  /** A change begun in visual mode (`c` on a selection), for `.`. */
  visual?: VisualRecord;
}

interface VisualRecord {
  mode: 'visual' | 'visual-line';
  lines: number;
  chars: number;
  endCol: number;
}

interface Change {
  cmd: Cmd;
  insert?: { text: string; back: number };
  replace?: string;
  visual?: VisualRecord;
}

const CANCEL = new Set(['Escape', 'C-[', 'C-c']);
const MAX_COUNT = 10000;

function blankEffects(): Effects {
  return {
    handled: true,
    changed: false,
    inputType: null,
    beforeChange: false,
    undo: 0,
    redo: 0,
    scroll: null,
    prompt: null,
    ex: null,
    clipboardWrite: null,
    clipboardRead: null,
    messages: [],
    noh: false,
  };
}

/** Macro keys as register text and back: Esc is `^[`, Enter a newline, Ctrl-X a control character. */
export function keysToText(keys: string[]): string {
  return keys
    .map((k) => {
      if (k.length === 1) return k;
      if (k === 'Escape') return '\u001b';
      if (k === 'Enter') return '\n';
      if (k === 'Tab') return '\t';
      if (k === 'Backspace') return '\b';
      const ctrl = /^C-([a-z])$/.exec(k);
      if (ctrl) return String.fromCharCode((ctrl[1] as string).charCodeAt(0) - 96);
      if (k === 'C-[') return '\u001b';
      return '';
    })
    .join('');
}

export function textToKeys(text: string): string[] {
  return [...text].map((c) => {
    if (c === '\u001b') return 'Escape';
    if (c === '\n') return 'Enter';
    if (c === '\t') return 'Tab';
    if (c === '\b') return 'Backspace';
    const code = c.charCodeAt(0);
    if (code >= 1 && code <= 26) return 'C-' + String.fromCharCode(code + 96);
    return c;
  });
}

export class VimEngine {
  text = '';
  /** The cursor; in visual mode, the moving end of the selection. */
  cursor = 0;
  /** Visual mode's fixed end. */
  anchor = 0;
  mode: VimMode = 'normal';
  readonly registers = new Registers();

  private marks = new Map<string, number>();
  private want = 0;
  private pending: string[] = [];
  private fx: Effects = blankEffects();
  private lastFind: { cmd: string; ch: string } | null = null;
  private lastSearch: { pattern: string; backward: boolean; exact?: boolean } | null = null;
  private lastSub: Substitution | null = null;
  private lastChange: Change | null = null;
  private session: Session | null = null;
  private lastVisual: { anchor: number; head: number; mode: 'visual' | 'visual-line' } | null = null;
  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];
  private cmdSnap: Snapshot = { text: '', cursor: 0 };
  private snapTaken = false;
  private groupOpen = false;
  private recording: { reg: string; keys: string[] } | null = null;
  private lastMacro: string | null = null;
  private dotDepth = 0;
  private macroDepth = 0;
  private escPrev: { time: number; pos: number } | null = null;
  private pendingSearch: { cmd: Cmd; kind: '/' | '?' } | null = null;
  private pendingPut: { cmd: Cmd; range: OpRange | null } | null = null;
  private sticky = false;

  constructor(
    private readonly opts: EngineOptions = {},
    private readonly env: EngineEnv = {},
  ) {}

  // -------------------------------------------------------------------------
  // The adapter's side
  // -------------------------------------------------------------------------

  /** Adopt text changed outside the engine (typing, the host's toolbar, paste). */
  setText(text: string): void {
    if (text === this.text) return;
    this.applyDiff(text, false);
    this.cursor = Math.min(this.cursor, text.length);
    this.anchor = Math.min(this.anchor, text.length);
  }

  /** Adopt a selection made outside the engine (the mouse, the host). */
  setSelection(start: number, end: number, backward = false): void {
    const t = this.text;
    start = Math.max(0, Math.min(start, t.length));
    end = Math.max(start, Math.min(end, t.length));
    this.sticky = false;
    if (this.mode === 'insert' || this.mode === 'replace') {
      this.cursor = backward ? start : end;
      return;
    }
    const wide = end - start > 1 || (end - start === 1 && t[start] === '\n');
    if (!wide) {
      if (this.mode !== 'normal') this.exitVisual();
      this.cursor = clampNormal(t, start);
      this.want = col(t, this.cursor);
      return;
    }
    if (this.mode === 'normal') this.mode = 'visual';
    this.anchor = backward ? end - 1 : start;
    this.cursor = backward ? start : end - 1;
  }

  /** The textarea selection that draws the current state. */
  selection(block = true): { start: number; end: number; backward: boolean } {
    const t = this.text;
    const c = this.cursor;
    if (this.mode === 'visual' || this.mode === 'visual-line') {
      const a = Math.min(this.anchor, c);
      const b = Math.max(this.anchor, c);
      const backward = c < this.anchor;
      if (this.mode === 'visual-line') return { start: lineStart(t, a), end: Math.min(t.length, lineEnd(t, b) + 1), backward };
      return { start: a, end: Math.min(t.length, b + 1), backward };
    }
    if (this.mode === 'normal' && block && c < t.length && t[c] !== '\n') return { start: c, end: c + 1, backward: false };
    return { start: c, end: c, backward: false };
  }

  /** Keys typed so far toward a command (`2d`, `"a`), as Vim's showcmd. */
  pendingKeys(): string {
    return this.pending.map((k) => (k === ' ' ? '␣' : k.length > 1 ? `<${k}>` : k)).join('');
  }

  /** The register a macro is being recorded into. */
  recordingInto(): string | null {
    return this.recording?.reg ?? null;
  }

  /** Switch mode from outside (the host's `setMode`). */
  setMode(mode: VimMode): Effects {
    this.fx = blankEffects();
    this.pending = [];
    if (mode === this.mode) return this.fx;
    if (this.mode === 'insert' || this.mode === 'replace') this.exitInsert();
    if (this.mode === 'visual' || this.mode === 'visual-line') this.exitVisual();
    this.beginCommand();
    if (mode === 'insert' || mode === 'replace') this.enterInsert(this.cursor, null, 1, mode);
    else if (mode === 'visual' || mode === 'visual-line') {
      this.anchor = this.cursor;
      this.mode = mode;
    }
    return this.fx;
  }

  /** One key token (`'a'`, `'A'`, `' '`, `'Escape'`, `'C-r'`, `'Enter'`). */
  feed(key: string): Effects {
    this.fx = blankEffects();
    this.beginCommand();
    this.feedKey(key);
    if (this.mode === 'normal') this.cursor = clampNormal(this.text, this.cursor);
    return this.fx;
  }

  /** The `/` or `?` prompt was accepted. */
  searchAccept(pattern: string): Effects {
    this.fx = blankEffects();
    this.beginCommand();
    const ps = this.pendingSearch;
    this.pendingSearch = null;
    if (!ps) return this.fx;
    const pat = pattern || this.lastSearch?.pattern;
    if (!pat) {
      this.msg('vim.noPrevSearch', undefined, 'error');
      return this.fx;
    }
    this.lastSearch = { pattern: pat, backward: ps.kind === '?' };
    this.registers.setSpecial('/', pat);
    const cmd: Cmd = { ...ps.cmd, motion: 'n' };
    const r = this.searchMotion(cmd.count, false);
    if (r) {
      if (cmd.op) this.applyOperator(cmd.op, this.rangeFromMotion(this.cursor, r, cmd.op), cmd);
      else this.moveTo(r);
    }
    if (this.mode === 'normal') this.cursor = clampNormal(this.text, this.cursor);
    return this.fx;
  }

  searchCancel(): void {
    this.pendingSearch = null;
  }

  /** The `:` prompt was accepted. */
  exAccept(line: string): Effects {
    this.fx = blankEffects();
    this.beginCommand();
    this.registers.setSpecial(':', line);
    this.runExLine(line);
    if (this.mode === 'normal') this.cursor = clampNormal(this.text, this.cursor);
    return this.fx;
  }

  /** The clipboard answered a `"+p`; null when it could not be read. */
  completePaste(text: string | null): Effects {
    this.fx = blankEffects();
    this.beginCommand();
    const pp = this.pendingPut;
    this.pendingPut = null;
    if (!pp) return this.fx;
    const reg: Register | null =
      text === null ? this.registers.get('+') : { text, linewise: text.endsWith('\n') && text.length > 0 };
    if (!reg) {
      this.msg('vim.emptyRegister', { reg: '+' }, 'error');
      return this.fx;
    }
    if (pp.range) this.putOverRange(pp.range, reg, pp.cmd);
    else this.putRegister(pp.cmd, reg);
    this.cursor = clampNormal(this.text, this.cursor);
    return this.fx;
  }

  // -------------------------------------------------------------------------
  // The loop
  // -------------------------------------------------------------------------

  private beginCommand(): void {
    this.cmdSnap = { text: this.text, cursor: this.cursor };
    this.snapTaken = false;
  }

  private feedKey(key: string): void {
    if (this.recording && !this.macroDepth && !this.dotDepth) this.recording.keys.push(key);
    if (this.mode === 'insert') return this.feedInsert(key);
    if (this.mode === 'replace') return this.feedReplace(key);
    this.pending.push(key);
    const visual = this.mode === 'visual' || this.mode === 'visual-line';
    const r = parse(this.pending, visual, !!this.recording);
    if (r.kind === 'more') return;
    const was = this.pending;
    this.pending = [];
    if (r.kind === 'fail') {
      // A named key that means nothing here (Tab, F5) is the page's; a stray character is swallowed.
      this.fx.handled = was.length > 1 || key.length === 1;
      return;
    }
    const cmd = r.cmd;
    cmd.count = Math.min(cmd.count, MAX_COUNT);
    if (visual) this.visualCommand(cmd);
    else this.execute(cmd);
  }

  private execute(cmd: Cmd): void {
    if (cmd.action) return this.action(cmd);
    if (cmd.op) return this.operate(cmd);
    if (cmd.motion) return this.move(cmd);
  }

  private msg(key: string, vars?: Record<string, string | number>, level?: VimMessage['level']): void {
    const m: VimMessage = { key };
    if (vars) m.vars = vars;
    if (level) m.level = level;
    this.fx.messages.push(m);
  }

  private get typing(): boolean {
    return this.dotDepth > 0 || this.macroDepth > 0;
  }

  // -------------------------------------------------------------------------
  // Text changes, marks and undo
  // -------------------------------------------------------------------------

  private replace(start: number, end: number, ins: string, inputType = 'insertReplacementText'): void {
    if (start === end && ins === '') return;
    if (!this.snapTaken && !this.groupOpen) {
      this.snapTaken = true;
      this.fx.beforeChange = true;
      if (!this.opts.externalUndo) {
        this.undoStack.push(this.cmdSnap);
        if (this.undoStack.length > 500) this.undoStack.shift();
        this.redoStack = [];
      }
    }
    this.text = this.text.slice(0, start) + ins + this.text.slice(end);
    this.shiftMarks(start, end, ins.length);
    this.marks.set('.', start);
    this.fx.changed = true;
    this.fx.inputType = this.fx.inputType ?? inputType;
  }

  private edit(e: Edit, inputType?: string): void {
    this.replace(e.start, e.end, e.text, inputType);
  }

  private shiftMarks(start: number, end: number, inserted: number): void {
    const delta = inserted - (end - start);
    for (const [k, p] of this.marks) {
      if (p >= end) this.marks.set(k, p + delta);
      else if (p > start) this.marks.set(k, Math.min(p, start + inserted));
    }
  }

  /** Make the text `next` with one replacement (the common prefix and suffix stay). */
  private applyDiff(next: string, asEdit: boolean, inputType?: string): void {
    const a = this.text;
    let p = 0;
    const max = Math.min(a.length, next.length);
    while (p < max && a[p] === next[p]) p++;
    let s = 0;
    while (s < max - p && a[a.length - 1 - s] === next[next.length - 1 - s]) s++;
    if (asEdit) this.replace(p, a.length - s, next.slice(p, next.length - s), inputType);
    else {
      this.text = next;
      this.shiftMarks(p, a.length - s, next.length - s - p);
    }
  }

  private undo(count: number, redo: boolean): void {
    if (this.opts.externalUndo) {
      if (redo) this.fx.redo += count;
      else this.fx.undo += count;
      return;
    }
    const from = redo ? this.redoStack : this.undoStack;
    const to = redo ? this.undoStack : this.redoStack;
    for (let k = 0; k < count; k++) {
      const snap = from.pop();
      if (!snap) {
        this.msg(redo ? 'vim.newest' : 'vim.oldest');
        break;
      }
      to.push({ text: this.text, cursor: this.cursor });
      this.groupOpen = true;
      this.applyDiff(snap.text, true, redo ? 'historyRedo' : 'historyUndo');
      this.groupOpen = false;
      this.cursor = clampNormal(this.text, snap.cursor);
    }
    this.want = col(this.text, this.cursor);
  }

  // -------------------------------------------------------------------------
  // Motions
  // -------------------------------------------------------------------------

  private motion(cmd: Cmd, op: string | null): MotionResult | null {
    const key = cmd.motion as string;
    const t = this.text;
    switch (key) {
      case 'n':
      case 'N':
        return this.searchMotion(cmd.count, key === 'N');
      case '*':
      case '#':
      case 'g*':
      case 'g#':
        return this.star(cmd.count, key);
      case ';':
      case ',': {
        const lf = this.lastFind;
        if (!lf) return null;
        const flip: Record<string, string> = { f: 'F', F: 'f', t: 'T', T: 't' };
        const c = key === ',' ? (flip[lf.cmd] as string) : lf.cmd;
        const p = findChar(t, this.cursor, c, lf.ch, cmd.count, true);
        return p === null ? null : { pos: p, inclusive: c === 'f' || c === 't' };
      }
      case "'":
      case '`': {
        const name = cmd.arg as string;
        const p = this.marks.get(name === '`' ? "'" : name);
        if (p === undefined) {
          this.msg('vim.markUnset', { mark: name }, 'error');
          return null;
        }
        const pos = Math.min(p, t.length);
        return key === "'" ? { pos: firstNonBlank(t, pos), linewise: true, jump: true } : { pos, jump: true };
      }
    }
    const display = key === 'gj' || key === 'gk' || ((key === 'j' || key === 'k') && !cmd.hasCount && this.opts.displayLines !== false);
    if (display && !op && this.env.displayMove) {
      const p = this.env.displayMove(this.cursor, key.endsWith('j') ? 1 : -1, cmd.count, this.sticky);
      if (p !== null) {
        this.sticky = true;
        return { pos: p, keepWant: true };
      }
    }
    const fn = MOTIONS[key];
    if (!fn) return null;
    const env: MotionEnv = {
      text: t,
      pos: this.cursor,
      want: this.want,
      count: cmd.count,
      hasCount: cmd.hasCount,
      operator: op,
    };
    if (cmd.arg !== null) env.arg = cmd.arg;
    if (this.env.visibleLines) env.visibleLines = () => this.env.visibleLines?.() ?? null;
    const r = fn(env);
    if (r && 'fFtT'.includes(key) && cmd.arg) this.lastFind = { cmd: key, ch: cmd.arg };
    return r;
  }

  private searchMotion(count: number, reverse: boolean): MotionResult | null {
    const ls = this.lastSearch;
    if (!ls) {
      this.msg('vim.noPrevSearch', undefined, 'error');
      return null;
    }
    const re = toRegExp(ls.pattern, ls.exact ? { ignorecase: this.opts.ignorecase ?? true, smartcase: false } : this.opts);
    if (!re) {
      this.msg('vim.badPattern', { pattern: ls.pattern }, 'error');
      return null;
    }
    const backward = ls.backward !== reverse;
    let p = this.cursor;
    let wrapped = false;
    for (let k = 0; k < count; k++) {
      const m = findMatch(this.text, re, p, backward);
      if (!m) {
        this.msg('vim.notFound', { pattern: ls.pattern }, 'error');
        return null;
      }
      p = m.index;
      wrapped = wrapped || m.wrapped;
    }
    if (wrapped) this.msg(backward ? 'vim.wrapTop' : 'vim.wrapBottom', undefined, 'warn');
    else {
      let total = 0;
      let index = 0;
      re.lastIndex = 0;
      for (let m = re.exec(this.text); m && total < 10000; m = re.exec(this.text)) {
        total++;
        if (m.index === p) index = total;
        if (m[0].length === 0) re.lastIndex++;
      }
      this.msg('vim.searchCount', { pattern: (backward ? '?' : '/') + ls.pattern, index, total });
    }
    return { pos: p, jump: true };
  }

  private star(count: number, key: string): MotionResult | null {
    const w = wordAt(this.text, this.cursor);
    if (!w) {
      this.msg('vim.noIdentifier', undefined, 'error');
      return null;
    }
    const word = this.text.slice(w[0], w[1]);
    const keyword = /^[\p{L}\p{N}_]+$/u.test(word);
    const whole = keyword && !key.startsWith('g');
    const pattern = whole ? `\\<${word}\\>` : '\\V' + word.replace(/\\/g, '\\\\');
    this.lastSearch = { pattern, backward: key.endsWith('#'), exact: true };
    this.registers.setSpecial('/', pattern);
    // From the word's start, so `#` does not find the word it is on.
    const at = this.cursor;
    this.cursor = w[0];
    const r = this.searchMotion(count, false);
    this.cursor = at;
    return r;
  }

  private moveTo(r: MotionResult): void {
    if (r.jump) this.marks.set("'", this.cursor);
    this.cursor = r.pos;
    if (this.mode === 'normal') this.cursor = clampNormal(this.text, this.cursor);
    if (r.want !== undefined) this.want = r.want;
    else if (!r.keepWant) this.want = col(this.text, this.cursor);
  }

  private move(cmd: Cmd): void {
    if (cmd.motion === '/' || cmd.motion === '?') return this.startSearch(cmd);
    const r = this.motion(cmd, null);
    if (!r?.keepWant) this.sticky = false;
    if (r) this.moveTo(r);
  }

  private startSearch(cmd: Cmd): void {
    const kind = cmd.motion as '/' | '?';
    this.pendingSearch = { cmd, kind };
    this.fx.prompt = { kind, initial: '' };
  }

  // -------------------------------------------------------------------------
  // Operators
  // -------------------------------------------------------------------------

  private rangeFromMotion(from: number, r: MotionResult, op: string | null): OpRange {
    const t = this.text;
    let a = Math.min(from, r.pos);
    let b = Math.max(from, r.pos);
    if (r.linewise) return { start: lineStart(t, a), end: lineEnd(t, b), linewise: true };
    if (r.inclusive) return { start: a, end: Math.min(t.length, b + 1), linewise: false };
    if (b > a && col(t, b) === 0 && lineIndex(t, b) > lineIndex(t, a)) {
      // `:h exclusive`: ending in column 0 moves the end back over the newline,
      // and from the line's first non-blank it is a linewise operation.
      let onlyBlanks = true;
      for (let i = lineStart(t, a); i < a; i++) if (!isBlank(t[i])) onlyBlanks = false;
      if (onlyBlanks) return { start: lineStart(t, a), end: b - 1, linewise: true };
      b -= 1;
    }
    if (op === 'd' && lineIndex(t, a) !== lineIndex(t, b)) {
      // `:h d`: a charwise delete over lines with nothing but blanks around it is linewise.
      let before = true;
      for (let i = lineStart(t, a); i < a; i++) if (!isBlank(t[i])) before = false;
      let after = true;
      for (let i = b; i < lineEnd(t, b); i++) if (!isBlank(t[i])) after = false;
      if (before && after && b === lineEnd(t, b)) return { start: lineStart(t, a), end: lineEnd(t, b), linewise: true };
    }
    a = Math.max(0, a);
    return { start: a, end: b, linewise: false };
  }

  private objectRange(obj: string, count: number): OpRange | null {
    const r = textObject(this.text, this.cursor, obj, count);
    if (!r) return null;
    if (!r.linewise) return { start: r.start, end: r.end, linewise: false };
    const end = this.text[r.end - 1] === '\n' ? r.end - 1 : r.end;
    return { start: lineStart(this.text, r.start), end: Math.max(end, lineStart(this.text, r.start)), linewise: true };
  }

  private operate(cmd: Cmd): void {
    const op = cmd.op as string;
    const t = this.text;
    let range: OpRange | null = null;
    if (cmd.obj) range = this.objectRange(cmd.obj, cmd.count);
    else if (cmd.motion === 'line') {
      const first = lineIndex(t, this.cursor);
      const last = Math.min(lineCount(t) - 1, first + cmd.count - 1);
      range = { start: lineStartOf(t, first), end: lineEnd(t, lineStartOf(t, last)), linewise: true };
    } else if (cmd.motion === '/' || cmd.motion === '?') return this.startSearch(cmd);
    else {
      const r = this.motion(cmd, op);
      if (!r) {
        // `cl`/`cw` on an empty line still starts insert, as `s` does.
        if (op === 'c' && ['l', ' ', 'w', 'W', 'e', 'E'].includes(cmd.motion as string)) {
          this.enterInsert(this.cursor, cmd, 1);
        }
        return;
      }
      range = this.rangeFromMotion(this.cursor, r, op);
      if (r.jump) this.marks.set("'", this.cursor);
    }
    if (!range) return;
    this.applyOperator(op, range, cmd);
  }

  private applyOperator(op: string, range: OpRange, cmd: Cmd, times = 1): void {
    const t = this.text;
    const reg = cmd.reg;
    const lines = lineIndex(t, range.end) - lineIndex(t, range.start) + 1;
    switch (op) {
      case 'y': {
        this.yank(range, reg);
        if (range.linewise) {
          const first = lineIndex(t, range.start);
          if (lineIndex(t, this.cursor) !== first) this.cursor = posAt(t, first, col(t, this.cursor));
          if (lines > 2) this.msg('vim.linesYanked', { n: lines });
        } else this.cursor = range.start;
        this.want = col(this.text, this.cursor);
        return;
      }
      case 'd': {
        this.storeDelete(range, reg);
        const d = deleteEdit(t, range);
        this.edit(d.edit, 'deleteContentForward');
        this.cursor = d.cursor(this.text);
        if (range.linewise && lines > 2) this.msg('vim.fewerLines', { n: lines });
        break;
      }
      case 'c': {
        this.storeDelete(range, reg);
        if (range.linewise) {
          // `cc` keeps the indent (Neovim's autoindent).
          const indent = /^[ \t]*/.exec(t.slice(range.start, range.end))?.[0] ?? '';
          this.replace(range.start, range.end, indent, 'deleteContentForward');
          this.enterInsert(range.start + indent.length, cmd, 1);
        } else {
          this.replace(range.start, range.end, '', 'deleteContentForward');
          this.enterInsert(range.start, cmd, 1);
        }
        return;
      }
      case '>':
      case '<': {
        this.edit(shiftEdit(t, range.linewise ? range : { ...range, start: lineStart(t, range.start), end: lineEnd(t, range.end) }, op === '>' ? 1 : -1, times, this.opts.shiftwidth ?? 2, this.opts.expandtab ?? true));
        this.cursor = firstNonBlank(this.text, lineStart(this.text, Math.min(range.start, this.text.length)));
        break;
      }
      case 'g~':
      case 'gu':
      case 'gU': {
        this.edit(caseEdit(t, range, op as CaseOp));
        if (!range.linewise || lineIndex(t, this.cursor) !== lineIndex(t, range.start)) this.cursor = range.start;
        break;
      }
    }
    this.want = col(this.text, this.cursor);
    this.recordChange({ cmd });
  }

  private yank(range: OpRange, reg: string | null): void {
    const text = rangeText(this.text, range);
    const value = { text, linewise: range.linewise };
    this.registers.put(reg, value, 'yank');
    if (reg === '+' || reg === '*' || (this.opts.clipboard !== false && (reg === null || reg === '"'))) this.fx.clipboardWrite = text;
  }

  private storeDelete(range: OpRange, reg: string | null): void {
    const value = { text: rangeText(this.text, range), linewise: range.linewise };
    this.registers.put(reg, value, 'delete');
    if (reg === '+' || reg === '*') this.fx.clipboardWrite = value.text;
  }

  private recordChange(change: Change): void {
    if (this.dotDepth > 0) return;
    this.lastChange = change;
  }

  // -------------------------------------------------------------------------
  // Insert and replace
  // -------------------------------------------------------------------------

  private enterInsert(pos: number, cmd: Cmd | null, repeat: number, mode: 'insert' | 'replace' = 'insert', lineUnit: string | null = null): void {
    this.cursor = Math.max(0, Math.min(pos, this.text.length));
    this.mode = mode;
    let snapAtStart = false;
    if (!this.snapTaken) {
      // Typing happens outside the engine: the undo step starts here.
      this.snapTaken = true;
      snapAtStart = true;
      this.fx.beforeChange = true;
      if (!this.opts.externalUndo) {
        this.undoStack.push({ text: this.text, cursor: this.cursor });
        this.redoStack = [];
      }
    }
    this.groupOpen = true;
    this.escPrev = null;
    this.session = {
      start: this.cursor,
      before: this.text,
      cmd,
      repeat,
      lineUnit,
      snapAtStart,
      originals: [],
      typed: '',
    };
  }

  private exitInsert(): void {
    const s = this.session;
    const wasReplace = this.mode === 'replace';
    this.session = null;
    this.mode = 'normal';
    if (!s) {
      this.groupOpen = false;
      return;
    }
    let typed = s.typed;
    let back = 0;
    if (!wasReplace) {
      // What was typed: the difference from the text at insert start. The
      // text after the insert point is taken as unchanged, so "ab|ab" + "ba"
      // reads as "ba", not "ab".
      const a = s.before;
      const b = this.text;
      let suf = 0;
      const capS = Math.min(a.length - s.start, b.length);
      while (suf < capS && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
      let pre = 0;
      const capP = Math.min(a.length - suf, b.length - suf);
      while (pre < capP && a[pre] === b[pre]) pre++;
      const removed = a.length - suf - pre;
      typed = b.slice(pre, b.length - suf);
      back = removed > 0 && pre + removed === s.start ? removed : 0;
    }
    if (s.repeat > 1 && typed) {
      const unit = s.lineUnit !== null ? '\n' + s.lineUnit + typed : typed;
      const at = s.lineUnit !== null ? lineEnd(this.text, this.cursor) : this.cursor;
      const more = unit.repeat(s.repeat - 1);
      this.replace(at, at, more, 'insertText');
      this.cursor = at + more.length;
    }
    this.registers.setSpecial('.', typed);
    if (s.cmd) {
      const change: Change = { cmd: s.cmd };
      if (s.visual) change.visual = s.visual;
      if (wasReplace) change.replace = typed;
      else change.insert = { text: typed, back };
      this.recordChange(change);
    }
    this.marks.set('^', this.cursor);
    if (this.cursor > lineStart(this.text, this.cursor)) this.cursor--;
    this.cursor = clampNormal(this.text, this.cursor);
    this.want = col(this.text, this.cursor);
    this.groupOpen = false;
    if (s.snapAtStart && this.text === s.before && !this.opts.externalUndo) {
      const top = this.undoStack[this.undoStack.length - 1];
      if (top && top.text === this.text) this.undoStack.pop();
    }
  }

  private insertAt(text: string): void {
    this.replace(this.cursor, this.cursor, text, 'insertText');
    this.cursor += text.length;
  }

  /** The engine types for itself while replaying. */
  private typeKey(key: string): boolean {
    const t = this.text;
    if (key.length === 1) this.insertAt(key);
    else if (key === 'Enter') this.insertAt('\n');
    else if (key === 'Tab') this.insertAt('\t');
    else if (key === 'Backspace') {
      if (this.cursor > 0) {
        this.replace(this.cursor - 1, this.cursor, '', 'deleteContentBackward');
        this.cursor--;
      }
    } else if (key === 'Delete') {
      if (this.cursor < t.length) this.replace(this.cursor, this.cursor + 1, '', 'deleteContentForward');
    } else if (key === 'ArrowLeft') this.cursor = Math.max(0, this.cursor - 1);
    else if (key === 'ArrowRight') this.cursor = Math.min(t.length, this.cursor + 1);
    else return false;
    return true;
  }

  private feedInsert(key: string): void {
    if (CANCEL.has(key) && key !== 'C-c') {
      this.exitInsert();
      return;
    }
    const map = this.opts.escapeMap;
    if (map && map.length === 2) {
      const now = (this.opts.now ?? Date.now)();
      const prev = this.escPrev;
      this.escPrev = null;
      if (prev && key === map[1] && now - prev.time <= (this.opts.escapeTimeout ?? 300) && this.cursor === prev.pos + 1 && this.text[prev.pos] === map[0]) {
        this.replace(prev.pos, prev.pos + 1, '', 'deleteContentBackward');
        this.cursor = prev.pos;
        this.exitInsert();
        return;
      }
      if (key === map[0]) this.escPrev = { time: now, pos: this.cursor };
    }
    if (key === 'C-w') {
      const t = this.text;
      const ls = lineStart(t, this.cursor);
      let i = this.cursor;
      if (i === ls) {
        if (i > 0) this.replace(i - 1, i, '', 'deleteWordBackward');
        this.cursor = Math.max(0, i - 1);
        return;
      }
      while (i > ls && isBlank(t[i - 1])) i--;
      const word = (c: string | undefined) => !!c && /[\p{L}\p{N}_]/u.test(c);
      if (i > ls && word(t[i - 1])) while (i > ls && word(t[i - 1])) i--;
      else if (i > ls) while (i > ls && !word(t[i - 1]) && !isBlank(t[i - 1])) i--;
      this.replace(i, this.cursor, '', 'deleteWordBackward');
      this.cursor = i;
      return;
    }
    if (this.typing && this.typeKey(key)) return;
    this.fx.handled = false;
  }

  private feedReplace(key: string): void {
    const s = this.session;
    if (CANCEL.has(key) && key !== 'C-c') {
      this.exitInsert();
      return;
    }
    if (!s) return;
    if (key === 'Backspace') {
      if (this.cursor > s.start) {
        this.cursor--;
        const orig = s.originals.pop();
        if (orig !== undefined) this.replace(this.cursor, this.cursor + 1, orig, 'deleteContentBackward');
        s.typed = s.typed.slice(0, -1);
      } else if (this.cursor > lineStart(this.text, this.cursor)) this.cursor--;
      return;
    }
    const ch = key === 'Enter' ? '\n' : key === 'Tab' ? '\t' : key === ' ' ? ' ' : key.length === 1 ? key : null;
    if (ch === null) {
      this.fx.handled = false;
      return;
    }
    this.overwrite(ch, s);
  }

  private overwrite(ch: string, s: Session): void {
    const t = this.text;
    if (ch !== '\n' && this.cursor < lineEnd(t, this.cursor)) {
      s.originals.push(t[this.cursor] as string);
      this.replace(this.cursor, this.cursor + 1, ch, 'insertReplacementText');
    } else {
      s.originals.push('');
      this.replace(this.cursor, this.cursor, ch, 'insertText');
    }
    this.cursor++;
    s.typed += ch;
  }

  // -------------------------------------------------------------------------
  // Normal-mode commands
  // -------------------------------------------------------------------------

  private action(cmd: Cmd): void {
    const t = this.text;
    const c = this.cursor;
    const a = cmd.action as string;
    const sugar = (op: string, motion: string) => this.operate({ ...cmd, action: null, op, motion });
    switch (a) {
      case 'i':
      case 'Insert':
        return this.enterInsert(c, cmd, cmd.count);
      case 'a':
        return this.enterInsert(c < lineEnd(t, c) ? c + 1 : c, cmd, cmd.count);
      case 'I': {
        let i = lineStart(t, c);
        while (i < lineEnd(t, c) && isBlank(t[i])) i++;
        return this.enterInsert(i, cmd, cmd.count);
      }
      case 'gI':
        return this.enterInsert(lineStart(t, c), cmd, cmd.count);
      case 'A':
        return this.enterInsert(lineEnd(t, c), cmd, cmd.count);
      case 'gi':
        return this.enterInsert(Math.min(this.marks.get('^') ?? c, t.length), cmd, cmd.count);
      case 'o': {
        const le = lineEnd(t, c);
        const cont = continuation(t, c, this.opts.markdown !== false);
        this.replace(le, le, '\n' + cont, 'insertParagraph');
        return this.enterInsert(le + 1 + cont.length, cmd, cmd.count, 'insert', cont);
      }
      case 'O': {
        const ls = lineStart(t, c);
        const cont = continuation(t, c, this.opts.markdown !== false, true);
        this.replace(ls, ls, cont + '\n', 'insertParagraph');
        return this.enterInsert(ls + cont.length, cmd, cmd.count, 'insert', cont);
      }
      case 'v':
      case 'V':
        this.anchor = c;
        this.mode = a === 'v' ? 'visual' : 'visual-line';
        return;
      case 'gv': {
        const lv = this.lastVisual;
        if (!lv) return;
        this.anchor = Math.min(lv.anchor, Math.max(0, t.length - 1));
        this.cursor = Math.min(lv.head, Math.max(0, t.length - 1));
        this.mode = lv.mode;
        return;
      }
      case 'x':
      case 'Delete':
        return sugar('d', 'l');
      case 'X':
        return sugar('d', 'h');
      case 's':
        return sugar('c', 'l');
      case 'S':
        return sugar('c', 'line');
      case 'D':
        return sugar('d', '$');
      case 'C':
        return sugar('c', '$');
      case 'Y':
        // Neovim's Y: to the end of the line.
        return sugar('y', '$');
      case 'p':
      case 'P':
      case 'gp':
      case 'gP':
        return this.put(cmd);
      case 'r':
        return this.replaceChars(cmd);
      case 'R':
        return this.enterInsert(c, cmd, 1, 'replace');
      case 'J':
      case 'gJ': {
        const j = joinEdit(t, c, cmd.count, a === 'J');
        if (!j) return;
        this.edit(j.edit, 'insertReplacementText');
        this.cursor = j.cursor;
        this.want = col(this.text, this.cursor);
        return this.recordChange({ cmd });
      }
      case '~': {
        const end = Math.min(lineEnd(t, c), c + cmd.count);
        if (end <= c) return;
        this.edit(caseEdit(t, { start: c, end, linewise: false }, 'g~'));
        this.cursor = Math.min(end, lastCol(this.text, c));
        this.want = col(this.text, this.cursor);
        return this.recordChange({ cmd });
      }
      case 'u':
        return this.undo(cmd.count, false);
      case 'C-r':
        return this.undo(cmd.count, true);
      case '.':
        return this.repeatChange(cmd);
      case ':':
        this.fx.prompt = { kind: ':', initial: cmd.hasCount ? (cmd.count === 1 ? '.' : `.,.+${cmd.count - 1}`) : '' };
        return;
      case '&':
        this.runExLine('&');
        return this.recordChange({ cmd });
      case 'm': {
        const name = cmd.arg as string;
        if (/^[a-zA-Z'`<>[\]]$/.test(name)) this.marks.set(name === '`' ? "'" : name, c);
        return;
      }
      case 'q':
        return this.record(cmd);
      case '@':
        return this.playMacro(cmd);
      case 'zz':
      case 'z.':
        if (a === 'z.') this.cursor = firstNonBlank(t, c);
        this.fx.scroll = { kind: 'align', to: 'center' };
        return;
      case 'zt':
      case 'zEnter':
        if (a === 'zEnter') this.cursor = firstNonBlank(t, c);
        this.fx.scroll = { kind: 'align', to: 'top' };
        return;
      case 'zb':
      case 'z-':
        if (a === 'z-') this.cursor = firstNonBlank(t, c);
        this.fx.scroll = { kind: 'align', to: 'bottom' };
        return;
      case 'C-d':
      case 'C-u':
      case 'C-f':
      case 'C-b':
      case 'C-e':
      case 'C-y':
        return this.scrollBy(cmd);
      case 'ZZ':
        this.fx.ex = { name: 'x', argv: [], line: 'x' };
        return;
      case 'ZQ':
        this.fx.ex = { name: 'q!', argv: [], line: 'q!' };
        return;
      case 'Escape':
      case 'C-[':
      case 'C-c':
        // Nothing pending: Esc in normal mode is the page's (leave a focus mode, close a panel).
        this.fx.handled = false;
        return;
    }
  }

  private scrollBy(cmd: Cmd): void {
    const a = cmd.action as string;
    const page = Math.max(2, this.env.pageLines?.() ?? 20);
    const half = cmd.hasCount ? cmd.count : Math.max(1, Math.floor(page / 2));
    const n = a === 'C-d' ? half : a === 'C-u' ? -half : a === 'C-f' ? page - 2 : a === 'C-b' ? -(page - 2) : a === 'C-e' ? cmd.count : -cmd.count;
    if (a === 'C-e' || a === 'C-y') {
      this.fx.scroll = { kind: 'lines', n };
      return;
    }
    const t = this.text;
    const line = lineIndex(t, this.cursor);
    const target = Math.max(0, Math.min(lineCount(t) - 1, line + n));
    if (target === line) return;
    this.cursor = posAt(t, target, this.want === Infinity ? Infinity : this.want);
    this.fx.scroll = { kind: 'lines', n: target - line };
  }

  private put(cmd: Cmd): void {
    const name = cmd.reg ?? '"';
    if ((name === '+' || name === '*') && this.opts.clipboard !== false) {
      const a = cmd.action as string;
      this.pendingPut = { cmd, range: null };
      this.fx.clipboardRead = { before: a === 'P' || a === 'gP', count: cmd.count, after: a.startsWith('g'), visual: false };
      return;
    }
    const reg = this.registers.get(name);
    if (!reg) {
      this.msg('vim.emptyRegister', { reg: name }, 'error');
      return;
    }
    this.putRegister(cmd, reg);
  }

  private putRegister(cmd: Cmd, reg: Register): void {
    const a = cmd.action as string;
    const r = putEdit(this.text, this.cursor, reg.text, reg.linewise, a === 'P' || a === 'gP', cmd.count, a.startsWith('g'));
    this.edit(r.edit, 'insertFromPaste');
    this.cursor = r.cursor;
    if (this.mode === 'normal' && !a.startsWith('g')) this.cursor = clampNormal(this.text, this.cursor);
    this.want = col(this.text, this.cursor);
    this.recordChange({ cmd });
  }

  private replaceChars(cmd: Cmd): void {
    const t = this.text;
    const c = this.cursor;
    const ch = cmd.arg as string;
    if (c + cmd.count > lineEnd(t, c)) return;
    if (ch === '\n') {
      this.replace(c, c + cmd.count, '\n', 'insertLineBreak');
      this.cursor = c + 1;
    } else {
      this.replace(c, c + cmd.count, ch.repeat(cmd.count), 'insertReplacementText');
      this.cursor = c + cmd.count - 1;
    }
    this.want = col(this.text, this.cursor);
    this.recordChange({ cmd });
  }

  private repeatChange(cmd: Cmd): void {
    const ch = this.lastChange;
    if (!ch) return;
    const c: Cmd = cmd.hasCount ? { ...ch.cmd, count: cmd.count, hasCount: true } : ch.cmd;
    if (cmd.hasCount) ch.cmd = c;
    this.dotDepth++;
    try {
      if (ch.visual) {
        const v = ch.visual;
        const t = this.text;
        const line = lineIndex(t, this.cursor);
        this.anchor = this.cursor;
        if (v.mode === 'visual-line' || v.lines > 1) this.cursor = posAt(t, line + v.lines - 1, v.mode === 'visual-line' ? col(t, this.cursor) : v.endCol);
        else this.cursor = Math.min(this.cursor + v.chars - 1, lastCol(t, this.cursor));
        this.mode = v.mode;
        this.visualCommand(ch.cmd);
      } else this.execute(c);
      if (this.mode === 'insert' && ch.insert) {
        const { text, back } = ch.insert;
        if (back) {
          const from = Math.max(lineStart(this.text, this.cursor), this.cursor - back);
          this.replace(from, this.cursor, '', 'deleteContentBackward');
          this.cursor = from;
        }
        if (text) this.insertAt(text);
        this.exitInsert();
      } else if (this.mode === 'replace' && this.session) {
        for (const k of ch.replace ?? '') this.overwrite(k, this.session);
        this.exitInsert();
      } else if (this.mode === 'insert' || this.mode === 'replace') this.exitInsert();
    } finally {
      this.dotDepth--;
    }
  }

  private record(cmd: Cmd): void {
    if (this.recording) {
      const keys = this.recording.keys;
      // The keys that stopped the recording are not part of it.
      keys.splice(keys.length - cmd.keys.length, cmd.keys.length);
      this.registers.put(this.recording.reg, { text: keysToText(keys), linewise: false }, 'yank');
      this.recording = null;
      this.msg('vim.recorded');
      return;
    }
    const reg = cmd.arg as string;
    if (!/^[a-zA-Z0-9"]$/.test(reg)) return;
    this.recording = { reg, keys: [] };
    this.msg('vim.recording', { reg });
  }

  private playMacro(cmd: Cmd): void {
    let name = cmd.arg as string;
    if (name === '@') name = this.lastMacro ?? '';
    if (name === ':') {
      const last = this.registers.get(':');
      if (last) for (let k = 0; k < cmd.count; k++) this.runExLine(last.text);
      return;
    }
    const reg = name ? this.registers.get(name) : null;
    if (!reg || this.macroDepth > 20) return;
    this.lastMacro = name;
    const keys = textToKeys(reg.text);
    this.macroDepth++;
    try {
      for (let k = 0; k < cmd.count; k++) for (const key of keys) this.feedKey(key);
    } finally {
      this.macroDepth--;
    }
  }

  // -------------------------------------------------------------------------
  // Visual mode
  // -------------------------------------------------------------------------

  private exitVisual(): void {
    if (this.mode !== 'visual' && this.mode !== 'visual-line') return;
    this.lastVisual = { anchor: this.anchor, head: this.cursor, mode: this.mode };
    this.marks.set('<', Math.min(this.anchor, this.cursor));
    this.marks.set('>', Math.max(this.anchor, this.cursor));
    this.mode = 'normal';
    this.cursor = clampNormal(this.text, this.cursor);
  }

  private visualCommand(cmd: Cmd): void {
    if (cmd.obj) return this.visualObject(cmd);
    if (cmd.motion) {
      if (cmd.motion === '/' || cmd.motion === '?') return this.startSearch(cmd);
      const r = this.motion(cmd, null);
      if (!r?.keepWant) this.sticky = false;
      if (r) {
        this.moveTo(r);
        this.cursor = clampNormal(this.text, this.cursor);
      }
      return;
    }
    const t = this.text;
    const a = Math.min(this.anchor, this.cursor);
    const b = Math.max(this.anchor, this.cursor);
    const lw = this.mode === 'visual-line';
    const lineRange: OpRange = { start: lineStart(t, a), end: lineEnd(t, b), linewise: true };
    const range: OpRange = lw ? lineRange : { start: a, end: Math.min(t.length, b + 1), linewise: false };
    const record: VisualRecord = {
      mode: this.mode as 'visual' | 'visual-line',
      lines: lineIndex(t, b) - lineIndex(t, a) + 1,
      chars: b - a + 1,
      endCol: col(t, b),
    };
    const act = cmd.action as string;
    const op = (name: string, r: OpRange, times = 1) => {
      this.exitVisual();
      this.cursor = r.start;
      this.applyOperator(name, r, { ...cmd, op: name }, times);
      // `c` records itself when insert ends, with what was typed.
      if (name === 'c' && this.session) this.session.visual = record;
      else if (name !== 'y') this.recordVisual(cmd, record);
    };
    switch (act) {
      case 'Escape':
      case 'C-[':
      case 'C-c':
        return this.exitVisual();
      case 'o':
      case 'O': {
        const x = this.anchor;
        this.anchor = this.cursor;
        this.cursor = x;
        return;
      }
      case 'v':
      case 'V': {
        const want = act === 'v' ? 'visual' : 'visual-line';
        if (this.mode === want) return this.exitVisual();
        this.mode = want;
        return;
      }
      case 'gv': {
        const lv = this.lastVisual;
        if (!lv) return;
        const cur = { anchor: this.anchor, head: this.cursor, mode: this.mode as 'visual' | 'visual-line' };
        this.anchor = lv.anchor;
        this.cursor = lv.head;
        this.mode = lv.mode;
        this.lastVisual = cur;
        return;
      }
      case ':':
        this.exitVisual();
        this.fx.prompt = { kind: ':', initial: "'<,'>" };
        return;
      case 'd':
      case 'x':
      case 'Delete':
        return op('d', range);
      case 'X':
      case 'D':
        return op('d', lineRange);
      case 'c':
      case 's':
        return op('c', range);
      case 'C':
      case 'S':
      case 'R':
        return op('c', lineRange);
      case 'y':
        return op('y', range);
      case 'Y':
        return op('y', lineRange);
      case '>':
      case '<':
        return op(act, lineRange, cmd.count);
      case '~':
      case 'g~':
        return op('g~', range);
      case 'u':
      case 'gu':
        return op('gu', range);
      case 'U':
      case 'gU':
        return op('gU', range);
      case 'J':
      case 'gJ': {
        this.exitVisual();
        const j = joinEdit(t, a, Math.max(2, record.lines), act === 'J');
        if (j) {
          this.edit(j.edit);
          this.cursor = j.cursor;
          this.recordVisual(cmd, record);
        }
        return;
      }
      case 'r': {
        this.exitVisual();
        const ch = cmd.arg as string;
        const body = t.slice(range.start, range.end).replace(/[^\n]/g, ch);
        this.replace(range.start, range.end, body);
        this.cursor = range.start;
        this.recordVisual(cmd, record);
        return;
      }
      case 'p':
      case 'P': {
        const name = cmd.reg ?? '"';
        this.exitVisual();
        if ((name === '+' || name === '*') && this.opts.clipboard !== false) {
          this.pendingPut = { cmd, range };
          this.fx.clipboardRead = { before: true, count: cmd.count, after: false, visual: true };
          return;
        }
        const reg = this.registers.get(name);
        if (!reg) {
          this.msg('vim.emptyRegister', { reg: name }, 'error');
          return;
        }
        this.putOverRange(range, reg, cmd);
        this.recordVisual(cmd, record);
        return;
      }
      case 'I':
      case 'A': {
        this.exitVisual();
        const pos = act === 'I' ? range.start : lw ? range.end : Math.min(t.length, b + 1);
        return this.enterInsert(pos, null, 1);
      }
      case 'zz':
      case 'z.':
      case 'zt':
      case 'zEnter':
      case 'zb':
      case 'z-':
      case 'C-d':
      case 'C-u':
      case 'C-f':
      case 'C-b':
      case 'C-e':
      case 'C-y':
        return this.action(cmd);
    }
  }

  /** `p` over a selection: the register's text replaces it (and, for `p`, the old text is the new register). */
  private putOverRange(range: OpRange, reg: Register, cmd: Cmd): void {
    let body: string;
    if (range.linewise) body = reg.linewise ? reg.text.slice(0, -1) : reg.text;
    else body = reg.linewise ? '\n' + reg.text : reg.text;
    body = cmd.count > 1 && !reg.linewise ? body.repeat(cmd.count) : body;
    if (cmd.action !== 'P') this.storeDelete(range, null);
    this.replace(range.start, range.end, body, 'insertFromPaste');
    if (range.linewise || reg.linewise) this.cursor = firstNonBlank(this.text, Math.min(range.start + (reg.linewise && !range.linewise ? 1 : 0), this.text.length));
    else this.cursor = Math.max(range.start, range.start + body.length - 1);
    this.cursor = clampNormal(this.text, this.cursor);
  }

  private recordVisual(cmd: Cmd, visual: VisualRecord): void {
    this.recordChange({ cmd, visual });
  }

  private visualObject(cmd: Cmd): void {
    const t = this.text;
    const obj = cmd.obj as string;
    const a = Math.min(this.anchor, this.cursor);
    const b = Math.max(this.anchor, this.cursor);
    let r = textObject(t, this.cursor, obj, cmd.count);
    if (!r) return;
    const covers = a !== b && a <= r.start && b >= r.end - 1;
    if (covers) {
      // Again on a selection that already holds it: words grow, brackets go outward.
      if (/w|W/.test(obj[1] as string)) {
        const next = textObject(t, Math.min(t.length - 1, b + 1), obj, cmd.count);
        if (next) this.cursor = Math.max(b, next.end - 1);
        return;
      }
      r = textObject(t, this.cursor, obj, cmd.count + 1);
      if (!r) return;
    }
    if (r.linewise) {
      this.mode = 'visual-line';
      this.anchor = r.start;
      this.cursor = Math.max(r.start, r.end - 1);
      return;
    }
    if (r.end <= r.start) return;
    this.anchor = r.start;
    this.cursor = r.end - 1;
  }

  // -------------------------------------------------------------------------
  // Ex
  // -------------------------------------------------------------------------

  private runExLine(line: string): void {
    const res: ExResult = runEx(line, {
      text: this.text,
      cursor: this.cursor,
      mark: (name) => this.marks.get(name === '`' ? "'" : name) ?? null,
      lastSearch: this.lastSearch?.pattern ?? null,
      lastSub: this.lastSub,
      pattern: this.opts,
    });
    switch (res.kind) {
      case 'none':
        return;
      case 'goto':
        this.marks.set("'", this.cursor);
        this.cursor = firstNonBlank(this.text, lineStartOf(this.text, res.line));
        this.want = col(this.text, this.cursor);
        return;
      case 'noh':
        this.fx.noh = true;
        return;
      case 'substitute':
        this.applyDiff(res.text, true);
        this.cursor = res.cursor;
        this.lastSub = res.sub;
        this.lastSearch = { pattern: res.sub.pattern, backward: false };
        if (res.lines > 2 || res.count > 2) this.msg('vim.substituted', { count: res.count, lines: res.lines });
        return;
      case 'error':
        if (res.message === 'notFound') this.msg('vim.notFound', { pattern: res.detail ?? '' }, 'error');
        else if (res.message === 'badPattern') this.msg('vim.badPattern', { pattern: res.detail ?? '' }, 'error');
        else if (res.message === 'noPrevious') this.msg('vim.noPrevSub', undefined, 'error');
        else this.msg('vim.invalidRange', undefined, 'error');
        return;
      case 'forward':
        this.fx.ex = { name: res.name, argv: res.argv, line: res.line };
        return;
    }
  }

  // Exposed for tests and hosts that want to look.
  /** A mark's position, if set. */
  mark(name: string): number | null {
    return this.marks.get(name) ?? null;
  }
}

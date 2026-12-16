/**
 * Motions: where a key takes the cursor, and how an operator reads the way
 * there (exclusive, inclusive or linewise — `:h exclusive`, `:h linewise`).
 * Pure functions of the text, the cursor and a count.
 */

import {
  charClass,
  clampNormal,
  firstNonBlank,
  isEmptyLine,
  lastCol,
  lineCount,
  lineEnd,
  lineIndex,
  lineStart,
  lineStartOf,
  posAt,
} from './text';

export interface MotionResult {
  pos: number;
  linewise?: boolean;
  inclusive?: boolean;
  /** A jump: `''` comes back here. */
  jump?: boolean;
  /** The column j/k aim for from now on; omitted means "where pos is". */
  want?: number;
  /** j/k: keep the current wanted column. */
  keepWant?: boolean;
}

export interface MotionEnv {
  text: string;
  pos: number;
  /** The column j/k aim for (`Infinity` after `$`). */
  want: number;
  count: number;
  hasCount: boolean;
  /** Under an operator: `cw` and `dw` read words differently. */
  operator: string | null;
  arg?: string;
  /** H/M/L: the first and last line in view, when the host can tell. */
  visibleLines?: () => [number, number] | null;
}

export type Motion = (env: MotionEnv) => MotionResult | null;

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

/** An empty line is a word of its own (`:h word`). */
function emptyAt(t: string, i: number): boolean {
  return i <= t.length && (i === 0 || t[i - 1] === '\n') && (i === t.length || t[i] === '\n');
}

export function wordForward(t: string, p: number, big: boolean): number {
  const n = t.length;
  if (p >= n) return n;
  let i = p;
  const c0 = charClass(t[i], big);
  if (c0 !== 0) while (i < n && charClass(t[i], big) === c0) i++;
  while (i < n) {
    const c = t[i];
    if (c === '\n') {
      if (emptyAt(t, i + 1)) return i + 1;
      i++;
      continue;
    }
    if (charClass(c, big) === 0) {
      i++;
      continue;
    }
    break;
  }
  return i;
}

export function wordEnd(t: string, p: number, big: boolean): number {
  const n = t.length;
  let i = p + 1;
  while (i < n && charClass(t[i], big) === 0) i++;
  if (i >= n) return Math.max(0, n - 1);
  const k = charClass(t[i], big);
  while (i + 1 < n && charClass(t[i + 1], big) === k) i++;
  return i;
}

export function wordBack(t: string, p: number, big: boolean): number {
  let i = p - 1;
  while (i >= 0) {
    const c = t[i];
    if (c === '\n') {
      if (emptyAt(t, i)) return i;
      i--;
      continue;
    }
    if (charClass(c, big) === 0) {
      i--;
      continue;
    }
    break;
  }
  if (i < 0) return 0;
  const k = charClass(t[i], big);
  while (i > 0 && charClass(t[i - 1], big) === k) i--;
  return i;
}

export function wordEndBack(t: string, p: number, big: boolean): number {
  let i = p;
  const k0 = charClass(t[p], big);
  if (k0 > 0) while (i >= 0 && charClass(t[i], big) === k0) i--;
  else i = p - 1;
  while (i >= 0) {
    const c = t[i];
    if (c === '\n') {
      if (emptyAt(t, i)) return i;
      i--;
      continue;
    }
    if (charClass(c, big) === 0) {
      i--;
      continue;
    }
    break;
  }
  return Math.max(0, i);
}

function repeat(env: MotionEnv, step: (p: number) => number): number {
  let p = env.pos;
  for (let k = 0; k < env.count; k++) p = step(p);
  return p;
}

const w =
  (big: boolean): Motion =>
  (env) => {
    const t = env.text;
    if (env.operator === 'c' && charClass(t[env.pos], big) > 0) {
      // `cw` on a word is `ce`, without the blanks after it (`:h cw`).
      let p = env.pos;
      for (let k = 0; k < env.count; k++) {
        const atEnd = charClass(t[p + 1], big) !== charClass(t[p], big);
        p = k === 0 && atEnd ? p : wordEnd(t, p, big);
      }
      return { pos: p, inclusive: true };
    }
    let p = env.pos;
    for (let k = 0; k < env.count; k++) {
      const next = wordForward(t, p, big);
      if (env.operator && k === env.count - 1 && next < t.length && lineIndex(t, next) > lineIndex(t, p) && !emptyAt(t, p)) {
        // The last word moved over ends its line: the operator stops there.
        return { pos: Math.max(env.pos, lineEnd(t, p)) };
      }
      p = next;
    }
    return { pos: p };
  };

// ---------------------------------------------------------------------------
// Lines
// ---------------------------------------------------------------------------

function vertical(env: MotionEnv, delta: number): MotionResult | null {
  const t = env.text;
  const line = lineIndex(t, env.pos);
  const last = lineCount(t) - 1;
  const target = Math.max(0, Math.min(last, line + delta));
  if (target === line) return null;
  const c = env.want === Infinity ? Infinity : env.want;
  const s = lineStartOf(t, target);
  const pos = c === Infinity ? lastCol(t, s) : posAt(t, target, c, true);
  return { pos, linewise: true, keepWant: true };
}

function toLine(t: string, n: number): MotionResult {
  const last = lineCount(t) - 1;
  const target = Math.max(0, Math.min(last, n));
  return { pos: firstNonBlank(t, lineStartOf(t, target)), linewise: true, jump: true };
}

function nonBlankDown(env: MotionEnv, delta: number): MotionResult | null {
  const r = vertical({ ...env, want: 0 }, delta);
  if (!r) return null;
  return { pos: firstNonBlank(env.text, r.pos), linewise: true };
}

// ---------------------------------------------------------------------------
// Within a line
// ---------------------------------------------------------------------------

/** f/F/t/T, as a function so `;` and `,` can reuse it. */
export function findChar(t: string, p: number, cmd: string, ch: string, count: number, repeating = false): number | null {
  const s = lineStart(t, p);
  const e = lineEnd(t, p);
  const forward = cmd === 'f' || cmd === 't';
  const till = cmd === 't' || cmd === 'T';
  let i = p;
  for (let k = 0; k < count; k++) {
    // `;` after t/T would find the same char again: step over it (Neovim's cpo).
    let from = forward ? i + 1 : i - 1;
    if (till && repeating && k === 0) from += forward ? 1 : -1;
    let found = -1;
    if (forward) {
      for (let j = from; j < e; j++) if (t[j] === ch) { found = j; break; }
    } else {
      for (let j = from; j >= s; j--) if (t[j] === ch) { found = j; break; }
    }
    if (found === -1) return null;
    i = found;
  }
  if (till) i += forward ? -1 : 1;
  return i;
}

const BRACKETS: Record<string, string> = { '(': ')', '[': ']', '{': '}', ')': '(', ']': '[', '}': '{' };

/** `%`: the bracket under or after the cursor on its line, to its partner. */
export function matchBracket(t: string, p: number): number | null {
  const e = lineEnd(t, p);
  let i = p;
  while (i < e && !BRACKETS[t[i] as string]) i++;
  if (i >= e) return null;
  const open = t[i] as string;
  const close = BRACKETS[open] as string;
  const forward = '([{'.includes(open);
  let depth = 0;
  for (let j = i; forward ? j < t.length : j >= 0; j += forward ? 1 : -1) {
    if (t[j] === open) depth++;
    else if (t[j] === close && --depth === 0) return j;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Paragraphs
// ---------------------------------------------------------------------------

function paragraph(env: MotionEnv, forward: boolean): MotionResult {
  const t = env.text;
  const last = lineCount(t) - 1;
  let line = lineIndex(t, env.pos);
  const empty = (n: number) => isEmptyLine(t, lineStartOf(t, n));
  for (let k = 0; k < env.count; k++) {
    if (forward) {
      while (line < last && empty(line)) line++;
      while (line < last && !empty(line)) line++;
    } else {
      while (line > 0 && empty(line)) line--;
      while (line > 0 && !empty(line)) line--;
    }
  }
  if (forward && line === last && !empty(line)) return { pos: Math.max(0, t.length - 1), inclusive: true, jump: true };
  return { pos: lineStartOf(t, line), jump: true };
}

// ---------------------------------------------------------------------------
// The table
// ---------------------------------------------------------------------------

const left: Motion = (env) => {
  const s = lineStart(env.text, env.pos);
  const pos = Math.max(s, env.pos - env.count);
  return pos === env.pos ? null : { pos };
};

const right: Motion = (env) => {
  const t = env.text;
  // Under an operator `l` may reach the end of the line (`x` on the last char).
  const max = env.operator ? lineEnd(t, env.pos) : lastCol(t, env.pos);
  const pos = Math.min(max, env.pos + env.count);
  return pos === env.pos ? null : { pos };
};

/** Backspace and Space wrap to the neighbouring line (`whichwrap=b,s`). */
const wrapLeft: Motion = (env) => {
  let p = env.pos;
  for (let k = 0; k < env.count && p > 0; k++) {
    p--;
    if (env.text[p] === '\n' && !env.operator && !isEmptyLine(env.text, p)) p = clampNormal(env.text, p);
  }
  return p === env.pos ? null : { pos: p };
};

const wrapRight: Motion = (env) => {
  const t = env.text;
  let p = env.pos;
  for (let k = 0; k < env.count && p < t.length; k++) {
    if (!env.operator && p >= lastCol(t, p)) {
      const next = lineEnd(t, p) + 1;
      if (next > t.length) break;
      p = next;
    } else p++;
  }
  return p === env.pos ? null : { pos: p };
};

export const MOTIONS: Record<string, Motion> = {
  h: left,
  ArrowLeft: left,
  l: right,
  ArrowRight: right,
  Backspace: wrapLeft,
  ' ': wrapRight,
  j: (env) => vertical(env, env.count),
  ArrowDown: (env) => vertical(env, env.count),
  'C-n': (env) => vertical(env, env.count),
  'C-j': (env) => vertical(env, env.count),
  k: (env) => vertical(env, -env.count),
  ArrowUp: (env) => vertical(env, -env.count),
  'C-p': (env) => vertical(env, -env.count),
  gj: (env) => vertical(env, env.count),
  gk: (env) => vertical(env, -env.count),
  '+': (env) => nonBlankDown(env, env.count),
  Enter: (env) => nonBlankDown(env, env.count),
  '-': (env) => nonBlankDown(env, -env.count),
  _: (env) => {
    const r = env.count > 1 ? nonBlankDown(env, env.count - 1) : null;
    return { pos: r ? r.pos : firstNonBlank(env.text, env.pos), linewise: true };
  },
  w: w(false),
  W: w(true),
  b: (env) => ({ pos: repeat(env, (p) => wordBack(env.text, p, false)) }),
  B: (env) => ({ pos: repeat(env, (p) => wordBack(env.text, p, true)) }),
  e: (env) => ({ pos: repeat(env, (p) => wordEnd(env.text, p, false)), inclusive: true }),
  E: (env) => ({ pos: repeat(env, (p) => wordEnd(env.text, p, true)), inclusive: true }),
  ge: (env) => ({ pos: repeat(env, (p) => wordEndBack(env.text, p, false)), inclusive: true }),
  gE: (env) => ({ pos: repeat(env, (p) => wordEndBack(env.text, p, true)), inclusive: true }),
  '0': (env) => ({ pos: lineStart(env.text, env.pos), want: 0 }),
  Home: (env) => ({ pos: lineStart(env.text, env.pos), want: 0 }),
  g0: (env) => ({ pos: lineStart(env.text, env.pos), want: 0 }),
  '^': (env) => ({ pos: firstNonBlank(env.text, env.pos) }),
  'g^': (env) => ({ pos: firstNonBlank(env.text, env.pos) }),
  $: (env) => {
    const t = env.text;
    let p = env.pos;
    if (env.count > 1) {
      const r = vertical({ ...env, want: 0 }, env.count - 1);
      if (!r) return null;
      p = r.pos;
    }
    // Under an operator `$` covers the last character; in normal mode it sits on it.
    const s = lineStart(t, p);
    const e = lineEnd(t, p);
    // Under an operator an empty line is an empty range, not its newline.
    if (env.operator && e === s) return { pos: s, want: Infinity };
    return { pos: env.operator ? e - 1 : lastCol(t, p), inclusive: true, want: Infinity };
  },
  End: (env) => MOTIONS.$!(env),
  'g$': (env) => MOTIONS.$!(env),
  g_: (env) => {
    const t = env.text;
    let p = env.pos;
    if (env.count > 1) {
      const r = vertical({ ...env, want: 0 }, env.count - 1);
      if (!r) return null;
      p = r.pos;
    }
    const s = lineStart(t, p);
    let e = lineEnd(t, p) - 1;
    while (e > s && (t[e] === ' ' || t[e] === '\t')) e--;
    return { pos: Math.max(s, e), inclusive: true };
  },
  '|': (env) => ({ pos: Math.min(lineStart(env.text, env.pos) + env.count - 1, lastCol(env.text, env.pos)) }),
  gg: (env) => toLine(env.text, env.hasCount ? env.count - 1 : 0),
  G: (env) => toLine(env.text, env.hasCount ? env.count - 1 : lineCount(env.text) - 1),
  '{': (env) => paragraph(env, false),
  '}': (env) => paragraph(env, true),
  '%': (env) => {
    if (env.hasCount) {
      const n = Math.ceil((env.count * lineCount(env.text)) / 100) - 1;
      return toLine(env.text, n);
    }
    const p = matchBracket(env.text, env.pos);
    return p === null ? null : { pos: p, inclusive: true, jump: true };
  },
  f: (env) => found(env, 'f'),
  F: (env) => found(env, 'F'),
  t: (env) => found(env, 't'),
  T: (env) => found(env, 'T'),
  H: (env) => screen(env, 'H'),
  M: (env) => screen(env, 'M'),
  L: (env) => screen(env, 'L'),
};

function found(env: MotionEnv, cmd: string): MotionResult | null {
  if (!env.arg || env.arg.length !== 1) return null;
  const p = findChar(env.text, env.pos, cmd, env.arg, env.count);
  if (p === null) return null;
  return { pos: p, inclusive: cmd === 'f' || cmd === 't' };
}

function screen(env: MotionEnv, which: 'H' | 'M' | 'L'): MotionResult {
  const t = env.text;
  const span = env.visibleLines?.() ?? [0, lineCount(t) - 1];
  const [top, bottom] = span;
  const n = which === 'H' ? top + env.count - 1 : which === 'L' ? bottom - env.count + 1 : Math.floor((top + bottom) / 2);
  const line = Math.max(top, Math.min(bottom, n));
  return { pos: firstNonBlank(t, lineStartOf(t, line)), linewise: true, jump: true };
}

/** Motions that take a character after them. */
export const MOTION_ARG = new Set(['f', 'F', 't', 'T']);

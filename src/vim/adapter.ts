/**
 * attachVim — the engine on a real `<textarea>`.
 *
 * Keys are heard on `window` in the capture phase, before the page and before
 * LazyKeys' own listener: what the editor takes is prevented and stopped
 * there, so a host's Enter/Tab handlers do not also run in normal mode. What
 * it leaves (typing in insert mode, ⌘ chords, the host's passthrough keys,
 * the leader) carries on as if it were not there.
 *
 * Every change is written with `setRangeText` and announced with one
 * `input` event (`inputType` set), so a host's autosave, dirty flag and undo
 * snapshots hear it the way they hear typing.
 */

import { vimMessages } from '../core/i18n-vim';
import { VIM_ATTR, VIM_MODE_ATTR, normalizeToken } from '../core/keys';
import type { LazyKeys, StatusSegment } from '../types';
import { VimEngine, type Effects, type EngineOptions, type ScrollRequest, type VimMode } from './engine';
import { Measure, scrollParent } from './measure';
import { createPrompt } from './prompt';

export interface VimOptions {
  /** The mode a newly attached field starts in. Default `'normal'`. */
  startIn?: 'normal' | 'insert';
  /**
   * A running LazyKeys. The statusline then shows the field's mode, `:`/`/`
   * use LazyKeys' command line, ex commands the host does not take go to
   * LazyKeys' commands, and the leader (Space) in NORMAL opens which-key.
   */
  lk?: LazyKeys | null;
  onModeChange?(mode: VimMode): void;
  /**
   * An ex command the editor does not run itself (`:w`, `:q`, `:wq`, `:e x`).
   * Return true when handled; otherwise it goes to LazyKeys (with `lk`).
   */
  onEx?(cmd: string, argv: string[], line: string): boolean | void;
  /**
   * The host's undo and redo. Give both to keep one undo history: `u` and
   * Ctrl-R call them. Without them the editor keeps its own (one step per
   * Vim command), which the browser's ⌘Z does not see.
   */
  undo?(): void;
  redo?(): void;
  /** Called once before each Vim change, while the field still has the old text: take an undo snapshot. */
  beforeChange?(): void;
  /** Yanks also go to the system clipboard, and `"+`/`"*` read it. Default true. */
  clipboard?: boolean;
  /** Return false to leave a key to the host (its autocomplete is open, say). */
  shouldHandle?(e: KeyboardEvent): boolean;
  /** Two keys typed quickly in insert mode that mean Esc, e.g. `'jk'`. Default null. */
  escapeMap?: string | null;
  /** Keys never taken, e.g. `['C-s', 'C-k']`. With `lk`, its `passthrough` keys are added. */
  passthrough?: string[];
  /** `'block'` (default): normal mode selects the character under the cursor. `'bar'`: a caret, styled by `[data-lk-vim-mode]`. */
  cursor?: 'block' | 'bar';
  /** j/k without a count move by display line (LazyVim). Default true. */
  displayLines?: boolean;
  /** o/O continue Markdown lists, tasks and quotes. Default true. */
  markdown?: boolean;
  /** Lines kept in view above and below the cursor. Default 4 (LazyVim). */
  scrolloff?: number;
  shiftwidth?: number;
  expandtab?: boolean;
  ignorecase?: boolean;
  smartcase?: boolean;
  /** Override any `vim.*` string. With `lk` its `messages` apply too. */
  messages?: Partial<Record<keyof typeof vimMessages, string>>;
  /** Where messages go when there is no `lk` (and as well as it). */
  onMessage?(text: string, level?: 'info' | 'warn' | 'error'): void;
  /** Where the prompt bar goes without `lk`. Default `document.body`. */
  mount?: () => HTMLElement;
}

export interface VimHandle {
  readonly textarea: HTMLTextAreaElement;
  /** The engine, for tests and power users. */
  readonly engine: VimEngine;
  mode(): VimMode;
  setMode(mode: VimMode): void;
  /** Off: the field is a plain textarea again (and LazyKeys treats it as one). */
  enabled: boolean;
  enable(): void;
  disable(): void;
  detach(): void;
}

const vimEvents = new WeakSet<Event>();

/** Whether an `input` event was the Vim editor's (a host may record it as its own undo step). */
export function isVimInput(e: Event): boolean {
  return vimEvents.has(e);
}

const MODIFIERS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'Hyper', 'Super', 'OS', 'Fn', 'NumLock']);

/**
 * The engine token for a key press, or null for one the editor never takes.
 * Option/AltGr characters count as the character they make: on Nordic
 * layouts `{`, `[`, `$`, `@` and `|` need them.
 */
export function vimToken(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>): string | null {
  let key = e.key;
  if (e.metaKey || !key || MODIFIERS.has(key)) return null;
  if (key === 'Unidentified' || key === 'Dead' || key === 'Process') return null;
  if (key === 'Esc') key = 'Escape';
  if (key === 'Spacebar') key = ' ';
  if (e.ctrlKey && !e.altKey) {
    if (key === ' ') return 'C-Space';
    return 'C-' + (key.length === 1 ? key.toLowerCase() : key);
  }
  if (e.altKey && key.length !== 1) return null;
  return key;
}

const passToken = (k: string): string => {
  const n = normalizeToken(k);
  return n === 'Space' ? ' ' : n;
};

export function attachVim(textarea: HTMLTextAreaElement, options: VimOptions = {}): VimHandle {
  const ta = textarea;
  const lk = options.lk ?? null;
  const external = typeof options.undo === 'function';
  const measure = new Measure(ta);
  let wantX: number | null = null;

  const engineOpts: EngineOptions = {
    escapeMap: options.escapeMap ?? null,
    externalUndo: external,
    clipboard: options.clipboard !== false,
    displayLines: options.displayLines !== false,
    markdown: options.markdown !== false,
  };
  if (options.shiftwidth !== undefined) engineOpts.shiftwidth = options.shiftwidth;
  if (options.expandtab !== undefined) engineOpts.expandtab = options.expandtab;
  if (options.ignorecase !== undefined) engineOpts.ignorecase = options.ignorecase;
  if (options.smartcase !== undefined) engineOpts.smartcase = options.smartcase;

  const engine = new VimEngine(engineOpts, {
    visibleLines: () => measure.visibleLines(),
    pageLines: () => {
      const vp = measure.viewport();
      const lh = measure.lineHeight();
      return vp && lh ? Math.max(2, Math.floor((vp.bottom - vp.top) / lh)) : 20;
    },
    displayMove: (pos, dir, count, sticky) => {
      const r = measure.displayMove(pos, dir, count, sticky ? wantX : null);
      if (!r) return null;
      wantX = r.x;
      return r.pos;
    },
  });

  let enabled = true;
  let attached = true;
  let rendered = { start: -1, end: -1 };
  let lastMode: VimMode = 'normal';
  let mouseDown = false;
  const prompt = createPrompt(lk, options.mount ?? (() => document.body));

  const t = (key: string, vars?: Record<string, string | number>): string => {
    const own = (options.messages as Record<string, string> | undefined)?.[key];
    let template: string;
    if (own !== undefined) template = own;
    else if (lk) return lk.t(key, vars);
    else template = (vimMessages as Record<string, string>)[key] ?? key;
    return vars ? template.replace(/\{(\w+)\}/g, (w, n: string) => (n in vars ? String(vars[n]) : w)) : template;
  };

  const passthrough = (): Set<string> => {
    const keys = (options.passthrough ?? []).map(passToken);
    if (lk) for (const p of lk.options.passthrough) keys.push(passToken(p.key));
    return new Set(keys);
  };

  const focused = () => document.activeElement === ta;
  const lkLive = () => !!lk && lk.isEnabled() && lk.ownsKeys();

  // -------------------------------------------------------------------------
  // DOM <-> engine
  // -------------------------------------------------------------------------

  /** Read what the browser or the host did since the last key. */
  function sync(): void {
    if (ta.value !== engine.text) engine.setText(ta.value);
    const s = ta.selectionStart;
    const e = ta.selectionEnd;
    if (s !== rendered.start || e !== rendered.end) engine.setSelection(s, e, ta.selectionDirection === 'backward');
  }

  function render(): void {
    const sel = engine.selection(options.cursor !== 'bar');
    const dir = sel.backward ? 'backward' : 'forward';
    if (ta.selectionStart !== sel.start || ta.selectionEnd !== sel.end || (sel.end > sel.start && ta.selectionDirection !== dir)) {
      ta.setSelectionRange(sel.start, sel.end, dir);
    }
    rendered = { start: ta.selectionStart, end: ta.selectionEnd };
    reportMode();
  }

  function reportMode(): void {
    const mode = engine.mode;
    if (ta.getAttribute(VIM_MODE_ATTR) !== mode) ta.setAttribute(VIM_MODE_ATTR, mode);
    if (engine.recordingInto()) ta.setAttribute('data-lk-vim-recording', engine.recordingInto() as string);
    else ta.removeAttribute('data-lk-vim-recording');
    if (lk && focused() && lk.mode() !== mode && lk.mode() !== 'cmdline') lk.setMode(mode);
    lk?.redraw();
    if (mode !== lastMode) {
      lastMode = mode;
      try {
        options.onModeChange?.(mode);
      } catch (error) {
        console.error('lazykeys/vim: onModeChange failed', error);
      }
    }
  }

  /** Write the engine's text into the field with one replacement and one input event. */
  function write(next: string, inputType: string): void {
    const cur = ta.value;
    if (cur === next) return;
    let p = 0;
    const max = Math.min(cur.length, next.length);
    while (p < max && cur[p] === next[p]) p++;
    let s = 0;
    while (s < max - p && cur[cur.length - 1 - s] === next[next.length - 1 - s]) s++;
    const ins = next.slice(p, next.length - s);
    const top = ta.scrollTop;
    ta.setRangeText(ins, p, cur.length - s, 'preserve');
    if (ta.value !== next) ta.value = next;
    ta.scrollTop = top;
    let ev: Event;
    try {
      ev = new InputEvent('input', { bubbles: true, inputType, data: ins || null });
    } catch {
      ev = new Event('input', { bubbles: true });
    }
    vimEvents.add(ev);
    ta.dispatchEvent(ev);
  }

  function say(text: string, level?: 'info' | 'warn' | 'error'): void {
    options.onMessage?.(text, level);
    if (lk && lk.isEnabled()) lk.echo(text, level === 'error' ? 'error' : undefined);
  }

  function hostHistory(redo: boolean, count: number): void {
    const before = ta.value;
    for (let k = 0; k < count; k++) {
      try {
        (redo ? options.redo : options.undo)?.();
      } catch (error) {
        console.error('lazykeys/vim: undo failed', error);
      }
    }
    // The cursor goes where the text changed, as Vim's does.
    const after = ta.value;
    let p = 0;
    while (p < before.length && p < after.length && before[p] === after[p]) p++;
    engine.setText(after);
    engine.setSelection(p, p);
    rendered = { start: -1, end: -1 };
  }

  function apply(fx: Effects): void {
    if (fx.beforeChange && fx.changed) {
      try {
        options.beforeChange?.();
      } catch (error) {
        console.error('lazykeys/vim: beforeChange failed', error);
      }
    }
    if (fx.changed) write(engine.text, fx.inputType ?? 'insertReplacementText');
    if (fx.undo) hostHistory(false, fx.undo);
    if (fx.redo) hostHistory(true, fx.redo);
    render();
    if (fx.scroll) scroll(fx.scroll);
    else if (fx.changed || fx.handled) keepInView();
    if (fx.clipboardWrite !== null) writeClipboard(fx.clipboardWrite);
    if (fx.clipboardRead) readClipboard();
    for (const m of fx.messages) {
      const text = t(m.key, m.vars);
      if (text || m.key === 'vim.recorded') say(text, m.level);
    }
    if (fx.ex) runHostEx(fx.ex.name, fx.ex.argv, fx.ex.line);
    if (fx.prompt) openPrompt(fx.prompt.kind, fx.prompt.initial);
    measure.close();
  }

  // -------------------------------------------------------------------------
  // Scrolling
  // -------------------------------------------------------------------------

  function scrollTarget(): { el: HTMLElement | null; dy: (n: number) => void } {
    const vp = measure.viewport();
    const el = vp?.scroller ?? null;
    return {
      el,
      dy: (n) => {
        if (!n) return;
        if (el) el.scrollTop += n;
        else window.scrollBy(0, n);
      },
    };
  }

  function keepInView(to?: 'center' | 'top' | 'bottom'): void {
    const vp = measure.viewport();
    const box = measure.at(engine.cursor);
    const lh = measure.lineHeight();
    if (!vp || !box || !lh) return;
    const { dy } = scrollTarget();
    const height = vp.bottom - vp.top;
    const off = Math.min(Math.max(0, options.scrolloff ?? 4) * lh, Math.max(0, (height - lh) / 2));
    if (to === 'top') return dy(box.top - vp.top);
    if (to === 'bottom') return dy(box.top + lh - vp.bottom);
    if (to === 'center') return dy(box.top + lh / 2 - (vp.top + height / 2));
    if (box.top < vp.top + off) dy(box.top - off - vp.top);
    else if (box.top + lh > vp.bottom - off) dy(box.top + lh + off - vp.bottom);
  }

  function scroll(req: ScrollRequest): void {
    if (req.kind === 'align') return keepInView(req.to);
    const lh = measure.lineHeight();
    if (lh) scrollTarget().dy(req.n * lh);
    keepInView();
  }

  // -------------------------------------------------------------------------
  // Clipboard, prompt, ex
  // -------------------------------------------------------------------------

  function writeClipboard(text: string): void {
    if (options.clipboard === false && !text) return;
    try {
      void navigator.clipboard?.writeText(text).catch(() => undefined);
    } catch {
      /* no clipboard here */
    }
  }

  function readClipboard(): void {
    const done = (text: string | null) => {
      if (!attached) return;
      sync();
      apply(engine.completePaste(text));
    };
    try {
      const read = navigator.clipboard?.readText?.();
      if (!read) return done(null);
      read.then(done, () => {
        say(t('vim.clipboardFailed'), 'warn');
        done(null);
      });
    } catch {
      done(null);
    }
  }

  function refocus(): void {
    if (!attached) return;
    if (!focused()) ta.focus({ preventScroll: true });
    rendered = { start: -1, end: -1 };
  }

  function openPrompt(kind: ':' | '/' | '?', initial: string): void {
    const title = kind === ':' ? t('vim.prompt.command') : kind === '/' ? t('vim.prompt.search') : t('vim.prompt.searchBack');
    prompt.open({
      kind,
      initial,
      title,
      label: t('vim.prompt.label'),
      onAccept: (value) => {
        refocus();
        sync();
        apply(kind === ':' ? engine.exAccept(value) : engine.searchAccept(value));
      },
      onCancel: () => {
        if (kind !== ':') engine.searchCancel();
        refocus();
        render();
      },
    });
  }

  function runHostEx(name: string, argv: string[], line: string): void {
    let handled = false;
    try {
      handled = options.onEx?.(name, argv, line) === true;
    } catch (error) {
      console.error(`lazykeys/vim: onEx(':${name}') failed`, error);
      handled = true;
    }
    if (handled) return;
    if (lk && lk.isEnabled()) lk.exec(line);
    else say(t('vim.notCommand', { name }), 'error');
  }

  // -------------------------------------------------------------------------
  // Events
  // -------------------------------------------------------------------------

  const leaderToken = (): string | null => {
    if (!lk) return null;
    const v = lk.settings.get<string>('leader');
    if (v === ',') return null; // `,` is Vim's own
    return v === '\\' ? '\\' : ' ';
  };

  function fromField(e: Event): boolean {
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    return (path[0] ?? e.target) === ta;
  }

  function onKeydown(e: KeyboardEvent): void {
    if (!enabled || !attached || !fromField(e)) return;
    if (e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
    const token = vimToken(e);
    if (!token) return;
    try {
      if (options.shouldHandle && options.shouldHandle(e) === false) return;
    } catch {
      return;
    }
    if (passthrough().has(token)) return;
    // The leader, and every key of a LazyKeys sequence under way, go to LazyKeys.
    if (lkLive() && engine.mode === 'normal' && !engine.pendingKeys()) {
      if ((lk as LazyKeys).dispatcher.busy || token === leaderToken()) {
        if (lk?.mode() !== 'normal') lk?.setMode('normal');
        return;
      }
    }
    sync();
    const fx = engine.feed(token);
    if (fx.handled) {
      e.preventDefault();
      e.stopPropagation();
    }
    apply(fx);
  }

  /** Text that reaches a field in normal mode some other way: a phone keyboard, dictation. */
  function onBeforeInput(e: InputEvent): void {
    if (!enabled || engine.mode === 'insert' || engine.mode === 'replace' || vimEvents.has(e)) return;
    const type = e.inputType;
    if (type === 'insertFromPaste' || type === 'insertFromDrop' || type === 'deleteByCut' || type.startsWith('history') || type === 'insertCompositionText') return;
    if (!e.cancelable) return;
    e.preventDefault();
    sync();
    const keys = type === 'insertText' && e.data ? [...e.data] : type === 'insertLineBreak' || type === 'insertParagraph' ? ['Enter'] : type === 'deleteContentBackward' ? ['Backspace'] : [];
    for (const k of keys) apply(engine.feed(k));
  }

  /** A dead key (`^`, `~`, `` ` `` on many layouts) composes into the field: take it back and use it as a key. */
  function onCompositionEnd(e: CompositionEvent): void {
    if (!enabled || engine.mode === 'insert' || engine.mode === 'replace') return;
    if (ta.value !== engine.text) write(engine.text, 'deleteContentBackward');
    rendered = { start: -1, end: -1 };
    render();
    for (const ch of e.data ?? '') apply(engine.feed(ch));
  }

  function onInput(e: Event): void {
    if (!enabled || vimEvents.has(e) || engine.mode === 'insert' || engine.mode === 'replace') return;
    // The host changed the text (its toolbar, a paste): draw the cursor again.
    queueMicrotask(() => {
      if (!attached || !enabled) return;
      sync();
      render();
    });
  }

  function onFocus(): void {
    if (!enabled) return;
    sync();
    render();
    if (lk && lk.isEnabled()) lk.setMode(engine.mode);
  }

  function onBlur(): void {
    if (!enabled) return;
    setTimeout(() => {
      if (!attached || focused() || prompt.isOpen()) return;
      if (engine.mode === 'visual' || engine.mode === 'visual-line') {
        engine.setMode('normal');
        reportMode();
      }
      if (lk && lk.mode() !== 'cmdline' && lk.mode() !== 'normal') lk.setMode('normal');
    }, 0);
  }

  function onMouseDown(): void {
    mouseDown = true;
  }

  function onMouseUp(): void {
    mouseDown = false;
    if (!enabled) return;
    setTimeout(() => {
      if (!attached || !enabled || !focused()) return;
      sync();
      render();
    }, 0);
  }

  function onSelectionChange(): void {
    if (!enabled || mouseDown || !focused()) return;
    if (engine.mode === 'insert' || engine.mode === 'replace') return;
    if (ta.selectionStart === rendered.start && ta.selectionEnd === rendered.end) return;
    sync();
    render();
  }

  // -------------------------------------------------------------------------
  // LazyKeys' status line: pending keys and "recording @q"
  // -------------------------------------------------------------------------

  let unregister: (() => void) | null = null;
  if (lk) {
    const segment: StatusSegment = {
      id: 'vim',
      order: 59,
      render: () => {
        if (!enabled || !focused()) return null;
        const rec = engine.recordingInto();
        return [rec ? t('vim.recording', { reg: rec }) : null, engine.pendingKeys() || null].filter(Boolean).join('  ');
      },
    };
    unregister = lk.register({ name: `vim#${Math.random().toString(36).slice(2, 8)}`, statusline: [segment] });
  }

  // -------------------------------------------------------------------------
  // Attach
  // -------------------------------------------------------------------------

  function mark(): void {
    ta.setAttribute(VIM_ATTR, '');
    ta.setAttribute('data-lk-vim-cursor', options.cursor === 'bar' ? 'bar' : 'block');
    ta.setAttribute(VIM_MODE_ATTR, engine.mode);
  }

  function unmark(): void {
    ta.removeAttribute(VIM_ATTR);
    ta.removeAttribute(VIM_MODE_ATTR);
    ta.removeAttribute('data-lk-vim-cursor');
    ta.removeAttribute('data-lk-vim-recording');
  }

  engine.setText(ta.value);
  engine.setSelection(ta.selectionStart, ta.selectionStart);
  if (options.startIn === 'insert') engine.setMode('insert');
  lastMode = engine.mode;
  mark();
  if (focused()) render();

  window.addEventListener('keydown', onKeydown, true);
  ta.addEventListener('beforeinput', onBeforeInput);
  ta.addEventListener('compositionend', onCompositionEnd);
  ta.addEventListener('input', onInput);
  ta.addEventListener('focus', onFocus);
  ta.addEventListener('blur', onBlur);
  ta.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp, true);
  document.addEventListener('selectionchange', onSelectionChange);

  function collapse(): void {
    if (focused() && ta.selectionEnd - ta.selectionStart === 1 && engine.mode === 'normal') ta.setSelectionRange(ta.selectionStart, ta.selectionStart);
  }

  const handle: VimHandle = {
    textarea: ta,
    engine,
    mode: () => engine.mode,
    setMode(mode) {
      sync();
      apply(engine.setMode(mode));
    },
    get enabled() {
      return enabled;
    },
    set enabled(on: boolean) {
      if (on) handle.enable();
      else handle.disable();
    },
    enable() {
      if (enabled || !attached) return;
      enabled = true;
      mark();
      sync();
      rendered = { start: -1, end: -1 };
      if (focused()) {
        render();
        lk?.setMode(engine.mode);
      }
    },
    disable() {
      if (!enabled) return;
      prompt.close();
      sync();
      if (engine.mode !== 'normal') engine.setMode('normal');
      collapse();
      enabled = false;
      unmark();
      if (focused() && lk?.isEnabled()) lk.setMode('insert');
      lk?.redraw();
    },
    detach() {
      if (!attached) return;
      handle.disable();
      attached = false;
      window.removeEventListener('keydown', onKeydown, true);
      ta.removeEventListener('beforeinput', onBeforeInput);
      ta.removeEventListener('compositionend', onCompositionEnd);
      ta.removeEventListener('input', onInput);
      ta.removeEventListener('focus', onFocus);
      ta.removeEventListener('blur', onBlur);
      ta.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp, true);
      document.removeEventListener('selectionchange', onSelectionChange);
      unregister?.();
      measure.close();
    },
  };
  return handle;
}

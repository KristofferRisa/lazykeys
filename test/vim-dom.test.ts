import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLazyKeys, memoryAdapter, type LazyKeys } from '../src/index';
import { attachVim, isVimInput, vimToken, type VimHandle, type VimOptions } from '../src/vim/index';

let ta: HTMLTextAreaElement;
let vim: VimHandle | null = null;
let lk: LazyKeys | null = null;

function attach(value: string, opts: VimOptions = {}, caret = 0): VimHandle {
  ta.value = value;
  ta.focus();
  ta.setSelectionRange(caret, caret);
  vim = attachVim(ta, { clipboard: false, ...opts });
  return vim;
}

function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = ta): KeyboardEvent {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(e);
  return e;
}

/** Keys as typed: a key the editor leaves alone in insert mode is typed by "the browser". */
function type(keys: string[]): void {
  for (const key of keys) {
    const e = press(key);
    if (!e.defaultPrevented && key.length === 1 && vim?.mode() === 'insert') {
      const s = ta.selectionStart;
      ta.setRangeText(key, s, ta.selectionEnd, 'end');
      ta.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: key }));
    }
  }
}

const chars = (s: string) => [...s];

beforeEach(() => {
  document.body.innerHTML = '<main><textarea id="ta"></textarea><input id="other"></main>';
  ta = document.getElementById('ta') as HTMLTextAreaElement;
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vim?.detach();
  vim = null;
  lk?.destroy();
  lk = null;
  document.documentElement.className = '';
  vi.useRealTimers();
});

describe('attachVim', () => {
  it('marks the field and starts in normal mode with a block cursor', () => {
    attach('hello');
    expect(ta.hasAttribute('data-lk-vim')).toBe(true);
    expect(ta.getAttribute('data-lk-vim-mode')).toBe('normal');
    expect([ta.selectionStart, ta.selectionEnd]).toEqual([0, 1]);
  });

  it('startIn: insert', () => {
    attach('hello', { startIn: 'insert' });
    expect(vim?.mode()).toBe('insert');
    expect(ta.getAttribute('data-lk-vim-mode')).toBe('insert');
  });

  it('takes normal-mode keys and leaves the text alone', () => {
    attach('hello world');
    const e = press('w');
    expect(e.defaultPrevented).toBe(true);
    expect(ta.value).toBe('hello world');
    expect(ta.selectionStart).toBe(6);
  });

  it('every change is one input event the host can tell apart', () => {
    attach('hello');
    const seen: InputEvent[] = [];
    ta.addEventListener('input', (e) => seen.push(e as InputEvent));
    press('x');
    expect(ta.value).toBe('ello');
    expect(seen).toHaveLength(1);
    expect(seen[0]?.inputType).toBe('deleteContentForward');
    expect(seen[0]?.bubbles).toBe(true);
    expect(isVimInput(seen[0] as Event)).toBe(true);
  });

  it('switches modes, reports them, and Esc steps back one like Vim', () => {
    const modes: string[] = [];
    attach('abc', { onModeChange: (m) => modes.push(m) }, 2);
    press('i');
    expect(ta.getAttribute('data-lk-vim-mode')).toBe('insert');
    expect([ta.selectionStart, ta.selectionEnd]).toEqual([2, 2]);
    press('Escape');
    expect(vim?.mode()).toBe('normal');
    expect(ta.selectionStart).toBe(1);
    press('v');
    press('V');
    press('Escape');
    expect(modes).toEqual(['insert', 'normal', 'visual', 'visual-line', 'normal']);
  });

  it('lets the browser type in insert mode, and reads it back for .', () => {
    attach('x');
    type(['A', ...chars('yz'), 'Escape', '.']);
    expect(ta.value).toBe('xyzyz');
  });

  it('Ctrl-[ leaves insert mode too', () => {
    attach('abc');
    press('i');
    press('[', { ctrlKey: true });
    expect(vim?.mode()).toBe('normal');
  });

  it('never takes ⌘ chords', () => {
    attach('abc');
    let heard = 0;
    document.addEventListener('keydown', () => heard++);
    for (const key of ['s', 'k', 'c', 'v', 'z']) expect(press(key, { metaKey: true }).defaultPrevented).toBe(false);
    expect(heard).toBe(5);
    expect(ta.value).toBe('abc');
  });

  it('ignores keys while an IME is composing', () => {
    attach('abc');
    expect(press('x', { isComposing: true }).defaultPrevented).toBe(false);
    expect(ta.value).toBe('abc');
  });

  it('passes the host passthrough keys and those shouldHandle vetoes', () => {
    attach('abc', { passthrough: ['<C-s>'], shouldHandle: (e) => e.key !== 'x' });
    expect(press('s', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(press('x').defaultPrevented).toBe(false);
    expect(ta.value).toBe('abc');
    expect(press('l').defaultPrevented).toBe(true);
  });

  it("stops keys it takes from reaching the host's own key handlers", () => {
    attach('- a');
    let enters = 0;
    ta.addEventListener('keydown', (e) => e.key === 'Enter' && enters++);
    press('Enter');
    expect(enters).toBe(0);
    press('i');
    press('Enter');
    expect(enters).toBe(1);
  });

  it('reads Option/AltGr characters as the character', () => {
    expect(vimToken({ key: '{', altKey: true, ctrlKey: false, metaKey: false })).toBe('{');
    expect(vimToken({ key: '$', altKey: true, ctrlKey: true, metaKey: false })).toBe('$');
    expect(vimToken({ key: 'ArrowLeft', altKey: true, ctrlKey: false, metaKey: false })).toBeNull();
    expect(vimToken({ key: 'r', altKey: false, ctrlKey: true, metaKey: false })).toBe('C-r');
    expect(vimToken({ key: 'Dead', altKey: false, ctrlKey: false, metaKey: false })).toBeNull();
    attach('a b c');
    press('$', { altKey: true });
    expect(ta.selectionStart).toBe(4);
  });

  it('a dead key composed into the field in normal mode is taken back and used', () => {
    attach('  abc', {}, 4);
    ta.setRangeText('^', 4, 4, 'end');
    const end = new CompositionEvent('compositionend', { data: '^' });
    // happy-dom leaves CompositionEvent.data out.
    if (end.data !== '^') Object.defineProperty(end, 'data', { value: '^' });
    ta.dispatchEvent(end);
    expect(ta.value).toBe('  abc');
    expect(ta.selectionStart).toBe(2);
  });

  it('text arriving without a key in normal mode is read as keys (phone keyboards)', () => {
    attach('abc');
    const e = new InputEvent('beforeinput', { inputType: 'insertText', data: 'x', cancelable: true, bubbles: true });
    ta.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    expect(ta.value).toBe('bc');
  });

  it('host undo and redo: u and Ctrl-R call them, beforeChange comes first', () => {
    const calls: string[] = [];
    let saved = '';
    attach('one two', {
      beforeChange: () => {
        calls.push('before:' + ta.value);
        saved = ta.value;
      },
      undo: () => {
        calls.push('undo');
        ta.value = saved;
      },
      redo: () => calls.push('redo'),
    });
    press('d');
    press('w');
    expect(ta.value).toBe('two');
    press('u');
    expect(ta.value).toBe('one two');
    press('r', { ctrlKey: true });
    expect(calls).toEqual(['before:one two', 'undo', 'redo']);
  });

  it('without host hooks it keeps its own undo', () => {
    attach('one two');
    press('d');
    press('w');
    press('u');
    expect(ta.value).toBe('one two');
  });

  it(': opens a prompt; what the editor does not know goes to onEx', () => {
    const onEx = vi.fn(() => true);
    attach('a', { onEx });
    press(':');
    const input = document.querySelector('.lk-vim-prompt-input') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(document.activeElement).toBe(input);
    input.value = 'w';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(onEx).toHaveBeenCalledWith('w', [], 'w');
    expect(document.querySelector('.lk-vim-prompt')).toBeNull();
    expect(document.activeElement).toBe(ta);
  });

  it(':s runs in the editor, as one change', () => {
    attach('a a');
    const seen: string[] = [];
    ta.addEventListener('input', (e) => seen.push((e as InputEvent).inputType));
    press(':');
    const input = document.querySelector('.lk-vim-prompt-input') as HTMLInputElement;
    input.value = 's/a/b/g';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(ta.value).toBe('b b');
    expect(seen).toHaveLength(1);
  });

  it('/ searches the field; Esc in the prompt cancels', () => {
    attach('foo bar foo');
    press('/');
    let input = document.querySelector('.lk-vim-prompt-input') as HTMLInputElement;
    input.value = 'bar';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(ta.selectionStart).toBe(4);
    press('/');
    input = document.querySelector('.lk-vim-prompt-input') as HTMLInputElement;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(document.querySelector('.lk-vim-prompt')).toBeNull();
    expect(ta.selectionStart).toBe(4);
  });

  it('messages go to onMessage', () => {
    const onMessage = vi.fn();
    attach('abc', { onMessage });
    press(':');
    const input = document.querySelector('.lk-vim-prompt-input') as HTMLInputElement;
    input.value = 'nope';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(onMessage).toHaveBeenCalledWith('E492: Not an editor command: nope', 'error');
  });

  it('yanks reach the system clipboard', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText, readText: () => Promise.resolve('Z') }, configurable: true });
    attach('abc', { clipboard: true });
    press('y');
    press('i');
    press('w');
    expect(writeText).toHaveBeenCalledWith('abc');
    press('"');
    press('+');
    press('p');
    await new Promise((r) => setTimeout(r, 0));
    expect(ta.value).toBe('aZbc');
  });

  it('a click in normal mode lands as a block cursor; dragging is visual mode', async () => {
    attach('abcdef');
    ta.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    ta.setSelectionRange(3, 3);
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 0));
    expect([ta.selectionStart, ta.selectionEnd]).toEqual([3, 4]);
    ta.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    ta.setSelectionRange(1, 5);
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 0));
    expect(vim?.mode()).toBe('visual');
    press('d');
    expect(ta.value).toBe('af');
  });

  it('disable() makes it a plain textarea; detach() lets go', () => {
    const h = attach('abc');
    h.enabled = false;
    expect(ta.hasAttribute('data-lk-vim')).toBe(false);
    expect(press('x').defaultPrevented).toBe(false);
    h.enable();
    expect(press('x').defaultPrevented).toBe(true);
    expect(ta.value).toBe('bc');
    h.detach();
    expect(ta.hasAttribute('data-lk-vim-mode')).toBe(false);
    expect(press('x').defaultPrevented).toBe(false);
  });

  it('setMode switches from outside', () => {
    const h = attach('abc');
    h.setMode('insert');
    expect(ta.getAttribute('data-lk-vim-mode')).toBe('insert');
    h.setMode('normal');
    expect(h.mode()).toBe('normal');
  });

  it('escapeMap jk leaves insert mode', () => {
    attach('', { escapeMap: 'jk' });
    type(['i', ...chars('hijk')]);
    expect(vim?.mode()).toBe('normal');
    expect(ta.value).toBe('hi');
  });
});

describe('attachVim with LazyKeys', () => {
  function withLk(value: string, opts: VimOptions = {}): LazyKeys {
    lk = createLazyKeys({ storage: memoryAdapter() });
    attach(value, { lk, ...opts });
    ta.dispatchEvent(new FocusEvent('focus'));
    return lk;
  }

  it('the page layer does not call the field insert mode; the status line follows the editor', () => {
    const k = withLk('abc');
    expect(k.mode()).toBe('normal');
    press('i');
    expect(k.mode()).toBe('insert');
    press('Escape');
    expect(k.mode()).toBe('normal');
    press('v');
    expect(k.mode()).toBe('visual');
    press('V');
    expect(k.mode()).toBe('visual-line');
    press('Escape');
    press('R');
    expect(k.mode()).toBe('replace');
  });

  it('names the new modes through messages', () => {
    const k = withLk('abc');
    expect(k.t('mode.visual')).toBe('VISUAL');
    expect(k.t('mode.visual-line')).toBe('V-LINE');
    expect(k.t('mode.replace')).toBe('REPLACE');
  });

  it('page bindings do not run on keys the editor takes', () => {
    const k = withLk('a\nb\nc');
    const ran = vi.fn();
    k.map('j', ran);
    press('j');
    expect(ran).not.toHaveBeenCalled();
    expect(ta.selectionStart).toBe(2);
  });

  it('Esc in normal mode does not blur the field', () => {
    withLk('abc');
    press('Escape');
    expect(document.activeElement).toBe(ta);
  });

  it('Space in NORMAL is the leader: LazyKeys takes the sequence', () => {
    const k = withLk('abc');
    const ran = vi.fn();
    k.map('<leader> z z', ran);
    const e = press(' ');
    expect(e.defaultPrevented).toBe(true);
    expect(k.dispatcher.busy).toBe(true);
    press('z');
    press('z');
    expect(ran).toHaveBeenCalledTimes(1);
    expect(ta.value).toBe('abc');
    expect(ta.selectionStart).toBe(0);
  });

  it('Space is an ordinary key in insert mode and as an argument', () => {
    const k = withLk('a b');
    press('f');
    press(' ');
    expect(ta.selectionStart).toBe(1);
    expect(k.dispatcher.busy).toBe(false);
    press('i');
    expect(press(' ').defaultPrevented).toBe(false);
  });

  it('with a comma leader, Space is l', () => {
    const k = withLk('abc');
    k.settings.set('leader', ',');
    press(' ');
    expect(ta.selectionStart).toBe(1);
  });

  it(": uses LazyKeys' command line; commands the host does not take run there", () => {
    const k = withLk('abc');
    const save = vi.fn();
    k.command({ name: 'save', run: save });
    press(':');
    const input = document.querySelector('.lk-cmdline-input') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(k.mode()).toBe('cmdline');
    input.value = 'save';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(save).toHaveBeenCalled();
    expect(document.activeElement).toBe(ta);
  });

  it('onEx comes before LazyKeys, and :s stays in the editor', () => {
    const k = withLk('a a');
    const write = vi.fn();
    k.command({ name: 'write', alias: ['w'], run: write });
    const onEx = vi.fn((cmd: string) => cmd === 'w');
    vim?.detach();
    attach('a a', { lk: k, onEx });
    press(':');
    let input = document.querySelector('.lk-cmdline-input') as HTMLInputElement;
    input.value = 'w';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(onEx).toHaveBeenCalledWith('w', [], 'w');
    expect(write).not.toHaveBeenCalled();
    press(':');
    input = document.querySelector('.lk-cmdline-input') as HTMLInputElement;
    input.value = '%s/a/b/g';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(ta.value).toBe('b b');
  });

  it("LazyKeys' passthrough keys are the host's in the field too", () => {
    withLk('abc');
    expect(press('f', { ctrlKey: true }).defaultPrevented).toBe(false);
  });

  it('messages go to the status line', () => {
    const k = withLk('abc');
    const echo = vi.spyOn(k, 'echo');
    press('/');
    const input = document.querySelector('.lk-cmdline-input') as HTMLInputElement;
    input.value = 'zzz';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(echo).toHaveBeenCalledWith('E486: Pattern not found: zzz', 'error');
  });

  it('a disabled editor hands the field back to the page layer', () => {
    const k = withLk('abc');
    vim?.disable();
    expect(k.mode()).toBe('insert');
    expect(press('x').defaultPrevented).toBe(false);
  });
});

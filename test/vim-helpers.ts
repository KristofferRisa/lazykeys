import { VimEngine, type EngineEnv, type EngineOptions, type Effects } from '../src/vim/engine';

/** `<Esc>`, `<CR>`, `<C-r>`, `<BS>`, `<Space>` and plain characters, as engine tokens. */
export function tokens(keys: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < keys.length; i++) {
    if (keys[i] === '<') {
      const close = keys.indexOf('>', i);
      if (close > i + 1) {
        const name = keys.slice(i + 1, close);
        const map: Record<string, string> = { Esc: 'Escape', CR: 'Enter', BS: 'Backspace', Space: ' ', Tab: 'Tab', Del: 'Delete', lt: '<' };
        if (map[name]) out.push(map[name] as string);
        else if (/^C-.$/.test(name) || name === 'C-[') out.push(name);
        else out.push(name);
        i = close;
        continue;
      }
    }
    out.push(keys[i] as string);
  }
  return out;
}

export interface Harness {
  vim: VimEngine;
  effects: Effects[];
  /** Feed keys; printable keys the engine leaves alone in insert mode are typed, as a browser would. */
  keys(keys: string): Harness;
  /** The text with `|` at the cursor (or `[...]` around a visual selection). */
  show(): string;
  text(): string;
}

/** A buffer from `text` with `|` marking the cursor. */
export function vimOn(marked: string, opts: EngineOptions = {}, env: EngineEnv = {}): Harness {
  const at = marked.indexOf('|');
  const text = at === -1 ? marked : marked.slice(0, at) + marked.slice(at + 1);
  const vim = new VimEngine({ clipboard: false, displayLines: false, ...opts }, env);
  vim.setText(text);
  vim.setSelection(Math.max(0, at), Math.max(0, at));
  const effects: Effects[] = [];
  const h: Harness = {
    vim,
    effects,
    keys(keys) {
      for (const key of tokens(keys)) {
        const fx = vim.feed(key);
        effects.push(fx);
        if (!fx.handled && (vim.mode === 'insert') && (key.length === 1 || key === 'Enter' || key === 'Backspace')) {
          // The browser types.
          const t = vim.text;
          const c = vim.cursor;
          if (key === 'Backspace') {
            if (c > 0) {
              vim.setText(t.slice(0, c - 1) + t.slice(c));
              vim.setSelection(c - 1, c - 1);
            }
          } else {
            const ch = key === 'Enter' ? '\n' : key;
            vim.setText(t.slice(0, c) + ch + t.slice(c));
            vim.setSelection(c + 1, c + 1);
          }
        }
      }
      return h;
    },
    show() {
      const t = vim.text;
      if (vim.mode === 'visual' || vim.mode === 'visual-line') {
        const s = vim.selection();
        return t.slice(0, s.start) + '[' + t.slice(s.start, s.end) + ']' + t.slice(s.end);
      }
      return t.slice(0, vim.cursor) + '|' + t.slice(vim.cursor);
    },
    text: () => vim.text,
  };
  return h;
}

/** Shorthand: the marked result of keys on a marked text. */
export function run(marked: string, keys: string, opts: EngineOptions = {}): string {
  return vimOn(marked, opts).keys(keys).show();
}

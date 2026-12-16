/**
 * Registers (`:h registers`): the unnamed `"`, the yank register `0`, the
 * delete ring `1`–`9`, the small delete `-`, named `a`–`z` (`A`–`Z`
 * appends), the black hole `_`, and the clipboard `+`/`*`, which the adapter
 * backs with the system clipboard.
 */

export interface Register {
  text: string;
  linewise: boolean;
}

export type RegisterKind = 'yank' | 'delete';

const VALID = /^[a-zA-Z0-9"\-_+*.:/]$/;

export class Registers {
  private store = new Map<string, Register>();
  /** The register `"` points at. */
  private unnamed = '0';

  static valid(name: string): boolean {
    return VALID.test(name);
  }

  get(name = '"'): Register | null {
    const key = name === '"' ? this.unnamed : name.toLowerCase();
    return this.store.get(key) ?? null;
  }

  /** Read-only registers the engine fills: `.` (last insert), `:` (last ex), `/` (last search). */
  setSpecial(name: '.' | ':' | '/', text: string): void {
    this.store.set(name, { text, linewise: false });
  }

  /**
   * Store what a yank or delete took. With no register named, a yank goes to
   * `0`, a delete of a line or more shifts the `1`–`9` ring, and a smaller
   * delete goes to `-`; the unnamed register follows each.
   */
  put(name: string | null, value: Register, kind: RegisterKind): void {
    if (name === '_') return;
    if (name && name !== '"') {
      if (/^[A-Z]$/.test(name)) {
        const key = name.toLowerCase();
        const prev = this.store.get(key);
        let merged = value;
        if (prev) {
          // Either side linewise makes the whole linewise (each part ends its line).
          const linewise = prev.linewise || value.linewise;
          const line = (r: Register) => (linewise && !r.text.endsWith('\n') ? r.text + '\n' : r.text);
          merged = { text: line(prev) + line(value), linewise };
        }
        this.store.set(key, merged);
        this.unnamed = key;
        return;
      }
      this.store.set(name, value);
      this.unnamed = name;
      if (kind === 'delete' && name !== '+' && name !== '*') this.shift(value);
      return;
    }
    if (kind === 'yank') {
      this.store.set('0', value);
      this.unnamed = '0';
      return;
    }
    if (value.linewise || value.text.includes('\n')) {
      this.shift(value);
      this.unnamed = '1';
    } else {
      this.store.set('-', value);
      this.unnamed = '-';
    }
  }

  private shift(value: Register): void {
    for (let i = 9; i > 1; i--) {
      const prev = this.store.get(String(i - 1));
      if (prev) this.store.set(String(i), prev);
    }
    this.store.set('1', value);
  }
}

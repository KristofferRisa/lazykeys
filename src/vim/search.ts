/**
 * Vim patterns, as far as a notes editor needs them, translated to
 * JavaScript regular expressions.
 *
 * 'magic' is the default, as in Vim: `\(` `\)` `\|` `\+` `\=` `\?` `\{n,m}`
 * are the special ones and `(` `)` `|` `+` `?` `{` match themselves. `\<` and
 * `\>` are word edges. `\v` switches to "very magic" (the rest is read as a
 * JavaScript pattern), `\V` to "very nomagic" (the rest is literal), and `\c`
 * / `\C` force the case. Otherwise ignorecase + smartcase, LazyVim's default.
 */

export interface PatternOptions {
  ignorecase?: boolean;
  smartcase?: boolean;
}

const ESCAPE = /[.*+?^${}()|[\]\\]/g;
// Word edges that know letters beyond ASCII (æ, ø, å): `\b` does not.
const WORD_START = '(?<![\\p{L}\\p{N}_])';
const WORD_END = '(?![\\p{L}\\p{N}_])';
export const escapeRegExp = (s: string): string => s.replace(ESCAPE, '\\$&');

/** The JavaScript source for a Vim pattern, plus whether `\c`/`\C` decided the case. */
export function translatePattern(pattern: string): { source: string; caseFlag: 'i' | '' | null } {
  let caseFlag: 'i' | '' | null = null;
  let out = '';
  let mode: 'magic' | 'very' | 'nomagic' = 'magic';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i] as string;
    if (c === '\\' && i + 1 < pattern.length) {
      const n = pattern[++i] as string;
      if (n === 'c') {
        caseFlag = 'i';
        continue;
      }
      if (n === 'C') {
        caseFlag = '';
        continue;
      }
      if (n === 'v') {
        mode = 'very';
        continue;
      }
      if (n === 'V') {
        mode = 'nomagic';
        continue;
      }
      if (n === 'm' || n === 'M') {
        mode = 'magic';
        continue;
      }
      if (mode === 'very') {
        out += n === '<' ? WORD_START : n === '>' ? WORD_END : '\\' + n;
        continue;
      }
      if (n === '<') out += WORD_START;
      else if (n === '>') out += WORD_END;
      else if (n === '(' || n === ')' || n === '|' || n === '+') out += n;
      else if (n === '=' || n === '?') out += '?';
      else if (n === '{') {
        const close = pattern.indexOf('}', i);
        const body = close === -1 ? '' : pattern.slice(i + 1, close).replace(/\\$/, '');
        if (close === -1) out += '\\{';
        else {
          out += body === '-' ? '*?' : body.startsWith('-') ? `{${body.slice(1)}}?` : `{${body}}`;
          i = close;
        }
      } else if (n === 'a') out += '[A-Za-z]';
      else if (n === 'n') out += '\\n';
      else if (n === 't') out += '\\t';
      else if (n === '_' && pattern[i + 1] === 's') {
        out += '\\s';
        i++;
      } else if (/[sSdDwWbB]/.test(n)) out += '\\' + n;
      else if (mode === 'nomagic' && /[.*[\]^$~]/.test(n)) out += n === '~' ? '~' : n;
      else out += escapeRegExp(n);
      continue;
    }
    if (mode === 'very') {
      out += c === '<' ? WORD_START : c === '>' ? WORD_END : c === '=' ? '?' : c;
      continue;
    }
    if (mode === 'nomagic') {
      out += escapeRegExp(c);
      continue;
    }
    if ('()|+?{}'.includes(c)) out += '\\' + c;
    else if (c === '[') {
      // A bracket class is copied through to its close, or is a literal [.
      const close = findClassEnd(pattern, i);
      if (close === -1) out += '\\[';
      else {
        out += pattern.slice(i, close + 1);
        i = close;
      }
    } else out += c;
  }
  return { source: out, caseFlag };
}

function findClassEnd(p: string, open: number): number {
  let i = open + 1;
  if (p[i] === '^') i++;
  if (p[i] === ']') i++;
  for (; i < p.length; i++) {
    if (p[i] === '\\') i++;
    else if (p[i] === ']') return i;
  }
  return -1;
}

/** A Vim pattern as a global, multiline RegExp, or null when it does not compile. */
export function toRegExp(pattern: string, opts: PatternOptions = {}): RegExp | null {
  const { source, caseFlag } = translatePattern(pattern);
  let insensitive: boolean;
  if (caseFlag !== null) insensitive = caseFlag === 'i';
  else {
    const ic = opts.ignorecase ?? true;
    const sc = opts.smartcase ?? true;
    insensitive = ic && !(sc && /[A-Z]/.test(pattern.replace(/\\./g, '')));
  }
  const flags = 'gm' + (insensitive ? 'i' : '');
  try {
    return new RegExp(source, flags + 'u');
  } catch {
    // Not valid in unicode mode (a stray escape): plain mode, with ASCII word edges.
    try {
      return new RegExp(source.split(WORD_START).join('\\b').split(WORD_END).join('\\b'), flags);
    } catch {
      return null;
    }
  }
}

export interface Match {
  index: number;
  length: number;
  wrapped: boolean;
}

/**
 * The next match after `from` (or before it, backward), wrapping around the
 * end of the text. Empty matches count.
 */
export function findMatch(text: string, re: RegExp, from: number, backward: boolean): Match | null {
  const all: Array<{ index: number; length: number }> = [];
  re.lastIndex = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    all.push({ index: m.index, length: m[0].length });
    if (m[0].length === 0) re.lastIndex++;
    if (all.length > 100000) break;
  }
  if (!all.length) return null;
  if (!backward) {
    const next = all.find((m) => m.index > from);
    return next ? { ...next, wrapped: false } : { ...(all[0] as Match), wrapped: true };
  }
  for (let k = all.length - 1; k >= 0; k--) {
    const m = all[k] as { index: number; length: number };
    if (m.index < from) return { ...m, wrapped: false };
  }
  return { ...(all[all.length - 1] as Match), wrapped: true };
}

/** The keyword under or after the cursor on its line (`*`, `#`), as [start, end). */
export function wordAt(text: string, pos: number): [number, number] | null {
  const isWord = (c: string | undefined) => !!c && /[\p{L}\p{N}_]/u.test(c);
  const end = text.indexOf('\n', pos) === -1 ? text.length : text.indexOf('\n', pos);
  let i = pos;
  while (i < end && !isWord(text[i])) i++;
  if (i >= end) {
    // No keyword: Vim takes the non-blank run instead.
    i = pos;
    while (i < end && /\s/.test(text[i] as string)) i++;
    if (i >= end) return null;
    let j = i;
    while (j < end && !/\s/.test(text[j] as string)) j++;
    return [i, j];
  }
  let s = i;
  while (s > 0 && isWord(text[s - 1])) s--;
  let e = i;
  while (e < end && isWord(text[e])) e++;
  return [s, e];
}

/**
 * The ex commands the editor answers itself: `:{range}`, `:[range]s/a/b/[flags]`
 * (and `:&`, `:&&`), `:noh`. Anything else is the host's — `forward`.
 *
 * Ranges: `%`, `.`, `$`, a line number, `'x` (a mark, `'<,'>` included),
 * each with `+n`/`-n` offsets, one address or two separated by `,`.
 */

import { firstNonBlank, lineCount, lineEnd, lineIndex, lineStartOf } from './text';
import { toRegExp, type PatternOptions } from './search';

export interface Substitution {
  pattern: string;
  replacement: string;
  flags: string;
}

export interface ExState {
  text: string;
  cursor: number;
  /** A mark's position, or null. */
  mark(name: string): number | null;
  lastSearch: string | null;
  lastSub: Substitution | null;
  pattern?: PatternOptions;
}

export type ExResult =
  | { kind: 'none' }
  | { kind: 'goto'; line: number }
  | { kind: 'noh' }
  | { kind: 'substitute'; text: string; cursor: number; count: number; lines: number; sub: Substitution }
  | { kind: 'error'; message: 'notFound' | 'invalidRange' | 'noPrevious' | 'badPattern'; detail?: string }
  | { kind: 'forward'; name: string; argv: string[]; line: string; range: [number, number] | null };

interface Parsed {
  range: [number, number] | null;
  rest: string;
}

/** Parse the range at the start of an ex line, as 0-based line numbers. */
export function parseRange(line: string, st: ExState): Parsed | { error: true } {
  const cur = lineIndex(st.text, st.cursor);
  const last = lineCount(st.text) - 1;
  let i = 0;
  const s = line;

  const address = (): number | null | 'error' => {
    let base: number | null = null;
    const c = s[i];
    if (c === '.') {
      base = cur;
      i++;
    } else if (c === '$') {
      base = last;
      i++;
    } else if (c === "'" && s[i + 1]) {
      const pos = st.mark(s[i + 1] as string);
      if (pos === null) return 'error';
      base = lineIndex(st.text, pos);
      i += 2;
    } else if (c && /\d/.test(c)) {
      let n = '';
      while (s[i] && /\d/.test(s[i] as string)) n += s[i++];
      base = parseInt(n, 10) - 1;
    }
    while (s[i] === '+' || s[i] === '-') {
      const sign = s[i] === '+' ? 1 : -1;
      i++;
      let n = '';
      while (s[i] && /\d/.test(s[i] as string)) n += s[i++];
      base = (base ?? cur) + sign * (n ? parseInt(n, 10) : 1);
    }
    return base;
  };

  while (s[i] === ' ' || s[i] === ':') i++;
  if (s[i] === '%') {
    i++;
    return { range: [0, last], rest: s.slice(i).trimStart() };
  }
  const a = address();
  if (a === 'error') return { error: true };
  if (a === null) return { range: null, rest: s.slice(i).trimStart() };
  let b: number | null | 'error' = a;
  if (s[i] === ',' || s[i] === ';') {
    i++;
    b = address();
    if (b === 'error') return { error: true };
    if (b === null) b = cur;
  }
  let from = Math.min(a, b);
  let to = Math.max(a, b);
  if (from < 0 || to > last) {
    // `:999` goes to the last line; a range past the end is an error in Vim, clamped here.
    from = Math.max(0, from);
    to = Math.min(last, to);
  }
  return { range: [from, to], rest: s.slice(i).trimStart() };
}

/** Split `/pat/rep/flags` with any non-word delimiter, keeping escapes. */
export function splitSubstitute(arg: string): { pattern: string; replacement: string | null; flags: string } | null {
  const d = arg[0];
  if (!d || /[\w\s"|\\]/.test(d)) return null;
  const parts: string[] = [];
  let cur = '';
  let i = 1;
  for (; i < arg.length && parts.length < 2; i++) {
    const c = arg[i] as string;
    if (c === '\\' && i + 1 < arg.length) {
      const n = arg[i + 1] as string;
      cur += n === d ? n : c + n;
      i++;
    } else if (c === d) {
      parts.push(cur);
      cur = '';
    } else cur += c;
  }
  if (parts.length === 0) return { pattern: cur, replacement: null, flags: '' };
  if (parts.length === 1) return { pattern: parts[0] as string, replacement: cur, flags: '' };
  return { pattern: parts[0] as string, replacement: parts[1] as string, flags: arg.slice(i).trim() };
}

/** Vim's replacement string, applied to one match. */
export function expandReplacement(rep: string, match: string, groups: Array<string | undefined>): string {
  let out = '';
  let mode: 'u' | 'l' | 'U' | 'L' | null = null;
  let once: 'u' | 'l' | null = null;
  const emit = (s: string) => {
    for (const ch of s) {
      let c = ch;
      if (mode === 'U') c = c.toUpperCase();
      else if (mode === 'L') c = c.toLowerCase();
      if (once === 'u') c = c.toUpperCase();
      else if (once === 'l') c = c.toLowerCase();
      once = null;
      out += c;
    }
  };
  for (let i = 0; i < rep.length; i++) {
    const c = rep[i] as string;
    if (c === '&') {
      emit(match);
      continue;
    }
    if (c !== '\\' || i + 1 >= rep.length) {
      emit(c);
      continue;
    }
    const n = rep[++i] as string;
    if (n === 'r' || n === 'n') out += '\n';
    else if (n === 't') out += '\t';
    else if (n === '0') emit(match);
    else if (/[1-9]/.test(n)) emit(groups[parseInt(n, 10) - 1] ?? '');
    else if (n === 'u' || n === 'l') once = n;
    else if (n === 'U' || n === 'L') mode = n;
    else if (n === 'e' || n === 'E') mode = null;
    else emit(n);
  }
  return out;
}

export function substitute(st: ExState, range: [number, number], sub: Substitution): ExResult {
  const re = toRegExp(sub.pattern, {
    ...st.pattern,
    ...(sub.flags.includes('i') ? { ignorecase: true, smartcase: false } : {}),
    ...(sub.flags.includes('I') ? { ignorecase: false } : {}),
  });
  if (!re) return { kind: 'error', message: 'badPattern', detail: sub.pattern };
  const global = sub.flags.includes('g');
  const t = st.text;
  const startOff = lineStartOf(t, range[0]);
  const endOff = lineEnd(t, lineStartOf(t, range[1]));
  const lines = t.slice(startOff, endOff).split('\n');
  let count = 0;
  let changedLines = 0;
  let lastLine = -1;
  const out = lines.map((ln, k) => {
    let n = 0;
    re.lastIndex = 0;
    const replaced = ln.replace(global ? re : new RegExp(re.source, re.flags.replace('g', '')), (m: string, ...rest: unknown[]) => {
      n++;
      const groups = rest.slice(0, -2).filter((g) => typeof g === 'string' || g === undefined) as Array<string | undefined>;
      return expandReplacement(sub.replacement, m, groups);
    });
    if (n) {
      count += n;
      changedLines++;
      lastLine = k;
    }
    return replaced;
  });
  if (!count) return { kind: 'error', message: 'notFound', detail: sub.pattern };
  const joined = out.join('\n');
  const text = t.slice(0, startOff) + joined + t.slice(endOff);
  // The cursor lands on the last line that changed (its new position, if a \r split it).
  const before = out.slice(0, lastLine + 1).join('\n');
  const lastStart = startOff + before.length - (out[lastLine] as string).length;
  return { kind: 'substitute', text, cursor: firstNonBlank(text, lastStart), count, lines: changedLines, sub };
}

/** Run an ex line. */
export function runEx(input: string, st: ExState): ExResult {
  const parsed = parseRange(input, st);
  if ('error' in parsed) return { kind: 'error', message: 'invalidRange' };
  const { range, rest } = parsed;
  if (!rest) return range ? { kind: 'goto', line: range[1] } : { kind: 'none' };
  const cur = lineIndex(st.text, st.cursor);
  const here: [number, number] = range ?? [cur, cur];

  const name = /^[a-zA-Z]+|^[&~]+/.exec(rest)?.[0] ?? '';
  const after = rest.slice(name.length);
  if (/^noh(l(s(e(a(r(c(h)?)?)?)?)?)?)?$/.test(name) && !range) return { kind: 'noh' };

  const isSub = /^s(u(b(s(t(i(t(u(t(e)?)?)?)?)?)?)?)?)?$/.test(name);
  if (isSub || name === '&' || name === '&&') {
    const split = isSub ? splitSubstitute(after) : null;
    if (!split) {
      // `:s`, `:&`, `:&&`: the last substitution again (`&&` keeps its flags).
      if (!st.lastSub) return { kind: 'error', message: 'noPrevious' };
      const flags = (name === '&&' ? st.lastSub.flags : '') + after.trim().replace(/&/g, st.lastSub.flags);
      return substitute(st, here, { ...st.lastSub, flags });
    }
    const pattern = split.pattern || st.lastSearch;
    if (!pattern) return { kind: 'error', message: 'noPrevious' };
    let flags = split.flags;
    if (flags.startsWith('&') && st.lastSub) flags = st.lastSub.flags + flags.slice(1);
    return substitute(st, here, { pattern, replacement: split.replacement ?? '', flags });
  }

  const words = rest.trim().split(/\s+/);
  return { kind: 'forward', name: words[0] as string, argv: words.slice(1), line: rest.trim(), range };
}

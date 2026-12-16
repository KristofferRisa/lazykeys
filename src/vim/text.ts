/**
 * Line and character helpers over a plain string. Positions are UTF-16
 * offsets, the same ones `selectionStart` reports.
 */

export function lineStart(t: string, p: number): number {
  if (p <= 0) return 0;
  return t.lastIndexOf('\n', p - 1) + 1;
}

export function lineEnd(t: string, p: number): number {
  const i = t.indexOf('\n', p);
  return i === -1 ? t.length : i;
}

/** The 0-based line `p` is on. */
export function lineIndex(t: string, p: number): number {
  let n = 0;
  const end = Math.min(p, t.length);
  for (let i = t.indexOf('\n'); i !== -1 && i < end; i = t.indexOf('\n', i + 1)) n++;
  return n;
}

export function lineCount(t: string): number {
  let n = 1;
  for (let i = t.indexOf('\n'); i !== -1; i = t.indexOf('\n', i + 1)) n++;
  return n;
}

/** Where line `n` (0-based, clamped) starts. */
export function lineStartOf(t: string, n: number): number {
  if (n <= 0) return 0;
  let p = 0;
  for (let k = 0; k < n; k++) {
    const i = t.indexOf('\n', p);
    if (i === -1) return p;
    p = i + 1;
  }
  return p;
}

export function col(t: string, p: number): number {
  return p - lineStart(t, p);
}

/** The last position normal mode may sit on in this line. */
export function lastCol(t: string, p: number): number {
  const s = lineStart(t, p);
  return Math.max(s, lineEnd(t, p) - 1);
}

/** Clamp a position to where normal mode may sit: never on a line's newline. */
export function clampNormal(t: string, p: number): number {
  const q = Math.max(0, Math.min(p, t.length));
  return Math.min(q, lastCol(t, q));
}

export const isBlank = (c: string | undefined): boolean => c === ' ' || c === '\t';

/** The first non-blank of the line (`^`), or its last character when it is all blank. */
export function firstNonBlank(t: string, p: number): number {
  const s = lineStart(t, p);
  const e = lineEnd(t, p);
  let i = s;
  while (i < e && isBlank(t[i])) i++;
  return i >= e ? Math.max(s, e - 1) : i;
}

/** The line's leading blanks. */
export function indentOf(t: string, p: number): string {
  const s = lineStart(t, p);
  let i = s;
  while (isBlank(t[i])) i++;
  return t.slice(s, i);
}

/** A line with nothing on it (`{`, `}`). */
export function isEmptyLine(t: string, p: number): boolean {
  return lineStart(t, p) === lineEnd(t, p);
}

/** A line with nothing but blanks (`ip`, `ap`). */
export function isBlankLine(t: string, p: number): boolean {
  const s = lineStart(t, p);
  const e = lineEnd(t, p);
  for (let i = s; i < e; i++) if (!isBlank(t[i])) return false;
  return true;
}

const WORD = /[\p{L}\p{N}_]/u;

/** 0 blank (and newline), 1 punctuation, 2 word character. WORDs know only 0 and 1. */
export function charClass(c: string | undefined, big = false): number {
  if (c === undefined) return -1;
  if (c === ' ' || c === '\t' || c === '\n' || c === '\r' || /\s/.test(c)) return 0;
  if (big) return 1;
  return WORD.test(c) ? 2 : 1;
}

/** Position on line `n` at column `c`, clamped to the line (normal: never past the last char). */
export function posAt(t: string, n: number, c: number, normal = true): number {
  const s = lineStartOf(t, n);
  const e = lineEnd(t, s);
  const max = normal ? Math.max(s, e - 1) : e;
  return Math.min(s + Math.max(0, c), max);
}

/** Every line's start, for a range of positions. */
export function linesBetween(t: string, a: number, b: number): { start: number; end: number } {
  const start = lineStart(t, Math.min(a, b));
  const end = lineEnd(t, Math.max(a, b));
  return { start, end };
}

export function swapCase(s: string): string {
  let out = '';
  for (const ch of s) {
    const up = ch.toUpperCase();
    out += ch === up ? ch.toLowerCase() : up;
  }
  return out;
}

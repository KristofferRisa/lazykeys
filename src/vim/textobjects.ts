/**
 * Text objects (`:h text-objects`): `iw` `aw` `iW` `aW`, quotes, brackets,
 * paragraphs, and two for Markdown — `il`/`al` (the line) and `i*`/`a*`,
 * `i_`/`a_`, `i~`/`a~` (emphasis, `**` and `~~` runs included).
 *
 * Each returns a half-open range `[start, end)` and whether it is linewise.
 */

import { charClass, isBlank, isBlankLine, lineCount, lineEnd, lineIndex, lineStart, lineStartOf } from './text';

export interface TextRange {
  start: number;
  end: number;
  linewise?: boolean;
}

export type TextObject = (text: string, pos: number, count: number, around: boolean) => TextRange | null;

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

function word(big: boolean): TextObject {
  return (t, pos, count, around) => {
    const s0 = lineStart(t, pos);
    const e0 = lineEnd(t, pos);
    if (s0 === e0) return around ? null : { start: pos, end: pos };
    const run = (p: number): [number, number] => {
      const k = charClass(t[p], big);
      let a = p;
      let b = p + 1;
      const s = lineStart(t, p);
      const e = lineEnd(t, p);
      while (a > s && charClass(t[a - 1], big) === k) a--;
      while (b < e && charClass(t[b], big) === k) b++;
      return [a, b];
    };
    let [start, end] = run(pos);
    const blank = (p: number) => p < e0 && charClass(t[p], big) === 0;
    if (!around) {
      // Each count is one more run, words and blanks alike.
      for (let k = 1; k < count && end < e0; k++) end = run(end)[1];
      return { start, end };
    }
    if (charClass(t[pos], big) === 0) {
      // On blanks: the blanks and the word after them, count times.
      for (let k = 0; k < count && end < e0; k++) {
        if (k > 0) end = run(end)[1];
        if (end < e0) end = run(end)[1];
      }
      return { start, end };
    }
    let trailing = false;
    for (let k = 0; k < count; k++) {
      if (k > 0 && end < e0) end = run(end)[1];
      trailing = blank(end);
      if (trailing) end = run(end)[1];
    }
    // No blanks after: take the ones before, keeping the indent.
    if (!trailing && start > s0 && charClass(t[start - 1], big) === 0) {
      const [a] = run(start - 1);
      if (a > s0) start = a;
    }
    return { start, end };
  };
}

// ---------------------------------------------------------------------------
// Quotes: within the line, skipping backslash-escaped ones (`:h a"`)
// ---------------------------------------------------------------------------

function quote(q: string): TextObject {
  return (t, pos, _count, around) => {
    const s = lineStart(t, pos);
    const e = lineEnd(t, pos);
    const marks: number[] = [];
    for (let i = s; i < e; i++) if (t[i] === q && t[i - 1] !== '\\') marks.push(i);
    let open = -1;
    let close = -1;
    for (let k = 0; k + 1 < marks.length; k += 2) {
      const a = marks[k] as number;
      const b = marks[k + 1] as number;
      if (pos >= a && pos <= b) {
        open = a;
        close = b;
        break;
      }
      if (a > pos && open === -1) {
        // Not inside one: the first quoted string after the cursor.
        open = a;
        close = b;
        break;
      }
    }
    if (open === -1) return null;
    if (!around) return { start: open + 1, end: close };
    let start = open;
    let end = close + 1;
    if (isBlank(t[end])) while (isBlank(t[end])) end++;
    else while (start > s && isBlank(t[start - 1])) start--;
    return { start, end };
  };
}

// ---------------------------------------------------------------------------
// Brackets, across lines, nested (`:h a(`)
// ---------------------------------------------------------------------------

function bracket(open: string, close: string): TextObject {
  return (t, pos, count, around) => {
    // The count-th unmatched opener at or before the cursor. On an opener,
    // that one is the first; on a closer, scanning back finds its partner.
    let a = -1;
    let need = count;
    let depth = 0;
    let i = pos - 1;
    if (t[pos] === open) {
      a = pos;
      need--;
    }
    for (; need > 0 && i >= 0; i--) {
      if (t[i] === close) depth++;
      else if (t[i] === open) {
        if (depth === 0) {
          a = i;
          need--;
        } else depth--;
      }
    }
    if (need > 0) return null;
    if (a === -1) return null;
    depth = 0;
    let b = -1;
    for (let i = a; i < t.length; i++) {
      if (t[i] === open) depth++;
      else if (t[i] === close && --depth === 0) {
        b = i;
        break;
      }
    }
    if (b === -1) return null;
    if (around) return { start: a, end: b + 1 };
    let start = a + 1;
    let end = b;
    // `i{` over a block of whole lines is linewise: the brackets' lines stay.
    if (t[start] === '\n') {
      start++;
      const ls = lineStart(t, end);
      let onlyBlank = true;
      for (let i = ls; i < end; i++) if (!isBlank(t[i])) onlyBlank = false;
      if (onlyBlank && ls > start) return { start, end: ls, linewise: true };
    }
    return { start, end };
  };
}

// ---------------------------------------------------------------------------
// Paragraphs: runs of blank or non-blank lines (`:h ap`)
// ---------------------------------------------------------------------------

const paragraph: TextObject = (t, pos, count, around) => {
  const last = lineCount(t) - 1;
  const blank = (n: number) => isBlankLine(t, lineStartOf(t, n));
  let first = lineIndex(t, pos);
  const kind = blank(first);
  while (first > 0 && blank(first - 1) === kind) first--;
  let end = lineIndex(t, pos);
  const runEnd = (n: number) => {
    const k = blank(n);
    while (n < last && blank(n + 1) === k) n++;
    return n;
  };
  end = runEnd(end);
  for (let k = 1; k < count && end < last; k++) end = runEnd(end + 1);
  if (around) {
    if (end < last) end = runEnd(end + 1);
    else if (!kind) {
      // No blank lines after: take the ones before.
      while (first > 0 && blank(first - 1)) first--;
    }
  }
  const start = lineStartOf(t, first);
  const stop = lineEnd(t, lineStartOf(t, end));
  return { start, end: Math.min(t.length, stop + 1), linewise: true };
};

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

const line: TextObject = (t, pos, _count, around) => {
  const s = lineStart(t, pos);
  const e = lineEnd(t, pos);
  if (around) return { start: s, end: e };
  let a = s;
  let b = e;
  while (a < b && isBlank(t[a])) a++;
  // A list marker, a task box or a quote marker is not the line's text.
  const marker = /^(?:[-*+] \[[ xX]\] |[-*+] |\d+[.)] |> ?|#{1,6} )/.exec(t.slice(a, b));
  if (marker) a += marker[0].length;
  while (b > a && isBlank(t[b - 1])) b--;
  return { start: a, end: b };
};

/** `**bold**`, `_em_`, `~~struck~~`: runs of the delimiter pair up along the line. */
function emphasis(ch: string): TextObject {
  return (t, pos, _count, around) => {
    const s = lineStart(t, pos);
    const e = lineEnd(t, pos);
    const runs: Array<[number, number]> = [];
    for (let i = s; i < e; i++) {
      if (t[i] !== ch) continue;
      let j = i;
      while (j < e && t[j] === ch) j++;
      runs.push([i, j]);
      i = j - 1;
    }
    for (let k = 0; k + 1 < runs.length; k += 2) {
      const [a, a2] = runs[k] as [number, number];
      const [b, b2] = runs[k + 1] as [number, number];
      if ((pos >= a && pos < b2) || a > pos) return around ? { start: a, end: b2 } : { start: a2, end: b };
    }
    return null;
  };
}

export const TEXT_OBJECTS: Record<string, TextObject> = {
  w: word(false),
  W: word(true),
  '"': quote('"'),
  "'": quote("'"),
  '`': quote('`'),
  '(': bracket('(', ')'),
  ')': bracket('(', ')'),
  b: bracket('(', ')'),
  '[': bracket('[', ']'),
  ']': bracket('[', ']'),
  '{': bracket('{', '}'),
  '}': bracket('{', '}'),
  B: bracket('{', '}'),
  '<': bracket('<', '>'),
  '>': bracket('<', '>'),
  p: paragraph,
  l: line,
  '*': emphasis('*'),
  _: emphasis('_'),
  '~': emphasis('~'),
};

/** The text object a key pair names (`iw`, `a(`), or null. */
export function textObject(t: string, pos: number, key: string, count: number): TextRange | null {
  const around = key[0] === 'a';
  const fn = TEXT_OBJECTS[key.slice(1)];
  if (!fn || (key[0] !== 'a' && key[0] !== 'i')) return null;
  return fn(t, pos, Math.max(1, count), around);
}

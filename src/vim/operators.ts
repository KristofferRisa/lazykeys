/**
 * What operators do to a range of text, as pure functions: delete, the text
 * a yank takes, shifting, case, joining and putting. The engine decides the
 * range and the register; these only rewrite the string.
 *
 * A linewise range runs from the first line's start to the last line's end
 * (before its newline). Linewise register text always ends in a newline.
 */

import { firstNonBlank, indentOf, isBlank, lineEnd, lineStart, swapCase } from './text';

export interface OpRange {
  start: number;
  end: number;
  linewise: boolean;
}

export interface Edit {
  start: number;
  end: number;
  text: string;
}

/** What a yank or delete of the range puts in a register. */
export function rangeText(t: string, r: OpRange): string {
  const s = t.slice(r.start, r.end);
  return r.linewise ? s + '\n' : s;
}

/** The edit that deletes a range, and where the cursor lands in the result. */
export function deleteEdit(t: string, r: OpRange): { edit: Edit; cursor: (after: string) => number } {
  if (!r.linewise) return { edit: { start: r.start, end: r.end, text: '' }, cursor: () => r.start };
  if (r.end < t.length) {
    return { edit: { start: r.start, end: r.end + 1, text: '' }, cursor: (a) => firstNonBlank(a, Math.min(r.start, a.length)) };
  }
  // The last lines: take the newline before them instead.
  const start = Math.max(0, r.start - 1);
  return { edit: { start, end: r.end, text: '' }, cursor: (a) => firstNonBlank(a, lineStart(a, Math.min(start, a.length))) };
}

/** `>` and `<`: each line of the range, `times` shiftwidths. Empty lines are left alone. */
export function shiftEdit(t: string, r: OpRange, dir: 1 | -1, times: number, sw: number, expandtab: boolean): Edit {
  const block = t.slice(r.start, r.end);
  const unit = expandtab ? ' '.repeat(sw) : '\t';
  const out = block.split('\n').map((ln) => {
    if (dir > 0) return ln.length ? unit.repeat(times) + ln : ln;
    let width = 0;
    let i = 0;
    const limit = sw * times;
    while (i < ln.length && isBlank(ln[i]) && width < limit) {
      width += ln[i] === '\t' ? sw : 1;
      i++;
    }
    return ln.slice(i);
  });
  return { start: r.start, end: r.end, text: out.join('\n') };
}

export type CaseOp = 'g~' | 'gu' | 'gU';

export function caseEdit(t: string, r: OpRange, op: CaseOp): Edit {
  const s = t.slice(r.start, r.end);
  const text = op === 'gu' ? s.toLowerCase() : op === 'gU' ? s.toUpperCase() : swapCase(s);
  return { start: r.start, end: r.end, text };
}

/**
 * `J` (and `gJ` with `spaces` false): join `n` lines from the line at `p`.
 * Leading blanks of the joined lines go; one space goes between, none when
 * the line ends in a blank or the next starts with `)`.
 */
export function joinEdit(t: string, p: number, n: number, spaces: boolean): { edit: Edit; cursor: number } | null {
  const first = lineStart(t, p);
  let end = lineEnd(t, p);
  if (end >= t.length) return null;
  let out = t.slice(first, end);
  let cursor = first;
  for (let k = 1; k < Math.max(2, n); k++) {
    if (end >= t.length) break;
    const nextStart = end + 1;
    const nextEnd = lineEnd(t, nextStart);
    let next = t.slice(nextStart, nextEnd);
    let sep = '';
    if (spaces) {
      next = next.replace(/^[ \t]+/, '');
      sep = next === '' || out === '' || isBlank(out[out.length - 1]) || next[0] === ')' ? '' : ' ';
    }
    // The cursor goes where the lines met: on the space, or the first joined character.
    cursor = first + out.length;
    out += sep + next;
    end = nextEnd;
  }
  return { edit: { start: first, end, text: out }, cursor };
}

export interface PutResult {
  edit: Edit;
  cursor: number;
}

/**
 * `p` / `P` (`before`), `gp` / `gP` (`after`: the cursor goes just past the
 * new text). Charwise text goes after (or at) the cursor, linewise text below
 * (or above) the line.
 */
export function putEdit(t: string, pos: number, text: string, linewise: boolean, before: boolean, count: number, after = false): PutResult {
  const n = Math.max(1, count);
  if (linewise) {
    const body = (text.endsWith('\n') ? text : text + '\n').repeat(n);
    if (before) {
      const at = lineStart(t, pos);
      const cursor = after ? at + body.length : firstNonBlank(body, 0) + at;
      return { edit: { start: at, end: at, text: body }, cursor };
    }
    const le = lineEnd(t, pos);
    if (le >= t.length) {
      // Below the last line: the new lines need a newline before them, not after.
      const ins = '\n' + body.slice(0, -1);
      const cursor = after ? le + ins.length : le + 1 + firstNonBlank(body, 0);
      return { edit: { start: le, end: le, text: ins }, cursor };
    }
    const at = le + 1;
    return { edit: { start: at, end: at, text: body }, cursor: after ? at + body.length : at + firstNonBlank(body, 0) };
  }
  const body = text.repeat(n);
  const onEmpty = lineStart(t, pos) === lineEnd(t, pos);
  const at = before || onEmpty || pos >= t.length ? pos : pos + 1;
  let cursor: number;
  if (after) cursor = at + body.length;
  else if (body.includes('\n')) cursor = at;
  else cursor = at + Math.max(0, body.length - 1);
  return { edit: { start: at, end: at, text: body }, cursor };
}

/** The indent and, for Markdown, the list or quote marker a new line under this one starts with. */
export function continuation(t: string, p: number, markdown: boolean, above = false): string {
  const indent = indentOf(t, p);
  if (!markdown) return indent;
  const ln = t.slice(lineStart(t, p) + indent.length, lineEnd(t, p));
  const task = /^([-*+]) \[[ xX]\] \S/.exec(ln);
  if (task) return `${indent}${task[1]} [ ] `;
  const bullet = /^([-*+]) \S/.exec(ln);
  if (bullet) return `${indent}${bullet[1]} `;
  const num = /^(\d+)([.)]) \S/.exec(ln);
  if (num) return `${indent}${parseInt(num[1] as string, 10) + (above ? 0 : 1)}${num[2]} `;
  const q = /^(>+ ?)\S/.exec(ln);
  if (q) return indent + q[1];
  return indent;
}

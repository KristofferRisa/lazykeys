/**
 * What operators do to a range of text, as pure functions: delete, the text
 * a yank takes, shifting, case, joining and putting. The engine decides the
 * range and the register; these only rewrite the string.
 *
 * A linewise range runs from the first line's start to the last line's end
 * (before its newline). Linewise register text always ends in a newline.
 */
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
export declare function rangeText(t: string, r: OpRange): string;
/** The edit that deletes a range, and where the cursor lands in the result. */
export declare function deleteEdit(t: string, r: OpRange): {
    edit: Edit;
    cursor: (after: string) => number;
};
/** `>` and `<`: each line of the range, `times` shiftwidths. Empty lines are left alone. */
export declare function shiftEdit(t: string, r: OpRange, dir: 1 | -1, times: number, sw: number, expandtab: boolean): Edit;
export type CaseOp = 'g~' | 'gu' | 'gU';
export declare function caseEdit(t: string, r: OpRange, op: CaseOp): Edit;
/**
 * `J` (and `gJ` with `spaces` false): join `n` lines from the line at `p`.
 * Leading blanks of the joined lines go; one space goes between, none when
 * the line ends in a blank or the next starts with `)`.
 */
export declare function joinEdit(t: string, p: number, n: number, spaces: boolean): {
    edit: Edit;
    cursor: number;
} | null;
export interface PutResult {
    edit: Edit;
    cursor: number;
}
/**
 * `p` / `P` (`before`), `gp` / `gP` (`after`: the cursor goes just past the
 * new text). Charwise text goes after (or at) the cursor, linewise text below
 * (or above) the line.
 */
export declare function putEdit(t: string, pos: number, text: string, linewise: boolean, before: boolean, count: number, after?: boolean): PutResult;
/** The indent and, for Markdown, the list or quote marker a new line under this one starts with. */
export declare function continuation(t: string, p: number, markdown: boolean, above?: boolean): string;

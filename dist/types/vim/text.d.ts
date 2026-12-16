/**
 * Line and character helpers over a plain string. Positions are UTF-16
 * offsets, the same ones `selectionStart` reports.
 */
export declare function lineStart(t: string, p: number): number;
export declare function lineEnd(t: string, p: number): number;
/** The 0-based line `p` is on. */
export declare function lineIndex(t: string, p: number): number;
export declare function lineCount(t: string): number;
/** Where line `n` (0-based, clamped) starts. */
export declare function lineStartOf(t: string, n: number): number;
export declare function col(t: string, p: number): number;
/** The last position normal mode may sit on in this line. */
export declare function lastCol(t: string, p: number): number;
/** Clamp a position to where normal mode may sit: never on a line's newline. */
export declare function clampNormal(t: string, p: number): number;
export declare const isBlank: (c: string | undefined) => boolean;
/** The first non-blank of the line (`^`), or its last character when it is all blank. */
export declare function firstNonBlank(t: string, p: number): number;
/** The line's leading blanks. */
export declare function indentOf(t: string, p: number): string;
/** A line with nothing on it (`{`, `}`). */
export declare function isEmptyLine(t: string, p: number): boolean;
/** A line with nothing but blanks (`ip`, `ap`). */
export declare function isBlankLine(t: string, p: number): boolean;
/** 0 blank (and newline), 1 punctuation, 2 word character. WORDs know only 0 and 1. */
export declare function charClass(c: string | undefined, big?: boolean): number;
/** Position on line `n` at column `c`, clamped to the line (normal: never past the last char). */
export declare function posAt(t: string, n: number, c: number, normal?: boolean): number;
/** Every line's start, for a range of positions. */
export declare function linesBetween(t: string, a: number, b: number): {
    start: number;
    end: number;
};
export declare function swapCase(s: string): string;

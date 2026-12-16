/**
 * Motions: where a key takes the cursor, and how an operator reads the way
 * there (exclusive, inclusive or linewise — `:h exclusive`, `:h linewise`).
 * Pure functions of the text, the cursor and a count.
 */
export interface MotionResult {
    pos: number;
    linewise?: boolean;
    inclusive?: boolean;
    /** A jump: `''` comes back here. */
    jump?: boolean;
    /** The column j/k aim for from now on; omitted means "where pos is". */
    want?: number;
    /** j/k: keep the current wanted column. */
    keepWant?: boolean;
}
export interface MotionEnv {
    text: string;
    pos: number;
    /** The column j/k aim for (`Infinity` after `$`). */
    want: number;
    count: number;
    hasCount: boolean;
    /** Under an operator: `cw` and `dw` read words differently. */
    operator: string | null;
    arg?: string;
    /** H/M/L: the first and last line in view, when the host can tell. */
    visibleLines?: () => [number, number] | null;
}
export type Motion = (env: MotionEnv) => MotionResult | null;
export declare function wordForward(t: string, p: number, big: boolean): number;
export declare function wordEnd(t: string, p: number, big: boolean): number;
export declare function wordBack(t: string, p: number, big: boolean): number;
export declare function wordEndBack(t: string, p: number, big: boolean): number;
/** f/F/t/T, as a function so `;` and `,` can reuse it. */
export declare function findChar(t: string, p: number, cmd: string, ch: string, count: number, repeating?: boolean): number | null;
/** `%`: the bracket under or after the cursor on its line, to its partner. */
export declare function matchBracket(t: string, p: number): number | null;
export declare const MOTIONS: Record<string, Motion>;
/** Motions that take a character after them. */
export declare const MOTION_ARG: Set<string>;

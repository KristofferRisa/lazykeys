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
export declare const escapeRegExp: (s: string) => string;
/** The JavaScript source for a Vim pattern, plus whether `\c`/`\C` decided the case. */
export declare function translatePattern(pattern: string): {
    source: string;
    caseFlag: 'i' | '' | null;
};
/** A Vim pattern as a global, multiline RegExp, or null when it does not compile. */
export declare function toRegExp(pattern: string, opts?: PatternOptions): RegExp | null;
export interface Match {
    index: number;
    length: number;
    wrapped: boolean;
}
/**
 * The next match after `from` (or before it, backward), wrapping around the
 * end of the text. Empty matches count.
 */
export declare function findMatch(text: string, re: RegExp, from: number, backward: boolean): Match | null;
/** The keyword under or after the cursor on its line (`*`, `#`), as [start, end). */
export declare function wordAt(text: string, pos: number): [number, number] | null;

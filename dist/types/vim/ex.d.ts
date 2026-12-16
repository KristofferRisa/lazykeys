/**
 * The ex commands the editor answers itself: `:{range}`, `:[range]s/a/b/[flags]`
 * (and `:&`, `:&&`), `:noh`. Anything else is the host's — `forward`.
 *
 * Ranges: `%`, `.`, `$`, a line number, `'x` (a mark, `'<,'>` included),
 * each with `+n`/`-n` offsets, one address or two separated by `,`.
 */
import { type PatternOptions } from './search';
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
export type ExResult = {
    kind: 'none';
} | {
    kind: 'goto';
    line: number;
} | {
    kind: 'noh';
} | {
    kind: 'substitute';
    text: string;
    cursor: number;
    count: number;
    lines: number;
    sub: Substitution;
} | {
    kind: 'error';
    message: 'notFound' | 'invalidRange' | 'noPrevious' | 'badPattern';
    detail?: string;
} | {
    kind: 'forward';
    name: string;
    argv: string[];
    line: string;
    range: [number, number] | null;
};
interface Parsed {
    range: [number, number] | null;
    rest: string;
}
/** Parse the range at the start of an ex line, as 0-based line numbers. */
export declare function parseRange(line: string, st: ExState): Parsed | {
    error: true;
};
/** Split `/pat/rep/flags` with any non-word delimiter, keeping escapes. */
export declare function splitSubstitute(arg: string): {
    pattern: string;
    replacement: string | null;
    flags: string;
} | null;
/** Vim's replacement string, applied to one match. */
export declare function expandReplacement(rep: string, match: string, groups: Array<string | undefined>): string;
export declare function substitute(st: ExState, range: [number, number], sub: Substitution): ExResult;
/** Run an ex line. */
export declare function runEx(input: string, st: ExState): ExResult;
export {};

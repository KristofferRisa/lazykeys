/**
 * The command grammar of normal and visual mode:
 *
 *   ["x] [count] operator [count] (motion | text-object | the operator again)
 *   ["x] [count] motion
 *   ["x] [count] command [char]
 *
 * Keys arrive one at a time; `parse` reads the pending list and says whether
 * it is a whole command, the start of one, or nothing at all.
 */
export interface Cmd {
    reg: string | null;
    count: number;
    hasCount: boolean;
    op: string | null;
    /** A motion key, or `'line'` for `dd`, `cc`, `yy`, `>>`, `g~~`. */
    motion: string | null;
    /** A text object, `iw`, `a(`. */
    obj: string | null;
    action: string | null;
    arg: string | null;
    keys: string[];
}
export type Parsed = {
    kind: 'more';
} | {
    kind: 'fail';
} | {
    kind: 'cmd';
    cmd: Cmd;
};
export declare const OPERATORS: Set<string>;
export declare const NORMAL_ACTIONS: Set<string>;
export declare const VISUAL_ACTIONS: Set<string>;
export declare function parse(keys: string[], visual: boolean, recording: boolean): Parsed;

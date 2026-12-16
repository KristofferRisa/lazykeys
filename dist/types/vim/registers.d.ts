/**
 * Registers (`:h registers`): the unnamed `"`, the yank register `0`, the
 * delete ring `1`–`9`, the small delete `-`, named `a`–`z` (`A`–`Z`
 * appends), the black hole `_`, and the clipboard `+`/`*`, which the adapter
 * backs with the system clipboard.
 */
export interface Register {
    text: string;
    linewise: boolean;
}
export type RegisterKind = 'yank' | 'delete';
export declare class Registers {
    private store;
    /** The register `"` points at. */
    private unnamed;
    static valid(name: string): boolean;
    get(name?: string): Register | null;
    /** Read-only registers the engine fills: `.` (last insert), `:` (last ex), `/` (last search). */
    setSpecial(name: '.' | ':' | '/', text: string): void;
    /**
     * Store what a yank or delete took. With no register named, a yank goes to
     * `0`, a delete of a line or more shifts the `1`–`9` ring, and a smaller
     * delete goes to `-`; the unnamed register follows each.
     */
    put(name: string | null, value: Register, kind: RegisterKind): void;
    private shift;
}

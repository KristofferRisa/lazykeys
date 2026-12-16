/**
 * Where text sits inside a textarea, for scrolling, H/M/L, Ctrl-D and
 * display-line j/k. A textarea does not say where its characters are, so a
 * hidden copy with the same box and font is laid out once and asked with
 * Ranges. Built with `h()` and CSSOM; removed as soon as the key is done.
 *
 * Where there is no layout (a test DOM, a hidden field) every answer is
 * null, and the engine falls back to logical lines.
 */
export interface CharBox {
    /** From the top of the textarea's content (padding included), unscrolled. */
    top: number;
    left: number;
    height: number;
}
export declare class Measure {
    private readonly ta;
    private mirror;
    private node;
    private value;
    private lh;
    constructor(ta: HTMLTextAreaElement);
    /** The line height in px, or 0 when there is no layout. */
    lineHeight(): number;
    private open;
    close(): void;
    private box;
    /** Where the character at `pos` is drawn. */
    at(pos: number): CharBox | null;
    /** The visible slice of the content, in the same coordinates as `at`. */
    viewport(): {
        top: number;
        bottom: number;
        scroller: HTMLElement | null;
    } | null;
    /** H/M/L: the first and last logical line whose start is in view. */
    visibleLines(): [number, number] | null;
    /** gj/gk: the position `count` display lines away, aiming for `x`. */
    displayMove(pos: number, dir: 1 | -1, count: number, x: number | null): {
        pos: number;
        x: number;
    } | null;
    /** In the row that starts at `start`, the position nearest `x`. */
    private pick;
}
export declare function scrollParent(el: Element): HTMLElement | null;

/**
 * Text objects (`:h text-objects`): `iw` `aw` `iW` `aW`, quotes, brackets,
 * paragraphs, and two for Markdown — `il`/`al` (the line) and `i*`/`a*`,
 * `i_`/`a_`, `i~`/`a~` (emphasis, `**` and `~~` runs included).
 *
 * Each returns a half-open range `[start, end)` and whether it is linewise.
 */
export interface TextRange {
    start: number;
    end: number;
    linewise?: boolean;
}
export type TextObject = (text: string, pos: number, count: number, around: boolean) => TextRange | null;
export declare const TEXT_OBJECTS: Record<string, TextObject>;
/** The text object a key pair names (`iw`, `a(`), or null. */
export declare function textObject(t: string, pos: number, key: string, count: number): TextRange | null;

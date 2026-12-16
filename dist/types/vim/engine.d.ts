/**
 * The Vim engine: modes, the command loop, registers, marks, dot-repeat,
 * macros and undo grouping, over a plain `{ text, cursor }` state. It knows
 * nothing about the DOM — the adapter feeds it key tokens and the current
 * text and selection, and applies what comes back (`Effects`).
 *
 * In insert mode the browser does the typing (IME, autocorrect and the
 * host's own autocomplete keep working); the engine only takes Esc, the
 * escape map and Ctrl-W, and reads what was typed back when insert ends, for
 * `.` and counts. Replaying (`.`, `@q`) types for itself.
 */
import { Registers } from './registers';
export type VimMode = 'normal' | 'insert' | 'visual' | 'visual-line' | 'replace';
export interface EngineOptions {
    /** Columns per `>`/`<`. Default 2. */
    shiftwidth?: number;
    /** Shift with spaces (default) or tabs. */
    expandtab?: boolean;
    /** Search case: ignorecase + smartcase by default, as LazyVim. */
    ignorecase?: boolean;
    smartcase?: boolean;
    /** Two keys typed quickly in insert mode that mean Esc, e.g. `'jk'`. */
    escapeMap?: string | null;
    /** How quickly the second key must follow, in ms. Default 300. */
    escapeTimeout?: number;
    /** j/k without a count move by display line, as LazyVim maps them. Default true. */
    displayLines?: boolean;
    /** `o`/`O` continue Markdown lists, task boxes and quotes. Default true. */
    markdown?: boolean;
    /** The host owns undo: `u`/Ctrl-R are reported as effects instead of done here. */
    externalUndo?: boolean;
    /** Yanks also go to the system clipboard (an effect). Default true. */
    clipboard?: boolean;
    now?: () => number;
}
/** What the host can tell the engine about the view. All optional. */
export interface EngineEnv {
    /** The first and last line in view (H, M, L). */
    visibleLines?(): [number, number] | null;
    /** Move by display line (gj/gk); `sticky` keeps the previous horizontal aim. Null: not available. */
    displayMove?(pos: number, dir: 1 | -1, count: number, sticky: boolean): number | null;
    /** How many lines fit in view (Ctrl-D, Ctrl-F). */
    pageLines?(): number;
}
export type ScrollRequest = {
    kind: 'align';
    to: 'center' | 'top' | 'bottom';
} | {
    kind: 'lines';
    n: number;
};
export interface VimMessage {
    key: string;
    vars?: Record<string, string | number>;
    level?: 'info' | 'warn' | 'error';
}
export interface ClipboardRequest {
    before: boolean;
    count: number;
    after: boolean;
    visual: boolean;
}
/** What one key (or an accepted prompt) did, for the adapter to apply. */
export interface Effects {
    /** The key was the editor's: prevent the browser's default. */
    handled: boolean;
    /** The text changed. */
    changed: boolean;
    /** The `inputType` of the input event that reports the change. */
    inputType: string | null;
    /** A change is about to be made: a host undo stack should snapshot first. */
    beforeChange: boolean;
    /** Host-owned undo/redo steps to run (with `externalUndo`). */
    undo: number;
    redo: number;
    scroll: ScrollRequest | null;
    prompt: {
        kind: ':' | '/' | '?';
        initial: string;
    } | null;
    /** An ex command the engine does not know: the host's. */
    ex: {
        name: string;
        argv: string[];
        line: string;
    } | null;
    clipboardWrite: string | null;
    clipboardRead: ClipboardRequest | null;
    messages: VimMessage[];
    noh: boolean;
}
/** Macro keys as register text and back: Esc is `^[`, Enter a newline, Ctrl-X a control character. */
export declare function keysToText(keys: string[]): string;
export declare function textToKeys(text: string): string[];
export declare class VimEngine {
    private readonly opts;
    private readonly env;
    text: string;
    /** The cursor; in visual mode, the moving end of the selection. */
    cursor: number;
    /** Visual mode's fixed end. */
    anchor: number;
    mode: VimMode;
    readonly registers: Registers;
    private marks;
    private want;
    private pending;
    private fx;
    private lastFind;
    private lastSearch;
    private lastSub;
    private lastChange;
    private session;
    private lastVisual;
    private undoStack;
    private redoStack;
    private cmdSnap;
    private snapTaken;
    private groupOpen;
    private recording;
    private lastMacro;
    private dotDepth;
    private macroDepth;
    private escPrev;
    private pendingSearch;
    private pendingPut;
    private sticky;
    constructor(opts?: EngineOptions, env?: EngineEnv);
    /** Adopt text changed outside the engine (typing, the host's toolbar, paste). */
    setText(text: string): void;
    /** Adopt a selection made outside the engine (the mouse, the host). */
    setSelection(start: number, end: number, backward?: boolean): void;
    /** The textarea selection that draws the current state. */
    selection(block?: boolean): {
        start: number;
        end: number;
        backward: boolean;
    };
    /** Keys typed so far toward a command (`2d`, `"a`), as Vim's showcmd. */
    pendingKeys(): string;
    /** The register a macro is being recorded into. */
    recordingInto(): string | null;
    /** Switch mode from outside (the host's `setMode`). */
    setMode(mode: VimMode): Effects;
    /** One key token (`'a'`, `'A'`, `' '`, `'Escape'`, `'C-r'`, `'Enter'`). */
    feed(key: string): Effects;
    /** The `/` or `?` prompt was accepted. */
    searchAccept(pattern: string): Effects;
    searchCancel(): void;
    /** The `:` prompt was accepted. */
    exAccept(line: string): Effects;
    /** The clipboard answered a `"+p`; null when it could not be read. */
    completePaste(text: string | null): Effects;
    private beginCommand;
    private feedKey;
    private execute;
    private msg;
    private get typing();
    private replace;
    private edit;
    private shiftMarks;
    /** Make the text `next` with one replacement (the common prefix and suffix stay). */
    private applyDiff;
    private undo;
    private motion;
    private searchMotion;
    private star;
    private moveTo;
    private move;
    private startSearch;
    private rangeFromMotion;
    private objectRange;
    private operate;
    private applyOperator;
    private yank;
    private storeDelete;
    private recordChange;
    private enterInsert;
    private exitInsert;
    private insertAt;
    /** The engine types for itself while replaying. */
    private typeKey;
    private feedInsert;
    private feedReplace;
    private overwrite;
    private action;
    private scrollBy;
    private put;
    private putRegister;
    private replaceChars;
    private repeatChange;
    private record;
    private playMacro;
    private exitVisual;
    private visualCommand;
    /** `p` over a selection: the register's text replaces it (and, for `p`, the old text is the new register). */
    private putOverRange;
    private recordVisual;
    private visualObject;
    private runExLine;
    /** A mark's position, if set. */
    mark(name: string): number | null;
}

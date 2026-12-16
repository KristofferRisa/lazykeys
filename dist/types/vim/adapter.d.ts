/**
 * attachVim — the engine on a real `<textarea>`.
 *
 * Keys are heard on `window` in the capture phase, before the page and before
 * LazyKeys' own listener: what the editor takes is prevented and stopped
 * there, so a host's Enter/Tab handlers do not also run in normal mode. What
 * it leaves (typing in insert mode, ⌘ chords, the host's passthrough keys,
 * the leader) carries on as if it were not there.
 *
 * Every change is written with `setRangeText` and announced with one
 * `input` event (`inputType` set), so a host's autosave, dirty flag and undo
 * snapshots hear it the way they hear typing.
 */
import { vimMessages } from '../core/i18n-vim';
import type { LazyKeys } from '../types';
import { VimEngine, type VimMode } from './engine';
export interface VimOptions {
    /** The mode a newly attached field starts in. Default `'normal'`. */
    startIn?: 'normal' | 'insert';
    /**
     * A running LazyKeys. The statusline then shows the field's mode, `:`/`/`
     * use LazyKeys' command line, ex commands the host does not take go to
     * LazyKeys' commands, and the leader (Space) in NORMAL opens which-key.
     */
    lk?: LazyKeys | null;
    onModeChange?(mode: VimMode): void;
    /**
     * An ex command the editor does not run itself (`:w`, `:q`, `:wq`, `:e x`).
     * Return true when handled; otherwise it goes to LazyKeys (with `lk`).
     */
    onEx?(cmd: string, argv: string[], line: string): boolean | void;
    /**
     * The host's undo and redo. Give both to keep one undo history: `u` and
     * Ctrl-R call them. Without them the editor keeps its own (one step per
     * Vim command), which the browser's ⌘Z does not see.
     */
    undo?(): void;
    redo?(): void;
    /** Called once before each Vim change, while the field still has the old text: take an undo snapshot. */
    beforeChange?(): void;
    /** Yanks also go to the system clipboard, and `"+`/`"*` read it. Default true. */
    clipboard?: boolean;
    /** Return false to leave a key to the host (its autocomplete is open, say). */
    shouldHandle?(e: KeyboardEvent): boolean;
    /** Two keys typed quickly in insert mode that mean Esc, e.g. `'jk'`. Default null. */
    escapeMap?: string | null;
    /** Keys never taken, e.g. `['C-s', 'C-k']`. With `lk`, its `passthrough` keys are added. */
    passthrough?: string[];
    /** `'block'` (default): normal mode selects the character under the cursor. `'bar'`: a caret, styled by `[data-lk-vim-mode]`. */
    cursor?: 'block' | 'bar';
    /** j/k without a count move by display line (LazyVim). Default true. */
    displayLines?: boolean;
    /** o/O continue Markdown lists, tasks and quotes. Default true. */
    markdown?: boolean;
    /** Lines kept in view above and below the cursor. Default 4 (LazyVim). */
    scrolloff?: number;
    shiftwidth?: number;
    expandtab?: boolean;
    ignorecase?: boolean;
    smartcase?: boolean;
    /** Override any `vim.*` string. With `lk` its `messages` apply too. */
    messages?: Partial<Record<keyof typeof vimMessages, string>>;
    /** Where messages go when there is no `lk` (and as well as it). */
    onMessage?(text: string, level?: 'info' | 'warn' | 'error'): void;
    /** Where the prompt bar goes without `lk`. Default `document.body`. */
    mount?: () => HTMLElement;
}
export interface VimHandle {
    readonly textarea: HTMLTextAreaElement;
    /** The engine, for tests and power users. */
    readonly engine: VimEngine;
    mode(): VimMode;
    setMode(mode: VimMode): void;
    /** Off: the field is a plain textarea again (and LazyKeys treats it as one). */
    enabled: boolean;
    enable(): void;
    disable(): void;
    detach(): void;
}
/** Whether an `input` event was the Vim editor's (a host may record it as its own undo step). */
export declare function isVimInput(e: Event): boolean;
/**
 * The engine token for a key press, or null for one the editor never takes.
 * Option/AltGr characters count as the character they make: on Nordic
 * layouts `{`, `[`, `$`, `@` and `|` need them.
 */
export declare function vimToken(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>): string | null;
export declare function attachVim(textarea: HTMLTextAreaElement, options?: VimOptions): VimHandle;

/**
 * The `:`, `/` and `?` line. With a running LazyKeys it is LazyKeys' own
 * command line (history, completion, its look). Without one it is a small bar
 * at the bottom of the window, `.lk-vim-prompt`, themed with the same
 * `--lk-*` tokens.
 */
import type { LazyKeys } from '../types';
export interface PromptRequest {
    kind: ':' | '/' | '?';
    initial: string;
    title: string;
    label: string;
    onAccept(value: string): void;
    onCancel(): void;
}
export interface Prompt {
    open(req: PromptRequest): void;
    close(): void;
    isOpen(): boolean;
}
export declare function createPrompt(lk: LazyKeys | null, mount: () => HTMLElement): Prompt;

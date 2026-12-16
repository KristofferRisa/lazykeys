/**
 * lazykeys/vim — Vim editing for `<textarea>`.
 *
 *   import { attachVim } from 'lazykeys/vim';
 *   const vim = attachVim(textarea, { lk, onEx: (cmd) => cmd === 'w' && save() });
 *
 * Its own entry, so the page layer does not carry it. The engine is pure
 * (`{ text, cursor }` in, effects out) and exported for hosts that want to
 * drive it themselves.
 */

export { attachVim, isVimInput, vimToken } from './adapter';
export type { VimHandle, VimOptions } from './adapter';
export { VimEngine, keysToText, textToKeys } from './engine';
export type { ClipboardRequest, Effects, EngineEnv, EngineOptions, ScrollRequest, VimMessage, VimMode } from './engine';
export { Registers } from './registers';
export type { Register } from './registers';
export { toRegExp, translatePattern } from './search';
export { runEx } from './ex';
export type { ExResult, ExState, Substitution } from './ex';
export { vimMessages } from '../core/i18n-vim';
export { VERSION } from '../version';

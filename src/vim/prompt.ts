/**
 * The `:`, `/` and `?` line. With a running LazyKeys it is LazyKeys' own
 * command line (history, completion, its look). Without one it is a small bar
 * at the bottom of the window, `.lk-vim-prompt`, themed with the same
 * `--lk-*` tokens.
 */

import { h } from '../core/dom';
import type { CmdlineApi } from '../plugins/cmdline';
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

export function createPrompt(lk: LazyKeys | null, mount: () => HTMLElement): Prompt {
  let bar: HTMLElement | null = null;
  let current: PromptRequest | null = null;

  const cmdline = (): CmdlineApi | null => (lk && lk.isEnabled() ? (lk.use<CmdlineApi>('cmdline') ?? null) : null);

  function close(): void {
    const el = bar;
    bar = null;
    current = null;
    el?.parentNode?.removeChild(el);
  }

  function finish(accept: boolean, value: string): void {
    const req = current;
    close();
    if (!req) return;
    if (accept) req.onAccept(value);
    else req.onCancel();
  }

  function openOwn(req: PromptRequest): void {
    const input = h('input', {
      class: 'lk-vim-prompt-input',
      attrs: {
        type: 'text',
        autocomplete: 'off',
        autocorrect: 'off',
        autocapitalize: 'off',
        spellcheck: 'false',
        'aria-label': req.label,
      },
      on: {
        keydown: (e) => {
          e.stopPropagation();
          if (e.isComposing) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            finish(true, input.value);
          } else if (e.key === 'Escape' || (e.ctrlKey && (e.key === '[' || e.key === 'c'))) {
            e.preventDefault();
            finish(false, '');
          } else if (e.key === 'Backspace' && input.value === '') {
            e.preventDefault();
            finish(false, '');
          }
        },
        blur: () => {
          setTimeout(() => {
            if (current === req && document.activeElement !== input) finish(false, '');
          }, 0);
        },
      },
    });
    input.value = req.initial;
    bar = h('div', { class: 'lk-vim-prompt', attrs: { role: 'group', 'aria-label': req.title, 'data-lazykeys': '', 'data-kind': req.kind === ':' ? 'cmd' : 'search' } }, [
      h('span', { class: 'lk-vim-prompt-prefix', text: req.kind, attrs: { 'aria-hidden': 'true' } }),
      input,
    ]);
    mount().appendChild(bar);
    input.focus();
  }

  return {
    open(req) {
      if (current) close();
      current = req;
      const cl = cmdline();
      if (cl) {
        cl.prompt({
          prefix: req.kind,
          title: req.title,
          label: req.label,
          icon: req.kind === ':' ? 'command' : 'search',
          kind: req.kind === ':' ? 'cmd' : 'search',
          initial: req.initial,
          acceptEmpty: req.kind !== ':',
          ...(req.kind === ':' && lk ? { complete: (value: string) => lk.complete(value) } : {}),
          onAccept: (value) => finish(true, value),
          onCancel: () => finish(false, ''),
        });
        return;
      }
      openOwn(req);
    },
    close() {
      if (!current) return;
      if (bar) finish(false, '');
      else cmdline()?.close();
    },
    isOpen: () => current !== null,
  };
}

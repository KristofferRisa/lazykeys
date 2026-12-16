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

import { MOTIONS } from './motions';
import { Registers } from './registers';
import { TEXT_OBJECTS } from './textobjects';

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

export type Parsed = { kind: 'more' } | { kind: 'fail' } | { kind: 'cmd'; cmd: Cmd };

export const OPERATORS = new Set(['d', 'c', 'y', '>', '<', 'g~', 'gu', 'gU']);

/** The keys that repeat an operator over whole lines. */
const LINE_KEYS: Record<string, string[]> = {
  d: ['d'],
  c: ['c'],
  y: ['y'],
  '>': ['>'],
  '<': ['<'],
  'g~': ['~', 'g~'],
  gu: ['u', 'gu'],
  gU: ['U', 'gU'],
};

/** Motions beyond the pure table: they need the engine's state. */
const STATEFUL_MOTIONS = ['n', 'N', '*', '#', 'g*', 'g#', ';', ',', "'", '`', '/', '?'];
const MOTION_KEYS = new Set([...Object.keys(MOTIONS), ...STATEFUL_MOTIONS]);
const MOTION_ARG = new Set(['f', 'F', 't', 'T', "'", '`']);

export const NORMAL_ACTIONS = new Set([
  'i', 'a', 'I', 'A', 'o', 'O', 'gi', 'gI', 'Insert',
  'v', 'V', 'gv',
  'x', 'X', 's', 'S', 'D', 'C', 'Y', 'Delete',
  'p', 'P', 'gp', 'gP',
  'r', 'R', 'J', 'gJ', '~',
  'u', 'C-r', '.', ':', '&',
  'm', 'q', '@',
  'zz', 'z.', 'zt', 'zEnter', 'zb', 'z-',
  'C-d', 'C-u', 'C-e', 'C-y', 'C-f', 'C-b',
  'ZZ', 'ZQ',
  'Escape', 'C-[', 'C-c',
]);

export const VISUAL_ACTIONS = new Set([
  'd', 'x', 'X', 'D', 'Delete',
  'c', 's', 'C', 'S', 'R',
  'y', 'Y', '>', '<', '~', 'u', 'U', 'g~', 'gu', 'gU',
  'J', 'gJ', 'r', 'p', 'P',
  'o', 'O', 'v', 'V', 'gv', ':', 'I', 'A',
  'zz', 'z.', 'zt', 'zEnter', 'zb', 'z-',
  'C-d', 'C-u', 'C-e', 'C-y', 'C-f', 'C-b',
  'Escape', 'C-[', 'C-c',
]);

const ACTION_ARG = new Set(['r', 'm', '@']);
/** Keys that only start a two-key command. */
const PREFIX = new Set(['g', 'z', 'Z']);
const CANCEL = new Set(['Escape', 'C-[', 'C-c']);

export function parse(keys: string[], visual: boolean, recording: boolean): Parsed {
  let i = 0;
  let reg: string | null = null;
  const more: Parsed = { kind: 'more' };
  const fail: Parsed = { kind: 'fail' };

  if (keys[0] === '"') {
    if (keys.length < 2) return more;
    reg = keys[1] as string;
    if (!Registers.valid(reg)) return fail;
    i = 2;
  }

  const digits = (): string => {
    let s = '';
    while (i < keys.length && /^[0-9]$/.test(keys[i] as string) && !(s === '' && keys[i] === '0')) s += keys[i++];
    return s;
  };

  /** The command token at `i`: one key, or two after g/z/Z. */
  const token = (): string | null => {
    const k = keys[i];
    if (k === undefined) return null;
    if (PREFIX.has(k)) {
      const k2 = keys[i + 1];
      if (k2 === undefined) return null;
      i += 2;
      return k + k2;
    }
    i += 1;
    return k;
  };

  const c1 = digits();
  if (i >= keys.length) return more;
  if (CANCEL.has(keys[i] as string) && (reg !== null || c1 !== '')) return fail;

  const build = (fields: Partial<Cmd>, c2 = ''): Parsed => {
    const n1 = c1 ? parseInt(c1, 10) : 1;
    const n2 = c2 ? parseInt(c2, 10) : 1;
    return {
      kind: 'cmd',
      cmd: {
        reg,
        count: n1 * n2,
        hasCount: !!(c1 || c2),
        op: null,
        motion: null,
        obj: null,
        action: null,
        arg: null,
        keys: keys.slice(0, i),
        ...fields,
      },
    };
  };

  /** A character argument after the token, or "more" / "fail". */
  const argument = (): string | Parsed => {
    const a = keys[i];
    if (a === undefined) return more;
    if (CANCEL.has(a)) return fail;
    i++;
    if (a === 'Enter') return '\n';
    if (a === 'Tab') return '\t';
    if (a === 'Space') return ' ';
    return a.length === 1 ? a : fail;
  };

  // Visual mode: `i`/`a` start a text object; everything else is a command or a motion.
  if (visual) {
    const k = keys[i] as string;
    if (k === 'i' || k === 'a') {
      if (keys.length < i + 2) return more;
      const obj = k + keys[i + 1];
      i += 2;
      return TEXT_OBJECTS[obj.slice(1)] ? build({ obj }) : fail;
    }
  }

  const start = i;
  const tok = token();
  if (tok === null) return more;

  if (visual && VISUAL_ACTIONS.has(tok)) {
    if (tok === 'r') {
      const a = argument();
      return typeof a === 'string' ? build({ action: tok, arg: a }) : a;
    }
    return build({ action: tok });
  }

  if (!visual && OPERATORS.has(tok)) {
    const c2 = digits();
    if (i >= keys.length) return more;
    const k = keys[i] as string;
    if (k === 'i' || k === 'a') {
      if (keys.length < i + 2) return more;
      const obj = k + keys[i + 1];
      i += 2;
      return TEXT_OBJECTS[obj.slice(1)] ? build({ op: tok, obj }, c2) : fail;
    }
    const t2 = token();
    if (t2 === null) return more;
    if (LINE_KEYS[tok]?.includes(t2)) return build({ op: tok, motion: 'line' }, c2);
    if (!MOTION_KEYS.has(t2)) return fail;
    if (MOTION_ARG.has(t2)) {
      const a = argument();
      return typeof a === 'string' ? build({ op: tok, motion: t2, arg: a }, c2) : a;
    }
    return build({ op: tok, motion: t2 }, c2);
  }

  if (MOTION_KEYS.has(tok)) {
    if (MOTION_ARG.has(tok)) {
      const a = argument();
      return typeof a === 'string' ? build({ motion: tok, arg: a }) : a;
    }
    return build({ motion: tok });
  }

  if (!visual && NORMAL_ACTIONS.has(tok)) {
    if (ACTION_ARG.has(tok) || (tok === 'q' && !recording)) {
      const a = argument();
      return typeof a === 'string' ? build({ action: tok, arg: a }) : a;
    }
    return build({ action: tok });
  }

  i = start;
  return fail;
}

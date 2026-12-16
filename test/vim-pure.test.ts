import { describe, expect, it } from 'vitest';
import { parseRange, runEx, splitSubstitute, expandReplacement } from '../src/vim/ex';
import { parse } from '../src/vim/parse';
import { Registers } from '../src/vim/registers';
import { findMatch, toRegExp, translatePattern } from '../src/vim/search';
import { tokens } from './vim-helpers';

const st = (text: string, cursor = 0) => ({ text, cursor, mark: () => null, lastSearch: null, lastSub: null });

describe('vim patterns', () => {
  it('translates magic to JavaScript', () => {
    expect(translatePattern('a\\(b\\|c\\)\\+').source).toBe('a(b|c)+');
    expect(translatePattern('(x)|y+?{').source).toBe('\\(x\\)\\|y\\+\\?\\{');
    expect(translatePattern('a\\{2,3}').source).toBe('a{2,3}');
    expect(translatePattern('\\v(a|b)+').source).toBe('(a|b)+');
    expect(translatePattern('\\V.*').source).toBe('\\.\\*');
    expect(translatePattern('[a-z]\\+').source).toBe('[a-z]+');
  });

  it('\\c and \\C beat smartcase', () => {
    expect(toRegExp('Foo\\c')?.flags).toContain('i');
    expect(toRegExp('foo\\C')?.flags).not.toContain('i');
    expect(toRegExp('foo')?.flags).toContain('i');
    expect(toRegExp('Foo')?.flags).not.toContain('i');
    expect(toRegExp('foo', { ignorecase: false })?.flags).not.toContain('i');
  });

  it('word edges know letters beyond ASCII', () => {
    const re = toRegExp('\\<ø\\>') as RegExp;
    expect('blåbær ø'.search(re)).toBe(7);
  });

  it('finds forward and backward with wrap', () => {
    const re = toRegExp('a') as RegExp;
    expect(findMatch('a.a.a', re, 0, false)).toEqual({ index: 2, length: 1, wrapped: false });
    expect(findMatch('a.a.a', re, 4, false)).toEqual({ index: 0, length: 1, wrapped: true });
    expect(findMatch('a.a.a', re, 0, true)).toEqual({ index: 4, length: 1, wrapped: true });
    expect(findMatch('xyz', re, 0, false)).toBeNull();
  });

  it('a pattern that does not compile is null', () => {
    expect(toRegExp('\\v(')).toBeNull();
  });
});

describe('vim ex parsing', () => {
  it('ranges', () => {
    const s = st('a\nb\nc\nd', 2);
    expect(parseRange('%s/a/b/', s)).toEqual({ range: [0, 3], rest: 's/a/b/' });
    expect(parseRange('2,3d', s)).toEqual({ range: [1, 2], rest: 'd' });
    expect(parseRange('.,$y', s)).toEqual({ range: [1, 3], rest: 'y' });
    expect(parseRange('.+1', s)).toEqual({ range: [2, 2], rest: '' });
    expect(parseRange('w', s)).toEqual({ range: null, rest: 'w' });
    expect(parseRange("'a,'bs/x/y/", s)).toEqual({ error: true });
  });

  it('splits a substitution on any delimiter, keeping escapes', () => {
    expect(splitSubstitute('/a\\/b/c/g')).toEqual({ pattern: 'a/b', replacement: 'c', flags: 'g' });
    expect(splitSubstitute('#a#b#')).toEqual({ pattern: 'a', replacement: 'b', flags: '' });
    expect(splitSubstitute('/a/b')).toEqual({ pattern: 'a', replacement: 'b', flags: '' });
    expect(splitSubstitute('/a')).toEqual({ pattern: 'a', replacement: null, flags: '' });
    expect(splitSubstitute('abc')).toBeNull();
  });

  it('expands replacements', () => {
    expect(expandReplacement('[&]', 'x', [])).toBe('[x]');
    expect(expandReplacement('\\2-\\1', 'ab', ['a', 'b'])).toBe('b-a');
    expect(expandReplacement('\\U&\\E!', 'ab', [])).toBe('AB!');
    expect(expandReplacement('\\&\\r', 'x', [])).toBe('&\n');
  });

  it('a bare number is a goto, an unknown name is forwarded', () => {
    expect(runEx('3', st('a\nb\nc'))).toEqual({ kind: 'goto', line: 2 });
    expect(runEx('99', st('a\nb\nc'))).toEqual({ kind: 'goto', line: 2 });
    expect(runEx('sort u', st('a'))).toMatchObject({ kind: 'forward', name: 'sort', argv: ['u'] });
    expect(runEx('nohlsearch', st('a'))).toEqual({ kind: 'noh' });
    expect(runEx('s', st('a'))).toEqual({ kind: 'error', message: 'noPrevious' });
  });
});

describe('vim command grammar', () => {
  const p = (keys: string, visual = false) => parse(tokens(keys), visual, false);

  it('reads registers, counts, operators, motions and objects', () => {
    expect(p('"a2d3w')).toMatchObject({ kind: 'cmd', cmd: { reg: 'a', count: 6, op: 'd', motion: 'w' } });
    expect(p('dd')).toMatchObject({ kind: 'cmd', cmd: { op: 'd', motion: 'line' } });
    expect(p('gUU')).toMatchObject({ kind: 'cmd', cmd: { op: 'gU', motion: 'line' } });
    expect(p('g~g~')).toMatchObject({ kind: 'cmd', cmd: { op: 'g~', motion: 'line' } });
    expect(p('ci(')).toMatchObject({ kind: 'cmd', cmd: { op: 'c', obj: 'i(' } });
    expect(p('dfx')).toMatchObject({ kind: 'cmd', cmd: { op: 'd', motion: 'f', arg: 'x' } });
    expect(p('10G')).toMatchObject({ kind: 'cmd', cmd: { count: 10, hasCount: true, motion: 'G' } });
    expect(p('0')).toMatchObject({ kind: 'cmd', cmd: { motion: '0', hasCount: false } });
  });

  it('knows an unfinished command from a wrong one', () => {
    for (const k of ['"', 'd', '2', 'g', 'di', 'f', 'z', 'Z', '"a2d']) expect(p(k).kind, k).toBe('more');
    for (const k of ['dQ', 'dix', 'Q', '"%', 'd<Esc>']) expect(p(k).kind, k).toBe('fail');
  });

  it('visual mode reads i/a as objects and d as a command', () => {
    expect(p('iw', true)).toMatchObject({ kind: 'cmd', cmd: { obj: 'iw' } });
    expect(p('d', true)).toMatchObject({ kind: 'cmd', cmd: { action: 'd' } });
    expect(p('rx', true)).toMatchObject({ kind: 'cmd', cmd: { action: 'r', arg: 'x' } });
  });
});

describe('vim registers', () => {
  it('appending a line to characters makes the register linewise', () => {
    const r = new Registers();
    r.put('a', { text: 'x', linewise: false }, 'yank');
    r.put('A', { text: 'y\n', linewise: true }, 'yank');
    expect(r.get('a')).toEqual({ text: 'x\ny\n', linewise: true });
  });

  it('named deletes also shift the ring', () => {
    const r = new Registers();
    r.put('a', { text: 'x\n', linewise: true }, 'delete');
    expect(r.get('1')?.text).toBe('x\n');
    expect(r.get('"')?.text).toBe('x\n');
  });

  it('knows which names are registers', () => {
    expect(Registers.valid('a')).toBe(true);
    expect(Registers.valid('+')).toBe(true);
    expect(Registers.valid('%')).toBe(false);
  });
});

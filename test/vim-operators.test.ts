import { describe, expect, it } from 'vitest';
import { run, vimOn } from './vim-helpers';

describe('vim operators with motions', () => {
  it('dw de db d$ d0', () => {
    expect(run('|foo bar baz', 'dw')).toBe('|bar baz');
    expect(run('|foo bar baz', 'de')).toBe('| bar baz');
    expect(run('foo |bar baz', 'db')).toBe('|bar baz');
    expect(run('foo |bar baz', 'd$')).toBe('foo| ');
    expect(run('foo |bar baz', 'd0')).toBe('|bar baz');
  });

  it('counts before and after the operator multiply', () => {
    expect(run('|a b c d e f g', 'd2w')).toBe('|c d e f g');
    expect(run('|a b c d e f g', '2dw')).toBe('|c d e f g');
    expect(run('|a b c d e f g', '2d3w')).toBe('|g');
  });

  it('dw on the last word of a line stops at the line end', () => {
    expect(run('foo |bar\nbaz', 'dw')).toBe('foo| \nbaz');
  });

  it('cw on a word is ce: the blank after it stays', () => {
    expect(run('|foo bar', 'cwnew<Esc>')).toBe('ne|w bar');
    expect(run('fo|o bar', 'cwX<Esc>')).toBe('fo|X bar');
  });

  it('dd cc yy >> << work on lines, with counts', () => {
    expect(run('a\n|b\nc', 'dd')).toBe('a\n|c');
    expect(run('a\nb\n|c', 'dd')).toBe('a\n|b');
    expect(run('|a\nb\nc', '2dd')).toBe('|c');
    expect(run('|a\nb\nc', '9dd')).toBe('|');
    expect(run('a\n  |bc\nd', 'ccx<Esc>')).toBe('a\n  |x\nd');
    expect(run('|a\nb', '>>')).toBe('  |a\nb');
    expect(run('|a\nb', '2>>')).toBe('  |a\n  b');
    expect(run('    |a', '<<')).toBe('  |a');
    expect(run('|a\n\nb', '>2j')).toBe('  |a\n\n  b');
  });

  it('linewise motions under d: dj dk dG dgg', () => {
    expect(run('a\n|b\nc\nd', 'dj')).toBe('a\n|d');
    expect(run('a\nb\n|c\nd', 'dk')).toBe('a\n|d');
    expect(run('a\n|b\nc', 'dG')).toBe('|a');
    expect(run('a\nb\n|c\nd', 'dgg')).toBe('|d');
  });

  it('d} from the start of a paragraph deletes its lines', () => {
    expect(run('|a\nb\n\nc', 'd}')).toBe('|\nc');
    expect(run('x |a\nb\n\nc', 'd}')).toBe('x| \n\nc');
  });

  it('d with f t % and marks', () => {
    expect(run('|a,b,c', 'df,')).toBe('|b,c');
    expect(run('|a,b,c', 'dt,')).toBe('|,b,c');
    expect(run('x|(a (b))y', 'd%')).toBe('x|y');
    expect(run('a|bc def', 'mawd`a')).toBe('a|def');
  });

  it('x X s S D C Y', () => {
    expect(run('a|bc', 'x')).toBe('a|c');
    expect(run('a|bc', '5x')).toBe('|a');
    expect(run('ab|c', 'x')).toBe('a|b');
    expect(run('a|bc', 'X')).toBe('|bc');
    expect(run('a|bc', 'sX<Esc>')).toBe('a|Xc');
    expect(run('a\n  |bc\nd', 'SX<Esc>')).toBe('a\n  |X\nd');
    expect(run('a|bc def', 'D')).toBe('|a');
    expect(run('a|bc def', 'CX<Esc>')).toBe('a|X');
    const v = vimOn('a|bc def').keys('Yp');
    expect(v.show()).toBe('abbc de|fc def');
  });

  it('D and C on an empty line do not eat the newline', () => {
    expect(run('a\n|\nb', 'D')).toBe('a\n|\nb');
    expect(run('a\n|\nb', 'Cx<Esc>')).toBe('a\n|x\nb');
  });

  it('~ g~ gu gU change case', () => {
    expect(run('|abc', '~')).toBe('A|bc');
    expect(run('|abc', '3~')).toBe('AB|C');
    expect(run('|hello world', 'gUiw')).toBe('|HELLO world');
    expect(run('|HELLO world', 'guw')).toBe('|hello world');
    expect(run('|Hello', 'g~~')).toBe('|hELLO');
    expect(run('|ab\ncd', 'gUU')).toBe('|AB\ncd');
  });

  it('J joins with one space, dropping indent; gJ joins as-is', () => {
    expect(run('|a\n   b', 'J')).toBe('a| b');
    expect(run('|a\nb\nc', '3J')).toBe('a b| c');
    expect(run('|a \nb', 'J')).toBe('a |b');
    expect(run('|f(\n)', 'J')).toBe('f(|)');
    expect(run('|a\n  b', 'gJ')).toBe('a|  b');
    expect(run('|a', 'J')).toBe('|a');
  });

  it('r replaces characters; R overwrites and Backspace restores', () => {
    expect(run('|abc', 'rx')).toBe('|xbc');
    expect(run('|abc', '2rx')).toBe('x|xc');
    expect(run('|abc', '4rx')).toBe('|abc');
    expect(run('a|bc', 'r<CR>')).toBe('a\n|c');
    expect(run('|abc', 'Rxyzw<Esc>')).toBe('xyz|w');
    expect(run('|abc', 'Rxy<BS><Esc>')).toBe('|xbc');
  });
});

describe('vim text objects', () => {
  it('iw aw iW aW', () => {
    expect(run('foo b|ar baz', 'diw')).toBe('foo | baz');
    expect(run('foo b|ar baz', 'daw')).toBe('foo |baz');
    expect(run('foo b|az', 'daw')).toBe('fo|o');
    expect(run('a f|.o b', 'diW')).toBe('a | b');
    expect(run('a f|.o b', 'daW')).toBe('a |b');
    expect(run('|foo bar baz', 'd3aw')).toBe('|');
    expect(run('|foo bar baz', 'c2iwX<Esc>')).toBe('|Xbar baz');
  });

  it('quotes: i" a" i\' a\' i` a`, and the next pair on the line', () => {
    expect(run('x = "a|bc" + y', 'di"')).toBe('x = "|" + y');
    expect(run('x = "a|bc" + y', 'da"')).toBe('x = |+ y');
    expect(run("say 'h|i'", "ci'yo<Esc>")).toBe("say 'y|o'");
    expect(run('run `l|s` now', 'di`')).toBe('run `|` now');
    expect(run('|x = "abc"', 'di"')).toBe('x = "|"');
    expect(run('"a \\" b|"', 'di"')).toBe('"|"');
  });

  it('brackets: i( a( ib i[ a{ iB i< a<, nested and with counts', () => {
    expect(run('f(a, (b|), c)', 'di(')).toBe('f(a, (|), c)');
    expect(run('f(a, (b|), c)', 'd2i(')).toBe('f(|)');
    expect(run('f(a, (b|), c)', 'da(')).toBe('f(a, |, c)');
    expect(run('f(a, b|)', 'dib')).toBe('f(|)');
    expect(run('[1, |2]', 'di[')).toBe('[|]');
    expect(run('x{a|}y', 'da{')).toBe('x|y');
    expect(run('x{a|}y', 'diB')).toBe('x{|}y');
    expect(run('<d|iv>', 'di<')).toBe('<|>');
    expect(run('a|<b>', 'da<')).toBe('|a');
    expect(run('|(abc)', 'di(')).toBe('(|)');
    expect(run('no| brackets', 'di(')).toBe('no| brackets');
  });

  it('i{ over a block of lines is linewise', () => {
    expect(run('if {\n  a\n  |b\n}', 'di{')).toBe('if {\n|}');
  });

  it('ip ap: paragraphs and the blank lines after them', () => {
    const t = 'a\n|b\n\n\nc';
    expect(run(t, 'dip')).toBe('|\n\nc');
    expect(run(t, 'dap')).toBe('|c');
    expect(run('a\n\n|c\nd', 'dap')).toBe('|a');
    expect(run('a\n\n|c\nd', 'yap')).toBe('a\n|\nc\nd');
  });

  it('Markdown: il al, i* a* (also **bold**), i_ i~', () => {
    expect(run('- [ ] buy |milk ', 'dil')).toBe('- [ ] | ');
    expect(run('  > |quoted', 'cilX<Esc>')).toBe('  > |X');
    expect(run('a *em|ph* b', 'di*')).toBe('a *|* b');
    expect(run('a **bo|ld** b', 'di*')).toBe('a **|** b');
    expect(run('a **bo|ld** b', 'da*')).toBe('a | b');
    expect(run('a _x|y_ b', 'ci_z<Esc>')).toBe('a _|z_ b');
    expect(run('a ~~gon|e~~', 'di~')).toBe('a ~~|~~');
  });
});

describe('vim registers and put', () => {
  it('yank and put charwise: p after, P before', () => {
    expect(run('|ab cd', 'ywP')).toBe('ab| ab cd');
    expect(run('|ab cd', 'ywwp')).toBe('ab cab| d');
    expect(run('|ab', 'yl3p')).toBe('aaa|ab');
  });

  it('linewise registers put whole lines below and above', () => {
    expect(run('|a\nb', 'yyjp')).toBe('a\nb\n|a');
    expect(run('a\n|b', 'yykP')).toBe('|b\na\nb');
    expect(run('|  a\nb', 'ddp')).toBe('b\n  |a');
    expect(run('|a\nb', 'yy2p')).toBe('a\n|a\na\nb');
  });

  it('gp and gP leave the cursor after the new text', () => {
    expect(run('|a\nb', 'yygp')).toBe('a\na\n|b');
    expect(run('|ab', 'ylgp')).toBe('aa|b');
  });

  it('named registers, appending with uppercase, and the black hole', () => {
    const v = vimOn('|one two');
    v.keys('"ayiw').keys('w"Ayiw');
    expect(v.vim.registers.get('a')?.text).toBe('onetwo');
    v.keys('"_dw');
    // The unnamed register still points at a: the black hole took nothing.
    expect(v.vim.registers.get('"')?.text).toBe('onetwo');
    v.keys('"ap');
    expect(v.text()).toBe('one onetwo');
  });

  it('yank goes to 0, line deletes shift 1-9, small deletes go to -', () => {
    const v = vimOn('|a\nb\nc word');
    v.keys('yy').keys('dd').keys('dd');
    expect(v.vim.registers.get('0')?.text).toBe('a\n');
    expect(v.vim.registers.get('1')?.text).toBe('b\n');
    expect(v.vim.registers.get('2')?.text).toBe('a\n');
    v.keys('dw');
    expect(v.vim.registers.get('-')?.text).toBe('c ');
    expect(v.vim.registers.get('0')?.text).toBe('a\n');
  });

  it('an empty register is reported, not pasted', () => {
    const v = vimOn('|a').keys('"qp');
    expect(v.text()).toBe('a');
    expect(v.effects.at(-1)?.messages[0]?.key).toBe('vim.emptyRegister');
  });

  it('yanks write the system clipboard unless clipboard is off', () => {
    const on = vimOn('|abc', { clipboard: true }).keys('yiw');
    expect(on.effects.at(-1)?.clipboardWrite).toBe('abc');
    const off = vimOn('|abc', { clipboard: false }).keys('yiw');
    expect(off.effects.at(-1)?.clipboardWrite).toBeNull();
    const plus = vimOn('|abc', { clipboard: false }).keys('"+yiw');
    expect(plus.effects.at(-1)?.clipboardWrite).toBe('abc');
  });

  it('"+p asks the host for the clipboard and pastes what comes back', () => {
    const v = vimOn('|ab', { clipboard: true }).keys('"+p');
    expect(v.effects.at(-1)?.clipboardRead).toMatchObject({ before: false, count: 1 });
    v.vim.completePaste('XY');
    expect(v.show()).toBe('aX|Yb');
    v.keys('"+P');
    v.vim.completePaste('line\n');
    expect(v.show()).toBe('|line\naXYb');
  });
});

import { describe, expect, it } from 'vitest';
import { keysToText, textToKeys } from '../src/vim/engine';
import { run, vimOn } from './vim-helpers';

describe('vim insert mode', () => {
  it('i a I A enter insert where Vim does; Esc steps back one', () => {
    expect(run('a|bc', 'iX<Esc>')).toBe('a|Xbc');
    expect(run('a|bc', 'aX<Esc>')).toBe('ab|Xc');
    expect(run('  a|bc', 'IX<Esc>')).toBe('  |Xabc');
    expect(run('  a|bc', 'gIX<Esc>')).toBe('|X  abc');
    expect(run('a|bc', 'AX<Esc>')).toBe('abc|X');
    expect(run('a|bc', 'i<Esc>')).toBe('|abc');
    expect(run('|abc', 'i<Esc>')).toBe('|abc');
    expect(run('a|bc', 'i<C-[>')).toBe('|abc');
  });

  it('o O open lines with the indent', () => {
    expect(run('  a|b\nc', 'ox<Esc>')).toBe('  ab\n  |x\nc');
    expect(run('a\n  b|c', 'Ox<Esc>')).toBe('a\n  |x\n  bc');
  });

  it('o O continue Markdown lists, tasks, numbers and quotes', () => {
    expect(run('- a|b', 'ox<Esc>')).toBe('- ab\n- |x');
    expect(run('  * [x] do|ne', 'ox<Esc>')).toBe('  * [x] done\n  * [ ] |x');
    expect(run('1. o|ne', 'otwo<Esc>')).toBe('1. one\n2. tw|o');
    expect(run('> quo|te', 'ox<Esc>')).toBe('> quote\n> |x');
    expect(run('- a|b', 'ox<Esc>', { markdown: false })).toBe('- ab\n|x');
  });

  it('counts repeat what was typed', () => {
    expect(run('|', '3ia<Esc>')).toBe('aa|a');
    expect(run('|x', '2Ab<Esc>')).toBe('xb|b');
    expect(run('|a', '2ox<Esc>')).toBe('a\nx\n|x');
  });

  it('gi goes back to where insert ended', () => {
    expect(run('a|bc\ndef', 'iX<Esc>jgiY<Esc>')).toBe('aX|Ybc\ndef');
  });

  it('Ctrl-W deletes the word before the cursor', () => {
    const v = vimOn('foo bar|').keys('A');
    v.keys('<C-w>');
    expect(v.text()).toBe('foo ');
    v.keys('<C-w>');
    expect(v.text()).toBe('');
  });

  it('an escape map like jk leaves insert and takes its j back', () => {
    let now = 0;
    const v = vimOn('|ab', { escapeMap: 'jk', now: () => now });
    v.keys('ixj');
    now = 100;
    v.keys('k');
    expect(v.vim.mode).toBe('normal');
    expect(v.show()).toBe('|xab');
  });

  it('an escape map does not fire when the keys are slow', () => {
    let now = 0;
    const v = vimOn('|ab', { escapeMap: 'jk', now: () => now });
    v.keys('ij');
    now = 1000;
    v.keys('k');
    expect(v.vim.mode).toBe('insert');
    expect(v.text()).toBe('jkab');
  });

  it('leaves the browser alone with what it types, Enter and Backspace included', () => {
    const v = vimOn('|').keys('i');
    for (const key of ['a', 'Enter', 'Backspace', 'Tab']) expect(v.vim.feed(key).handled).toBe(false);
  });
});

describe('vim dot-repeat', () => {
  it('repeats operators with motions and text objects', () => {
    expect(run('|a b c d', 'dw.')).toBe('|c d');
    expect(run('x(a) y(b|)', 'di(0f(.')).toBe('x(|) y()');
    expect(run('|abc', 'x..')).toBe('|');
  });

  it('repeats a change with what was typed into it', () => {
    expect(run('|foo foo', 'cwbar<Esc>w.')).toBe('bar ba|r');
    expect(run('|a\nb', 'A;<Esc>j.')).toBe('a;\nb|;');
    expect(run('|a\nb', 'ox<Esc>.')).toBe('a\nx\n|x\nb');
    expect(run('|ab', 'ix<Esc>l.')).toBe('x|xab');
  });

  it('a count on . replaces the count', () => {
    expect(run('|a b c d e', 'dw2.')).toBe('|d e');
    expect(run('|abcdef', '2x3.')).toBe('|f');
  });

  it('repeats r, ~, J, >>, p', () => {
    expect(run('|abc', 'rxl.')).toBe('x|xc');
    expect(run('|abc', '~.')).toBe('AB|c');
    expect(run('|a\nb\nc', 'J.')).toBe('a b| c');
    expect(run('|a\nb', '>>j.')).toBe('  a\n  |b');
    expect(run('|ab', 'ylp.')).toBe('aa|ab');
  });

  it('repeats R with what was overwritten', () => {
    expect(run('|abcdef', 'Rxy<Esc>l.')).toBe('xyx|yef');
  });

  it('repeats a visual operator over the same amount of text', () => {
    expect(run('|abcdef', 'vld.')).toBe('|ef');
    expect(run('|a\nb\nc\nd', 'Vjd.')).toBe('|');
    expect(run('|abcdef', 'vlcX<Esc>l.')).toBe('X|Xef');
  });

  it('y and motions are not changes', () => {
    expect(run('|a b c', 'dwyw.')).toBe('|c');
  });
});

describe('vim undo', () => {
  it('u and Ctrl-R undo and redo whole commands', () => {
    const v = vimOn('|one two three');
    v.keys('dw').keys('dw');
    expect(v.text()).toBe('three');
    v.keys('u');
    expect(v.text()).toBe('two three');
    v.keys('u');
    expect(v.text()).toBe('one two three');
    v.keys('<C-r>');
    expect(v.text()).toBe('two three');
    expect(v.effects.at(-1)?.inputType).toBe('historyRedo');
  });

  it('an insert, however long, is one undo step with the change that began it', () => {
    const v = vimOn('|foo bar').keys('cwhello there<Esc>');
    expect(v.text()).toBe('hello there bar');
    v.keys('u');
    expect(v.text()).toBe('foo bar');
  });

  it('a count undoes that many; nothing left is reported', () => {
    const v = vimOn('|abc').keys('xxx').keys('2u');
    expect(v.text()).toBe('bc');
    v.keys('5u');
    expect(v.text()).toBe('abc');
    expect(v.effects.at(-1)?.messages.some((m) => m.key === 'vim.oldest')).toBe(true);
  });

  it('an insert that typed nothing leaves no undo step', () => {
    const v = vimOn('|abc').keys('x').keys('i<Esc>').keys('u');
    expect(v.text()).toBe('abc');
  });

  it('with externalUndo, u and Ctrl-R are the host\'s', () => {
    const v = vimOn('|abc', { externalUndo: true }).keys('x');
    expect(v.effects.at(-1)?.beforeChange).toBe(true);
    v.keys('2u');
    expect(v.effects.at(-1)?.undo).toBe(2);
    expect(v.text()).toBe('bc');
    v.keys('<C-r>');
    expect(v.effects.at(-1)?.redo).toBe(1);
  });

  it('each change asks the host for one snapshot first', () => {
    const v = vimOn('|a b c', { externalUndo: true }).keys('d2w');
    expect(v.effects.filter((f) => f.beforeChange).length).toBe(1);
    expect(v.effects.at(-1)?.inputType).toBe('deleteContentForward');
  });
});

describe('vim visual mode', () => {
  it('v extends with motions, o swaps the ends', () => {
    expect(vimOn('a|bcd').keys('vl').show()).toBe('a[bc]d');
    expect(vimOn('a|bcd').keys('vlo').show()).toBe('a[bc]d');
    const v = vimOn('a|bcd').keys('vloh');
    expect(v.show()).toBe('[abc]d');
  });

  it('V selects whole lines', () => {
    expect(vimOn('a\n|b\nc').keys('Vj').show()).toBe('a\n[b\nc]');
  });

  it('operators act on the selection', () => {
    expect(run('a|bcd', 'vld')).toBe('a|d');
    expect(run('a|bcd', 'vlcX<Esc>')).toBe('a|Xd');
    expect(run('a|bcd', 'vly$p')).toBe('abcdb|c');
    expect(run('a\n|b\nc', 'Vjd')).toBe('|a');
    expect(run('a|bcd', 'vlU')).toBe('a|BCd');
    expect(run('a|bcd', 'vl~')).toBe('a|BCd');
    expect(run('|a\nb', 'Vj>')).toBe('  |a\n  b');
    expect(run('|a\nb', 'VjJ')).toBe('a| b');
    expect(run('a|bcd', 'vlrx')).toBe('a|xxd');
    expect(run('a|bcd', 'vlx')).toBe('a|d');
    expect(run('a|b\nc', 'vD')).toBe('|c');
  });

  it('text objects select, and grow when repeated', () => {
    expect(vimOn('foo b|ar baz').keys('viw').show()).toBe('foo [bar] baz');
    expect(vimOn('foo b|ar baz').keys('viwiw').show()).toBe('foo [bar ]baz');
    expect(vimOn('f(a(b|c)d)').keys('vi(').show()).toBe('f(a([bc])d)');
    expect(vimOn('f(a(b|c)d)').keys('vi(i(').show()).toBe('f([a(bc)d])');
    expect(vimOn('a\n|b\n\nc').keys('vip').vim.mode).toBe('visual-line');
  });

  it('p replaces the selection and keeps what it replaced', () => {
    const v = vimOn('|one two').keys('yiwwviwp');
    expect(v.text()).toBe('one one');
    expect(v.vim.registers.get('"')?.text).toBe('two');
    expect(run('|one two', 'yiwwviwP')).toBe('one on|e');
  });

  it('gv reselects the last selection; v and V switch and leave', () => {
    expect(vimOn('a|bcd').keys('vl<Esc>0gv').show()).toBe('a[bc]d');
    expect(vimOn('a|bcd').keys('vV').vim.mode).toBe('visual-line');
    expect(vimOn('a|bcd').keys('vv').vim.mode).toBe('normal');
  });

  it(': on a selection starts the line with its range', () => {
    const v = vimOn('|a\nb').keys('Vj:');
    expect(v.effects.at(-1)?.prompt).toEqual({ kind: ':', initial: "'<,'>" });
    v.vim.exAccept("'<,'>s/^/- /");
    expect(v.text()).toBe('- a\n- b');
  });

  it('the mouse selecting in normal mode is visual mode', () => {
    const v = vimOn('|abcdef');
    v.vim.setSelection(1, 4);
    expect(v.vim.mode).toBe('visual');
    expect(v.show()).toBe('a[bcd]ef');
    v.vim.setSelection(2, 2);
    expect(v.vim.mode).toBe('normal');
    expect(v.vim.cursor).toBe(2);
  });
});

describe('vim ex commands', () => {
  it(':s replaces the first match on the line, g every one', () => {
    const v = vimOn('|a a\na a');
    v.vim.exAccept('s/a/b/');
    expect(v.text()).toBe('b a\na a');
    v.vim.exAccept('s/a/b/g');
    expect(v.text()).toBe('b b\na a');
  });

  it(':%s works on every line; ranges and marks limit it', () => {
    const v = vimOn('|x\nx\nx\nx');
    v.vim.exAccept('%s/x/y/g');
    expect(v.text()).toBe('y\ny\ny\ny');
    v.vim.exAccept('2,3s/y/z/');
    expect(v.text()).toBe('y\nz\nz\ny');
    // :s left the cursor on line 3.
    v.vim.exAccept('.,+1s/[yz]/w/');
    expect(v.text()).toBe('y\nz\nw\nw');
  });

  it(':s replacement: & \\1 \\r \\u and other delimiters', () => {
    const v = vimOn('|john smith');
    v.vim.exAccept('s/\\(\\w\\+\\) \\(\\w\\+\\)/\\u\\2, \\u\\1/');
    expect(v.text()).toBe('Smith, John');
    v.vim.exAccept('s#, #\\r#');
    expect(v.text()).toBe('Smith\nJohn');
    v.vim.exAccept('%s/o/[&]/g');
    expect(v.text()).toBe('Smith\nJ[o]hn');
  });

  it(':s reports a pattern it cannot find and changes nothing', () => {
    const v = vimOn('|abc');
    const fx = v.vim.exAccept('s/zz/y/');
    expect(fx.messages[0]?.key).toBe('vim.notFound');
    expect(fx.changed).toBe(false);
  });

  it('& and :& repeat the last substitution', () => {
    const v = vimOn('|a a\na a');
    v.vim.exAccept('s/a/b/');
    v.keys('j&');
    expect(v.text()).toBe('b a\nb a');
    v.vim.exAccept('&&');
    expect(v.text()).toBe('b a\nb b');
  });

  it(':s is one undo step', () => {
    const v = vimOn('|a\na');
    v.vim.exAccept('%s/a/b/');
    v.keys('u');
    expect(v.text()).toBe('a\na');
  });

  it(':{n} and :$ go to lines', () => {
    const v = vimOn('|a\n  b\nc');
    v.vim.exAccept('2');
    expect(v.vim.cursor).toBe(4);
    v.vim.exAccept('$');
    expect(v.vim.cursor).toBe(6);
  });

  it(':noh is noted, the rest goes to the host', () => {
    const v = vimOn('|a');
    expect(v.vim.exAccept('noh').noh).toBe(true);
    expect(v.vim.exAccept('w').ex).toEqual({ name: 'w', argv: [], line: 'w' });
    expect(v.vim.exAccept('wq!').ex?.name).toBe('wq!');
    expect(v.vim.exAccept('e notes.md').ex).toEqual({ name: 'e', argv: ['notes.md'], line: 'e notes.md' });
  });

  it('ZZ and ZQ are :x and :q! for the host', () => {
    expect(vimOn('|a').keys('ZZ').effects.at(-1)?.ex?.name).toBe('x');
    expect(vimOn('|a').keys('ZQ').effects.at(-1)?.ex?.name).toBe('q!');
  });

  it('a count before : gives a range', () => {
    expect(vimOn('|a').keys('3:').effects.at(-1)?.prompt?.initial).toBe('.,.+2');
  });
});

describe('vim macros', () => {
  it('q records, @ plays, @@ plays again', () => {
    const v = vimOn('|a1\nb1\nc1\nd1');
    v.keys('qqA!<Esc>jq');
    expect(v.vim.recordingInto()).toBeNull();
    v.keys('@q');
    expect(v.text()).toBe('a1!\nb1!\nc1\nd1');
    v.keys('@@');
    expect(v.text()).toBe('a1!\nb1!\nc1!\nd1');
  });

  it('a count plays a macro that many times, inserts typed by the engine', () => {
    const v = vimOn('|x\nx\nx\nx');
    v.keys('qwIa <Esc>jq3@w');
    expect(v.text()).toBe('a x\na x\na x\na x');
  });

  it('the register holds the keys as text, and register text plays as keys', () => {
    expect(keysToText(['i', 'h', 'Escape', 'C-r', 'Enter'])).toBe('ih\u001b\u0012\n');
    expect(textToKeys('ih\u001b\u0012\n')).toEqual(['i', 'h', 'Escape', 'C-r', 'Enter']);
    const v = vimOn('|ab');
    v.vim.registers.put('m', { text: 'xp', linewise: false }, 'yank');
    v.keys('@m');
    expect(v.text()).toBe('ba');
  });
});

describe('vim counts and escapes', () => {
  it('Esc cancels a half-typed command', () => {
    expect(run('|abc', 'd<Esc>x')).toBe('|bc');
    expect(run('|abc', '3<Esc>x')).toBe('|bc');
  });

  it('Esc with nothing pending in normal mode is left to the page', () => {
    expect(vimOn('|abc').vim.feed('Escape').handled).toBe(false);
  });

  it('unknown printable keys are swallowed, unknown named keys are not', () => {
    const v = vimOn('|abc');
    expect(v.vim.feed('Q').handled).toBe(true);
    expect(v.vim.feed('F5').handled).toBe(false);
    expect(v.text()).toBe('abc');
  });

  it('Ctrl-D and Ctrl-U move half a page and ask the host to scroll', () => {
    const lines = Array.from({ length: 40 }, (_, i) => `l${i}`).join('\n');
    const v = vimOn('|' + lines, {}, { pageLines: () => 20 });
    v.keys('<C-d>');
    expect(v.vim.cursor).toBe(lines.indexOf('l10'));
    expect(v.effects.at(-1)?.scroll).toEqual({ kind: 'lines', n: 10 });
    v.keys('<C-u>');
    expect(v.vim.cursor).toBe(0);
  });

  it('zz zt zb ask to scroll, keeping the cursor', () => {
    const v = vimOn('a|b');
    expect(v.keys('zz').effects.at(-1)?.scroll).toEqual({ kind: 'align', to: 'center' });
    expect(v.keys('zt').effects.at(-1)?.scroll).toEqual({ kind: 'align', to: 'top' });
    expect(v.keys('zb').effects.at(-1)?.scroll).toEqual({ kind: 'align', to: 'bottom' });
    expect(v.vim.cursor).toBe(1);
  });

  it('the block cursor is one selected character; empty lines and insert mode are a caret', () => {
    const v = vimOn('a|b\n\nc');
    expect(v.vim.selection()).toEqual({ start: 1, end: 2, backward: false });
    expect(v.vim.selection(false)).toEqual({ start: 1, end: 1, backward: false });
    v.keys('j');
    expect(v.vim.selection()).toEqual({ start: 3, end: 3, backward: false });
    v.keys('i');
    expect(v.vim.selection()).toEqual({ start: 3, end: 3, backward: false });
  });
});

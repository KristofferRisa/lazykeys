import { describe, expect, it } from 'vitest';
import { run, vimOn } from './vim-helpers';

describe('vim motions: characters and lines', () => {
  it('h l stop at the line edges and never sit on the newline', () => {
    expect(run('a|bc\ndef', 'h')).toBe('|abc\ndef');
    expect(run('|abc\ndef', 'h')).toBe('|abc\ndef');
    expect(run('a|bc\ndef', 'll')).toBe('ab|c\ndef');
    expect(run('a|bc\ndef', '5l')).toBe('ab|c\ndef');
  });

  it('j k keep the wanted column across short lines', () => {
    expect(run('abc|def\nx\nabcdefg', 'j')).toBe('abcdef\n|x\nabcdefg');
    expect(run('abc|def\nx\nabcdefg', 'jj')).toBe('abcdef\nx\nabc|defg');
    expect(run('abcdefg\nx\nabc|defg', 'kk')).toBe('abc|defg\nx\nabcdefg');
  });

  it('counts multiply j and clamp at the last line', () => {
    expect(run('|a\nb\nc\nd', '2j')).toBe('a\nb\n|c\nd');
    expect(run('|a\nb\nc\nd', '9j')).toBe('a\nb\nc\n|d');
  });

  it('$ sticks to the end of every line after it', () => {
    expect(run('a|bc\nabcdef\nab', '$j')).toBe('abc\nabcde|f\nab');
    expect(run('a|bc\nabcdef\nab', '$jj')).toBe('abc\nabcdef\na|b');
  });

  it('0 ^ g_ |', () => {
    expect(run('   ab|c  ', '0')).toBe('|   abc  ');
    expect(run('   ab|c  ', '^')).toBe('   |abc  ');
    expect(run('|   abc  ', 'g_')).toBe('   ab|c  ');
    expect(run('|abcdef', '4|')).toBe('abc|def');
  });

  it('gg G {count}G go to first non-blanks of lines', () => {
    expect(run('a\n  b\nc|', 'gg')).toBe('|a\n  b\nc');
    expect(run('|a\n  b\n  c', 'G')).toBe('a\n  b\n  |c');
    expect(run('|a\n  b\n  c', '2G')).toBe('a\n  |b\n  c');
    expect(run('a\n  b\n  |c', '2gg')).toBe('a\n  |b\n  c');
  });

  it('+ - Enter go to first non-blanks', () => {
    expect(run('a|bc\n  def', '+')).toBe('abc\n  |def');
    expect(run('a|bc\n  def', '<CR>')).toBe('abc\n  |def');
    expect(run('  abc\nde|f', '-')).toBe('  |abc\ndef');
  });
});

describe('vim motions: words', () => {
  it('w moves over words and punctuation runs', () => {
    expect(run('|foo bar', 'w')).toBe('foo |bar');
    expect(run('|foo.bar baz', 'w')).toBe('foo|.bar baz');
    expect(run('|foo.bar baz', 'W')).toBe('foo.bar |baz');
    expect(run('|foo bar baz', '2w')).toBe('foo bar |baz');
  });

  it('w crosses lines and stops on an empty line', () => {
    expect(run('fo|o\n  bar', 'w')).toBe('foo\n  |bar');
    expect(run('fo|o\n\nbar', 'w')).toBe('foo\n|\nbar');
  });

  it('e and E go to word ends', () => {
    expect(run('|foo bar', 'e')).toBe('fo|o bar');
    expect(run('fo|o bar', 'e')).toBe('foo ba|r');
    expect(run('|foo.bar baz', 'E')).toBe('foo.ba|r baz');
  });

  it('b B ge go backward', () => {
    expect(run('foo ba|r', 'b')).toBe('foo |bar');
    expect(run('foo |bar', 'b')).toBe('|foo bar');
    expect(run('foo.bar ba|z', 'B')).toBe('foo.bar |baz');
    expect(run('foo.bar |baz', 'B')).toBe('|foo.bar baz');
    expect(run('foo ba|r', 'ge')).toBe('fo|o bar');
  });

  it('treats letters beyond ASCII as word characters', () => {
    expect(run('|blåbær syltetøy', 'w')).toBe('blåbær |syltetøy');
    expect(run('|blåbær syltetøy', 'e')).toBe('blåbæ|r syltetøy');
  });
});

describe('vim motions: finds, brackets, paragraphs', () => {
  it('f t F T within the line, with counts', () => {
    expect(run('|a,b,c,d', 'f,')).toBe('a|,b,c,d');
    expect(run('|a,b,c,d', '2f,')).toBe('a,b|,c,d');
    expect(run('|a,b,c,d', 't,')).toBe('|a,b,c,d');
    expect(run('a|b,c,d', 't,')).toBe('a|b,c,d');
    expect(run('a,b,c,|d', 'F,')).toBe('a,b,c|,d');
    expect(run('a,b,c,|d', 'T,')).toBe('a,b,c,|d');
    expect(run('|abc\nx,', 'f,')).toBe('|abc\nx,');
  });

  it('; and , repeat the last find, t skipping the char it stops before', () => {
    expect(run('|a,b,c,d', 'f,;')).toBe('a,b|,c,d');
    expect(run('|a,b,c,d', 'f,;,')).toBe('a|,b,c,d');
    expect(run('|a,b,c,d', 't,;')).toBe('a,|b,c,d');
  });

  it('% jumps between brackets, nested', () => {
    expect(run('|(a (b) c)', '%')).toBe('(a (b) c|)');
    expect(run('(a (b) c|)', '%')).toBe('|(a (b) c)');
    expect(run('x |= [1, {2}]', '%')).toBe('x = [1, {2}|]');
  });

  it('{ and } move between paragraphs', () => {
    const t = '|a\nb\n\nc\nd\n\ne';
    expect(run(t, '}')).toBe('a\nb\n|\nc\nd\n\ne');
    expect(run(t, '2}')).toBe('a\nb\n\nc\nd\n|\ne');
    expect(run('a\nb\n\nc\n|d', '{')).toBe('a\nb\n|\nc\nd');
    expect(run('a\n|b', '}')).toBe('a\n|b');
  });

  it('H M L use the lines in view when the host tells', () => {
    const v = vimOn('|' + Array.from({ length: 20 }, (_, i) => `line${i}`).join('\n'), {}, { visibleLines: () => [5, 15] });
    v.keys('L');
    expect(v.vim.cursor).toBe(v.text().indexOf('line15'));
    v.keys('H');
    expect(v.vim.cursor).toBe(v.text().indexOf('line5'));
    v.keys('M');
    expect(v.vim.cursor).toBe(v.text().indexOf('line10'));
  });

  it('j/k without a count use display lines when the host can measure them', () => {
    const calls: Array<[number, number]> = [];
    const v = vimOn('|abcdef\nxyz', { displayLines: true }, {
      displayMove: (pos, dir) => {
        calls.push([pos, dir]);
        return pos + 3;
      },
    });
    v.keys('j');
    expect(v.vim.cursor).toBe(3);
    v.keys('2j');
    expect(calls.length).toBe(1);
  });
});

describe('vim search', () => {
  it('/ prompts, then finds forward with wrap-around', () => {
    const v = vimOn('|foo bar foo baz');
    v.keys('/');
    expect(v.effects.at(-1)?.prompt).toEqual({ kind: '/', initial: '' });
    v.vim.searchAccept('foo');
    expect(v.vim.cursor).toBe(8);
    const fx = v.keys('n').effects.at(-1);
    expect(v.vim.cursor).toBe(0);
    expect(fx?.messages[0]?.key).toBe('vim.wrapBottom');
    v.keys('N');
    expect(v.vim.cursor).toBe(8);
  });

  it('? searches backward and n follows its direction', () => {
    const v = vimOn('foo bar foo |baz');
    v.keys('?');
    v.vim.searchAccept('foo');
    expect(v.vim.cursor).toBe(8);
    v.keys('n');
    expect(v.vim.cursor).toBe(0);
  });

  it('smartcase: lowercase ignores case, uppercase means it', () => {
    const v = vimOn('|x Foo foo');
    v.keys('/');
    v.vim.searchAccept('foo');
    expect(v.vim.cursor).toBe(2);
    v.keys('/');
    v.vim.searchAccept('Foo');
    expect(v.vim.cursor).toBe(2);
  });

  it('* and # search the word under the cursor, whole words only', () => {
    expect(run('|foo food foo', '*')).toBe('foo food |foo');
    expect(run('foo food |foo', '#')).toBe('|foo food foo');
    expect(run('|foo food foo', 'g*')).toBe('foo |food foo');
  });

  it('reports a pattern that is not there', () => {
    const v = vimOn('|abc');
    v.keys('/');
    const fx = v.vim.searchAccept('zzz');
    expect(fx.messages[0]).toMatchObject({ key: 'vim.notFound', level: 'error' });
    expect(v.vim.cursor).toBe(0);
  });

  it('d/pat deletes up to the match', () => {
    const v = vimOn('|one two three');
    v.keys('d/');
    v.vim.searchAccept('three');
    expect(v.show()).toBe('|three');
  });

  it('reads Vim magic: \\( \\) \\| groups, ( and | literal, \\< \\> word edges', () => {
    const v = vimOn('|a (b) cat concat');
    v.keys('/');
    v.vim.searchAccept('(b)');
    expect(v.vim.cursor).toBe(2);
    v.keys('/');
    v.vim.searchAccept('\\<cat\\>');
    expect(v.vim.cursor).toBe(6);
    v.keys('/');
    v.vim.searchAccept('\\(con\\|zz\\)cat');
    expect(v.vim.cursor).toBe(10);
  });
});

describe('vim marks', () => {
  it("m sets a mark, ' and ` go back to it", () => {
    expect(run('ab|c\ndef\n  ghi', "majj'a")).toBe('|abc\ndef\n  ghi');
    expect(run('ab|c\ndef\n  ghi', 'majj`a')).toBe('ab|c\ndef\n  ghi');
  });

  it("'' returns from a jump", () => {
    expect(run('a|bc\ndef\nghi', "G''")).toBe('|abc\ndef\nghi');
  });

  it('marks follow edits above them', () => {
    expect(run('abc\nde|f', 'mak' + 'O' + 'new<Esc>' + '`a')).toBe('new\nabc\nde|f');
  });

  it('an unset mark is an error and does not move', () => {
    const v = vimOn('a|bc');
    v.keys("'z");
    expect(v.vim.cursor).toBe(1);
    expect(v.effects.at(-1)?.messages[0]?.key).toBe('vim.markUnset');
  });
});

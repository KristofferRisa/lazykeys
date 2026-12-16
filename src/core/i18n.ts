/**
 * Every string LazyKeys shows a person lives in this one table, so a site in
 * another language overrides it with `messages: { ... }`. Placeholders are
 * `{name}`. Unknown keys fall back to English, then to the key itself.
 */
import { vimMessages } from './i18n-vim';

export { vimMessages };

export const defaultMessages = {
  // ---- modes, as the status line prints them
  'mode.normal': 'NORMAL',
  'mode.insert': 'INSERT',
  'mode.cmdline': 'COMMAND',
  'mode.hints': 'HINTS',
  // A text field's own Vim modes (lazykeys/vim).
  'mode.visual': 'VISUAL',
  'mode.visual-line': 'V-LINE',
  'mode.replace': 'REPLACE',

  ...vimMessages,

  // ---- :help sections
  'section.motion': 'Motion',
  'section.links': 'Links',
  'section.go': 'Go',
  'section.search': 'Search',
  'section.yank': 'Yank',
  'section.marks': 'Marks',
  'section.ui': 'UI',
  'section.lazykeys': 'LazyKeys',
  'section.leader': 'Leader',
  'section.other': 'Other',
  'section.commands': 'Command line',
  'section.leftAlone': 'Left alone on purpose',

  // ---- which-key group names
  'group.goto': 'goto',
  'group.yank': 'yank',
  'group.quit': 'quit',
  'group.prev': 'prev',
  'group.next': 'next',
  'group.leader': 'leader',
  'group.file': 'file/find',
  'group.git': 'git',
  'group.search': 'search',
  'group.ui': 'ui/toggle',
  'group.code': 'code',
  'group.buffer': 'buffer',
  'group.session': 'quit/session',

  // ---- key descriptions
  'key.down': 'Down a step (also Ctrl-E)',
  'key.up': 'Up a step (also Ctrl-Y)',
  'key.halfDown': 'Half a screen down (also Ctrl-D)',
  'key.halfUp': 'Half a screen up (also Ctrl-U)',
  'key.top': 'Top of the page — {count}gg is that percent',
  'key.bottom': 'Bottom — {count}G is that percent down',
  'key.percent': '{count}% down the page',
  'key.nextSection': 'Next heading',
  'key.prevSection': 'Previous heading',
  'key.back': 'Back in history',
  'key.forward': 'Forward in history',
  'key.reload': 'Reload',
  'key.field': 'Into the first text field (also i)',
  'key.hint': 'Hint every link in view, then type its label (also s)',
  'key.hintNewTab': 'Same, but open it in a new tab',
  'key.find': 'Find on this page',
  'key.findNext': 'Next match',
  'key.findPrev': 'Previous match',
  'key.cmdline': 'Command line — :help lists every command',
  'key.yankUrl': "This page's URL",
  'key.yankLink': 'Title and URL, as markdown',
  'key.help': 'This help',
  'key.quit': 'Turn LazyKeys off',
  'key.setMark': 'Set a mark here — uppercase marks span the site',
  'key.jumpMark': 'Jump to a mark',
  'key.explorer': 'Explorer',
  'key.buffers': 'Switch buffer',
  'key.recent': 'Recent pages',
  'key.outline': 'Outline of this page',
  'key.symbols': 'Goto symbol (outline)',
  'key.quickSettings': 'Quick settings',
  'key.history': 'Command history',
  'key.keymaps': 'Keymaps',
  'key.marks': 'Marks',
  'key.notifications': 'Notifications',
  'key.dismiss': 'Dismiss notifications',
  'key.hlsearch': 'Highlight matches',
  'key.statusline': 'Status line',
  'key.whichkey': 'This helper',
  'key.zen': 'Zen mode',
  'key.checkhealth': 'Checkhealth',
  'key.lazy': 'Lazy',
  'key.count': 'Before a motion, repeats it: 5j, 3}, 40%',

  // ---- ex command descriptions
  'cmd.help': 'The keymap and this list',
  'cmd.set': 'Read or change a setting — :set alone lists them',
  'cmd.quit': 'Turn LazyKeys off',
  'cmd.write': 'Nothing to write — settings save themselves',
  'cmd.wq': 'Write and quit, for the muscle memory',
  'cmd.explorer': 'The explorer, on the side',
  'cmd.outline': 'The headings of this page, on the side',
  'cmd.buffers': 'Pages visited this session',
  'cmd.options': 'The settings, in the sidebar',
  'cmd.zen': 'Hide everything but the content',
  'cmd.nohlsearch': 'Stop highlighting the last search',
  'cmd.marks': 'List the marks you have set',
  'cmd.messages': 'Everything LazyKeys has said',
  'cmd.history': 'The : and / lines you have run',
  'cmd.lazy': 'Every plugin loaded, and what it cost',
  'cmd.checkhealth': 'Whether everything LazyKeys leans on is here',
  'cmd.version': 'What this is',

  // ---- messages
  'msg.on': 'LazyKeys on',
  'msg.off': 'LazyKeys off',
  'msg.introTitle': 'LazyKeys',
  'msg.intro': 'Press {leader} for the map, ? for the manual, :q to leave.',
  'msg.noSections': 'no sections here',
  'msg.noField': 'nothing to type into on this page',
  'msg.yanked': 'yanked {what}',
  'msg.yankUrl': 'the URL',
  'msg.yankLink': 'a markdown link',
  'msg.clipboardFailed': 'could not reach the clipboard',
  'msg.markInvalid': 'marks are a-z (this page) and A-Z (site-wide)',
  'msg.markSet': 'mark {mark} set',
  'msg.markSetGlobal': 'mark {mark} set (site-wide)',
  'msg.markUnset': 'mark {mark} is not set',
  'msg.noMarks': "no marks set — m{a-z} sets one, '{a-z} jumps back",
  'msg.noHints': 'nothing to hint in view',
  'msg.hintsActive': 'Link hints: type a label, Escape to cancel',
  'msg.notFound': '/{pattern} — not found',
  'msg.searchPos': '/{pattern}  [{index}/{total}]',
  'msg.noMatches': 'no matches',
  'msg.noPrevSearch': 'no previous search',
  'msg.notCommand': 'E492: not an editor command: {name}',
  'msg.noHistory': 'no history yet',
  'msg.written': 'every setting is written the moment it changes',
  'msg.version': 'LazyKeys {version} — a keymap over a web page. Not actually vim.',
  'msg.unavailable': '{what} is not available',
  'msg.failed': '{what} failed',
  'msg.zenOn': 'zen mode — the page and nothing else',
  'msg.zenOff': 'zen mode off',
  'msg.toggled': '{label} {state}',
  'msg.on.short': 'on',
  'msg.off.short': 'off',

  // ---- :set
  'set.title': 'Options',
  'set.note': 'Set one with :set scroll=120, :set nostatusline, :set hlsearch! to flip it, or :set scroll? to ask.',
  'set.unknown': 'E518: unknown option: {name}',
  'set.invalid': 'E474: invalid argument: {arg}',
  'set.number': 'E521: number required after =: {arg}',
  'set.values': 'E474: invalid argument: {arg} — one of {values}',

  // ---- command line
  'cmdline.title': 'Cmdline',
  'cmdline.searchTitle': 'Search',
  'cmdline.label': 'Command line',
  'cmdline.searchLabel': 'Find on this page',
  'cmdline.completions': '{n} ⇥',
  'cmdline.matches': '{n} matches',
  'cmdline.noMatches': 'no matches',

  // ---- floats and pickers
  'float.close': 'Close',
  'foot.move': 'move',
  'foot.open': 'open',
  'foot.filter': 'filter',
  'foot.close': 'close',
  'foot.scroll': 'scroll',
  'foot.choose': 'choose',
  'foot.normal': 'normal mode',
  'picker.filter': 'Filter …',
  'picker.filterLabel': 'Filter the list',
  'picker.empty': 'No matches',
  'picker.count': '{n}/{total}',
  'help.title': 'Keymap',
  'help.intro':
    'Press {leader} and wait: every key that can follow it appears in the corner. That panel and this list are drawn from the same table the keys dispatch through, so neither can be out of date.',
  'pass.C-f': 'Native find stays native — / is here as well',
  'pass.C-k': 'The browser (or the page’s own palette) keeps it',
  'pass.meta': 'Every Cmd and Alt combination belongs to the browser',
  'messages.title': 'Messages',
  'messages.empty': 'Nothing has been said yet.',
  'marks.title': 'Marks',
  'marks.header': 'mark  line  page',
  'history.title': 'History',
  'lazy.title': 'Lazy',
  'lazy.summary': '{n} plugins loaded in {ms}ms',
  'lazy.detail': '{keys} keys · {commands} cmds',
  'lazy.disabled': 'disabled',
  'health.title': 'checkhealth',
  'health.ok': 'OK',
  'health.warn': 'WARNING',
  'health.error': 'ERROR',
  'health.core': 'lazykeys',
  'health.browser': 'browser',
  'health.enabled': 'LazyKeys is {state}',
  'health.leader': 'leader is {leader}',
  'health.keymap': 'keymap',
  'health.bindings': '{n} bindings',
  'health.commands': 'ex commands',
  'health.whichkey': 'which-key',
  'health.after': 'after {ms}ms',
  'health.storage': 'settings storage',
  'health.highlight': 'CSS Custom Highlight API',
  'health.highlightDetail': 'what / paints matches with — without it, n still jumps',
  'health.clipboard': 'clipboard',
  'health.clipboardDetail': 'yy and yt fall back to execCommand',
  'health.local': 'localStorage',
  'health.localDetail': 'where the settings live, with the default adapter',
  'health.session': 'sessionStorage',
  'health.sessionDetail': 'marks, buffers and : history',
  'health.motion': 'reduced motion',
  'health.motionDetail': 'smooth scrolling is forced off when this is set',

  // ---- which-key
  'whichkey.label': 'Keys after {seq}',

  // ---- sidebar
  'sidebar.label': 'Sidebar',
  'sidebar.filter': 'filter',
  'sidebar.filterLabel': 'Filter the list',
  'sidebar.loading': 'Loading…',
  'sidebar.empty': 'Nothing here.',
  'sidebar.noMatch': 'Nothing matches “{filter}”.',
  'sidebar.reloaded': '{source} reloaded',
  'sidebar.noSources': 'the sidebar has no sources',
  'sidebar.unknownSource': 'no sidebar source called {source}',
  'sidebar.textSetting': '{label} is text — :set {option}= changes it',
  'source.explorer': 'Explorer',
  'source.outline': 'Outline',
  'source.buffers': 'Buffers',
  'source.settings': 'Settings',

  // ---- status line
  'status.label': 'Status line',
  'status.home': 'main',

  // ---- settings rows
  'settings.group': 'LazyKeys',
  'setting.enabled': 'LazyKeys',
  'setting.enabled.help': 'The modal keymap over the whole page.',
  'setting.leader': 'Leader key',
  'setting.leader.help': 'The key that opens the helper: space, a comma or a backslash.',
  'setting.whichkey': 'Key helper',
  'setting.whichkey.help': 'Leave a prefix hanging and a panel lists everything that can follow it.',
  'setting.timeoutlen': 'Helper delay (ms)',
  'setting.timeoutlen.help':
    'How long a prefix waits before the helper appears, so a fluent gg never flashes a panel. The leader never waits.',
  'setting.cmdline': 'Command line',
  'setting.cmdline.help': '"popup" floats : and / over the page; "bottom" is the classic line along the edge.',
  'setting.sidebar': 'Sidebar side',
  'setting.sidebar.help': 'Which edge the sidebar opens on. The which-key panel takes the other corner.',
  'setting.notify': 'Notifications',
  'setting.notify.help': 'Messages also rise in the corner and fade. :messages has the log either way.',
  'setting.statusline': 'Status line',
  'setting.statusline.help': 'The bar along the bottom: mode, pending keys, search position and scroll position.',
  'setting.hintchars': 'Hint characters',
  'setting.hintchars.help': 'The alphabet f builds labels from.',
  'setting.scroll': 'Scroll step (px)',
  'setting.scroll.help': 'How far one j or k moves. Counts multiply it.',
  'setting.smoothscroll': 'Smooth scrolling',
  'setting.smoothscroll.help': 'Animate motions instead of landing on them. Off while reduced motion is asked for.',
  'setting.hlsearch': 'Highlight search matches',
  'setting.hlsearch.help': 'Paint every match of a / search, not just the current one.',
  'setting.ignorecase': 'Ignore case when searching',
  'setting.ignorecase.help': 'With smartcase: an uppercase letter in the pattern means you meant it.',
};

export type MessageKey = keyof typeof defaultMessages;
export type Messages = Record<MessageKey, string>;

/** What `messages` accepts: any subset of the defaults, plus plugins' own keys. */
export type MessageOverrides = Partial<Messages> & Record<string, string>;

export type Translate = (key: MessageKey | (string & {}), vars?: Record<string, string | number>) => string;

export function createTranslator(overrides: MessageOverrides = {}): Translate {
  const table: Record<string, string> = { ...defaultMessages, ...overrides };
  return (key, vars) => {
    const template = table[key] ?? key;
    if (!vars) return template;
    return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
      Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : whole,
    );
  };
}

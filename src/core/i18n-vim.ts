/**
 * The strings of `lazykeys/vim`, the Vim editor for text fields. A module of
 * their own, so that entry carries these and not the whole of
 * `defaultMessages` (which spreads them in: `i18n.ts` is still the one table).
 */
export const vimMessages = {
  'vim.notFound': 'E486: Pattern not found: {pattern}',
  'vim.searchCount': '{pattern}  [{index}/{total}]',
  'vim.wrapBottom': 'search hit BOTTOM, continuing at TOP',
  'vim.wrapTop': 'search hit TOP, continuing at BOTTOM',
  'vim.noPrevSearch': 'E35: No previous regular expression',
  'vim.noPrevSub': 'E35: No previous substitute',
  'vim.badPattern': 'E486: Invalid pattern: {pattern}',
  'vim.invalidRange': 'E16: Invalid range',
  'vim.markUnset': 'E20: Mark not set: {mark}',
  'vim.noIdentifier': 'E348: No string under cursor',
  'vim.emptyRegister': 'E353: Nothing in register {reg}',
  'vim.oldest': 'Already at oldest change',
  'vim.newest': 'Already at newest change',
  'vim.linesYanked': '{n} lines yanked',
  'vim.fewerLines': '{n} fewer lines',
  'vim.substituted': '{count} substitutions on {lines} lines',
  'vim.recording': 'recording @{reg}',
  'vim.recorded': '',
  'vim.notCommand': 'E492: Not an editor command: {name}',
  'vim.clipboardFailed': 'could not reach the clipboard',
  'vim.prompt.command': 'Command',
  'vim.prompt.search': 'Search forward',
  'vim.prompt.searchBack': 'Search backward',
  'vim.prompt.label': 'Vim command line',
};

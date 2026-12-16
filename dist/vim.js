/*! lazykeys v0.3.0 | MIT | https://github.com/KristofferRisa/lazykeys */

// src/core/i18n-vim.ts
var vimMessages = {
  "vim.notFound": "E486: Pattern not found: {pattern}",
  "vim.searchCount": "{pattern}  [{index}/{total}]",
  "vim.wrapBottom": "search hit BOTTOM, continuing at TOP",
  "vim.wrapTop": "search hit TOP, continuing at BOTTOM",
  "vim.noPrevSearch": "E35: No previous regular expression",
  "vim.noPrevSub": "E35: No previous substitute",
  "vim.badPattern": "E486: Invalid pattern: {pattern}",
  "vim.invalidRange": "E16: Invalid range",
  "vim.markUnset": "E20: Mark not set: {mark}",
  "vim.noIdentifier": "E348: No string under cursor",
  "vim.emptyRegister": "E353: Nothing in register {reg}",
  "vim.oldest": "Already at oldest change",
  "vim.newest": "Already at newest change",
  "vim.linesYanked": "{n} lines yanked",
  "vim.fewerLines": "{n} fewer lines",
  "vim.substituted": "{count} substitutions on {lines} lines",
  "vim.recording": "recording @{reg}",
  "vim.recorded": "",
  "vim.notCommand": "E492: Not an editor command: {name}",
  "vim.clipboardFailed": "could not reach the clipboard",
  "vim.prompt.command": "Command",
  "vim.prompt.search": "Search forward",
  "vim.prompt.searchBack": "Search backward",
  "vim.prompt.label": "Vim command line"
};

// src/core/keys.ts
var LEADER = "<leader>";
var NAMED = {
  leader: LEADER,
  space: "Space",
  spc: "Space",
  cr: "Enter",
  enter: "Enter",
  return: "Enter",
  esc: "Escape",
  escape: "Escape",
  tab: "Tab",
  bs: "Backspace",
  backspace: "Backspace",
  del: "Delete",
  delete: "Delete",
  up: "ArrowUp",
  down: "ArrowDown",
  left: "ArrowLeft",
  right: "ArrowRight",
  home: "Home",
  end: "End",
  pageup: "PageUp",
  pagedown: "PageDown",
  lt: "<",
  gt: ">",
  bar: "|",
  bslash: "\\"
};
function ctrlOf(rest) {
  const named = NAMED[rest.toLowerCase()];
  if (named && named !== LEADER) return "C-" + named;
  return "C-" + (rest.length === 1 ? rest.toLowerCase() : rest);
}
function normalizeToken(raw) {
  const token = raw.trim();
  if (token === "") return "Space";
  const bracket2 = /^<(.+)>$/.exec(token);
  if (bracket2 && bracket2[1]) {
    const inner = bracket2[1];
    const ctrl2 = /^[cC]-(.+)$/.exec(inner);
    if (ctrl2 && ctrl2[1]) return ctrlOf(ctrl2[1]);
    const named = NAMED[inner.toLowerCase()];
    return named ?? inner;
  }
  const ctrl = /^[cC]-(.+)$/.exec(token);
  if (ctrl && ctrl[1]) return ctrlOf(ctrl[1]);
  return token;
}
var VIM_ATTR = "data-lk-vim";
var VIM_MODE_ATTR = "data-lk-vim-mode";

// src/vim/text.ts
function lineStart(t, p) {
  if (p <= 0) return 0;
  return t.lastIndexOf("\n", p - 1) + 1;
}
function lineEnd(t, p) {
  const i = t.indexOf("\n", p);
  return i === -1 ? t.length : i;
}
function lineIndex(t, p) {
  let n = 0;
  const end = Math.min(p, t.length);
  for (let i = t.indexOf("\n"); i !== -1 && i < end; i = t.indexOf("\n", i + 1)) n++;
  return n;
}
function lineCount(t) {
  let n = 1;
  for (let i = t.indexOf("\n"); i !== -1; i = t.indexOf("\n", i + 1)) n++;
  return n;
}
function lineStartOf(t, n) {
  if (n <= 0) return 0;
  let p = 0;
  for (let k = 0; k < n; k++) {
    const i = t.indexOf("\n", p);
    if (i === -1) return p;
    p = i + 1;
  }
  return p;
}
function col(t, p) {
  return p - lineStart(t, p);
}
function lastCol(t, p) {
  const s = lineStart(t, p);
  return Math.max(s, lineEnd(t, p) - 1);
}
function clampNormal(t, p) {
  const q = Math.max(0, Math.min(p, t.length));
  return Math.min(q, lastCol(t, q));
}
var isBlank = (c) => c === " " || c === "	";
function firstNonBlank(t, p) {
  const s = lineStart(t, p);
  const e = lineEnd(t, p);
  let i = s;
  while (i < e && isBlank(t[i])) i++;
  return i >= e ? Math.max(s, e - 1) : i;
}
function indentOf(t, p) {
  const s = lineStart(t, p);
  let i = s;
  while (isBlank(t[i])) i++;
  return t.slice(s, i);
}
function isEmptyLine(t, p) {
  return lineStart(t, p) === lineEnd(t, p);
}
function isBlankLine(t, p) {
  const s = lineStart(t, p);
  const e = lineEnd(t, p);
  for (let i = s; i < e; i++) if (!isBlank(t[i])) return false;
  return true;
}
var WORD = /[\p{L}\p{N}_]/u;
function charClass(c, big = false) {
  if (c === void 0) return -1;
  if (c === " " || c === "	" || c === "\n" || c === "\r" || /\s/.test(c)) return 0;
  if (big) return 1;
  return WORD.test(c) ? 2 : 1;
}
function posAt(t, n, c, normal = true) {
  const s = lineStartOf(t, n);
  const e = lineEnd(t, s);
  const max = normal ? Math.max(s, e - 1) : e;
  return Math.min(s + Math.max(0, c), max);
}
function swapCase(s) {
  let out = "";
  for (const ch of s) {
    const up = ch.toUpperCase();
    out += ch === up ? ch.toLowerCase() : up;
  }
  return out;
}

// src/vim/search.ts
var ESCAPE = /[.*+?^${}()|[\]\\]/g;
var WORD_START = "(?<![\\p{L}\\p{N}_])";
var WORD_END = "(?![\\p{L}\\p{N}_])";
var escapeRegExp = (s) => s.replace(ESCAPE, "\\$&");
function translatePattern(pattern) {
  let caseFlag = null;
  let out = "";
  let mode = "magic";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "\\" && i + 1 < pattern.length) {
      const n = pattern[++i];
      if (n === "c") {
        caseFlag = "i";
        continue;
      }
      if (n === "C") {
        caseFlag = "";
        continue;
      }
      if (n === "v") {
        mode = "very";
        continue;
      }
      if (n === "V") {
        mode = "nomagic";
        continue;
      }
      if (n === "m" || n === "M") {
        mode = "magic";
        continue;
      }
      if (mode === "very") {
        out += n === "<" ? WORD_START : n === ">" ? WORD_END : "\\" + n;
        continue;
      }
      if (n === "<") out += WORD_START;
      else if (n === ">") out += WORD_END;
      else if (n === "(" || n === ")" || n === "|" || n === "+") out += n;
      else if (n === "=" || n === "?") out += "?";
      else if (n === "{") {
        const close = pattern.indexOf("}", i);
        const body = close === -1 ? "" : pattern.slice(i + 1, close).replace(/\\$/, "");
        if (close === -1) out += "\\{";
        else {
          out += body === "-" ? "*?" : body.startsWith("-") ? `{${body.slice(1)}}?` : `{${body}}`;
          i = close;
        }
      } else if (n === "a") out += "[A-Za-z]";
      else if (n === "n") out += "\\n";
      else if (n === "t") out += "\\t";
      else if (n === "_" && pattern[i + 1] === "s") {
        out += "\\s";
        i++;
      } else if (/[sSdDwWbB]/.test(n)) out += "\\" + n;
      else if (mode === "nomagic" && /[.*[\]^$~]/.test(n)) out += n === "~" ? "~" : n;
      else out += escapeRegExp(n);
      continue;
    }
    if (mode === "very") {
      out += c === "<" ? WORD_START : c === ">" ? WORD_END : c === "=" ? "?" : c;
      continue;
    }
    if (mode === "nomagic") {
      out += escapeRegExp(c);
      continue;
    }
    if ("()|+?{}".includes(c)) out += "\\" + c;
    else if (c === "[") {
      const close = findClassEnd(pattern, i);
      if (close === -1) out += "\\[";
      else {
        out += pattern.slice(i, close + 1);
        i = close;
      }
    } else out += c;
  }
  return { source: out, caseFlag };
}
function findClassEnd(p, open) {
  let i = open + 1;
  if (p[i] === "^") i++;
  if (p[i] === "]") i++;
  for (; i < p.length; i++) {
    if (p[i] === "\\") i++;
    else if (p[i] === "]") return i;
  }
  return -1;
}
function toRegExp(pattern, opts = {}) {
  const { source, caseFlag } = translatePattern(pattern);
  let insensitive;
  if (caseFlag !== null) insensitive = caseFlag === "i";
  else {
    const ic = opts.ignorecase ?? true;
    const sc = opts.smartcase ?? true;
    insensitive = ic && !(sc && /[A-Z]/.test(pattern.replace(/\\./g, "")));
  }
  const flags = "gm" + (insensitive ? "i" : "");
  try {
    return new RegExp(source, flags + "u");
  } catch {
    try {
      return new RegExp(source.split(WORD_START).join("\\b").split(WORD_END).join("\\b"), flags);
    } catch {
      return null;
    }
  }
}
function findMatch(text, re, from, backward) {
  const all = [];
  re.lastIndex = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    all.push({ index: m.index, length: m[0].length });
    if (m[0].length === 0) re.lastIndex++;
    if (all.length > 1e5) break;
  }
  if (!all.length) return null;
  if (!backward) {
    const next = all.find((m) => m.index > from);
    return next ? { ...next, wrapped: false } : { ...all[0], wrapped: true };
  }
  for (let k = all.length - 1; k >= 0; k--) {
    const m = all[k];
    if (m.index < from) return { ...m, wrapped: false };
  }
  return { ...all[all.length - 1], wrapped: true };
}
function wordAt(text, pos) {
  const isWord = (c) => !!c && /[\p{L}\p{N}_]/u.test(c);
  const end = text.indexOf("\n", pos) === -1 ? text.length : text.indexOf("\n", pos);
  let i = pos;
  while (i < end && !isWord(text[i])) i++;
  if (i >= end) {
    i = pos;
    while (i < end && /\s/.test(text[i])) i++;
    if (i >= end) return null;
    let j = i;
    while (j < end && !/\s/.test(text[j])) j++;
    return [i, j];
  }
  let s = i;
  while (s > 0 && isWord(text[s - 1])) s--;
  let e = i;
  while (e < end && isWord(text[e])) e++;
  return [s, e];
}

// src/vim/ex.ts
function parseRange(line2, st) {
  const cur = lineIndex(st.text, st.cursor);
  const last = lineCount(st.text) - 1;
  let i = 0;
  const s = line2;
  const address = () => {
    let base = null;
    const c = s[i];
    if (c === ".") {
      base = cur;
      i++;
    } else if (c === "$") {
      base = last;
      i++;
    } else if (c === "'" && s[i + 1]) {
      const pos = st.mark(s[i + 1]);
      if (pos === null) return "error";
      base = lineIndex(st.text, pos);
      i += 2;
    } else if (c && /\d/.test(c)) {
      let n = "";
      while (s[i] && /\d/.test(s[i])) n += s[i++];
      base = parseInt(n, 10) - 1;
    }
    while (s[i] === "+" || s[i] === "-") {
      const sign = s[i] === "+" ? 1 : -1;
      i++;
      let n = "";
      while (s[i] && /\d/.test(s[i])) n += s[i++];
      base = (base ?? cur) + sign * (n ? parseInt(n, 10) : 1);
    }
    return base;
  };
  while (s[i] === " " || s[i] === ":") i++;
  if (s[i] === "%") {
    i++;
    return { range: [0, last], rest: s.slice(i).trimStart() };
  }
  const a = address();
  if (a === "error") return { error: true };
  if (a === null) return { range: null, rest: s.slice(i).trimStart() };
  let b = a;
  if (s[i] === "," || s[i] === ";") {
    i++;
    b = address();
    if (b === "error") return { error: true };
    if (b === null) b = cur;
  }
  let from = Math.min(a, b);
  let to = Math.max(a, b);
  if (from < 0 || to > last) {
    from = Math.max(0, from);
    to = Math.min(last, to);
  }
  return { range: [from, to], rest: s.slice(i).trimStart() };
}
function splitSubstitute(arg) {
  const d = arg[0];
  if (!d || /[\w\s"|\\]/.test(d)) return null;
  const parts = [];
  let cur = "";
  let i = 1;
  for (; i < arg.length && parts.length < 2; i++) {
    const c = arg[i];
    if (c === "\\" && i + 1 < arg.length) {
      const n = arg[i + 1];
      cur += n === d ? n : c + n;
      i++;
    } else if (c === d) {
      parts.push(cur);
      cur = "";
    } else cur += c;
  }
  if (parts.length === 0) return { pattern: cur, replacement: null, flags: "" };
  if (parts.length === 1) return { pattern: parts[0], replacement: cur, flags: "" };
  return { pattern: parts[0], replacement: parts[1], flags: arg.slice(i).trim() };
}
function expandReplacement(rep, match, groups) {
  let out = "";
  let mode = null;
  let once = null;
  const emit = (s) => {
    for (const ch of s) {
      let c = ch;
      if (mode === "U") c = c.toUpperCase();
      else if (mode === "L") c = c.toLowerCase();
      if (once === "u") c = c.toUpperCase();
      else if (once === "l") c = c.toLowerCase();
      once = null;
      out += c;
    }
  };
  for (let i = 0; i < rep.length; i++) {
    const c = rep[i];
    if (c === "&") {
      emit(match);
      continue;
    }
    if (c !== "\\" || i + 1 >= rep.length) {
      emit(c);
      continue;
    }
    const n = rep[++i];
    if (n === "r" || n === "n") out += "\n";
    else if (n === "t") out += "	";
    else if (n === "0") emit(match);
    else if (/[1-9]/.test(n)) emit(groups[parseInt(n, 10) - 1] ?? "");
    else if (n === "u" || n === "l") once = n;
    else if (n === "U" || n === "L") mode = n;
    else if (n === "e" || n === "E") mode = null;
    else emit(n);
  }
  return out;
}
function substitute(st, range, sub) {
  const re = toRegExp(sub.pattern, {
    ...st.pattern,
    ...sub.flags.includes("i") ? { ignorecase: true, smartcase: false } : {},
    ...sub.flags.includes("I") ? { ignorecase: false } : {}
  });
  if (!re) return { kind: "error", message: "badPattern", detail: sub.pattern };
  const global = sub.flags.includes("g");
  const t = st.text;
  const startOff = lineStartOf(t, range[0]);
  const endOff = lineEnd(t, lineStartOf(t, range[1]));
  const lines = t.slice(startOff, endOff).split("\n");
  let count = 0;
  let changedLines = 0;
  let lastLine = -1;
  const out = lines.map((ln, k) => {
    let n = 0;
    re.lastIndex = 0;
    const replaced = ln.replace(global ? re : new RegExp(re.source, re.flags.replace("g", "")), (m, ...rest) => {
      n++;
      const groups = rest.slice(0, -2).filter((g) => typeof g === "string" || g === void 0);
      return expandReplacement(sub.replacement, m, groups);
    });
    if (n) {
      count += n;
      changedLines++;
      lastLine = k;
    }
    return replaced;
  });
  if (!count) return { kind: "error", message: "notFound", detail: sub.pattern };
  const joined = out.join("\n");
  const text = t.slice(0, startOff) + joined + t.slice(endOff);
  const before = out.slice(0, lastLine + 1).join("\n");
  const lastStart = startOff + before.length - out[lastLine].length;
  return { kind: "substitute", text, cursor: firstNonBlank(text, lastStart), count, lines: changedLines, sub };
}
function runEx(input, st) {
  const parsed = parseRange(input, st);
  if ("error" in parsed) return { kind: "error", message: "invalidRange" };
  const { range, rest } = parsed;
  if (!rest) return range ? { kind: "goto", line: range[1] } : { kind: "none" };
  const cur = lineIndex(st.text, st.cursor);
  const here = range ?? [cur, cur];
  const name = /^[a-zA-Z]+|^[&~]+/.exec(rest)?.[0] ?? "";
  const after = rest.slice(name.length);
  if (/^noh(l(s(e(a(r(c(h)?)?)?)?)?)?)?$/.test(name) && !range) return { kind: "noh" };
  const isSub = /^s(u(b(s(t(i(t(u(t(e)?)?)?)?)?)?)?)?)?$/.test(name);
  if (isSub || name === "&" || name === "&&") {
    const split = isSub ? splitSubstitute(after) : null;
    if (!split) {
      if (!st.lastSub) return { kind: "error", message: "noPrevious" };
      const flags2 = (name === "&&" ? st.lastSub.flags : "") + after.trim().replace(/&/g, st.lastSub.flags);
      return substitute(st, here, { ...st.lastSub, flags: flags2 });
    }
    const pattern = split.pattern || st.lastSearch;
    if (!pattern) return { kind: "error", message: "noPrevious" };
    let flags = split.flags;
    if (flags.startsWith("&") && st.lastSub) flags = st.lastSub.flags + flags.slice(1);
    return substitute(st, here, { pattern, replacement: split.replacement ?? "", flags });
  }
  const words = rest.trim().split(/\s+/);
  return { kind: "forward", name: words[0], argv: words.slice(1), line: rest.trim(), range };
}

// src/vim/motions.ts
function emptyAt(t, i) {
  return i <= t.length && (i === 0 || t[i - 1] === "\n") && (i === t.length || t[i] === "\n");
}
function wordForward(t, p, big) {
  const n = t.length;
  if (p >= n) return n;
  let i = p;
  const c0 = charClass(t[i], big);
  if (c0 !== 0) while (i < n && charClass(t[i], big) === c0) i++;
  while (i < n) {
    const c = t[i];
    if (c === "\n") {
      if (emptyAt(t, i + 1)) return i + 1;
      i++;
      continue;
    }
    if (charClass(c, big) === 0) {
      i++;
      continue;
    }
    break;
  }
  return i;
}
function wordEnd(t, p, big) {
  const n = t.length;
  let i = p + 1;
  while (i < n && charClass(t[i], big) === 0) i++;
  if (i >= n) return Math.max(0, n - 1);
  const k = charClass(t[i], big);
  while (i + 1 < n && charClass(t[i + 1], big) === k) i++;
  return i;
}
function wordBack(t, p, big) {
  let i = p - 1;
  while (i >= 0) {
    const c = t[i];
    if (c === "\n") {
      if (emptyAt(t, i)) return i;
      i--;
      continue;
    }
    if (charClass(c, big) === 0) {
      i--;
      continue;
    }
    break;
  }
  if (i < 0) return 0;
  const k = charClass(t[i], big);
  while (i > 0 && charClass(t[i - 1], big) === k) i--;
  return i;
}
function wordEndBack(t, p, big) {
  let i = p;
  const k0 = charClass(t[p], big);
  if (k0 > 0) while (i >= 0 && charClass(t[i], big) === k0) i--;
  else i = p - 1;
  while (i >= 0) {
    const c = t[i];
    if (c === "\n") {
      if (emptyAt(t, i)) return i;
      i--;
      continue;
    }
    if (charClass(c, big) === 0) {
      i--;
      continue;
    }
    break;
  }
  return Math.max(0, i);
}
function repeat(env, step) {
  let p = env.pos;
  for (let k = 0; k < env.count; k++) p = step(p);
  return p;
}
var w = (big) => (env) => {
  const t = env.text;
  if (env.operator === "c" && charClass(t[env.pos], big) > 0) {
    let p2 = env.pos;
    for (let k = 0; k < env.count; k++) {
      const atEnd = charClass(t[p2 + 1], big) !== charClass(t[p2], big);
      p2 = k === 0 && atEnd ? p2 : wordEnd(t, p2, big);
    }
    return { pos: p2, inclusive: true };
  }
  let p = env.pos;
  for (let k = 0; k < env.count; k++) {
    const next = wordForward(t, p, big);
    if (env.operator && k === env.count - 1 && next < t.length && lineIndex(t, next) > lineIndex(t, p) && !emptyAt(t, p)) {
      return { pos: Math.max(env.pos, lineEnd(t, p)) };
    }
    p = next;
  }
  return { pos: p };
};
function vertical(env, delta) {
  const t = env.text;
  const line2 = lineIndex(t, env.pos);
  const last = lineCount(t) - 1;
  const target = Math.max(0, Math.min(last, line2 + delta));
  if (target === line2) return null;
  const c = env.want === Infinity ? Infinity : env.want;
  const s = lineStartOf(t, target);
  const pos = c === Infinity ? lastCol(t, s) : posAt(t, target, c, true);
  return { pos, linewise: true, keepWant: true };
}
function toLine(t, n) {
  const last = lineCount(t) - 1;
  const target = Math.max(0, Math.min(last, n));
  return { pos: firstNonBlank(t, lineStartOf(t, target)), linewise: true, jump: true };
}
function nonBlankDown(env, delta) {
  const r = vertical({ ...env, want: 0 }, delta);
  if (!r) return null;
  return { pos: firstNonBlank(env.text, r.pos), linewise: true };
}
function findChar(t, p, cmd, ch, count, repeating = false) {
  const s = lineStart(t, p);
  const e = lineEnd(t, p);
  const forward = cmd === "f" || cmd === "t";
  const till = cmd === "t" || cmd === "T";
  let i = p;
  for (let k = 0; k < count; k++) {
    let from = forward ? i + 1 : i - 1;
    if (till && repeating && k === 0) from += forward ? 1 : -1;
    let found2 = -1;
    if (forward) {
      for (let j = from; j < e; j++) if (t[j] === ch) {
        found2 = j;
        break;
      }
    } else {
      for (let j = from; j >= s; j--) if (t[j] === ch) {
        found2 = j;
        break;
      }
    }
    if (found2 === -1) return null;
    i = found2;
  }
  if (till) i += forward ? -1 : 1;
  return i;
}
var BRACKETS = { "(": ")", "[": "]", "{": "}", ")": "(", "]": "[", "}": "{" };
function matchBracket(t, p) {
  const e = lineEnd(t, p);
  let i = p;
  while (i < e && !BRACKETS[t[i]]) i++;
  if (i >= e) return null;
  const open = t[i];
  const close = BRACKETS[open];
  const forward = "([{".includes(open);
  let depth = 0;
  for (let j = i; forward ? j < t.length : j >= 0; j += forward ? 1 : -1) {
    if (t[j] === open) depth++;
    else if (t[j] === close && --depth === 0) return j;
  }
  return null;
}
function paragraph(env, forward) {
  const t = env.text;
  const last = lineCount(t) - 1;
  let line2 = lineIndex(t, env.pos);
  const empty = (n) => isEmptyLine(t, lineStartOf(t, n));
  for (let k = 0; k < env.count; k++) {
    if (forward) {
      while (line2 < last && empty(line2)) line2++;
      while (line2 < last && !empty(line2)) line2++;
    } else {
      while (line2 > 0 && empty(line2)) line2--;
      while (line2 > 0 && !empty(line2)) line2--;
    }
  }
  if (forward && line2 === last && !empty(line2)) return { pos: Math.max(0, t.length - 1), inclusive: true, jump: true };
  return { pos: lineStartOf(t, line2), jump: true };
}
var left = (env) => {
  const s = lineStart(env.text, env.pos);
  const pos = Math.max(s, env.pos - env.count);
  return pos === env.pos ? null : { pos };
};
var right = (env) => {
  const t = env.text;
  const max = env.operator ? lineEnd(t, env.pos) : lastCol(t, env.pos);
  const pos = Math.min(max, env.pos + env.count);
  return pos === env.pos ? null : { pos };
};
var wrapLeft = (env) => {
  let p = env.pos;
  for (let k = 0; k < env.count && p > 0; k++) {
    p--;
    if (env.text[p] === "\n" && !env.operator && !isEmptyLine(env.text, p)) p = clampNormal(env.text, p);
  }
  return p === env.pos ? null : { pos: p };
};
var wrapRight = (env) => {
  const t = env.text;
  let p = env.pos;
  for (let k = 0; k < env.count && p < t.length; k++) {
    if (!env.operator && p >= lastCol(t, p)) {
      const next = lineEnd(t, p) + 1;
      if (next > t.length) break;
      p = next;
    } else p++;
  }
  return p === env.pos ? null : { pos: p };
};
var MOTIONS = {
  h: left,
  ArrowLeft: left,
  l: right,
  ArrowRight: right,
  Backspace: wrapLeft,
  " ": wrapRight,
  j: (env) => vertical(env, env.count),
  ArrowDown: (env) => vertical(env, env.count),
  "C-n": (env) => vertical(env, env.count),
  "C-j": (env) => vertical(env, env.count),
  k: (env) => vertical(env, -env.count),
  ArrowUp: (env) => vertical(env, -env.count),
  "C-p": (env) => vertical(env, -env.count),
  gj: (env) => vertical(env, env.count),
  gk: (env) => vertical(env, -env.count),
  "+": (env) => nonBlankDown(env, env.count),
  Enter: (env) => nonBlankDown(env, env.count),
  "-": (env) => nonBlankDown(env, -env.count),
  _: (env) => {
    const r = env.count > 1 ? nonBlankDown(env, env.count - 1) : null;
    return { pos: r ? r.pos : firstNonBlank(env.text, env.pos), linewise: true };
  },
  w: w(false),
  W: w(true),
  b: (env) => ({ pos: repeat(env, (p) => wordBack(env.text, p, false)) }),
  B: (env) => ({ pos: repeat(env, (p) => wordBack(env.text, p, true)) }),
  e: (env) => ({ pos: repeat(env, (p) => wordEnd(env.text, p, false)), inclusive: true }),
  E: (env) => ({ pos: repeat(env, (p) => wordEnd(env.text, p, true)), inclusive: true }),
  ge: (env) => ({ pos: repeat(env, (p) => wordEndBack(env.text, p, false)), inclusive: true }),
  gE: (env) => ({ pos: repeat(env, (p) => wordEndBack(env.text, p, true)), inclusive: true }),
  "0": (env) => ({ pos: lineStart(env.text, env.pos), want: 0 }),
  Home: (env) => ({ pos: lineStart(env.text, env.pos), want: 0 }),
  g0: (env) => ({ pos: lineStart(env.text, env.pos), want: 0 }),
  "^": (env) => ({ pos: firstNonBlank(env.text, env.pos) }),
  "g^": (env) => ({ pos: firstNonBlank(env.text, env.pos) }),
  $: (env) => {
    const t = env.text;
    let p = env.pos;
    if (env.count > 1) {
      const r = vertical({ ...env, want: 0 }, env.count - 1);
      if (!r) return null;
      p = r.pos;
    }
    const s = lineStart(t, p);
    const e = lineEnd(t, p);
    if (env.operator && e === s) return { pos: s, want: Infinity };
    return { pos: env.operator ? e - 1 : lastCol(t, p), inclusive: true, want: Infinity };
  },
  End: (env) => MOTIONS.$(env),
  "g$": (env) => MOTIONS.$(env),
  g_: (env) => {
    const t = env.text;
    let p = env.pos;
    if (env.count > 1) {
      const r = vertical({ ...env, want: 0 }, env.count - 1);
      if (!r) return null;
      p = r.pos;
    }
    const s = lineStart(t, p);
    let e = lineEnd(t, p) - 1;
    while (e > s && (t[e] === " " || t[e] === "	")) e--;
    return { pos: Math.max(s, e), inclusive: true };
  },
  "|": (env) => ({ pos: Math.min(lineStart(env.text, env.pos) + env.count - 1, lastCol(env.text, env.pos)) }),
  gg: (env) => toLine(env.text, env.hasCount ? env.count - 1 : 0),
  G: (env) => toLine(env.text, env.hasCount ? env.count - 1 : lineCount(env.text) - 1),
  "{": (env) => paragraph(env, false),
  "}": (env) => paragraph(env, true),
  "%": (env) => {
    if (env.hasCount) {
      const n = Math.ceil(env.count * lineCount(env.text) / 100) - 1;
      return toLine(env.text, n);
    }
    const p = matchBracket(env.text, env.pos);
    return p === null ? null : { pos: p, inclusive: true, jump: true };
  },
  f: (env) => found(env, "f"),
  F: (env) => found(env, "F"),
  t: (env) => found(env, "t"),
  T: (env) => found(env, "T"),
  H: (env) => screen(env, "H"),
  M: (env) => screen(env, "M"),
  L: (env) => screen(env, "L")
};
function found(env, cmd) {
  if (!env.arg || env.arg.length !== 1) return null;
  const p = findChar(env.text, env.pos, cmd, env.arg, env.count);
  if (p === null) return null;
  return { pos: p, inclusive: cmd === "f" || cmd === "t" };
}
function screen(env, which) {
  const t = env.text;
  const span = env.visibleLines?.() ?? [0, lineCount(t) - 1];
  const [top, bottom] = span;
  const n = which === "H" ? top + env.count - 1 : which === "L" ? bottom - env.count + 1 : Math.floor((top + bottom) / 2);
  const line2 = Math.max(top, Math.min(bottom, n));
  return { pos: firstNonBlank(t, lineStartOf(t, line2)), linewise: true, jump: true };
}

// src/vim/operators.ts
function rangeText(t, r) {
  const s = t.slice(r.start, r.end);
  return r.linewise ? s + "\n" : s;
}
function deleteEdit(t, r) {
  if (!r.linewise) return { edit: { start: r.start, end: r.end, text: "" }, cursor: () => r.start };
  if (r.end < t.length) {
    return { edit: { start: r.start, end: r.end + 1, text: "" }, cursor: (a) => firstNonBlank(a, Math.min(r.start, a.length)) };
  }
  const start = Math.max(0, r.start - 1);
  return { edit: { start, end: r.end, text: "" }, cursor: (a) => firstNonBlank(a, lineStart(a, Math.min(start, a.length))) };
}
function shiftEdit(t, r, dir, times, sw, expandtab) {
  const block = t.slice(r.start, r.end);
  const unit = expandtab ? " ".repeat(sw) : "	";
  const out = block.split("\n").map((ln) => {
    if (dir > 0) return ln.length ? unit.repeat(times) + ln : ln;
    let width = 0;
    let i = 0;
    const limit = sw * times;
    while (i < ln.length && isBlank(ln[i]) && width < limit) {
      width += ln[i] === "	" ? sw : 1;
      i++;
    }
    return ln.slice(i);
  });
  return { start: r.start, end: r.end, text: out.join("\n") };
}
function caseEdit(t, r, op) {
  const s = t.slice(r.start, r.end);
  const text = op === "gu" ? s.toLowerCase() : op === "gU" ? s.toUpperCase() : swapCase(s);
  return { start: r.start, end: r.end, text };
}
function joinEdit(t, p, n, spaces) {
  const first = lineStart(t, p);
  let end = lineEnd(t, p);
  if (end >= t.length) return null;
  let out = t.slice(first, end);
  let cursor = first;
  for (let k = 1; k < Math.max(2, n); k++) {
    if (end >= t.length) break;
    const nextStart = end + 1;
    const nextEnd = lineEnd(t, nextStart);
    let next = t.slice(nextStart, nextEnd);
    let sep = "";
    if (spaces) {
      next = next.replace(/^[ \t]+/, "");
      sep = next === "" || out === "" || isBlank(out[out.length - 1]) || next[0] === ")" ? "" : " ";
    }
    cursor = first + out.length;
    out += sep + next;
    end = nextEnd;
  }
  return { edit: { start: first, end, text: out }, cursor };
}
function putEdit(t, pos, text, linewise, before, count, after = false) {
  const n = Math.max(1, count);
  if (linewise) {
    const body2 = (text.endsWith("\n") ? text : text + "\n").repeat(n);
    if (before) {
      const at3 = lineStart(t, pos);
      const cursor2 = after ? at3 + body2.length : firstNonBlank(body2, 0) + at3;
      return { edit: { start: at3, end: at3, text: body2 }, cursor: cursor2 };
    }
    const le = lineEnd(t, pos);
    if (le >= t.length) {
      const ins = "\n" + body2.slice(0, -1);
      const cursor2 = after ? le + ins.length : le + 1 + firstNonBlank(body2, 0);
      return { edit: { start: le, end: le, text: ins }, cursor: cursor2 };
    }
    const at2 = le + 1;
    return { edit: { start: at2, end: at2, text: body2 }, cursor: after ? at2 + body2.length : at2 + firstNonBlank(body2, 0) };
  }
  const body = text.repeat(n);
  const onEmpty = lineStart(t, pos) === lineEnd(t, pos);
  const at = before || onEmpty || pos >= t.length ? pos : pos + 1;
  let cursor;
  if (after) cursor = at + body.length;
  else if (body.includes("\n")) cursor = at;
  else cursor = at + Math.max(0, body.length - 1);
  return { edit: { start: at, end: at, text: body }, cursor };
}
function continuation(t, p, markdown, above = false) {
  const indent = indentOf(t, p);
  if (!markdown) return indent;
  const ln = t.slice(lineStart(t, p) + indent.length, lineEnd(t, p));
  const task = /^([-*+]) \[[ xX]\] \S/.exec(ln);
  if (task) return `${indent}${task[1]} [ ] `;
  const bullet = /^([-*+]) \S/.exec(ln);
  if (bullet) return `${indent}${bullet[1]} `;
  const num = /^(\d+)([.)]) \S/.exec(ln);
  if (num) return `${indent}${parseInt(num[1], 10) + (above ? 0 : 1)}${num[2]} `;
  const q = /^(>+ ?)\S/.exec(ln);
  if (q) return indent + q[1];
  return indent;
}

// src/vim/registers.ts
var VALID = /^[a-zA-Z0-9"\-_+*.:/]$/;
var Registers = class {
  constructor() {
    this.store = /* @__PURE__ */ new Map();
    /** The register `"` points at. */
    this.unnamed = "0";
  }
  static valid(name) {
    return VALID.test(name);
  }
  get(name = '"') {
    const key = name === '"' ? this.unnamed : name.toLowerCase();
    return this.store.get(key) ?? null;
  }
  /** Read-only registers the engine fills: `.` (last insert), `:` (last ex), `/` (last search). */
  setSpecial(name, text) {
    this.store.set(name, { text, linewise: false });
  }
  /**
   * Store what a yank or delete took. With no register named, a yank goes to
   * `0`, a delete of a line or more shifts the `1`–`9` ring, and a smaller
   * delete goes to `-`; the unnamed register follows each.
   */
  put(name, value, kind) {
    if (name === "_") return;
    if (name && name !== '"') {
      if (/^[A-Z]$/.test(name)) {
        const key = name.toLowerCase();
        const prev = this.store.get(key);
        let merged = value;
        if (prev) {
          const linewise = prev.linewise || value.linewise;
          const line2 = (r) => linewise && !r.text.endsWith("\n") ? r.text + "\n" : r.text;
          merged = { text: line2(prev) + line2(value), linewise };
        }
        this.store.set(key, merged);
        this.unnamed = key;
        return;
      }
      this.store.set(name, value);
      this.unnamed = name;
      if (kind === "delete" && name !== "+" && name !== "*") this.shift(value);
      return;
    }
    if (kind === "yank") {
      this.store.set("0", value);
      this.unnamed = "0";
      return;
    }
    if (value.linewise || value.text.includes("\n")) {
      this.shift(value);
      this.unnamed = "1";
    } else {
      this.store.set("-", value);
      this.unnamed = "-";
    }
  }
  shift(value) {
    for (let i = 9; i > 1; i--) {
      const prev = this.store.get(String(i - 1));
      if (prev) this.store.set(String(i), prev);
    }
    this.store.set("1", value);
  }
};

// src/vim/textobjects.ts
function word(big) {
  return (t, pos, count, around) => {
    const s0 = lineStart(t, pos);
    const e0 = lineEnd(t, pos);
    if (s0 === e0) return around ? null : { start: pos, end: pos };
    const run = (p) => {
      const k = charClass(t[p], big);
      let a = p;
      let b = p + 1;
      const s = lineStart(t, p);
      const e = lineEnd(t, p);
      while (a > s && charClass(t[a - 1], big) === k) a--;
      while (b < e && charClass(t[b], big) === k) b++;
      return [a, b];
    };
    let [start, end] = run(pos);
    const blank = (p) => p < e0 && charClass(t[p], big) === 0;
    if (!around) {
      for (let k = 1; k < count && end < e0; k++) end = run(end)[1];
      return { start, end };
    }
    if (charClass(t[pos], big) === 0) {
      for (let k = 0; k < count && end < e0; k++) {
        if (k > 0) end = run(end)[1];
        if (end < e0) end = run(end)[1];
      }
      return { start, end };
    }
    let trailing = false;
    for (let k = 0; k < count; k++) {
      if (k > 0 && end < e0) end = run(end)[1];
      trailing = blank(end);
      if (trailing) end = run(end)[1];
    }
    if (!trailing && start > s0 && charClass(t[start - 1], big) === 0) {
      const [a] = run(start - 1);
      if (a > s0) start = a;
    }
    return { start, end };
  };
}
function quote(q) {
  return (t, pos, _count, around) => {
    const s = lineStart(t, pos);
    const e = lineEnd(t, pos);
    const marks = [];
    for (let i = s; i < e; i++) if (t[i] === q && t[i - 1] !== "\\") marks.push(i);
    let open = -1;
    let close = -1;
    for (let k = 0; k + 1 < marks.length; k += 2) {
      const a = marks[k];
      const b = marks[k + 1];
      if (pos >= a && pos <= b) {
        open = a;
        close = b;
        break;
      }
      if (a > pos && open === -1) {
        open = a;
        close = b;
        break;
      }
    }
    if (open === -1) return null;
    if (!around) return { start: open + 1, end: close };
    let start = open;
    let end = close + 1;
    if (isBlank(t[end])) while (isBlank(t[end])) end++;
    else while (start > s && isBlank(t[start - 1])) start--;
    return { start, end };
  };
}
function bracket(open, close) {
  return (t, pos, count, around) => {
    let a = -1;
    let need = count;
    let depth = 0;
    let i = pos - 1;
    if (t[pos] === open) {
      a = pos;
      need--;
    }
    for (; need > 0 && i >= 0; i--) {
      if (t[i] === close) depth++;
      else if (t[i] === open) {
        if (depth === 0) {
          a = i;
          need--;
        } else depth--;
      }
    }
    if (need > 0) return null;
    if (a === -1) return null;
    depth = 0;
    let b = -1;
    for (let i2 = a; i2 < t.length; i2++) {
      if (t[i2] === open) depth++;
      else if (t[i2] === close && --depth === 0) {
        b = i2;
        break;
      }
    }
    if (b === -1) return null;
    if (around) return { start: a, end: b + 1 };
    let start = a + 1;
    let end = b;
    if (t[start] === "\n") {
      start++;
      const ls = lineStart(t, end);
      let onlyBlank = true;
      for (let i2 = ls; i2 < end; i2++) if (!isBlank(t[i2])) onlyBlank = false;
      if (onlyBlank && ls > start) return { start, end: ls, linewise: true };
    }
    return { start, end };
  };
}
var paragraph2 = (t, pos, count, around) => {
  const last = lineCount(t) - 1;
  const blank = (n) => isBlankLine(t, lineStartOf(t, n));
  let first = lineIndex(t, pos);
  const kind = blank(first);
  while (first > 0 && blank(first - 1) === kind) first--;
  let end = lineIndex(t, pos);
  const runEnd = (n) => {
    const k = blank(n);
    while (n < last && blank(n + 1) === k) n++;
    return n;
  };
  end = runEnd(end);
  for (let k = 1; k < count && end < last; k++) end = runEnd(end + 1);
  if (around) {
    if (end < last) end = runEnd(end + 1);
    else if (!kind) {
      while (first > 0 && blank(first - 1)) first--;
    }
  }
  const start = lineStartOf(t, first);
  const stop = lineEnd(t, lineStartOf(t, end));
  return { start, end: Math.min(t.length, stop + 1), linewise: true };
};
var line = (t, pos, _count, around) => {
  const s = lineStart(t, pos);
  const e = lineEnd(t, pos);
  if (around) return { start: s, end: e };
  let a = s;
  let b = e;
  while (a < b && isBlank(t[a])) a++;
  const marker = /^(?:[-*+] \[[ xX]\] |[-*+] |\d+[.)] |> ?|#{1,6} )/.exec(t.slice(a, b));
  if (marker) a += marker[0].length;
  while (b > a && isBlank(t[b - 1])) b--;
  return { start: a, end: b };
};
function emphasis(ch) {
  return (t, pos, _count, around) => {
    const s = lineStart(t, pos);
    const e = lineEnd(t, pos);
    const runs = [];
    for (let i = s; i < e; i++) {
      if (t[i] !== ch) continue;
      let j = i;
      while (j < e && t[j] === ch) j++;
      runs.push([i, j]);
      i = j - 1;
    }
    for (let k = 0; k + 1 < runs.length; k += 2) {
      const [a, a2] = runs[k];
      const [b, b2] = runs[k + 1];
      if (pos >= a && pos < b2 || a > pos) return around ? { start: a, end: b2 } : { start: a2, end: b };
    }
    return null;
  };
}
var TEXT_OBJECTS = {
  w: word(false),
  W: word(true),
  '"': quote('"'),
  "'": quote("'"),
  "`": quote("`"),
  "(": bracket("(", ")"),
  ")": bracket("(", ")"),
  b: bracket("(", ")"),
  "[": bracket("[", "]"),
  "]": bracket("[", "]"),
  "{": bracket("{", "}"),
  "}": bracket("{", "}"),
  B: bracket("{", "}"),
  "<": bracket("<", ">"),
  ">": bracket("<", ">"),
  p: paragraph2,
  l: line,
  "*": emphasis("*"),
  _: emphasis("_"),
  "~": emphasis("~")
};
function textObject(t, pos, key, count) {
  const around = key[0] === "a";
  const fn = TEXT_OBJECTS[key.slice(1)];
  if (!fn || key[0] !== "a" && key[0] !== "i") return null;
  return fn(t, pos, Math.max(1, count), around);
}

// src/vim/parse.ts
var OPERATORS = /* @__PURE__ */ new Set(["d", "c", "y", ">", "<", "g~", "gu", "gU"]);
var LINE_KEYS = {
  d: ["d"],
  c: ["c"],
  y: ["y"],
  ">": [">"],
  "<": ["<"],
  "g~": ["~", "g~"],
  gu: ["u", "gu"],
  gU: ["U", "gU"]
};
var STATEFUL_MOTIONS = ["n", "N", "*", "#", "g*", "g#", ";", ",", "'", "`", "/", "?"];
var MOTION_KEYS = /* @__PURE__ */ new Set([...Object.keys(MOTIONS), ...STATEFUL_MOTIONS]);
var MOTION_ARG = /* @__PURE__ */ new Set(["f", "F", "t", "T", "'", "`"]);
var NORMAL_ACTIONS = /* @__PURE__ */ new Set([
  "i",
  "a",
  "I",
  "A",
  "o",
  "O",
  "gi",
  "gI",
  "Insert",
  "v",
  "V",
  "gv",
  "x",
  "X",
  "s",
  "S",
  "D",
  "C",
  "Y",
  "Delete",
  "p",
  "P",
  "gp",
  "gP",
  "r",
  "R",
  "J",
  "gJ",
  "~",
  "u",
  "C-r",
  ".",
  ":",
  "&",
  "m",
  "q",
  "@",
  "zz",
  "z.",
  "zt",
  "zEnter",
  "zb",
  "z-",
  "C-d",
  "C-u",
  "C-e",
  "C-y",
  "C-f",
  "C-b",
  "ZZ",
  "ZQ",
  "Escape",
  "C-[",
  "C-c"
]);
var VISUAL_ACTIONS = /* @__PURE__ */ new Set([
  "d",
  "x",
  "X",
  "D",
  "Delete",
  "c",
  "s",
  "C",
  "S",
  "R",
  "y",
  "Y",
  ">",
  "<",
  "~",
  "u",
  "U",
  "g~",
  "gu",
  "gU",
  "J",
  "gJ",
  "r",
  "p",
  "P",
  "o",
  "O",
  "v",
  "V",
  "gv",
  ":",
  "I",
  "A",
  "zz",
  "z.",
  "zt",
  "zEnter",
  "zb",
  "z-",
  "C-d",
  "C-u",
  "C-e",
  "C-y",
  "C-f",
  "C-b",
  "Escape",
  "C-[",
  "C-c"
]);
var ACTION_ARG = /* @__PURE__ */ new Set(["r", "m", "@"]);
var PREFIX = /* @__PURE__ */ new Set(["g", "z", "Z"]);
var CANCEL = /* @__PURE__ */ new Set(["Escape", "C-[", "C-c"]);
function parse(keys, visual, recording) {
  let i = 0;
  let reg = null;
  const more = { kind: "more" };
  const fail = { kind: "fail" };
  if (keys[0] === '"') {
    if (keys.length < 2) return more;
    reg = keys[1];
    if (!Registers.valid(reg)) return fail;
    i = 2;
  }
  const digits = () => {
    let s = "";
    while (i < keys.length && /^[0-9]$/.test(keys[i]) && !(s === "" && keys[i] === "0")) s += keys[i++];
    return s;
  };
  const token = () => {
    const k = keys[i];
    if (k === void 0) return null;
    if (PREFIX.has(k)) {
      const k2 = keys[i + 1];
      if (k2 === void 0) return null;
      i += 2;
      return k + k2;
    }
    i += 1;
    return k;
  };
  const c1 = digits();
  if (i >= keys.length) return more;
  if (CANCEL.has(keys[i]) && (reg !== null || c1 !== "")) return fail;
  const build = (fields, c2 = "") => {
    const n1 = c1 ? parseInt(c1, 10) : 1;
    const n2 = c2 ? parseInt(c2, 10) : 1;
    return {
      kind: "cmd",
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
        ...fields
      }
    };
  };
  const argument = () => {
    const a = keys[i];
    if (a === void 0) return more;
    if (CANCEL.has(a)) return fail;
    i++;
    if (a === "Enter") return "\n";
    if (a === "Tab") return "	";
    if (a === "Space") return " ";
    return a.length === 1 ? a : fail;
  };
  if (visual) {
    const k = keys[i];
    if (k === "i" || k === "a") {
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
    if (tok === "r") {
      const a = argument();
      return typeof a === "string" ? build({ action: tok, arg: a }) : a;
    }
    return build({ action: tok });
  }
  if (!visual && OPERATORS.has(tok)) {
    const c2 = digits();
    if (i >= keys.length) return more;
    const k = keys[i];
    if (k === "i" || k === "a") {
      if (keys.length < i + 2) return more;
      const obj = k + keys[i + 1];
      i += 2;
      return TEXT_OBJECTS[obj.slice(1)] ? build({ op: tok, obj }, c2) : fail;
    }
    const t2 = token();
    if (t2 === null) return more;
    if (LINE_KEYS[tok]?.includes(t2)) return build({ op: tok, motion: "line" }, c2);
    if (!MOTION_KEYS.has(t2)) return fail;
    if (MOTION_ARG.has(t2)) {
      const a = argument();
      return typeof a === "string" ? build({ op: tok, motion: t2, arg: a }, c2) : a;
    }
    return build({ op: tok, motion: t2 }, c2);
  }
  if (MOTION_KEYS.has(tok)) {
    if (MOTION_ARG.has(tok)) {
      const a = argument();
      return typeof a === "string" ? build({ motion: tok, arg: a }) : a;
    }
    return build({ motion: tok });
  }
  if (!visual && NORMAL_ACTIONS.has(tok)) {
    if (ACTION_ARG.has(tok) || tok === "q" && !recording) {
      const a = argument();
      return typeof a === "string" ? build({ action: tok, arg: a }) : a;
    }
    return build({ action: tok });
  }
  i = start;
  return fail;
}

// src/vim/engine.ts
var CANCEL2 = /* @__PURE__ */ new Set(["Escape", "C-[", "C-c"]);
var MAX_COUNT = 1e4;
function blankEffects() {
  return {
    handled: true,
    changed: false,
    inputType: null,
    beforeChange: false,
    undo: 0,
    redo: 0,
    scroll: null,
    prompt: null,
    ex: null,
    clipboardWrite: null,
    clipboardRead: null,
    messages: [],
    noh: false
  };
}
function keysToText(keys) {
  return keys.map((k) => {
    if (k.length === 1) return k;
    if (k === "Escape") return "\x1B";
    if (k === "Enter") return "\n";
    if (k === "Tab") return "	";
    if (k === "Backspace") return "\b";
    const ctrl = /^C-([a-z])$/.exec(k);
    if (ctrl) return String.fromCharCode(ctrl[1].charCodeAt(0) - 96);
    if (k === "C-[") return "\x1B";
    return "";
  }).join("");
}
function textToKeys(text) {
  return [...text].map((c) => {
    if (c === "\x1B") return "Escape";
    if (c === "\n") return "Enter";
    if (c === "	") return "Tab";
    if (c === "\b") return "Backspace";
    const code = c.charCodeAt(0);
    if (code >= 1 && code <= 26) return "C-" + String.fromCharCode(code + 96);
    return c;
  });
}
var VimEngine = class {
  constructor(opts = {}, env = {}) {
    this.opts = opts;
    this.env = env;
    this.text = "";
    /** The cursor; in visual mode, the moving end of the selection. */
    this.cursor = 0;
    /** Visual mode's fixed end. */
    this.anchor = 0;
    this.mode = "normal";
    this.registers = new Registers();
    this.marks = /* @__PURE__ */ new Map();
    this.want = 0;
    this.pending = [];
    this.fx = blankEffects();
    this.lastFind = null;
    this.lastSearch = null;
    this.lastSub = null;
    this.lastChange = null;
    this.session = null;
    this.lastVisual = null;
    this.undoStack = [];
    this.redoStack = [];
    this.cmdSnap = { text: "", cursor: 0 };
    this.snapTaken = false;
    this.groupOpen = false;
    this.recording = null;
    this.lastMacro = null;
    this.dotDepth = 0;
    this.macroDepth = 0;
    this.escPrev = null;
    this.pendingSearch = null;
    this.pendingPut = null;
    this.sticky = false;
  }
  // -------------------------------------------------------------------------
  // The adapter's side
  // -------------------------------------------------------------------------
  /** Adopt text changed outside the engine (typing, the host's toolbar, paste). */
  setText(text) {
    if (text === this.text) return;
    this.applyDiff(text, false);
    this.cursor = Math.min(this.cursor, text.length);
    this.anchor = Math.min(this.anchor, text.length);
  }
  /** Adopt a selection made outside the engine (the mouse, the host). */
  setSelection(start, end, backward = false) {
    const t = this.text;
    start = Math.max(0, Math.min(start, t.length));
    end = Math.max(start, Math.min(end, t.length));
    this.sticky = false;
    if (this.mode === "insert" || this.mode === "replace") {
      this.cursor = backward ? start : end;
      return;
    }
    const wide = end - start > 1 || end - start === 1 && t[start] === "\n";
    if (!wide) {
      if (this.mode !== "normal") this.exitVisual();
      this.cursor = clampNormal(t, start);
      this.want = col(t, this.cursor);
      return;
    }
    if (this.mode === "normal") this.mode = "visual";
    this.anchor = backward ? end - 1 : start;
    this.cursor = backward ? start : end - 1;
  }
  /** The textarea selection that draws the current state. */
  selection(block = true) {
    const t = this.text;
    const c = this.cursor;
    if (this.mode === "visual" || this.mode === "visual-line") {
      const a = Math.min(this.anchor, c);
      const b = Math.max(this.anchor, c);
      const backward = c < this.anchor;
      if (this.mode === "visual-line") return { start: lineStart(t, a), end: Math.min(t.length, lineEnd(t, b) + 1), backward };
      return { start: a, end: Math.min(t.length, b + 1), backward };
    }
    if (this.mode === "normal" && block && c < t.length && t[c] !== "\n") return { start: c, end: c + 1, backward: false };
    return { start: c, end: c, backward: false };
  }
  /** Keys typed so far toward a command (`2d`, `"a`), as Vim's showcmd. */
  pendingKeys() {
    return this.pending.map((k) => k === " " ? "␣" : k.length > 1 ? `<${k}>` : k).join("");
  }
  /** The register a macro is being recorded into. */
  recordingInto() {
    return this.recording?.reg ?? null;
  }
  /** Switch mode from outside (the host's `setMode`). */
  setMode(mode) {
    this.fx = blankEffects();
    this.pending = [];
    if (mode === this.mode) return this.fx;
    if (this.mode === "insert" || this.mode === "replace") this.exitInsert();
    if (this.mode === "visual" || this.mode === "visual-line") this.exitVisual();
    this.beginCommand();
    if (mode === "insert" || mode === "replace") this.enterInsert(this.cursor, null, 1, mode);
    else if (mode === "visual" || mode === "visual-line") {
      this.anchor = this.cursor;
      this.mode = mode;
    }
    return this.fx;
  }
  /** One key token (`'a'`, `'A'`, `' '`, `'Escape'`, `'C-r'`, `'Enter'`). */
  feed(key) {
    this.fx = blankEffects();
    this.beginCommand();
    this.feedKey(key);
    if (this.mode === "normal") this.cursor = clampNormal(this.text, this.cursor);
    return this.fx;
  }
  /** The `/` or `?` prompt was accepted. */
  searchAccept(pattern) {
    this.fx = blankEffects();
    this.beginCommand();
    const ps = this.pendingSearch;
    this.pendingSearch = null;
    if (!ps) return this.fx;
    const pat = pattern || this.lastSearch?.pattern;
    if (!pat) {
      this.msg("vim.noPrevSearch", void 0, "error");
      return this.fx;
    }
    this.lastSearch = { pattern: pat, backward: ps.kind === "?" };
    this.registers.setSpecial("/", pat);
    const cmd = { ...ps.cmd, motion: "n" };
    const r = this.searchMotion(cmd.count, false);
    if (r) {
      if (cmd.op) this.applyOperator(cmd.op, this.rangeFromMotion(this.cursor, r, cmd.op), cmd);
      else this.moveTo(r);
    }
    if (this.mode === "normal") this.cursor = clampNormal(this.text, this.cursor);
    return this.fx;
  }
  searchCancel() {
    this.pendingSearch = null;
  }
  /** The `:` prompt was accepted. */
  exAccept(line2) {
    this.fx = blankEffects();
    this.beginCommand();
    this.registers.setSpecial(":", line2);
    this.runExLine(line2);
    if (this.mode === "normal") this.cursor = clampNormal(this.text, this.cursor);
    return this.fx;
  }
  /** The clipboard answered a `"+p`; null when it could not be read. */
  completePaste(text) {
    this.fx = blankEffects();
    this.beginCommand();
    const pp = this.pendingPut;
    this.pendingPut = null;
    if (!pp) return this.fx;
    const reg = text === null ? this.registers.get("+") : { text, linewise: text.endsWith("\n") && text.length > 0 };
    if (!reg) {
      this.msg("vim.emptyRegister", { reg: "+" }, "error");
      return this.fx;
    }
    if (pp.range) this.putOverRange(pp.range, reg, pp.cmd);
    else this.putRegister(pp.cmd, reg);
    this.cursor = clampNormal(this.text, this.cursor);
    return this.fx;
  }
  // -------------------------------------------------------------------------
  // The loop
  // -------------------------------------------------------------------------
  beginCommand() {
    this.cmdSnap = { text: this.text, cursor: this.cursor };
    this.snapTaken = false;
  }
  feedKey(key) {
    if (this.recording && !this.macroDepth && !this.dotDepth) this.recording.keys.push(key);
    if (this.mode === "insert") return this.feedInsert(key);
    if (this.mode === "replace") return this.feedReplace(key);
    this.pending.push(key);
    const visual = this.mode === "visual" || this.mode === "visual-line";
    const r = parse(this.pending, visual, !!this.recording);
    if (r.kind === "more") return;
    const was = this.pending;
    this.pending = [];
    if (r.kind === "fail") {
      this.fx.handled = was.length > 1 || key.length === 1;
      return;
    }
    const cmd = r.cmd;
    cmd.count = Math.min(cmd.count, MAX_COUNT);
    if (visual) this.visualCommand(cmd);
    else this.execute(cmd);
  }
  execute(cmd) {
    if (cmd.action) return this.action(cmd);
    if (cmd.op) return this.operate(cmd);
    if (cmd.motion) return this.move(cmd);
  }
  msg(key, vars, level) {
    const m = { key };
    if (vars) m.vars = vars;
    if (level) m.level = level;
    this.fx.messages.push(m);
  }
  get typing() {
    return this.dotDepth > 0 || this.macroDepth > 0;
  }
  // -------------------------------------------------------------------------
  // Text changes, marks and undo
  // -------------------------------------------------------------------------
  replace(start, end, ins, inputType = "insertReplacementText") {
    if (start === end && ins === "") return;
    if (!this.snapTaken && !this.groupOpen) {
      this.snapTaken = true;
      this.fx.beforeChange = true;
      if (!this.opts.externalUndo) {
        this.undoStack.push(this.cmdSnap);
        if (this.undoStack.length > 500) this.undoStack.shift();
        this.redoStack = [];
      }
    }
    this.text = this.text.slice(0, start) + ins + this.text.slice(end);
    this.shiftMarks(start, end, ins.length);
    this.marks.set(".", start);
    this.fx.changed = true;
    this.fx.inputType = this.fx.inputType ?? inputType;
  }
  edit(e, inputType) {
    this.replace(e.start, e.end, e.text, inputType);
  }
  shiftMarks(start, end, inserted) {
    const delta = inserted - (end - start);
    for (const [k, p] of this.marks) {
      if (p >= end) this.marks.set(k, p + delta);
      else if (p > start) this.marks.set(k, Math.min(p, start + inserted));
    }
  }
  /** Make the text `next` with one replacement (the common prefix and suffix stay). */
  applyDiff(next, asEdit, inputType) {
    const a = this.text;
    let p = 0;
    const max = Math.min(a.length, next.length);
    while (p < max && a[p] === next[p]) p++;
    let s = 0;
    while (s < max - p && a[a.length - 1 - s] === next[next.length - 1 - s]) s++;
    if (asEdit) this.replace(p, a.length - s, next.slice(p, next.length - s), inputType);
    else {
      this.text = next;
      this.shiftMarks(p, a.length - s, next.length - s - p);
    }
  }
  undo(count, redo) {
    if (this.opts.externalUndo) {
      if (redo) this.fx.redo += count;
      else this.fx.undo += count;
      return;
    }
    const from = redo ? this.redoStack : this.undoStack;
    const to = redo ? this.undoStack : this.redoStack;
    for (let k = 0; k < count; k++) {
      const snap = from.pop();
      if (!snap) {
        this.msg(redo ? "vim.newest" : "vim.oldest");
        break;
      }
      to.push({ text: this.text, cursor: this.cursor });
      this.groupOpen = true;
      this.applyDiff(snap.text, true, redo ? "historyRedo" : "historyUndo");
      this.groupOpen = false;
      this.cursor = clampNormal(this.text, snap.cursor);
    }
    this.want = col(this.text, this.cursor);
  }
  // -------------------------------------------------------------------------
  // Motions
  // -------------------------------------------------------------------------
  motion(cmd, op) {
    const key = cmd.motion;
    const t = this.text;
    switch (key) {
      case "n":
      case "N":
        return this.searchMotion(cmd.count, key === "N");
      case "*":
      case "#":
      case "g*":
      case "g#":
        return this.star(cmd.count, key);
      case ";":
      case ",": {
        const lf = this.lastFind;
        if (!lf) return null;
        const flip = { f: "F", F: "f", t: "T", T: "t" };
        const c = key === "," ? flip[lf.cmd] : lf.cmd;
        const p = findChar(t, this.cursor, c, lf.ch, cmd.count, true);
        return p === null ? null : { pos: p, inclusive: c === "f" || c === "t" };
      }
      case "'":
      case "`": {
        const name = cmd.arg;
        const p = this.marks.get(name === "`" ? "'" : name);
        if (p === void 0) {
          this.msg("vim.markUnset", { mark: name }, "error");
          return null;
        }
        const pos = Math.min(p, t.length);
        return key === "'" ? { pos: firstNonBlank(t, pos), linewise: true, jump: true } : { pos, jump: true };
      }
    }
    const display = key === "gj" || key === "gk" || (key === "j" || key === "k") && !cmd.hasCount && this.opts.displayLines !== false;
    if (display && !op && this.env.displayMove) {
      const p = this.env.displayMove(this.cursor, key.endsWith("j") ? 1 : -1, cmd.count, this.sticky);
      if (p !== null) {
        this.sticky = true;
        return { pos: p, keepWant: true };
      }
    }
    const fn = MOTIONS[key];
    if (!fn) return null;
    const env = {
      text: t,
      pos: this.cursor,
      want: this.want,
      count: cmd.count,
      hasCount: cmd.hasCount,
      operator: op
    };
    if (cmd.arg !== null) env.arg = cmd.arg;
    if (this.env.visibleLines) env.visibleLines = () => this.env.visibleLines?.() ?? null;
    const r = fn(env);
    if (r && "fFtT".includes(key) && cmd.arg) this.lastFind = { cmd: key, ch: cmd.arg };
    return r;
  }
  searchMotion(count, reverse) {
    const ls = this.lastSearch;
    if (!ls) {
      this.msg("vim.noPrevSearch", void 0, "error");
      return null;
    }
    const re = toRegExp(ls.pattern, ls.exact ? { ignorecase: this.opts.ignorecase ?? true, smartcase: false } : this.opts);
    if (!re) {
      this.msg("vim.badPattern", { pattern: ls.pattern }, "error");
      return null;
    }
    const backward = ls.backward !== reverse;
    let p = this.cursor;
    let wrapped = false;
    for (let k = 0; k < count; k++) {
      const m = findMatch(this.text, re, p, backward);
      if (!m) {
        this.msg("vim.notFound", { pattern: ls.pattern }, "error");
        return null;
      }
      p = m.index;
      wrapped = wrapped || m.wrapped;
    }
    if (wrapped) this.msg(backward ? "vim.wrapTop" : "vim.wrapBottom", void 0, "warn");
    else {
      let total = 0;
      let index = 0;
      re.lastIndex = 0;
      for (let m = re.exec(this.text); m && total < 1e4; m = re.exec(this.text)) {
        total++;
        if (m.index === p) index = total;
        if (m[0].length === 0) re.lastIndex++;
      }
      this.msg("vim.searchCount", { pattern: (backward ? "?" : "/") + ls.pattern, index, total });
    }
    return { pos: p, jump: true };
  }
  star(count, key) {
    const w2 = wordAt(this.text, this.cursor);
    if (!w2) {
      this.msg("vim.noIdentifier", void 0, "error");
      return null;
    }
    const word2 = this.text.slice(w2[0], w2[1]);
    const keyword = /^[\p{L}\p{N}_]+$/u.test(word2);
    const whole = keyword && !key.startsWith("g");
    const pattern = whole ? `\\<${word2}\\>` : "\\V" + word2.replace(/\\/g, "\\\\");
    this.lastSearch = { pattern, backward: key.endsWith("#"), exact: true };
    this.registers.setSpecial("/", pattern);
    const at = this.cursor;
    this.cursor = w2[0];
    const r = this.searchMotion(count, false);
    this.cursor = at;
    return r;
  }
  moveTo(r) {
    if (r.jump) this.marks.set("'", this.cursor);
    this.cursor = r.pos;
    if (this.mode === "normal") this.cursor = clampNormal(this.text, this.cursor);
    if (r.want !== void 0) this.want = r.want;
    else if (!r.keepWant) this.want = col(this.text, this.cursor);
  }
  move(cmd) {
    if (cmd.motion === "/" || cmd.motion === "?") return this.startSearch(cmd);
    const r = this.motion(cmd, null);
    if (!r?.keepWant) this.sticky = false;
    if (r) this.moveTo(r);
  }
  startSearch(cmd) {
    const kind = cmd.motion;
    this.pendingSearch = { cmd, kind };
    this.fx.prompt = { kind, initial: "" };
  }
  // -------------------------------------------------------------------------
  // Operators
  // -------------------------------------------------------------------------
  rangeFromMotion(from, r, op) {
    const t = this.text;
    let a = Math.min(from, r.pos);
    let b = Math.max(from, r.pos);
    if (r.linewise) return { start: lineStart(t, a), end: lineEnd(t, b), linewise: true };
    if (r.inclusive) return { start: a, end: Math.min(t.length, b + 1), linewise: false };
    if (b > a && col(t, b) === 0 && lineIndex(t, b) > lineIndex(t, a)) {
      let onlyBlanks = true;
      for (let i = lineStart(t, a); i < a; i++) if (!isBlank(t[i])) onlyBlanks = false;
      if (onlyBlanks) return { start: lineStart(t, a), end: b - 1, linewise: true };
      b -= 1;
    }
    if (op === "d" && lineIndex(t, a) !== lineIndex(t, b)) {
      let before = true;
      for (let i = lineStart(t, a); i < a; i++) if (!isBlank(t[i])) before = false;
      let after = true;
      for (let i = b; i < lineEnd(t, b); i++) if (!isBlank(t[i])) after = false;
      if (before && after && b === lineEnd(t, b)) return { start: lineStart(t, a), end: lineEnd(t, b), linewise: true };
    }
    a = Math.max(0, a);
    return { start: a, end: b, linewise: false };
  }
  objectRange(obj, count) {
    const r = textObject(this.text, this.cursor, obj, count);
    if (!r) return null;
    if (!r.linewise) return { start: r.start, end: r.end, linewise: false };
    const end = this.text[r.end - 1] === "\n" ? r.end - 1 : r.end;
    return { start: lineStart(this.text, r.start), end: Math.max(end, lineStart(this.text, r.start)), linewise: true };
  }
  operate(cmd) {
    const op = cmd.op;
    const t = this.text;
    let range = null;
    if (cmd.obj) range = this.objectRange(cmd.obj, cmd.count);
    else if (cmd.motion === "line") {
      const first = lineIndex(t, this.cursor);
      const last = Math.min(lineCount(t) - 1, first + cmd.count - 1);
      range = { start: lineStartOf(t, first), end: lineEnd(t, lineStartOf(t, last)), linewise: true };
    } else if (cmd.motion === "/" || cmd.motion === "?") return this.startSearch(cmd);
    else {
      const r = this.motion(cmd, op);
      if (!r) {
        if (op === "c" && ["l", " ", "w", "W", "e", "E"].includes(cmd.motion)) {
          this.enterInsert(this.cursor, cmd, 1);
        }
        return;
      }
      range = this.rangeFromMotion(this.cursor, r, op);
      if (r.jump) this.marks.set("'", this.cursor);
    }
    if (!range) return;
    this.applyOperator(op, range, cmd);
  }
  applyOperator(op, range, cmd, times = 1) {
    const t = this.text;
    const reg = cmd.reg;
    const lines = lineIndex(t, range.end) - lineIndex(t, range.start) + 1;
    switch (op) {
      case "y": {
        this.yank(range, reg);
        if (range.linewise) {
          const first = lineIndex(t, range.start);
          if (lineIndex(t, this.cursor) !== first) this.cursor = posAt(t, first, col(t, this.cursor));
          if (lines > 2) this.msg("vim.linesYanked", { n: lines });
        } else this.cursor = range.start;
        this.want = col(this.text, this.cursor);
        return;
      }
      case "d": {
        this.storeDelete(range, reg);
        const d = deleteEdit(t, range);
        this.edit(d.edit, "deleteContentForward");
        this.cursor = d.cursor(this.text);
        if (range.linewise && lines > 2) this.msg("vim.fewerLines", { n: lines });
        break;
      }
      case "c": {
        this.storeDelete(range, reg);
        if (range.linewise) {
          const indent = /^[ \t]*/.exec(t.slice(range.start, range.end))?.[0] ?? "";
          this.replace(range.start, range.end, indent, "deleteContentForward");
          this.enterInsert(range.start + indent.length, cmd, 1);
        } else {
          this.replace(range.start, range.end, "", "deleteContentForward");
          this.enterInsert(range.start, cmd, 1);
        }
        return;
      }
      case ">":
      case "<": {
        this.edit(shiftEdit(t, range.linewise ? range : { ...range, start: lineStart(t, range.start), end: lineEnd(t, range.end) }, op === ">" ? 1 : -1, times, this.opts.shiftwidth ?? 2, this.opts.expandtab ?? true));
        this.cursor = firstNonBlank(this.text, lineStart(this.text, Math.min(range.start, this.text.length)));
        break;
      }
      case "g~":
      case "gu":
      case "gU": {
        this.edit(caseEdit(t, range, op));
        if (!range.linewise || lineIndex(t, this.cursor) !== lineIndex(t, range.start)) this.cursor = range.start;
        break;
      }
    }
    this.want = col(this.text, this.cursor);
    this.recordChange({ cmd });
  }
  yank(range, reg) {
    const text = rangeText(this.text, range);
    const value = { text, linewise: range.linewise };
    this.registers.put(reg, value, "yank");
    if (reg === "+" || reg === "*" || this.opts.clipboard !== false && (reg === null || reg === '"')) this.fx.clipboardWrite = text;
  }
  storeDelete(range, reg) {
    const value = { text: rangeText(this.text, range), linewise: range.linewise };
    this.registers.put(reg, value, "delete");
    if (reg === "+" || reg === "*") this.fx.clipboardWrite = value.text;
  }
  recordChange(change) {
    if (this.dotDepth > 0) return;
    this.lastChange = change;
  }
  // -------------------------------------------------------------------------
  // Insert and replace
  // -------------------------------------------------------------------------
  enterInsert(pos, cmd, repeat2, mode = "insert", lineUnit = null) {
    this.cursor = Math.max(0, Math.min(pos, this.text.length));
    this.mode = mode;
    let snapAtStart = false;
    if (!this.snapTaken) {
      this.snapTaken = true;
      snapAtStart = true;
      this.fx.beforeChange = true;
      if (!this.opts.externalUndo) {
        this.undoStack.push({ text: this.text, cursor: this.cursor });
        this.redoStack = [];
      }
    }
    this.groupOpen = true;
    this.escPrev = null;
    this.session = {
      start: this.cursor,
      before: this.text,
      cmd,
      repeat: repeat2,
      lineUnit,
      snapAtStart,
      originals: [],
      typed: ""
    };
  }
  exitInsert() {
    const s = this.session;
    const wasReplace = this.mode === "replace";
    this.session = null;
    this.mode = "normal";
    if (!s) {
      this.groupOpen = false;
      return;
    }
    let typed = s.typed;
    let back = 0;
    if (!wasReplace) {
      const a = s.before;
      const b = this.text;
      let suf = 0;
      const capS = Math.min(a.length - s.start, b.length);
      while (suf < capS && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
      let pre = 0;
      const capP = Math.min(a.length - suf, b.length - suf);
      while (pre < capP && a[pre] === b[pre]) pre++;
      const removed = a.length - suf - pre;
      typed = b.slice(pre, b.length - suf);
      back = removed > 0 && pre + removed === s.start ? removed : 0;
    }
    if (s.repeat > 1 && typed) {
      const unit = s.lineUnit !== null ? "\n" + s.lineUnit + typed : typed;
      const at = s.lineUnit !== null ? lineEnd(this.text, this.cursor) : this.cursor;
      const more = unit.repeat(s.repeat - 1);
      this.replace(at, at, more, "insertText");
      this.cursor = at + more.length;
    }
    this.registers.setSpecial(".", typed);
    if (s.cmd) {
      const change = { cmd: s.cmd };
      if (s.visual) change.visual = s.visual;
      if (wasReplace) change.replace = typed;
      else change.insert = { text: typed, back };
      this.recordChange(change);
    }
    this.marks.set("^", this.cursor);
    if (this.cursor > lineStart(this.text, this.cursor)) this.cursor--;
    this.cursor = clampNormal(this.text, this.cursor);
    this.want = col(this.text, this.cursor);
    this.groupOpen = false;
    if (s.snapAtStart && this.text === s.before && !this.opts.externalUndo) {
      const top = this.undoStack[this.undoStack.length - 1];
      if (top && top.text === this.text) this.undoStack.pop();
    }
  }
  insertAt(text) {
    this.replace(this.cursor, this.cursor, text, "insertText");
    this.cursor += text.length;
  }
  /** The engine types for itself while replaying. */
  typeKey(key) {
    const t = this.text;
    if (key.length === 1) this.insertAt(key);
    else if (key === "Enter") this.insertAt("\n");
    else if (key === "Tab") this.insertAt("	");
    else if (key === "Backspace") {
      if (this.cursor > 0) {
        this.replace(this.cursor - 1, this.cursor, "", "deleteContentBackward");
        this.cursor--;
      }
    } else if (key === "Delete") {
      if (this.cursor < t.length) this.replace(this.cursor, this.cursor + 1, "", "deleteContentForward");
    } else if (key === "ArrowLeft") this.cursor = Math.max(0, this.cursor - 1);
    else if (key === "ArrowRight") this.cursor = Math.min(t.length, this.cursor + 1);
    else return false;
    return true;
  }
  feedInsert(key) {
    if (CANCEL2.has(key) && key !== "C-c") {
      this.exitInsert();
      return;
    }
    const map = this.opts.escapeMap;
    if (map && map.length === 2) {
      const now = (this.opts.now ?? Date.now)();
      const prev = this.escPrev;
      this.escPrev = null;
      if (prev && key === map[1] && now - prev.time <= (this.opts.escapeTimeout ?? 300) && this.cursor === prev.pos + 1 && this.text[prev.pos] === map[0]) {
        this.replace(prev.pos, prev.pos + 1, "", "deleteContentBackward");
        this.cursor = prev.pos;
        this.exitInsert();
        return;
      }
      if (key === map[0]) this.escPrev = { time: now, pos: this.cursor };
    }
    if (key === "C-w") {
      const t = this.text;
      const ls = lineStart(t, this.cursor);
      let i = this.cursor;
      if (i === ls) {
        if (i > 0) this.replace(i - 1, i, "", "deleteWordBackward");
        this.cursor = Math.max(0, i - 1);
        return;
      }
      while (i > ls && isBlank(t[i - 1])) i--;
      const word2 = (c) => !!c && /[\p{L}\p{N}_]/u.test(c);
      if (i > ls && word2(t[i - 1])) while (i > ls && word2(t[i - 1])) i--;
      else if (i > ls) while (i > ls && !word2(t[i - 1]) && !isBlank(t[i - 1])) i--;
      this.replace(i, this.cursor, "", "deleteWordBackward");
      this.cursor = i;
      return;
    }
    if (this.typing && this.typeKey(key)) return;
    this.fx.handled = false;
  }
  feedReplace(key) {
    const s = this.session;
    if (CANCEL2.has(key) && key !== "C-c") {
      this.exitInsert();
      return;
    }
    if (!s) return;
    if (key === "Backspace") {
      if (this.cursor > s.start) {
        this.cursor--;
        const orig = s.originals.pop();
        if (orig !== void 0) this.replace(this.cursor, this.cursor + 1, orig, "deleteContentBackward");
        s.typed = s.typed.slice(0, -1);
      } else if (this.cursor > lineStart(this.text, this.cursor)) this.cursor--;
      return;
    }
    const ch = key === "Enter" ? "\n" : key === "Tab" ? "	" : key === " " ? " " : key.length === 1 ? key : null;
    if (ch === null) {
      this.fx.handled = false;
      return;
    }
    this.overwrite(ch, s);
  }
  overwrite(ch, s) {
    const t = this.text;
    if (ch !== "\n" && this.cursor < lineEnd(t, this.cursor)) {
      s.originals.push(t[this.cursor]);
      this.replace(this.cursor, this.cursor + 1, ch, "insertReplacementText");
    } else {
      s.originals.push("");
      this.replace(this.cursor, this.cursor, ch, "insertText");
    }
    this.cursor++;
    s.typed += ch;
  }
  // -------------------------------------------------------------------------
  // Normal-mode commands
  // -------------------------------------------------------------------------
  action(cmd) {
    const t = this.text;
    const c = this.cursor;
    const a = cmd.action;
    const sugar = (op, motion) => this.operate({ ...cmd, action: null, op, motion });
    switch (a) {
      case "i":
      case "Insert":
        return this.enterInsert(c, cmd, cmd.count);
      case "a":
        return this.enterInsert(c < lineEnd(t, c) ? c + 1 : c, cmd, cmd.count);
      case "I": {
        let i = lineStart(t, c);
        while (i < lineEnd(t, c) && isBlank(t[i])) i++;
        return this.enterInsert(i, cmd, cmd.count);
      }
      case "gI":
        return this.enterInsert(lineStart(t, c), cmd, cmd.count);
      case "A":
        return this.enterInsert(lineEnd(t, c), cmd, cmd.count);
      case "gi":
        return this.enterInsert(Math.min(this.marks.get("^") ?? c, t.length), cmd, cmd.count);
      case "o": {
        const le = lineEnd(t, c);
        const cont = continuation(t, c, this.opts.markdown !== false);
        this.replace(le, le, "\n" + cont, "insertParagraph");
        return this.enterInsert(le + 1 + cont.length, cmd, cmd.count, "insert", cont);
      }
      case "O": {
        const ls = lineStart(t, c);
        const cont = continuation(t, c, this.opts.markdown !== false, true);
        this.replace(ls, ls, cont + "\n", "insertParagraph");
        return this.enterInsert(ls + cont.length, cmd, cmd.count, "insert", cont);
      }
      case "v":
      case "V":
        this.anchor = c;
        this.mode = a === "v" ? "visual" : "visual-line";
        return;
      case "gv": {
        const lv = this.lastVisual;
        if (!lv) return;
        this.anchor = Math.min(lv.anchor, Math.max(0, t.length - 1));
        this.cursor = Math.min(lv.head, Math.max(0, t.length - 1));
        this.mode = lv.mode;
        return;
      }
      case "x":
      case "Delete":
        return sugar("d", "l");
      case "X":
        return sugar("d", "h");
      case "s":
        return sugar("c", "l");
      case "S":
        return sugar("c", "line");
      case "D":
        return sugar("d", "$");
      case "C":
        return sugar("c", "$");
      case "Y":
        return sugar("y", "$");
      case "p":
      case "P":
      case "gp":
      case "gP":
        return this.put(cmd);
      case "r":
        return this.replaceChars(cmd);
      case "R":
        return this.enterInsert(c, cmd, 1, "replace");
      case "J":
      case "gJ": {
        const j = joinEdit(t, c, cmd.count, a === "J");
        if (!j) return;
        this.edit(j.edit, "insertReplacementText");
        this.cursor = j.cursor;
        this.want = col(this.text, this.cursor);
        return this.recordChange({ cmd });
      }
      case "~": {
        const end = Math.min(lineEnd(t, c), c + cmd.count);
        if (end <= c) return;
        this.edit(caseEdit(t, { start: c, end, linewise: false }, "g~"));
        this.cursor = Math.min(end, lastCol(this.text, c));
        this.want = col(this.text, this.cursor);
        return this.recordChange({ cmd });
      }
      case "u":
        return this.undo(cmd.count, false);
      case "C-r":
        return this.undo(cmd.count, true);
      case ".":
        return this.repeatChange(cmd);
      case ":":
        this.fx.prompt = { kind: ":", initial: cmd.hasCount ? cmd.count === 1 ? "." : `.,.+${cmd.count - 1}` : "" };
        return;
      case "&":
        this.runExLine("&");
        return this.recordChange({ cmd });
      case "m": {
        const name = cmd.arg;
        if (/^[a-zA-Z'`<>[\]]$/.test(name)) this.marks.set(name === "`" ? "'" : name, c);
        return;
      }
      case "q":
        return this.record(cmd);
      case "@":
        return this.playMacro(cmd);
      case "zz":
      case "z.":
        if (a === "z.") this.cursor = firstNonBlank(t, c);
        this.fx.scroll = { kind: "align", to: "center" };
        return;
      case "zt":
      case "zEnter":
        if (a === "zEnter") this.cursor = firstNonBlank(t, c);
        this.fx.scroll = { kind: "align", to: "top" };
        return;
      case "zb":
      case "z-":
        if (a === "z-") this.cursor = firstNonBlank(t, c);
        this.fx.scroll = { kind: "align", to: "bottom" };
        return;
      case "C-d":
      case "C-u":
      case "C-f":
      case "C-b":
      case "C-e":
      case "C-y":
        return this.scrollBy(cmd);
      case "ZZ":
        this.fx.ex = { name: "x", argv: [], line: "x" };
        return;
      case "ZQ":
        this.fx.ex = { name: "q!", argv: [], line: "q!" };
        return;
      case "Escape":
      case "C-[":
      case "C-c":
        this.fx.handled = false;
        return;
    }
  }
  scrollBy(cmd) {
    const a = cmd.action;
    const page = Math.max(2, this.env.pageLines?.() ?? 20);
    const half = cmd.hasCount ? cmd.count : Math.max(1, Math.floor(page / 2));
    const n = a === "C-d" ? half : a === "C-u" ? -half : a === "C-f" ? page - 2 : a === "C-b" ? -(page - 2) : a === "C-e" ? cmd.count : -cmd.count;
    if (a === "C-e" || a === "C-y") {
      this.fx.scroll = { kind: "lines", n };
      return;
    }
    const t = this.text;
    const line2 = lineIndex(t, this.cursor);
    const target = Math.max(0, Math.min(lineCount(t) - 1, line2 + n));
    if (target === line2) return;
    this.cursor = posAt(t, target, this.want === Infinity ? Infinity : this.want);
    this.fx.scroll = { kind: "lines", n: target - line2 };
  }
  put(cmd) {
    const name = cmd.reg ?? '"';
    if ((name === "+" || name === "*") && this.opts.clipboard !== false) {
      const a = cmd.action;
      this.pendingPut = { cmd, range: null };
      this.fx.clipboardRead = { before: a === "P" || a === "gP", count: cmd.count, after: a.startsWith("g"), visual: false };
      return;
    }
    const reg = this.registers.get(name);
    if (!reg) {
      this.msg("vim.emptyRegister", { reg: name }, "error");
      return;
    }
    this.putRegister(cmd, reg);
  }
  putRegister(cmd, reg) {
    const a = cmd.action;
    const r = putEdit(this.text, this.cursor, reg.text, reg.linewise, a === "P" || a === "gP", cmd.count, a.startsWith("g"));
    this.edit(r.edit, "insertFromPaste");
    this.cursor = r.cursor;
    if (this.mode === "normal" && !a.startsWith("g")) this.cursor = clampNormal(this.text, this.cursor);
    this.want = col(this.text, this.cursor);
    this.recordChange({ cmd });
  }
  replaceChars(cmd) {
    const t = this.text;
    const c = this.cursor;
    const ch = cmd.arg;
    if (c + cmd.count > lineEnd(t, c)) return;
    if (ch === "\n") {
      this.replace(c, c + cmd.count, "\n", "insertLineBreak");
      this.cursor = c + 1;
    } else {
      this.replace(c, c + cmd.count, ch.repeat(cmd.count), "insertReplacementText");
      this.cursor = c + cmd.count - 1;
    }
    this.want = col(this.text, this.cursor);
    this.recordChange({ cmd });
  }
  repeatChange(cmd) {
    const ch = this.lastChange;
    if (!ch) return;
    const c = cmd.hasCount ? { ...ch.cmd, count: cmd.count, hasCount: true } : ch.cmd;
    if (cmd.hasCount) ch.cmd = c;
    this.dotDepth++;
    try {
      if (ch.visual) {
        const v = ch.visual;
        const t = this.text;
        const line2 = lineIndex(t, this.cursor);
        this.anchor = this.cursor;
        if (v.mode === "visual-line" || v.lines > 1) this.cursor = posAt(t, line2 + v.lines - 1, v.mode === "visual-line" ? col(t, this.cursor) : v.endCol);
        else this.cursor = Math.min(this.cursor + v.chars - 1, lastCol(t, this.cursor));
        this.mode = v.mode;
        this.visualCommand(ch.cmd);
      } else this.execute(c);
      if (this.mode === "insert" && ch.insert) {
        const { text, back } = ch.insert;
        if (back) {
          const from = Math.max(lineStart(this.text, this.cursor), this.cursor - back);
          this.replace(from, this.cursor, "", "deleteContentBackward");
          this.cursor = from;
        }
        if (text) this.insertAt(text);
        this.exitInsert();
      } else if (this.mode === "replace" && this.session) {
        for (const k of ch.replace ?? "") this.overwrite(k, this.session);
        this.exitInsert();
      } else if (this.mode === "insert" || this.mode === "replace") this.exitInsert();
    } finally {
      this.dotDepth--;
    }
  }
  record(cmd) {
    if (this.recording) {
      const keys = this.recording.keys;
      keys.splice(keys.length - cmd.keys.length, cmd.keys.length);
      this.registers.put(this.recording.reg, { text: keysToText(keys), linewise: false }, "yank");
      this.recording = null;
      this.msg("vim.recorded");
      return;
    }
    const reg = cmd.arg;
    if (!/^[a-zA-Z0-9"]$/.test(reg)) return;
    this.recording = { reg, keys: [] };
    this.msg("vim.recording", { reg });
  }
  playMacro(cmd) {
    let name = cmd.arg;
    if (name === "@") name = this.lastMacro ?? "";
    if (name === ":") {
      const last = this.registers.get(":");
      if (last) for (let k = 0; k < cmd.count; k++) this.runExLine(last.text);
      return;
    }
    const reg = name ? this.registers.get(name) : null;
    if (!reg || this.macroDepth > 20) return;
    this.lastMacro = name;
    const keys = textToKeys(reg.text);
    this.macroDepth++;
    try {
      for (let k = 0; k < cmd.count; k++) for (const key of keys) this.feedKey(key);
    } finally {
      this.macroDepth--;
    }
  }
  // -------------------------------------------------------------------------
  // Visual mode
  // -------------------------------------------------------------------------
  exitVisual() {
    if (this.mode !== "visual" && this.mode !== "visual-line") return;
    this.lastVisual = { anchor: this.anchor, head: this.cursor, mode: this.mode };
    this.marks.set("<", Math.min(this.anchor, this.cursor));
    this.marks.set(">", Math.max(this.anchor, this.cursor));
    this.mode = "normal";
    this.cursor = clampNormal(this.text, this.cursor);
  }
  visualCommand(cmd) {
    if (cmd.obj) return this.visualObject(cmd);
    if (cmd.motion) {
      if (cmd.motion === "/" || cmd.motion === "?") return this.startSearch(cmd);
      const r = this.motion(cmd, null);
      if (!r?.keepWant) this.sticky = false;
      if (r) {
        this.moveTo(r);
        this.cursor = clampNormal(this.text, this.cursor);
      }
      return;
    }
    const t = this.text;
    const a = Math.min(this.anchor, this.cursor);
    const b = Math.max(this.anchor, this.cursor);
    const lw = this.mode === "visual-line";
    const lineRange = { start: lineStart(t, a), end: lineEnd(t, b), linewise: true };
    const range = lw ? lineRange : { start: a, end: Math.min(t.length, b + 1), linewise: false };
    const record = {
      mode: this.mode,
      lines: lineIndex(t, b) - lineIndex(t, a) + 1,
      chars: b - a + 1,
      endCol: col(t, b)
    };
    const act = cmd.action;
    const op = (name, r, times = 1) => {
      this.exitVisual();
      this.cursor = r.start;
      this.applyOperator(name, r, { ...cmd, op: name }, times);
      if (name === "c" && this.session) this.session.visual = record;
      else if (name !== "y") this.recordVisual(cmd, record);
    };
    switch (act) {
      case "Escape":
      case "C-[":
      case "C-c":
        return this.exitVisual();
      case "o":
      case "O": {
        const x = this.anchor;
        this.anchor = this.cursor;
        this.cursor = x;
        return;
      }
      case "v":
      case "V": {
        const want = act === "v" ? "visual" : "visual-line";
        if (this.mode === want) return this.exitVisual();
        this.mode = want;
        return;
      }
      case "gv": {
        const lv = this.lastVisual;
        if (!lv) return;
        const cur = { anchor: this.anchor, head: this.cursor, mode: this.mode };
        this.anchor = lv.anchor;
        this.cursor = lv.head;
        this.mode = lv.mode;
        this.lastVisual = cur;
        return;
      }
      case ":":
        this.exitVisual();
        this.fx.prompt = { kind: ":", initial: "'<,'>" };
        return;
      case "d":
      case "x":
      case "Delete":
        return op("d", range);
      case "X":
      case "D":
        return op("d", lineRange);
      case "c":
      case "s":
        return op("c", range);
      case "C":
      case "S":
      case "R":
        return op("c", lineRange);
      case "y":
        return op("y", range);
      case "Y":
        return op("y", lineRange);
      case ">":
      case "<":
        return op(act, lineRange, cmd.count);
      case "~":
      case "g~":
        return op("g~", range);
      case "u":
      case "gu":
        return op("gu", range);
      case "U":
      case "gU":
        return op("gU", range);
      case "J":
      case "gJ": {
        this.exitVisual();
        const j = joinEdit(t, a, Math.max(2, record.lines), act === "J");
        if (j) {
          this.edit(j.edit);
          this.cursor = j.cursor;
          this.recordVisual(cmd, record);
        }
        return;
      }
      case "r": {
        this.exitVisual();
        const ch = cmd.arg;
        const body = t.slice(range.start, range.end).replace(/[^\n]/g, ch);
        this.replace(range.start, range.end, body);
        this.cursor = range.start;
        this.recordVisual(cmd, record);
        return;
      }
      case "p":
      case "P": {
        const name = cmd.reg ?? '"';
        this.exitVisual();
        if ((name === "+" || name === "*") && this.opts.clipboard !== false) {
          this.pendingPut = { cmd, range };
          this.fx.clipboardRead = { before: true, count: cmd.count, after: false, visual: true };
          return;
        }
        const reg = this.registers.get(name);
        if (!reg) {
          this.msg("vim.emptyRegister", { reg: name }, "error");
          return;
        }
        this.putOverRange(range, reg, cmd);
        this.recordVisual(cmd, record);
        return;
      }
      case "I":
      case "A": {
        this.exitVisual();
        const pos = act === "I" ? range.start : lw ? range.end : Math.min(t.length, b + 1);
        return this.enterInsert(pos, null, 1);
      }
      case "zz":
      case "z.":
      case "zt":
      case "zEnter":
      case "zb":
      case "z-":
      case "C-d":
      case "C-u":
      case "C-f":
      case "C-b":
      case "C-e":
      case "C-y":
        return this.action(cmd);
    }
  }
  /** `p` over a selection: the register's text replaces it (and, for `p`, the old text is the new register). */
  putOverRange(range, reg, cmd) {
    let body;
    if (range.linewise) body = reg.linewise ? reg.text.slice(0, -1) : reg.text;
    else body = reg.linewise ? "\n" + reg.text : reg.text;
    body = cmd.count > 1 && !reg.linewise ? body.repeat(cmd.count) : body;
    if (cmd.action !== "P") this.storeDelete(range, null);
    this.replace(range.start, range.end, body, "insertFromPaste");
    if (range.linewise || reg.linewise) this.cursor = firstNonBlank(this.text, Math.min(range.start + (reg.linewise && !range.linewise ? 1 : 0), this.text.length));
    else this.cursor = Math.max(range.start, range.start + body.length - 1);
    this.cursor = clampNormal(this.text, this.cursor);
  }
  recordVisual(cmd, visual) {
    this.recordChange({ cmd, visual });
  }
  visualObject(cmd) {
    const t = this.text;
    const obj = cmd.obj;
    const a = Math.min(this.anchor, this.cursor);
    const b = Math.max(this.anchor, this.cursor);
    let r = textObject(t, this.cursor, obj, cmd.count);
    if (!r) return;
    const covers = a !== b && a <= r.start && b >= r.end - 1;
    if (covers) {
      if (/w|W/.test(obj[1])) {
        const next = textObject(t, Math.min(t.length - 1, b + 1), obj, cmd.count);
        if (next) this.cursor = Math.max(b, next.end - 1);
        return;
      }
      r = textObject(t, this.cursor, obj, cmd.count + 1);
      if (!r) return;
    }
    if (r.linewise) {
      this.mode = "visual-line";
      this.anchor = r.start;
      this.cursor = Math.max(r.start, r.end - 1);
      return;
    }
    if (r.end <= r.start) return;
    this.anchor = r.start;
    this.cursor = r.end - 1;
  }
  // -------------------------------------------------------------------------
  // Ex
  // -------------------------------------------------------------------------
  runExLine(line2) {
    const res = runEx(line2, {
      text: this.text,
      cursor: this.cursor,
      mark: (name) => this.marks.get(name === "`" ? "'" : name) ?? null,
      lastSearch: this.lastSearch?.pattern ?? null,
      lastSub: this.lastSub,
      pattern: this.opts
    });
    switch (res.kind) {
      case "none":
        return;
      case "goto":
        this.marks.set("'", this.cursor);
        this.cursor = firstNonBlank(this.text, lineStartOf(this.text, res.line));
        this.want = col(this.text, this.cursor);
        return;
      case "noh":
        this.fx.noh = true;
        return;
      case "substitute":
        this.applyDiff(res.text, true);
        this.cursor = res.cursor;
        this.lastSub = res.sub;
        this.lastSearch = { pattern: res.sub.pattern, backward: false };
        if (res.lines > 2 || res.count > 2) this.msg("vim.substituted", { count: res.count, lines: res.lines });
        return;
      case "error":
        if (res.message === "notFound") this.msg("vim.notFound", { pattern: res.detail ?? "" }, "error");
        else if (res.message === "badPattern") this.msg("vim.badPattern", { pattern: res.detail ?? "" }, "error");
        else if (res.message === "noPrevious") this.msg("vim.noPrevSub", void 0, "error");
        else this.msg("vim.invalidRange", void 0, "error");
        return;
      case "forward":
        this.fx.ex = { name: res.name, argv: res.argv, line: res.line };
        return;
    }
  }
  // Exposed for tests and hosts that want to look.
  /** A mark's position, if set. */
  mark(name) {
    return this.marks.get(name) ?? null;
  }
};

// src/core/dom.ts
function h(tag, props = null, children = []) {
  const el = document.createElement(tag);
  if (props) {
    if (props.class) el.className = props.class;
    if (props.text !== void 0) el.textContent = props.text;
    if (props.attrs) {
      for (const [name, value] of Object.entries(props.attrs)) {
        if (value === null || value === void 0 || value === false) continue;
        el.setAttribute(name, value === true ? "" : String(value));
      }
    }
    if (props.style) {
      for (const [name, value] of Object.entries(props.style)) el.style.setProperty(name, String(value));
    }
    if (props.on) {
      for (const [name, fn] of Object.entries(props.on)) {
        if (fn) el.addEventListener(name, fn);
      }
    }
  }
  append(el, children);
  return el;
}
function append(parent, children) {
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === void 0 || child === false) continue;
    parent.appendChild(typeof child === "object" ? child : document.createTextNode(String(child)));
  }
}
var ICONS = {
  branch: [
    ["line", { x1: 6, y1: 3, x2: 6, y2: 15 }],
    ["circle", { cx: 18, cy: 6, r: 3 }],
    ["circle", { cx: 6, cy: 18, r: 3 }],
    ["path", { d: "M18 9a9 9 0 0 1-9 9" }]
  ],
  search: [
    ["circle", { cx: 11, cy: 11, r: 8 }],
    ["line", { x1: 21, y1: 21, x2: 16.65, y2: 16.65 }]
  ],
  folder: [["path", { d: "M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" }]],
  file: [
    ["path", { d: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" }],
    ["polyline", { points: "14 2 14 8 20 8" }]
  ],
  gear: [
    ["circle", { cx: 12, cy: 12, r: 3 }],
    ["path", { d: "M12 1v3M12 20v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1 12h3M20 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" }]
  ],
  list: [
    ["line", { x1: 8, y1: 6, x2: 21, y2: 6 }],
    ["line", { x1: 8, y1: 12, x2: 21, y2: 12 }],
    ["line", { x1: 8, y1: 18, x2: 21, y2: 18 }],
    ["line", { x1: 3, y1: 6, x2: 3.01, y2: 6 }],
    ["line", { x1: 3, y1: 12, x2: 3.01, y2: 12 }],
    ["line", { x1: 3, y1: 18, x2: 3.01, y2: 18 }]
  ],
  layers: [
    ["polygon", { points: "12 2 2 7 12 12 22 7 12 2" }],
    ["polyline", { points: "2 17 12 22 22 17" }],
    ["polyline", { points: "2 12 12 17 22 12" }]
  ],
  command: [
    ["polyline", { points: "4 17 10 11 4 5" }],
    ["line", { x1: 12, y1: 19, x2: 20, y2: 19 }]
  ],
  chevron: [["polyline", { points: "9 18 15 12 9 6" }]],
  zap: [["polygon", { points: "13 2 3 14 12 14 11 22 21 10 12 10 13 2" }]],
  check: [["polyline", { points: "20 6 9 17 4 12" }]],
  alert: [
    ["circle", { cx: 12, cy: 12, r: 10 }],
    ["line", { x1: 12, y1: 8, x2: 12, y2: 12 }],
    ["line", { x1: 12, y1: 16, x2: 12.01, y2: 16 }]
  ],
  info: [
    ["circle", { cx: 12, cy: 12, r: 10 }],
    ["line", { x1: 12, y1: 16, x2: 12, y2: 12 }],
    ["line", { x1: 12, y1: 8, x2: 12.01, y2: 8 }]
  ],
  heart: [
    [
      "path",
      {
        d: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1L12 21.2l7.7-7.8 1.1-1a5.5 5.5 0 0 0 0-7.8z"
      }
    ]
  ],
  keyboard: [
    ["rect", { x: 2, y: 5, width: 20, height: 14, rx: 2 }],
    ["line", { x1: 6, y1: 10, x2: 6.01, y2: 10 }],
    ["line", { x1: 10, y1: 10, x2: 10.01, y2: 10 }],
    ["line", { x1: 14, y1: 10, x2: 14.01, y2: 10 }],
    ["line", { x1: 18, y1: 10, x2: 18.01, y2: 10 }],
    ["line", { x1: 7, y1: 15, x2: 17, y2: 15 }]
  ],
  hash: [
    ["line", { x1: 4, y1: 9, x2: 20, y2: 9 }],
    ["line", { x1: 4, y1: 15, x2: 20, y2: 15 }],
    ["line", { x1: 10, y1: 3, x2: 8, y2: 21 }],
    ["line", { x1: 16, y1: 3, x2: 14, y2: 21 }]
  ],
  link: [
    ["path", { d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" }],
    ["path", { d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" }]
  ]
};
var iconNames = Object.keys(ICONS);

// src/vim/measure.ts
var COPIED = [
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "font-variant",
  "font-stretch",
  "line-height",
  "letter-spacing",
  "word-spacing",
  "text-indent",
  "text-transform",
  "tab-size",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "word-break",
  "overflow-wrap",
  "direction"
];
var Measure = class {
  constructor(ta) {
    this.ta = ta;
    this.mirror = null;
    this.node = null;
    this.value = "";
    this.lh = 0;
  }
  /** The line height in px, or 0 when there is no layout. */
  lineHeight() {
    this.open();
    return this.lh;
  }
  open() {
    const ta = this.ta;
    if (this.mirror && this.value === ta.value) return this.lh > 0;
    this.close();
    if (typeof getComputedStyle !== "function" || !ta.isConnected) return false;
    const cs = getComputedStyle(ta);
    const style = {
      position: "absolute",
      visibility: "hidden",
      top: "0",
      left: "-10000px",
      overflow: "hidden",
      "box-sizing": "content-box",
      border: "0",
      margin: "0",
      "white-space": "pre-wrap",
      height: "auto"
    };
    for (const p of COPIED) style[p] = cs.getPropertyValue(p);
    const padX = parseFloat(cs.paddingLeft || "0") + parseFloat(cs.paddingRight || "0");
    style.width = Math.max(0, ta.clientWidth - padX) + "px";
    this.node = document.createTextNode(ta.value + "​");
    this.mirror = h("div", { attrs: { "aria-hidden": "true", "data-lazykeys": "" }, style }, [this.node]);
    document.body.appendChild(this.mirror);
    this.value = ta.value;
    const probe = this.box(0);
    const lhRaw = parseFloat(cs.lineHeight);
    this.lh = probe && probe.height > 0 ? Number.isFinite(lhRaw) ? lhRaw : probe.height : 0;
    return this.lh > 0;
  }
  close() {
    this.mirror?.parentNode?.removeChild(this.mirror);
    this.mirror = null;
    this.node = null;
    this.lh = 0;
  }
  box(pos) {
    if (!this.mirror || !this.node || typeof document.createRange !== "function") return null;
    const len = this.node.length;
    const at = Math.max(0, Math.min(pos, len - 1));
    const range = document.createRange();
    range.setStart(this.node, at);
    range.setEnd(this.node, at + 1);
    const rects = typeof range.getClientRects === "function" ? range.getClientRects() : null;
    const r = rects && rects.length ? rects[0] : range.getBoundingClientRect();
    const base = this.mirror.getBoundingClientRect();
    if (!r || r.height === 0 && r.top === 0 && base.top === 0) return null;
    return { top: r.top - base.top, left: r.left - base.left, height: r.height };
  }
  /** Where the character at `pos` is drawn. */
  at(pos) {
    if (!this.open()) return null;
    return this.box(pos);
  }
  /** The visible slice of the content, in the same coordinates as `at`. */
  viewport() {
    const ta = this.ta;
    if (!this.open()) return null;
    if (ta.scrollHeight > ta.clientHeight + 1) return { top: ta.scrollTop, bottom: ta.scrollTop + ta.clientHeight, scroller: ta };
    const scroller = scrollParent(ta);
    const rect = ta.getBoundingClientRect();
    const view = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const border = ta.clientTop || 0;
    return { top: Math.max(0, view.top - rect.top - border), bottom: Math.max(0, view.bottom - rect.top - border), scroller };
  }
  /** H/M/L: the first and last logical line whose start is in view. */
  visibleLines() {
    const vp = this.viewport();
    if (!vp) return null;
    const t = this.ta.value;
    const last = lineCount(t) - 1;
    const topOf = (n) => this.box(lineStartOf(t, n))?.top ?? 0;
    let lo = 0;
    let hi = last;
    while (lo < hi) {
      const mid = lo + hi >> 1;
      if (topOf(mid) >= vp.top - 1) hi = mid;
      else lo = mid + 1;
    }
    const first = lo;
    lo = first;
    hi = last;
    while (lo < hi) {
      const mid = lo + hi + 1 >> 1;
      if (topOf(mid) + this.lh <= vp.bottom + 1) lo = mid;
      else hi = mid - 1;
    }
    return [first, Math.max(first, lo)];
  }
  /** gj/gk: the position `count` display lines away, aiming for `x`. */
  displayMove(pos, dir, count, x) {
    if (!this.open()) return null;
    const t = this.ta.value;
    const len = t.length;
    const here = this.box(pos);
    if (!here) return null;
    const aim = x ?? here.left;
    const half = this.lh / 2;
    const topOf = (p2) => this.box(p2)?.top ?? 0;
    const rowAfter = (from, y) => {
      let lo = from;
      let hi = len + 1;
      while (lo < hi) {
        const mid = lo + hi >> 1;
        if (mid > len || topOf(mid) > y + half) hi = mid;
        else lo = mid + 1;
      }
      return lo;
    };
    const rowStart = (p2) => {
      const y = topOf(p2);
      let lo = 0;
      let hi = p2;
      while (lo < hi) {
        const mid = lo + hi >> 1;
        if (topOf(mid) >= y - half) hi = mid;
        else lo = mid + 1;
      }
      return lo;
    };
    let p = pos;
    for (let k = 0; k < count; k++) {
      let start;
      if (dir > 0) {
        start = rowAfter(p, topOf(p));
        if (start > len) return k === 0 ? null : this.pick(p, aim);
      } else {
        const rs = rowStart(p);
        if (rs === 0) return k === 0 ? null : this.pick(p, aim);
        start = rowStart(rs - 1);
      }
      p = start;
    }
    return this.pick(p, aim);
  }
  /** In the row that starts at `start`, the position nearest `x`. */
  pick(start, x) {
    const t = this.ta.value;
    const y = this.box(start)?.top ?? 0;
    let best = start;
    for (let p = start; p <= t.length; p++) {
      const b = this.box(p);
      if (!b || b.top > y + this.lh / 2) break;
      if (b.left <= x + 1) best = p;
      if (t[p] === "\n" || b.left > x) break;
    }
    return { pos: best, x };
  }
};
function scrollParent(el) {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === "auto" || oy === "scroll" || oy === "overlay") && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null;
}

// src/vim/prompt.ts
function createPrompt(lk, mount) {
  let bar = null;
  let current = null;
  const cmdline = () => lk && lk.isEnabled() ? lk.use("cmdline") ?? null : null;
  function close() {
    const el = bar;
    bar = null;
    current = null;
    el?.parentNode?.removeChild(el);
  }
  function finish(accept, value) {
    const req = current;
    close();
    if (!req) return;
    if (accept) req.onAccept(value);
    else req.onCancel();
  }
  function openOwn(req) {
    const input = h("input", {
      class: "lk-vim-prompt-input",
      attrs: {
        type: "text",
        autocomplete: "off",
        autocorrect: "off",
        autocapitalize: "off",
        spellcheck: "false",
        "aria-label": req.label
      },
      on: {
        keydown: (e) => {
          e.stopPropagation();
          if (e.isComposing) return;
          if (e.key === "Enter") {
            e.preventDefault();
            finish(true, input.value);
          } else if (e.key === "Escape" || e.ctrlKey && (e.key === "[" || e.key === "c")) {
            e.preventDefault();
            finish(false, "");
          } else if (e.key === "Backspace" && input.value === "") {
            e.preventDefault();
            finish(false, "");
          }
        },
        blur: () => {
          setTimeout(() => {
            if (current === req && document.activeElement !== input) finish(false, "");
          }, 0);
        }
      }
    });
    input.value = req.initial;
    bar = h("div", { class: "lk-vim-prompt", attrs: { role: "group", "aria-label": req.title, "data-lazykeys": "", "data-kind": req.kind === ":" ? "cmd" : "search" } }, [
      h("span", { class: "lk-vim-prompt-prefix", text: req.kind, attrs: { "aria-hidden": "true" } }),
      input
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
          icon: req.kind === ":" ? "command" : "search",
          kind: req.kind === ":" ? "cmd" : "search",
          initial: req.initial,
          acceptEmpty: req.kind !== ":",
          ...req.kind === ":" && lk ? { complete: (value) => lk.complete(value) } : {},
          onAccept: (value) => finish(true, value),
          onCancel: () => finish(false, "")
        });
        return;
      }
      openOwn(req);
    },
    close() {
      if (!current) return;
      if (bar) finish(false, "");
      else cmdline()?.close();
    },
    isOpen: () => current !== null
  };
}

// src/vim/adapter.ts
var vimEvents = /* @__PURE__ */ new WeakSet();
function isVimInput(e) {
  return vimEvents.has(e);
}
var MODIFIERS = /* @__PURE__ */ new Set(["Control", "Shift", "Alt", "Meta", "AltGraph", "CapsLock", "Hyper", "Super", "OS", "Fn", "NumLock"]);
function vimToken(e) {
  let key = e.key;
  if (e.metaKey || !key || MODIFIERS.has(key)) return null;
  if (key === "Unidentified" || key === "Dead" || key === "Process") return null;
  if (key === "Esc") key = "Escape";
  if (key === "Spacebar") key = " ";
  if (e.ctrlKey && !e.altKey) {
    if (key === " ") return "C-Space";
    return "C-" + (key.length === 1 ? key.toLowerCase() : key);
  }
  if (e.altKey && key.length !== 1) return null;
  return key;
}
var passToken = (k) => {
  const n = normalizeToken(k);
  return n === "Space" ? " " : n;
};
function attachVim(textarea, options = {}) {
  const ta = textarea;
  const lk = options.lk ?? null;
  const external = typeof options.undo === "function";
  const measure = new Measure(ta);
  let wantX = null;
  const engineOpts = {
    escapeMap: options.escapeMap ?? null,
    externalUndo: external,
    clipboard: options.clipboard !== false,
    displayLines: options.displayLines !== false,
    markdown: options.markdown !== false
  };
  if (options.shiftwidth !== void 0) engineOpts.shiftwidth = options.shiftwidth;
  if (options.expandtab !== void 0) engineOpts.expandtab = options.expandtab;
  if (options.ignorecase !== void 0) engineOpts.ignorecase = options.ignorecase;
  if (options.smartcase !== void 0) engineOpts.smartcase = options.smartcase;
  const engine = new VimEngine(engineOpts, {
    visibleLines: () => measure.visibleLines(),
    pageLines: () => {
      const vp = measure.viewport();
      const lh = measure.lineHeight();
      return vp && lh ? Math.max(2, Math.floor((vp.bottom - vp.top) / lh)) : 20;
    },
    displayMove: (pos, dir, count, sticky) => {
      const r = measure.displayMove(pos, dir, count, sticky ? wantX : null);
      if (!r) return null;
      wantX = r.x;
      return r.pos;
    }
  });
  let enabled = true;
  let attached = true;
  let rendered = { start: -1, end: -1 };
  let lastMode = "normal";
  let mouseDown = false;
  const prompt = createPrompt(lk, options.mount ?? (() => document.body));
  const t = (key, vars) => {
    const own = options.messages?.[key];
    let template;
    if (own !== void 0) template = own;
    else if (lk) return lk.t(key, vars);
    else template = vimMessages[key] ?? key;
    return vars ? template.replace(/\{(\w+)\}/g, (w2, n) => n in vars ? String(vars[n]) : w2) : template;
  };
  const passthrough = () => {
    const keys = (options.passthrough ?? []).map(passToken);
    if (lk) for (const p of lk.options.passthrough) keys.push(passToken(p.key));
    return new Set(keys);
  };
  const focused = () => document.activeElement === ta;
  const lkLive = () => !!lk && lk.isEnabled() && lk.ownsKeys();
  function sync() {
    if (ta.value !== engine.text) engine.setText(ta.value);
    const s = ta.selectionStart;
    const e = ta.selectionEnd;
    if (s !== rendered.start || e !== rendered.end) engine.setSelection(s, e, ta.selectionDirection === "backward");
  }
  function render() {
    const sel = engine.selection(options.cursor !== "bar");
    const dir = sel.backward ? "backward" : "forward";
    if (ta.selectionStart !== sel.start || ta.selectionEnd !== sel.end || sel.end > sel.start && ta.selectionDirection !== dir) {
      ta.setSelectionRange(sel.start, sel.end, dir);
    }
    rendered = { start: ta.selectionStart, end: ta.selectionEnd };
    reportMode();
  }
  function reportMode() {
    const mode = engine.mode;
    if (ta.getAttribute(VIM_MODE_ATTR) !== mode) ta.setAttribute(VIM_MODE_ATTR, mode);
    if (engine.recordingInto()) ta.setAttribute("data-lk-vim-recording", engine.recordingInto());
    else ta.removeAttribute("data-lk-vim-recording");
    if (lk && focused() && lk.mode() !== mode && lk.mode() !== "cmdline") lk.setMode(mode);
    lk?.redraw();
    if (mode !== lastMode) {
      lastMode = mode;
      try {
        options.onModeChange?.(mode);
      } catch (error) {
        console.error("lazykeys/vim: onModeChange failed", error);
      }
    }
  }
  function write(next, inputType) {
    const cur = ta.value;
    if (cur === next) return;
    let p = 0;
    const max = Math.min(cur.length, next.length);
    while (p < max && cur[p] === next[p]) p++;
    let s = 0;
    while (s < max - p && cur[cur.length - 1 - s] === next[next.length - 1 - s]) s++;
    const ins = next.slice(p, next.length - s);
    const top = ta.scrollTop;
    ta.setRangeText(ins, p, cur.length - s, "preserve");
    if (ta.value !== next) ta.value = next;
    ta.scrollTop = top;
    let ev;
    try {
      ev = new InputEvent("input", { bubbles: true, inputType, data: ins || null });
    } catch {
      ev = new Event("input", { bubbles: true });
    }
    vimEvents.add(ev);
    ta.dispatchEvent(ev);
  }
  function say(text, level) {
    options.onMessage?.(text, level);
    if (lk && lk.isEnabled()) lk.echo(text, level === "error" ? "error" : void 0);
  }
  function hostHistory(redo, count) {
    const before = ta.value;
    for (let k = 0; k < count; k++) {
      try {
        (redo ? options.redo : options.undo)?.();
      } catch (error) {
        console.error("lazykeys/vim: undo failed", error);
      }
    }
    const after = ta.value;
    let p = 0;
    while (p < before.length && p < after.length && before[p] === after[p]) p++;
    engine.setText(after);
    engine.setSelection(p, p);
    rendered = { start: -1, end: -1 };
  }
  function apply(fx) {
    if (fx.beforeChange && fx.changed) {
      try {
        options.beforeChange?.();
      } catch (error) {
        console.error("lazykeys/vim: beforeChange failed", error);
      }
    }
    if (fx.changed) write(engine.text, fx.inputType ?? "insertReplacementText");
    if (fx.undo) hostHistory(false, fx.undo);
    if (fx.redo) hostHistory(true, fx.redo);
    render();
    if (fx.scroll) scroll(fx.scroll);
    else if (fx.changed || fx.handled) keepInView();
    if (fx.clipboardWrite !== null) writeClipboard(fx.clipboardWrite);
    if (fx.clipboardRead) readClipboard();
    for (const m of fx.messages) {
      const text = t(m.key, m.vars);
      if (text || m.key === "vim.recorded") say(text, m.level);
    }
    if (fx.ex) runHostEx(fx.ex.name, fx.ex.argv, fx.ex.line);
    if (fx.prompt) openPrompt(fx.prompt.kind, fx.prompt.initial);
    measure.close();
  }
  function scrollTarget() {
    const vp = measure.viewport();
    const el = vp?.scroller ?? null;
    return {
      el,
      dy: (n) => {
        if (!n) return;
        if (el) el.scrollTop += n;
        else window.scrollBy(0, n);
      }
    };
  }
  function keepInView(to) {
    const vp = measure.viewport();
    const box = measure.at(engine.cursor);
    const lh = measure.lineHeight();
    if (!vp || !box || !lh) return;
    const { dy } = scrollTarget();
    const height = vp.bottom - vp.top;
    const off = Math.min(Math.max(0, options.scrolloff ?? 4) * lh, Math.max(0, (height - lh) / 2));
    if (to === "top") return dy(box.top - vp.top);
    if (to === "bottom") return dy(box.top + lh - vp.bottom);
    if (to === "center") return dy(box.top + lh / 2 - (vp.top + height / 2));
    if (box.top < vp.top + off) dy(box.top - off - vp.top);
    else if (box.top + lh > vp.bottom - off) dy(box.top + lh + off - vp.bottom);
  }
  function scroll(req) {
    if (req.kind === "align") return keepInView(req.to);
    const lh = measure.lineHeight();
    if (lh) scrollTarget().dy(req.n * lh);
    keepInView();
  }
  function writeClipboard(text) {
    if (options.clipboard === false && !text) return;
    try {
      void navigator.clipboard?.writeText(text).catch(() => void 0);
    } catch {
    }
  }
  function readClipboard() {
    const done = (text) => {
      if (!attached) return;
      sync();
      apply(engine.completePaste(text));
    };
    try {
      const read = navigator.clipboard?.readText?.();
      if (!read) return done(null);
      read.then(done, () => {
        say(t("vim.clipboardFailed"), "warn");
        done(null);
      });
    } catch {
      done(null);
    }
  }
  function refocus() {
    if (!attached) return;
    if (!focused()) ta.focus({ preventScroll: true });
    rendered = { start: -1, end: -1 };
  }
  function openPrompt(kind, initial) {
    const title = kind === ":" ? t("vim.prompt.command") : kind === "/" ? t("vim.prompt.search") : t("vim.prompt.searchBack");
    prompt.open({
      kind,
      initial,
      title,
      label: t("vim.prompt.label"),
      onAccept: (value) => {
        refocus();
        sync();
        apply(kind === ":" ? engine.exAccept(value) : engine.searchAccept(value));
      },
      onCancel: () => {
        if (kind !== ":") engine.searchCancel();
        refocus();
        render();
      }
    });
  }
  function runHostEx(name, argv, line2) {
    let handled = false;
    try {
      handled = options.onEx?.(name, argv, line2) === true;
    } catch (error) {
      console.error(`lazykeys/vim: onEx(':${name}') failed`, error);
      handled = true;
    }
    if (handled) return;
    if (lk && lk.isEnabled()) lk.exec(line2);
    else say(t("vim.notCommand", { name }), "error");
  }
  const leaderToken = () => {
    if (!lk) return null;
    const v = lk.settings.get("leader");
    if (v === ",") return null;
    return v === "\\" ? "\\" : " ";
  };
  function fromField(e) {
    const path = typeof e.composedPath === "function" ? e.composedPath() : [];
    return (path[0] ?? e.target) === ta;
  }
  function onKeydown(e) {
    if (!enabled || !attached || !fromField(e)) return;
    if (e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
    const token = vimToken(e);
    if (!token) return;
    try {
      if (options.shouldHandle && options.shouldHandle(e) === false) return;
    } catch {
      return;
    }
    if (passthrough().has(token)) return;
    if (lkLive() && engine.mode === "normal" && !engine.pendingKeys()) {
      if (lk.dispatcher.busy || token === leaderToken()) {
        if (lk?.mode() !== "normal") lk?.setMode("normal");
        return;
      }
    }
    sync();
    const fx = engine.feed(token);
    if (fx.handled) {
      e.preventDefault();
      e.stopPropagation();
    }
    apply(fx);
  }
  function onBeforeInput(e) {
    if (!enabled || engine.mode === "insert" || engine.mode === "replace" || vimEvents.has(e)) return;
    const type = e.inputType;
    if (type === "insertFromPaste" || type === "insertFromDrop" || type === "deleteByCut" || type.startsWith("history") || type === "insertCompositionText") return;
    if (!e.cancelable) return;
    e.preventDefault();
    sync();
    const keys = type === "insertText" && e.data ? [...e.data] : type === "insertLineBreak" || type === "insertParagraph" ? ["Enter"] : type === "deleteContentBackward" ? ["Backspace"] : [];
    for (const k of keys) apply(engine.feed(k));
  }
  function onCompositionEnd(e) {
    if (!enabled || engine.mode === "insert" || engine.mode === "replace") return;
    if (ta.value !== engine.text) write(engine.text, "deleteContentBackward");
    rendered = { start: -1, end: -1 };
    render();
    for (const ch of e.data ?? "") apply(engine.feed(ch));
  }
  function onInput(e) {
    if (!enabled || vimEvents.has(e) || engine.mode === "insert" || engine.mode === "replace") return;
    queueMicrotask(() => {
      if (!attached || !enabled) return;
      sync();
      render();
    });
  }
  function onFocus() {
    if (!enabled) return;
    sync();
    render();
    if (lk && lk.isEnabled()) lk.setMode(engine.mode);
  }
  function onBlur() {
    if (!enabled) return;
    setTimeout(() => {
      if (!attached || focused() || prompt.isOpen()) return;
      if (engine.mode === "visual" || engine.mode === "visual-line") {
        engine.setMode("normal");
        reportMode();
      }
      if (lk && lk.mode() !== "cmdline" && lk.mode() !== "normal") lk.setMode("normal");
    }, 0);
  }
  function onMouseDown() {
    mouseDown = true;
  }
  function onMouseUp() {
    mouseDown = false;
    if (!enabled) return;
    setTimeout(() => {
      if (!attached || !enabled || !focused()) return;
      sync();
      render();
    }, 0);
  }
  function onSelectionChange() {
    if (!enabled || mouseDown || !focused()) return;
    if (engine.mode === "insert" || engine.mode === "replace") return;
    if (ta.selectionStart === rendered.start && ta.selectionEnd === rendered.end) return;
    sync();
    render();
  }
  let unregister = null;
  if (lk) {
    const segment = {
      id: "vim",
      order: 59,
      render: () => {
        if (!enabled || !focused()) return null;
        const rec = engine.recordingInto();
        return [rec ? t("vim.recording", { reg: rec }) : null, engine.pendingKeys() || null].filter(Boolean).join("  ");
      }
    };
    unregister = lk.register({ name: `vim#${Math.random().toString(36).slice(2, 8)}`, statusline: [segment] });
  }
  function mark() {
    ta.setAttribute(VIM_ATTR, "");
    ta.setAttribute("data-lk-vim-cursor", options.cursor === "bar" ? "bar" : "block");
    ta.setAttribute(VIM_MODE_ATTR, engine.mode);
  }
  function unmark() {
    ta.removeAttribute(VIM_ATTR);
    ta.removeAttribute(VIM_MODE_ATTR);
    ta.removeAttribute("data-lk-vim-cursor");
    ta.removeAttribute("data-lk-vim-recording");
  }
  engine.setText(ta.value);
  engine.setSelection(ta.selectionStart, ta.selectionStart);
  if (options.startIn === "insert") engine.setMode("insert");
  lastMode = engine.mode;
  mark();
  if (focused()) render();
  window.addEventListener("keydown", onKeydown, true);
  ta.addEventListener("beforeinput", onBeforeInput);
  ta.addEventListener("compositionend", onCompositionEnd);
  ta.addEventListener("input", onInput);
  ta.addEventListener("focus", onFocus);
  ta.addEventListener("blur", onBlur);
  ta.addEventListener("mousedown", onMouseDown);
  window.addEventListener("mouseup", onMouseUp, true);
  document.addEventListener("selectionchange", onSelectionChange);
  function collapse() {
    if (focused() && ta.selectionEnd - ta.selectionStart === 1 && engine.mode === "normal") ta.setSelectionRange(ta.selectionStart, ta.selectionStart);
  }
  const handle = {
    textarea: ta,
    engine,
    mode: () => engine.mode,
    setMode(mode) {
      sync();
      apply(engine.setMode(mode));
    },
    get enabled() {
      return enabled;
    },
    set enabled(on) {
      if (on) handle.enable();
      else handle.disable();
    },
    enable() {
      if (enabled || !attached) return;
      enabled = true;
      mark();
      sync();
      rendered = { start: -1, end: -1 };
      if (focused()) {
        render();
        lk?.setMode(engine.mode);
      }
    },
    disable() {
      if (!enabled) return;
      prompt.close();
      sync();
      if (engine.mode !== "normal") engine.setMode("normal");
      collapse();
      enabled = false;
      unmark();
      if (focused() && lk?.isEnabled()) lk.setMode("insert");
      lk?.redraw();
    },
    detach() {
      if (!attached) return;
      handle.disable();
      attached = false;
      window.removeEventListener("keydown", onKeydown, true);
      ta.removeEventListener("beforeinput", onBeforeInput);
      ta.removeEventListener("compositionend", onCompositionEnd);
      ta.removeEventListener("input", onInput);
      ta.removeEventListener("focus", onFocus);
      ta.removeEventListener("blur", onBlur);
      ta.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp, true);
      document.removeEventListener("selectionchange", onSelectionChange);
      unregister?.();
      measure.close();
    }
  };
  return handle;
}

// src/version.ts
var VERSION = "0.3.0";
export {
  Registers,
  VERSION,
  VimEngine,
  attachVim,
  isVimInput,
  keysToText,
  runEx,
  textToKeys,
  toRegExp,
  translatePattern,
  vimMessages,
  vimToken
};

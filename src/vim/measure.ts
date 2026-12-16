/**
 * Where text sits inside a textarea, for scrolling, H/M/L, Ctrl-D and
 * display-line j/k. A textarea does not say where its characters are, so a
 * hidden copy with the same box and font is laid out once and asked with
 * Ranges. Built with `h()` and CSSOM; removed as soon as the key is done.
 *
 * Where there is no layout (a test DOM, a hidden field) every answer is
 * null, and the engine falls back to logical lines.
 */

import { h } from '../core/dom';
import { lineCount, lineStartOf } from './text';

const COPIED = [
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'font-variant',
  'font-stretch',
  'line-height',
  'letter-spacing',
  'word-spacing',
  'text-indent',
  'text-transform',
  'tab-size',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'word-break',
  'overflow-wrap',
  'direction',
];

export interface CharBox {
  /** From the top of the textarea's content (padding included), unscrolled. */
  top: number;
  left: number;
  height: number;
}

export class Measure {
  private mirror: HTMLElement | null = null;
  private node: Text | null = null;
  private value = '';
  private lh = 0;

  constructor(private readonly ta: HTMLTextAreaElement) {}

  /** The line height in px, or 0 when there is no layout. */
  lineHeight(): number {
    this.open();
    return this.lh;
  }

  private open(): boolean {
    const ta = this.ta;
    if (this.mirror && this.value === ta.value) return this.lh > 0;
    this.close();
    if (typeof getComputedStyle !== 'function' || !ta.isConnected) return false;
    const cs = getComputedStyle(ta);
    const style: Record<string, string> = {
      position: 'absolute',
      visibility: 'hidden',
      top: '0',
      left: '-10000px',
      overflow: 'hidden',
      'box-sizing': 'content-box',
      border: '0',
      margin: '0',
      'white-space': 'pre-wrap',
      height: 'auto',
    };
    for (const p of COPIED) style[p] = cs.getPropertyValue(p);
    const padX = parseFloat(cs.paddingLeft || '0') + parseFloat(cs.paddingRight || '0');
    style.width = Math.max(0, ta.clientWidth - padX) + 'px';
    // A zero-width space stands in for the position after the last character.
    this.node = document.createTextNode(ta.value + '​');
    this.mirror = h('div', { attrs: { 'aria-hidden': 'true', 'data-lazykeys': '' }, style }, [this.node]);
    document.body.appendChild(this.mirror);
    this.value = ta.value;
    const probe = this.box(0);
    const lhRaw = parseFloat(cs.lineHeight);
    this.lh = probe && probe.height > 0 ? (Number.isFinite(lhRaw) ? lhRaw : probe.height) : 0;
    return this.lh > 0;
  }

  close(): void {
    this.mirror?.parentNode?.removeChild(this.mirror);
    this.mirror = null;
    this.node = null;
    this.lh = 0;
  }

  private box(pos: number): CharBox | null {
    if (!this.mirror || !this.node || typeof document.createRange !== 'function') return null;
    const len = this.node.length;
    const at = Math.max(0, Math.min(pos, len - 1));
    const range = document.createRange();
    range.setStart(this.node, at);
    range.setEnd(this.node, at + 1);
    const rects = typeof range.getClientRects === 'function' ? range.getClientRects() : null;
    const r = rects && rects.length ? (rects[0] as DOMRect) : range.getBoundingClientRect();
    const base = this.mirror.getBoundingClientRect();
    if (!r || (r.height === 0 && r.top === 0 && base.top === 0)) return null;
    return { top: r.top - base.top, left: r.left - base.left, height: r.height };
  }

  /** Where the character at `pos` is drawn. */
  at(pos: number): CharBox | null {
    if (!this.open()) return null;
    return this.box(pos);
  }

  /** The visible slice of the content, in the same coordinates as `at`. */
  viewport(): { top: number; bottom: number; scroller: HTMLElement | null } | null {
    const ta = this.ta;
    if (!this.open()) return null;
    if (ta.scrollHeight > ta.clientHeight + 1) return { top: ta.scrollTop, bottom: ta.scrollTop + ta.clientHeight, scroller: ta };
    // A textarea that grows with its text: what its scrolling ancestor shows of it.
    const scroller = scrollParent(ta);
    const rect = ta.getBoundingClientRect();
    const view = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const border = ta.clientTop || 0;
    return { top: Math.max(0, view.top - rect.top - border), bottom: Math.max(0, view.bottom - rect.top - border), scroller };
  }

  /** H/M/L: the first and last logical line whose start is in view. */
  visibleLines(): [number, number] | null {
    const vp = this.viewport();
    if (!vp) return null;
    const t = this.ta.value;
    const last = lineCount(t) - 1;
    const topOf = (n: number) => this.box(lineStartOf(t, n))?.top ?? 0;
    // The first line starting at or below the top, and the last starting above the bottom.
    let lo = 0;
    let hi = last;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (topOf(mid) >= vp.top - 1) hi = mid;
      else lo = mid + 1;
    }
    const first = lo;
    lo = first;
    hi = last;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (topOf(mid) + this.lh <= vp.bottom + 1) lo = mid;
      else hi = mid - 1;
    }
    return [first, Math.max(first, lo)];
  }

  /** gj/gk: the position `count` display lines away, aiming for `x`. */
  displayMove(pos: number, dir: 1 | -1, count: number, x: number | null): { pos: number; x: number } | null {
    if (!this.open()) return null;
    const t = this.ta.value;
    const len = t.length;
    const here = this.box(pos);
    if (!here) return null;
    const aim = x ?? here.left;
    const half = this.lh / 2;
    const topOf = (p: number) => this.box(p)?.top ?? 0;
    /** The first position at or after `from` whose row is below `y`. */
    const rowAfter = (from: number, y: number): number => {
      let lo = from;
      let hi = len + 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (mid > len || topOf(mid) > y + half) hi = mid;
        else lo = mid + 1;
      }
      return lo;
    };
    /** The first position of the row that holds `p`. */
    const rowStart = (p: number): number => {
      const y = topOf(p);
      let lo = 0;
      let hi = p;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (topOf(mid) >= y - half) hi = mid;
        else lo = mid + 1;
      }
      return lo;
    };
    let p = pos;
    for (let k = 0; k < count; k++) {
      let start: number;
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
  private pick(start: number, x: number): { pos: number; x: number } {
    const t = this.ta.value;
    const y = this.box(start)?.top ?? 0;
    let best = start;
    for (let p = start; p <= t.length; p++) {
      const b = this.box(p);
      if (!b || b.top > y + this.lh / 2) break;
      if (b.left <= x + 1) best = p;
      if (t[p] === '\n' || b.left > x) break;
    }
    return { pos: best, x };
  }
}

export function scrollParent(el: Element): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null;
}

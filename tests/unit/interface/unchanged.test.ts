import { describe, expect, it } from 'vitest';
import { setAttr, setHidden, setText } from '../../../src/interface/unchanged';

/** Stands in for a page element and counts what is written to it. */
function element() {
  let [text, hidden, writes] = ['', false, 0];
  const attrs = new Map<string, string>();
  return {
    get textContent() {
      return text;
    },
    set textContent(v: string) {
      text = v;
      writes += 1;
    },
    get hidden() {
      return hidden;
    },
    set hidden(v: boolean) {
      hidden = v;
      writes += 1;
    },
    getAttribute: (n: string) => attrs.get(n) ?? null,
    setAttribute: (n: string, v: string) => {
      attrs.set(n, v);
      writes += 1;
    },
    writes: () => writes,
  };
}

describe('writes that change nothing are skipped', () => {
  it('writes a value once, and again only when it differs', () => {
    const el = element();
    const page = el as unknown as HTMLElement;
    for (let i = 0; i < 5; i++) {
      setText(page, '12');
      setHidden(page, true);
      setAttr(page, 'aria-label', 'Health');
    }
    expect(el.writes()).toBe(3);
    setText(page, '11');
    expect(el.textContent).toBe('11');
    expect(el.writes()).toBe(4);
  });
});

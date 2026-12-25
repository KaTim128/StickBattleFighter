/**
 * Writes to the page that are skipped when nothing would change. The browser does not check for us: a value written again, even the same one, can make it
 * work out styles and layout anew, sixty times a second during a fight (owner, 25/12/2026: smooth fights on a phone).
 */
export function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

export function setHidden(el: HTMLElement, hidden: boolean): void {
  if (el.hidden !== hidden) el.hidden = hidden;
}

export function setAttr(el: HTMLElement, name: string, value: string): void {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

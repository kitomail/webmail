/**
 * kitomail (r6y, 21.12.2026): the list of the other signed-in accounts in the
 * account menu shows whole rows only.
 *
 * On a phone the menu ends above the bottom edge and the list takes what room
 * is left; with five accounts or more the last row was cut in half, and
 * nothing said that the list could be swiped. Now the list is cut between two
 * rows: as many whole rows as fit, the rest lies below in the list, which
 * snaps to whole rows (kitomail.css). On a wider screen the list shows at most
 * four accounts at a glance.
 */

/** Widest screen that counts as a phone, as in kitomail.css. */
export const KITO_ACCOUNT_LIST_PHONE_MAX = 767;

/** Accounts at a glance on a wider screen. */
export const KITO_ACCOUNT_LIST_DESKTOP_ROWS = 4;

/**
 * How many of the rows fit, given where each row ends (from the list's top
 * edge) and the room the list has: at most `maxRows`, and at least one.
 */
export function wholeRowsThatFit(rowBottoms: readonly number[], room: number, maxRows = Infinity): number {
  let count = 0;
  for (const bottom of rowBottoms) {
    if (count >= maxRows || bottom > room + 0.5) break;
    count += 1;
  }
  return Math.max(Math.min(1, rowBottoms.length), count);
}

/**
 * Hold `list` to whole rows. Measures afresh every call (the height it set
 * before is taken off first), so it can run again when the screen turns.
 * Returns the rows shown; all of them when the list fits as it is.
 */
export function fitAccountList(list: HTMLElement, maxRows = Infinity): number {
  list.style.removeProperty('max-height');
  const rows = Array.from(list.children).filter((row): row is HTMLElement => row instanceof HTMLElement && row.offsetHeight > 0);
  if (rows.length === 0) return 0;
  // Measured from the inside of a top border (kitomail.css may draw a line
  // there); the height set is the whole box, border included (border-box).
  const top = list.getBoundingClientRect().top + list.clientTop - list.scrollTop;
  const bottoms = rows.map((row) => row.getBoundingClientRect().bottom - top);
  const count = wholeRowsThatFit(bottoms, list.clientHeight, maxRows);
  if (count < rows.length) list.style.setProperty('max-height', `${Math.floor(list.clientTop + bottoms[count - 1])}px`);
  return count;
}

/** Fit the list now and whenever the screen changes size; returns the function that stops it. */
export function keepAccountListFitted(list: HTMLElement): () => void {
  let frame = 0;
  const fit = () => {
    cancelAnimationFrame(frame);
    // Two frames: the menu is positioned and laid out before it is measured.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const phone = window.matchMedia(`(max-width: ${KITO_ACCOUNT_LIST_PHONE_MAX}px)`).matches;
        fitAccountList(list, phone ? Infinity : KITO_ACCOUNT_LIST_DESKTOP_ROWS);
      });
    });
  };
  fit();
  window.addEventListener('resize', fit);
  window.visualViewport?.addEventListener('resize', fit);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', fit);
    window.visualViewport?.removeEventListener('resize', fit);
    list.style.removeProperty('max-height');
  };
}

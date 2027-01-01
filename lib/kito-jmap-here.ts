/**
 * kitomail (r9e, 01.01.2027): the mail server under the webmail's own address.
 *
 * The mail server has an address of its own. At every start the browser had to connect there
 * too and ask first whether it may (CORS), six times there and back before the first mail; on
 * a mobile network that was the longest part of the start. Where the reverse proxy answers
 * `/.well-known/jmap`, `/jmap/session`, `/jmap/` and `/jmap/eventsource/` under the webmail's
 * address as well, JMAP_SAME_ORIGIN=true has the page ask there.
 *
 * Only the page's own requests move. The account keeps the server's real address: sign-ins,
 * settings and push are filed under it. Files (download, upload) stay at the real address, so
 * that nothing somebody sent is ever served under the webmail's.
 *
 * The requests keep the default credentials mode: without credentials a browser opens a second
 * connection to the same address, which costs what this saves. So the proxy has to drop the
 * page's cookies on the way in, and `WWW-Authenticate` on the way out, which makes Safari ask
 * for a password in a window of its own.
 */
import { desktopJmapBase, desktopJmapOrigin } from '@/lib/desktop/jmap-route';

type HereWindow = Window & { __kitoJmapHere?: string };

/** The origin of a server address without a path; null for any other. */
function bareOrigin(serverUrl: string | undefined): string | null {
  if (!serverUrl) return null;
  try {
    const url = new URL(serverUrl);
    return url.pathname === '/' && !url.search ? url.origin : null;
  } catch {
    return null;
  }
}

/** For the page's first script (app/(main)/layout.tsx): which server its own address answers for. */
export function kitoJmapHereScript(serverUrl: string): string {
  if (process.env.JMAP_SAME_ORIGIN !== 'true' || !bareOrigin(serverUrl)) return '';
  return `window.__kitoJmapHere=${JSON.stringify(serverUrl).replace(/</g, '\\u003c')};`;
}

export function isKitoJmapHere(serverUrl: string): boolean {
  if (typeof window === 'undefined') return false;
  const here = bareOrigin((window as HereWindow).__kitoJmapHere);
  return here !== null && bareOrigin(serverUrl) === here;
}

/** The base the session is asked for under. */
export function kitoJmapBase(serverUrl: string): string {
  return isKitoJmapHere(serverUrl) ? window.location.origin : desktopJmapBase(serverUrl);
}

/** The origin of the addresses the session names, but for files. */
export function kitoJmapOrigin(serverUrl: string): string {
  return isKitoJmapHere(serverUrl) ? window.location.origin : desktopJmapOrigin(serverUrl);
}

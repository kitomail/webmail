/**
 * kitomail: features the service doesn't offer, switched off in one place.
 *
 * - subAddressing: Stalwart has sub-addressing disabled for kitomail.com
 *   (name+tag@ is refused), so the composer's plus-address helper and the
 *   settings rows about it stay hidden.
 * - serverDetails: every kitomail account signs in with a password on the
 *   same server; the "How you sign in" and "Mail server address" rows
 *   tell customers nothing they need.
 * - autoBcc: "Auto BCC" on an address is hard to understand for private
 *   customers (08.12.2026); the field is hidden, a value already set
 *   stays as it is.
 * - apiKeys: API keys are not for private customers, and every key is one
 *   more way in (08.12.2026).
 * - encryptionAtRest: the "Encryption" section (Stalwart's encryption at rest
 *   with the customer's own key) is not offered (08.12.2026); switched
 *   off for the customer roles in Stalwart as well.
 */
export const KITOMAIL_FEATURES: {
  subAddressing: boolean; serverDetails: boolean; autoBcc: boolean; apiKeys: boolean; encryptionAtRest: boolean;
  linkMobileApp: boolean; recipientServerSearch: boolean; fewSettings: boolean; signatureSources: boolean;
  sieveEditor: boolean; commandPalette: boolean; vacationForward: boolean; sharing: boolean; spamSiege: boolean;
  adminProbe: boolean; settingsInMailbox: boolean; remindersPerCalendar: boolean;
  eventColor: boolean; scheduling: boolean; bulkDeleteAsks: boolean; unifiedAcrossAccounts: boolean;
  topBarAccount: boolean; readerLinkStatus: boolean; ownPicture: boolean;
  topBarShortcuts: boolean; settingsInAppMenu: boolean; shortReaderMenu: boolean; lightEvents: boolean;
} = {
  subAddressing: false,
  serverDetails: false,
  autoBcc: false,
  apiKeys: false,
  encryptionAtRest: false,
  // kitomail (09.12.2026): no "Link mobile app" – it signs customers into the
  // Bulwark Mail app, another project's app; mail apps use app passwords.
  linkMobileApp: false,
  // kitomail (09.12.2026, variant C): no "Search the server" under the recipient
  // suggestions - it searched only the user's own Sent folder, but read as if all
  // kitomail customers were searched. Contacts and recent recipients stay.
  recipientServerSearch: false,
  // kitomail (09.12.2026, „gute Standardwerte statt Schalter“):
  // Composing shows only the signature and Undo send, Reading only Downloads (desktop,
  // advanced); „Always show emails in light mode“ moves to Appearance. The other values
  // are fixed by policy.json (restrictions, locked) - see the kitomail register.
  fewSettings: true,
  // kitomail (09.12.2026): no „Use the signature of another address“ - hard to
  // understand, and in the beta nearly everyone has one address. A choice already
  // made stays as it is.
  signatureSources: false,
  // kitomail (10.12.2026): no „Edit rules as code (Sieve)“ on phone and desktop -
  // filters are made with the rule form only. A script changed in another app can only be
  // started over (Reset). The server refuses forwarding and rejecting either way.
  sieveEditor: false,
  // kitomail (10.12.2026): no command palette (phone menu entry, Ctrl/⌘+K). The
  // keyboard shortcuts help (`?`) and the global search stay.
  commandPalette: false,
  // kitomail (10.12.2026): no forwarding in the out of office reply. The server refuses
  // redirects anyway (Sieve: 0 redirects); hidden here too, should that ever change.
  vacationForward: false,
  // kitomail (10.12.2026): no sharing of calendars and address books (Share…, Free/busy,
  // Hide shared calendars). Typing an address to share with would tell whether that customer
  // exists - customers must never learn about each other.
  // 29.12.2026: nor of mail folders and files, and not in the menus of the calendar and
  // address book lists either; until then only the settings left it out.
  sharing: false,
  // kitomail (10.12.2026): three taps on the logo under About no longer open Bulwark's
  // game „Spam Siege“ - no use for customers, and English only.
  spamSiege: false,
  // kitomail (21.12.2026, r7a): the app does not ask whether a signed-in account is a
  // Stalwart admin (the shield to the admin console). Every load asked once per login and per
  // place (top bar, rail) for something customers never have; /admin checks the sign-in itself.
  adminProbe: false,
  // kitomail (28.12.2026, r8l): settings sync keeps one copy, the account's file on the webmail
  // server. Bulwark writes many of them into the mailbox's metadata as well, for its own mobile
  // app - an app kitomail doesn't offer, and a second place to clear.
  settingsInMailbox: false,
  // kitomail (29.12.2026, r8w): one default reminder for all calendars, in Settings > Calendar
  // (components/kitomail/kito-default-reminder.tsx). Bulwark sets it in each calendar's form.
  remindersPerCalendar: false,
  // kitomail (28.12.2026, r8k): an event is shown in its calendar's colour, always
  // (lib/calendar-event-color.ts), so its form offers none.
  eventColor: false,
  // kitomail (30.12.2026): no booking pages and no meeting polls, also not as an admin's way to
  // the switch. Both are public pages that take entries from people who are not signed in.
  scheduling: false,
  // kitomail (30.12.2026): what Bulwark turned round with 1.23 and 1.24 stays as it was here until
  // someone picks otherwise: deleting several messages asks first (the phone's notices have no
  // Undo), and the "All ..." views show the account on screen, not every login's mail together.
  bulkDeleteAsks: true,
  unifiedAcrossAccounts: false,
  // kitomail (31.12.2026, r9b): the desktop's top bar keeps our name with several accounts too; Bulwark
  // (since 1.26) puts the address of the account there. The account stands under the avatar.
  topBarAccount: false,
  // kitomail (31.12.2026, r9c): no bar with a link's address under a message, as before 1.26. In a newsletter
  // nearly every spot is a link, and on a touch screen the last one touched counts as pointed at, so the bar
  // stayed until the message was closed.
  readerLinkStatus: false,
  // kitomail (01.01.2027, r9g): new in Bulwark 1.26.4, not decided yet: an own picture under Settings > Account,
  // kept in the own contact. The phone's page has no row for it.
  ownPicture: false,
  // kitomail (02.01.2027, r9k): the desktop's top bar has no button for the keyboard shortcuts. The shortcuts
  // stay, and so does their list: `?`, and Settings > Accessibility.
  topBarShortcuts: false,
  // kitomail (02.01.2027, r9k): the app menu names the apps only; Settings is the gear right beside it.
  settingsInAppMenu: false,
  // kitomail (02.01.2027, r9k): the ⋮ of an open message shows the daily few, everything else is under
  // "More actions" (readerMenuSections in components/email/message-actions.ts).
  shortReaderMenu: true,
  // kitomail (02.01.2027, r9k): on a desktop an event is a light tint of its calendar's colour with a bar
  // at its start (hooks/use-light-events.ts). The phone keeps its own look.
  lightEvents: true,
};

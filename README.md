# kitomail webmail

Modified version of Bulwark Webmail 1.22.2 (https://github.com/bulwarkmail/webmail),
licensed under AGPL-3.0-only, as operated at https://mail.kitomail.com.

Changes against upstream 1.22.2:
- German informal locale ("du") as default `de`; the original formal German
  is available as "Deutsch (Sie)" (`de-formal`).
- Language picker: no grey hint beside "Deutsch (Du)" and "Deutsch (Sie)".
- Phone: mail text is shown at 17 px (like Apple Mail) unless a text size is set.
- German wording: labels are called "Eigene Ordner", shared labels "Tags".
- Dates and times follow the interface language (`lib/utils.ts`).
- Files: the "New text file" entry is hidden.
- Calendar: default colour #9B59EE instead of blue.
- Safari: printing no longer waits for images (first Cmd+P printed blank).
- Limits: reaching the folder, identity or address book limit (overQuota)
  shows a dialog in all languages (`components/kitomail/limit-dialog.tsx`).
- Settings: "Use your mail in other apps" explains when an app password is
  needed; the two-step sign-in heading says "(2FA)" (de, de-formal, en).
- Switched off in `lib/kitomail-features.ts`: the plus-address helper and its
  settings (sub-addressing is disabled on the server), and the "How you sign
  in" and "Mail server address" rows.
- Phone (home-screen web app): after turning the phone, the page goes back
  to the top; iOS left it shifted by the status bar
  (`components/kitomail/scroll-reset.tsx`).
- Mail import: a 429 without the upload quota (the server's request rate
  limit) pauses 20 seconds instead of until the hour ends; the note before
  an import no longer names fixed limits.
- Remote content: with the remote-content proxy on, pictures come through
  this server, so the no-third-party mode no longer blocks them.
- Notification sounds play through Web Audio (iOS showed <audio> as a player
  on the lock screen).
- Read receipt prompt without the fixed English labels; plain-text mail
  breaks long words and links.
- Mountain View: the settings tab gets the same pill as the other tabs.
- `kitomail/kitomail.css`: visual adjustments, injected by the reverse proxy
  (not part of the image).

Phone layout following the kitomail Style Guide (layout "search bar on top";
most of the look comes from `kitomail/kitomail.css`, the code changes below):
- Sheets: settings pages, dialogs and forms open as sheets from the bottom
  with a header (✕ / ✓); sub-menus open as pages, confirmations as action
  sheets; sheets slide down when closed.
- Mail list: grouped cards; long press selects; swipe left deletes, swipe
  right archives (also whole conversations); floating action bar while
  selecting.
- Reading view: floating bar with the subject, ⋯ menu as a sheet,
  unsubscribe card; mail source with a copy button; "Export as .eml" is
  not offered on the phone.
- Search sits in the header pill; filters open as a form sheet.
- Settings: groups in cards. General, Account, Password & sign-in, App
  passwords, Masked addresses, Privacy & security, Notifications,
  Appearance, Offline, Accessibility, Filters, Vacation and the Calendar,
  Contacts and Files settings are reworked for the phone. Hidden: Sieve
  editor, API keys, encryption, sharing, "Link mobile app", and Backup &
  import on the phone. Where options were reduced, the desktop shows the
  same set.
- Customer-facing texts name kitomail instead of Bulwark (all languages).
- Calendar: view picker as a pill, ‹ Today ›, event view and event/task
  forms as sheets, new event by long press, custom reminders; week and day
  show three days at a time.
- Contacts: list with a letter column, contact card that collapses while
  scrolling, new/edit contact as a form sheet; phone numbers are formatted
  while typing (libphonenumber-js, runs locally).
- Files: header pill, list in the style of Contacts, dialogs as sheets.
  Preview is always dark with a glass bar; swipe between pictures,
  edge swipes turn pictures, ✕ closes.
- Back swipe (iOS home-screen web app): the history entry is made on the
  tap, so swiping back shows the real list; one step back per level in
  Mail, Contacts and Files folders (`hooks/use-browser-navigation.ts`,
  `hooks/use-close-on-back.ts`, `hooks/use-kito-folder-steps.ts`).
- Notices on the phone: 2 s, errors 3 s.

Build:
  docker build --build-arg GIT_COMMIT=1.22.2-kitomail-r4n -t kitomail/bulwark:1.22.2-k1-r4n .

Original Bulwark README: [README.bulwark.md](README.bulwark.md)

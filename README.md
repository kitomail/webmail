# kitomail webmail

Modified version of Bulwark Webmail 1.22.1 (https://github.com/bulwarkmail/webmail),
licensed under AGPL-3.0-only, as operated at https://mail.kitomail.com.

Changes against upstream 1.22.1:
- German informal locale ("du") as default `de`; the original formal German
  is available as "Deutsch (Sie)" (`de-formal`).
- Language picker: no grey hint beside "Deutsch (Du)" and "Deutsch (Sie)".
- Phone: a second tap on the ⋮ menu closes it.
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
- `kitomail/kitomail.css`: visual adjustments, injected by the reverse proxy
  (not part of the image).

Build:
  docker build --build-arg GIT_COMMIT=$(git rev-parse --short HEAD) -t kitomail/bulwark:1.22.1-du11 .

Original Bulwark README: [README.bulwark.md](README.bulwark.md)

# kitomail webmail

The webmail of kitomail, in use at https://mail.kitomail.com: mail, calendar,
contacts and files in one place.

This is a modified version of [Bulwark Webmail](https://github.com/bulwarkmail/webmail)
1.22.8, licensed under AGPL-3.0-only. It has been modified since November 2026;
the commit history shows what changed and when.

## What is different

- **Phone:** a layout of its own with search at the top, a floating navigation
  at the bottom, and menus and forms as sheets. The bars make room while you
  scroll. Back always goes exactly one step back.
- **Calendar on the phone:** year, month, week, day, agenda and tasks. A long
  press makes a new event or moves an existing one.
- **Dates and times on the phone:** picked, not typed. iPhones use the system's
  picker, Android phones get wheels.
- **Message list:** grouped by day, week, month and year if you like, also with
  unread messages first.
- **Import:** mail and contacts wait when the server asks for a pause.
- **Settings:** fewer of them, and the same on all devices if you like. What
  the service does not offer is switched off in one place.
- **German:** `de` uses the informal "du". The original formal German is
  available as "Deutsch (Sie)" (`de-formal`).

## Where things are

| Path | What |
|---|---|
| `components/kitomail/` | our own components, including the phone's calendar |
| `hooks/use-kito-*` | behaviour on the phone |
| `lib/kitomail-features.ts` | features we switched off, with the reasons |
| `locales/de`, `locales/de-formal` | German, informal and formal |
| `kitomail/kitomail.css` | the look; added by our web server, not part of the image |

## Build

    docker build --build-arg GIT_COMMIT=$(git rev-parse --short HEAD) -t kitomail-webmail .

## License

AGPL-3.0-only, see [LICENSE](LICENSE) and [NOTICE](NOTICE). The name "kitomail"
and the kitomail logo may not be used for other services.

Original README of Bulwark Webmail: [README.bulwark.md](README.bulwark.md)

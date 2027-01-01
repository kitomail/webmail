/**
 * kitomail (decided 09.12.2026): texts customers see in the webmail name the app
 * "kitomail", not "Bulwark". Only these keys, in every language, so a Bulwark update
 * brings its new wording and this keeps working. Left alone on purpose: "About" (names
 * Bulwark as the source, with the source-code link), the Bulwark Mail app (a real other
 * app), the Bulwark push relay, desktop and plugin texts.
 */
type Messages = Record<string, unknown>;

export const KITOMAIL_BRAND_KEYS: readonly string[] = [
  'offlineStorage.safari_hint',
  'offlineStorage.storage_full_text',
  'shared_tags.unavailable',
  'shared_tags.save_failed',
  'shared_tags.save_pending',
  'email_composer.submission_quota',
  'mail_import.pst_error_encrypted',
  'mail_import.pst_error_not_pst',
  'mail_import.pst_error_unreadable',
  'mail_import.failure_unreadable_file',
  'recover_deleted.restore_hint',
  'vacation_calendar.no_calendar',
  'find_time.unavailable',
  'find_time.unknown_note',
  'find_time.directory_off',
  'uxs_login.provider_unsupported',
  // new in Bulwark 1.26 (r9g)
  'login.error.store_not_cleared',
  'login.error.browser_storage_full',
  'offline.set_aside.checking',
];

const NAME = /\bBulwark\b/g;

/** The catalog with "Bulwark" replaced by "kitomail" in KITOMAIL_BRAND_KEYS; the input is left as it is. */
export function withKitomailBrand(messages: Messages): Messages {
  let out = messages;
  for (const key of KITOMAIL_BRAND_KEYS) {
    const path = key.split('.');
    let node: unknown = out;
    for (const part of path) node = node && typeof node === 'object' ? (node as Messages)[part] : undefined;
    if (typeof node !== 'string' || !NAME.test(node)) { NAME.lastIndex = 0; continue; }
    NAME.lastIndex = 0;
    const branded = node.replace(NAME, 'kitomail');
    // Copy only the objects along the path, so the imported catalogs stay untouched.
    const root: Messages = { ...out };
    let parent = root;
    for (let i = 0; i < path.length - 1; i++) {
      const child = parent[path[i]];
      parent[path[i]] = { ...(child as Messages) };
      parent = parent[path[i]] as Messages;
    }
    parent[path[path.length - 1]] = branded;
    out = root;
  }
  return out;
}

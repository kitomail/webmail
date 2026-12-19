import type { FilterComparator, FilterRule } from '@/lib/jmap/sieve-types';
import type { Mailbox } from '@/lib/jmap/types';

/**
 * kitomail (10.12.2026; Style Guide „Filter“): what a filter rule offers, on the
 * phone and on the desktop alike. Four conditions, four actions, the first matching rule
 * wins. Bulwark's other choices (Cc, Delivered to, header, size, body, every message,
 * regex and patterns, copy, forward, reject, discard, keep, a period) are not offered;
 * a rule that already uses one keeps it as it is.
 */

/** The condition kinds, in the rule editor's own words (attachment_any = has an attachment). */
export const KITO_FILTER_KINDS = ['from', 'to', 'subject', 'attachment_any'] as const;

/** The comparisons per kind. */
export const KITO_FILTER_COMPARATORS: Record<string, FilterComparator[]> = {
  from: ['address_is', 'domain_is', 'contains'],
  to: ['address_is', 'domain_is', 'contains'],
  subject: ['contains', 'not_contains', 'is'],
  attachment_any: [],
};

/** The actions, as the rule editor's checklist keys. */
export const KITO_FILTER_ACTIONS = ['move', 'markRead', 'star', 'tag'] as const;

/** The checklist keys that are not offered; shown only while a rule still uses one. */
export const KITO_HIDDEN_ACTIONS = ['copy', 'forward', 'keep', 'reject', 'discard'] as const;

/**
 * Folders a rule can move mail to: the Inbox, Archive, Spam and the user's own folders.
 * Drafts, Sent, Trash and the other system folders are no place for incoming mail.
 */
export function kitoRuleFolderAllowed(mailbox: Pick<Mailbox, 'role'>): boolean {
  return !mailbox.role || mailbox.role === 'inbox' || mailbox.role === 'archive' || mailbox.role === 'junk';
}

/** Saved as kitomail wants it: the first matching rule ends the run (10.12.2026). */
export function kitoRule(rule: FilterRule): FilterRule {
  return { ...rule, stopProcessing: true };
}

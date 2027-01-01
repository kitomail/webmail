import { usePolicyStore } from '@/stores/policy-store';
import { useSettingsStore } from '@/stores/settings-store';

/**
 * kitomail (r9i, 02.01.2027): the "Trusted Senders" address book is made, and a customer's list is
 * moved into it, only when the server's settings for everybody are in and leave it on.
 *
 * Bulwark's own default is on. On a slow line, or when those settings do not load at all, the
 * webmail made the book and moved the list although it is switched off here - and a list in the
 * book no longer counts once the setting is off.
 */
export function trustedBookPolicyKnown(): boolean {
  const { source, partial } = usePolicyStore.getState();
  return source === 'server' && !partial;
}

/** Whether the book may be written to now. Reading one that is there is never a question. */
export function trustedBookMayBeWritten(): boolean {
  if (!trustedBookPolicyKnown()) return false;
  const rule = usePolicyStore.getState().policy.restrictions?.trustedSendersAddressBook;
  if (rule?.locked && rule.value === false) return false;
  return useSettingsStore.getState().trustedSendersAddressBook === true;
}

let waiting: (() => void) | null = null;

/** Runs `then` once the settings for everybody are in. The latest asker alone is told. */
export function onceTrustedBookPolicyKnown(then: () => void): void {
  waiting = then;
}

usePolicyStore.subscribe(() => {
  if (!waiting || !trustedBookPolicyKnown()) return;
  const then = waiting;
  waiting = null;
  // After everybody else has taken the new settings on (a locked value goes into the user's own).
  setTimeout(then, 0);
});

"use client";

import { ChevronDown, ChevronUp } from "@/components/icons";
import { Button } from "@/components/ui/button";

/**
 * kitomail (19.12.2026, phone): a simpler head for the composer.
 * From shows the address alone (variant B) - the name only where the same
 * address is listed more than once, so those senders can still be told apart.
 * The To row carries a single chevron instead of Contacts, Cc and Bcc
 * (variant A); it brings up Cc and Bcc together.
 */

/** The addresses (lower case) that more than one listed sender uses. */
export function kitoSharedFromAddresses(identities: ReadonlyArray<{ email?: string | null }>): Set<string> {
  const seen = new Set<string>();
  const shared = new Set<string>();
  for (const identity of identities) {
    const email = identity.email?.toLowerCase();
    if (!email) continue;
    if (seen.has(email)) shared.add(email);
    seen.add(email);
  }
  return shared;
}

/**
 * The text of a sender in the From list. On the phone the address alone,
 * unless another sender uses it too; elsewhere Bulwark's "Name <address>".
 */
export function kitoFromLabel(
  identity: { name?: string | null; email?: string | null },
  displayEmail: string,
  phone: boolean,
  shared: Set<string>,
): string {
  const name = identity.name;
  if (!name) return displayEmail;
  if (phone && !shared.has((identity.email ?? "").toLowerCase())) return displayEmail;
  return `${name} <${displayEmail}>`;
}

/** Cc and Bcc count as open when either row shows. */
export function kitoCcBccOpen(showCc: boolean, showBcc: boolean): boolean {
  return showCc || showBcc;
}

/**
 * What the chevron does: closed, it opens both rows; open, it closes the rows
 * that hold no address - a row with an address stays, so nothing typed is hidden.
 */
export function kitoCcBccNext(state: { showCc: boolean; showBcc: boolean; ccCount: number; bccCount: number }): { showCc: boolean; showBcc: boolean } {
  if (!kitoCcBccOpen(state.showCc, state.showBcc)) return { showCc: true, showBcc: true };
  return { showCc: state.ccCount > 0, showBcc: state.bccCount > 0 };
}

export function KitoCcBccToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const Icon = open ? ChevronUp : ChevronDown;
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onToggle}
      className="h-7 w-7 p-0"
      aria-expanded={open}
      aria-label="Cc, Bcc"
      title="Cc, Bcc"
      data-testid="composer-cc-bcc-toggle"
      data-kito-cc-bcc-toggle=""
    >
      <Icon className="w-4 h-4" />
    </Button>
  );
}

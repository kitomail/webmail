/**
 * kitomail: features the service doesn't offer, switched off in one place.
 *
 * - subAddressing: Stalwart has sub-addressing disabled for kitomail.com
 *   (name+tag@ is refused), so the composer's plus-address helper and the
 *   settings rows about it stay hidden.
 * - serverDetails: every kitomail account signs in with a password on the
 *   same server; the "How you sign in" and "Mail server address" rows
 *   tell customers nothing they need.
 */
export const KITOMAIL_FEATURES: { subAddressing: boolean; serverDetails: boolean } = {
  subAddressing: false,
  serverDetails: false,
};

import { describe, expect, it } from 'vitest';
import { replyAllReachesMore } from '@/lib/reply-recipients';

// kitomail (r7q): "Reply all" stands under a message on the phone only when it reaches
// somebody "Reply" does not.

const me = { email: 'anna@example.org' };
const ben = { email: 'ben@example.org' };
const carla = { email: 'carla@example.org' };
const own = [me.email, 'anna.alias@example.org'];

describe('kitomail: whether "Reply all" reaches more (r7q)', () => {
  it.each([
    ['only the user', { from: [ben], to: [me] }, false],
    ['another recipient', { from: [ben], to: [me, carla] }, true],
    ['somebody in Cc', { from: [ben], to: [me], cc: [carla] }, true],
    ['two addresses of the user', { from: [ben], to: [me], cc: [{ email: 'Anna.Alias@example.org' }] }, false],
    ['the sender in Cc', { from: [ben], to: [me], cc: [{ email: 'BEN@example.org' }] }, false],
    ['a blind copy, nobody named', { from: [ben], to: [] }, false],
    ['a list that answers to itself', { from: [ben], replyToAddresses: [carla], to: [carla] }, false],
    ['sent by the user to two', { from: [me], to: [ben, carla] }, false],
    ['sent by the user with a Cc', { from: [me], to: [ben], cc: [carla] }, true],
    ['nothing', undefined, false],
  ])('%s', (_name, source, more) => {
    expect(replyAllReachesMore(source, own)).toBe(more);
  });
});

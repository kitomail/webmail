import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({ useTranslations: () => (key: string, values?: Record<string, unknown>) =>
  key === 'delete_warning' ? `${key} ${values?.address}` : key === 'page' ? `${values?.page}/${values?.pages}` : key }));

const state = vi.hoisted(() => ({ client: null as unknown, account: 'session-a', slot: 1 }));
vi.mock('@/stores/auth-store', () => ({ useAuthStore: Object.assign(
  (selector: (s: { client: unknown }) => unknown) => selector({ client: state.client }),
  { getState: () => ({ client: state.client }) },
) }));
vi.mock('@/stores/account-store', () => ({ useAccountStore: (selector: (s: { activeAccountId: string }) => unknown) => selector({ activeAccountId: state.account }) }));
vi.mock('@/lib/auth/active-account-slot', () => ({ getActiveAccountSlot: () => state.slot }));
vi.mock('@/lib/stalwart/principal', () => ({ isStalwartJmapPassthroughEnabled: async () => true }));
vi.mock('@/lib/browser-navigation', () => ({ apiFetch: vi.fn() }));
vi.mock('@/lib/lite', () => ({ IS_LITE: false }));
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

import { apiFetch } from '@/lib/browser-navigation';
import { bumpStoreEpoch } from '@/lib/store-epoch';
import { useIdentityStore } from '@/stores/identity-store';
import { MaskedAddressesSection } from "@/components/settings/masked-addresses-section";

const namespaces = ['urn:stalwart:jmap', 'urn:inbuxa:jmap:registry'];
const fetchMock = vi.mocked(apiFetch);
const client = (namespace: string) => ({
  getAccountId: () => 'personal',
  hasAccountCapability: (cap: string, id: string) => cap === namespace && id === 'personal',
  getCapabilities: () => ({ 'urn:ietf:params:jmap:core': { maxObjectsInGet: 10 } }),
});
const initial = () => ({ id: 'existing', accountId: 'personal', email: 'mask@example.test', forDomain: 'https://shop.example.test', description: 'Shop', enabled: true });
const reply = (method: string, result: unknown) => new Response(JSON.stringify({ methodResponses: [[method, result, 'masked']] }));
const requests = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).methodCalls[0]);
const clipboard = vi.fn(async () => {});
let records = [initial()];
let denied: 'read' | 'create' | 'update' | 'destroy' | null = null;
let destroyReply: 'success' | 'ambiguous' | 'unsupported' = 'success';
beforeEach(() => {
  bumpStoreEpoch();
  useIdentityStore.setState({ identities: [] });
  state.client = client(namespaces[1]);
  state.account = 'session-a';
  state.slot = 1;
  records = [initial()];
  denied = null;
  destroyReply = 'success';
  clipboard.mockClear();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: clipboard } });
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    const [method, args] = body.methodCalls[0];
    const enabledProperty = body.using[1] === namespaces[0] ? 'enable' : 'enabled';
    if (method.endsWith('/query')) return denied === 'read' ? reply('error', { type: 'forbidden' }) :
      reply(method, { ids: records.slice(args.position, args.position + args.limit).map(r => r.id), total: records.length });
    if (method.endsWith('/get')) return reply(method, { accountId: 'personal', list: records.filter(r => args.ids.includes(r.id)).map(r => {
      // Native ordinary-user responses bind ownership at the get envelope.
      const { enabled, accountId: _owner, ...rest } = r;
      return { ...rest, [enabledProperty]: enabled };
    }) });
    if (args.destroy) {
      const id = args.destroy[0];
      if (denied === 'destroy') return reply(method, { accountId: 'personal', notDestroyed: { [id]: { type: 'forbidden' } } });
      if (destroyReply === 'ambiguous') return reply(method, { accountId: 'personal' });
      if (destroyReply === 'unsupported') return reply('error', { type: 'unknownMethod' });
      records = records.filter(r => r.id !== id);
      return reply(method, { accountId: 'personal', destroyed: [id] });
    }
    if (args.create) {
      if (denied === 'create') return reply(method, { notCreated: { new: { type: 'forbidden' } } });
      const input = args.create.new;
      // Stalwart's answer for a domain the account has no address on.
      if (input.emailDomain === 'other.test') return reply(method, { notCreated: { new: { type: 'forbidden', properties: ['emailDomain'] } } });
      records.push({ ...initial(), id: 'new', email: 'new@example.test', description: input.description, forDomain: input.forDomain, enabled: input[enabledProperty] });
      return reply(method, { created: { new: { id: 'new' } } });
    }
    const id = Object.keys(args.update)[0];
    if (denied === 'update') return reply(method, { notUpdated: { [id]: { type: 'forbidden' } } });
    const patch = args.update[id];
    records = records.map(r => r.id === id ? { ...r,
      ...(patch.description !== undefined ? { description: patch.description } : {}),
      ...(patch[enabledProperty] !== undefined ? { enabled: patch[enabledProperty] } : {}),
    } : r);
    return reply(method, { updated: { [id]: null } });
  });
});

// kitomail (Style Guide, Masked addresses, phone): list in a card, + Create as a form
// sheet, a sub-page per address; Refresh only when a message asks for it.
const phone = { backLabel: 'back', onCloseAll: vi.fn() };

describe('Masked addresses on the phone', () => {
  it('lists the address with description and website, without count or Refresh', async () => {
    render(<MaskedAddressesSection phone={phone} />);
    const row = await screen.findByTestId('kito-masked-existing');
    expect(row.textContent).toContain('mask@example.test');
    expect(row.textContent).toContain('Shop · https://shop.example.test');
    expect(screen.queryByText('count')).toBeNull();
    expect(screen.queryByTestId('kito-masked-refresh')).toBeNull();
    expect(screen.getByTestId('kito-masked-create')).toBeTruthy();
  });

  it('a disabled address says Disabled on its second line', async () => {
    records = [{ ...initial(), enabled: false }];
    render(<MaskedAddressesSection phone={phone} />);
    expect((await screen.findByTestId('kito-masked-existing')).textContent).toContain('Shop · disabled');
  });

  it('creates from the form sheet and closes it', async () => {
    render(<MaskedAddressesSection phone={phone} />);
    fireEvent.click(await screen.findByTestId('kito-masked-create'));
    fireEvent.change(await screen.findByTestId('kito-masked-website'), { target: { value: 'news.example.test' } });
    fireEvent.change(screen.getByTestId('kito-masked-description'), { target: { value: 'News' } });
    fireEvent.submit(screen.getByTestId('kito-masked-description').closest('form') as HTMLFormElement);
    expect(await screen.findByTestId('kito-masked-new')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('kito-masked-website')).toBeNull());
    expect(screen.queryByText('saved')).toBeNull();
    const create = requests().find(([, args]) => args.create)?.[1];
    expect(create.create.new).toMatchObject({ description: 'News', forDomain: 'news.example.test' });
  });

  it('opens a sub-page per address: title from the description, copy, switch, delete asks', async () => {
    const { baseElement } = render(<MaskedAddressesSection phone={phone} />);
    fireEvent.click(await screen.findByTestId('kito-masked-existing'));
    const detail = await screen.findByTestId('kito-masked-detail');
    const heads = baseElement.querySelectorAll('[data-kito-sheet-head]');
    const head = heads[heads.length - 1];
    expect(head.querySelector('[data-kito-sheet-title]')?.textContent).toBe('Shop');
    expect(head.querySelector('[data-kito-sheet-back]')).toBeTruthy();
    fireEvent.click(within(detail).getByText('mask@example.test').closest('button') as HTMLElement);
    await waitFor(() => expect(clipboard).toHaveBeenCalledWith('mask@example.test'));
    fireEvent.click(screen.getByTestId('kito-masked-detail-delete'));
    expect(await screen.findByText('delete_title')).toBeTruthy();
    expect(records).toHaveLength(1);
  });

  it('saves the description when the field loses focus', async () => {
    render(<MaskedAddressesSection phone={phone} />);
    fireEvent.click(await screen.findByTestId('kito-masked-existing'));
    const field = await screen.findByTestId('kito-masked-detail-description');
    fireEvent.change(field, { target: { value: 'Shop 2' } });
    fireEvent.blur(field);
    await waitFor(() => expect(records[0].description).toBe('Shop 2'));
  });

  it('shows Refresh when the list could not be loaded', async () => {
    fetchMock.mockImplementation(async () => { throw new Error('offline'); });
    render(<MaskedAddressesSection phone={phone} />);
    expect(await screen.findByTestId('kito-masked-refresh')).toBeTruthy();
    expect(screen.getByText('load_failed')).toBeTruthy();
  });
});

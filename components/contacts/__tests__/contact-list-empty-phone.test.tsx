import { render } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

let phone = true;
vi.mock('@/hooks/use-kito-phone', () => ({ useKitoPhone: () => phone }));

import { ContactList } from '../contact-list';

const props = {
  contacts: [],
  selectedContactId: null,
  searchQuery: '',
  onSearchChange: vi.fn(),
  onSelectContact: vi.fn(),
  onCreateNew: vi.fn(),
  selectedContactIds: new Set<string>(),
  onToggleSelection: vi.fn(),
  onSelectRangeContacts: vi.fn(),
  onSelectAll: vi.fn(),
  onClearSelection: vi.fn(),
  onBulkDelete: vi.fn(),
  onBulkAddToGroup: vi.fn(),
  onBulkExport: vi.fn(),
  onEditContact: vi.fn(),
  onDeleteContact: vi.fn(),
  onAddContactToGroup: vi.fn(),
};

describe('no contacts yet: the icon (kitomail r5j, 17.12.2026)', () => {
  // Bulwark 1.26 draws the people everywhere.
  it('shows the people of the navigation bar, on the phone and elsewhere', () => {
    phone = true;
    const { container, unmount } = render(<ContactList {...props} />);
    expect(container.querySelector('[data-kito-empty-icon] svg.tabler-icon-users')).not.toBeNull();
    unmount();
    phone = false;
    const desk = render(<ContactList {...props} />);
    expect(desk.container.querySelector('[data-kito-empty-icon] svg.tabler-icon-users')).not.toBeNull();
  });
});

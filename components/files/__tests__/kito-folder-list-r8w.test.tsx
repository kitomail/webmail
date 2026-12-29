import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FolderPickerDialog } from '../folder-picker-dialog';

// kitomail r8w (29.12.2026, variant A): „Verschieben nach“ and „In Dateien speichern“ on the phone.

let phone = true;
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => phone,
}));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key, useLocale: () => 'en' }));

const folders = [
  { id: 'b', name: 'Fotos', parentId: null }, { id: 'a', name: 'Dokumente', parentId: null },
  { id: 'a2', name: 'Steuer', parentId: 'a' }, { id: 'a1', name: 'Rechnungen', parentId: 'a' }, { id: 'a11', name: '2026', parentId: 'a1' },
];
const open = (extra = {}) => {
  const props = { isOpen: true, onClose: vi.fn(), title: 'Verschieben nach', folders, currentId: 'a' as string | null, confirmText: 'move', onPick: vi.fn(), ...extra };
  render(<FolderPickerDialog {...props} />);
  return props;
};
const rows = () => [...document.querySelectorAll<HTMLButtonElement>('[data-kito-folder-list] [data-kito-row]')];

beforeEach(() => { phone = true; });

describe('the folder list on the phone', () => {
  it('shows every folder under its parent, without opening anything', () => {
    open();
    expect(rows().map((r) => [r.textContent, r.style.getPropertyValue('--kito-tiefe')])).toEqual([
      ['my_files', '0'], ['Dokumente', '1'], ['Rechnungen', '2'], ['2026', '3'], ['Steuer', '2'], ['Fotos', '1'],
    ]);
    expect(screen.queryByText('move')).toBeNull();
  });

  it('one tap picks and closes; the folder it is in cannot be picked', () => {
    const props = open();
    expect(rows()[1].disabled).toBe(true);
    fireEvent.click(rows()[1]);
    expect(props.onPick).not.toHaveBeenCalled();
    fireEvent.click(rows()[3]);
    expect(props.onPick).toHaveBeenCalledExactlyOnceWith('a11');
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('„Meine Dateien“ is the top level, and a moved folder is no target for itself', () => {
    const props = open({ excludeIds: new Set(['a1']) });
    expect(rows().map((r) => r.textContent)).toEqual(['my_files', 'Dokumente', 'Steuer', 'Fotos']);
    fireEvent.click(rows()[0]);
    expect(props.onPick).toHaveBeenCalledWith(null);
  });

  it('stays the tree with its button on the desktop, and where a folder can be made', () => {
    phone = false;
    open();
    expect(rows()).toHaveLength(0);
    expect(screen.getByText('move')).toBeTruthy();
  });
});

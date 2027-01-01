import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ContactCard } from '@/lib/jmap/types';

// kitomail r4s: an import makes its photos small before the cards go up.

const shrink = vi.fn(async (cards: ContactCard[]) =>
  cards.map((c) => ({ ...c, media: { m0: { kind: 'photo', uri: 'data:image/jpeg;base64,SMALL', mediaType: 'image/jpeg' } } }) as ContactCard));
vi.mock('@/lib/contact-photo', () => ({ shrinkContactPhotos: (cards: ContactCard[]) => shrink(cards) }));

const { ContactImportDialog } = await import('../contact-import-dialog');

const VCARD = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:Ada Lovelace', 'PHOTO;ENCODING=b;TYPE=JPEG:QUJD', 'END:VCARD', ''].join('\r\n');

describe('ContactImportDialog photos (r4s)', () => {
  it('sends the cards with their photos made small', async () => {
    const file = new File([VCARD], 'people.vcf', { type: 'text/vcard' });
    if (typeof file.text !== 'function') Object.defineProperty(file, 'text', { value: async () => VCARD });
    const onImport = vi.fn(async (cards: ContactCard[]) => cards.length);
    render(<ContactImportDialog existingContacts={[]} onImport={onImport} onClose={vi.fn()} initialFile={file} />);
    await screen.findByText('Ada Lovelace');
    expect(shrink).toHaveBeenCalledTimes(1);
    expect(shrink.mock.calls[0][0][0].media?.m0?.uri).toBe('data:image/jpeg;base64,QUJD');
    fireEvent.click(screen.getByRole('button', { name: 'import.import_button' }));
    await waitFor(() => expect(onImport).toHaveBeenCalled());
    expect(onImport.mock.calls[0][0][0].media?.m0?.uri).toBe('data:image/jpeg;base64,SMALL');
  });
});

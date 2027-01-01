import { afterEach, describe, expect, it, vi } from 'vitest';
import { KITO_UNDO_TOAST_MS, showUndoCard } from '@/lib/undo-deck';
import { effectiveToastDuration } from '@/lib/toast-duration';
import { useSettingsStore } from '@/stores/settings-store';
import { useToastStore } from '@/stores/toast-store';

// kitomail (31.12.2026, r9b): the card with Undo stays 3 s on a wider screen, as before 1.26,
// and the setting for notices does not lengthen it. Ctrl/⌘+Z still reaches the action after it.
describe('kitomail: how long the card with Undo stays', () => {
  afterEach(() => { useToastStore.setState({ toasts: [] }); useSettingsStore.getState().resetSettings(['toastDuration']); });

  it('is 3 seconds, whatever the setting says', () => {
    expect(KITO_UNDO_TOAST_MS).toBe(3000);
    for (const seconds of [0, 5, 20] as const) {
      useSettingsStore.setState({ toastDuration: seconds });
      useToastStore.setState({ toasts: [] });
      showUndoCard('Archived', { label: 'Undo', onClick: vi.fn() });
      const [card] = useToastStore.getState().toasts;
      expect(card.action?.label).toBe('Undo');
      expect(effectiveToastDuration(card)).toBe(3000);
      expect(card.duration).toBe(3000);
    }
  });
});

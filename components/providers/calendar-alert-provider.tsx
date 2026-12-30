"use client";

import { ToastContainer } from '@/components/ui/toast';
import { LiveRegions } from '@/components/ui/live-regions';
import { KitomailLimitDialog } from '@/components/kitomail/limit-dialog';
import { KitomailScrollReset } from '@/components/kitomail/scroll-reset';
import { useToastStore } from '@/stores/toast-store';

export function CalendarAlertProvider({ children }: { children: React.ReactNode }) {
  const toasts = useToastStore((s) => s.toasts);
  const removeToast = useToastStore((s) => s.removeToast);

  return (
    <>
      {children}
      <ToastContainer toasts={toasts} onClose={removeToast} />
      <LiveRegions />
      <KitomailLimitDialog />
      <KitomailScrollReset />
    </>
  );
}

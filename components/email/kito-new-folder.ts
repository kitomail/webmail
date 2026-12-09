"use client";

import { create } from "zustand";

/**
 * kitomail: "New folder…" at the end of a phone's Move sheet. Mail registers
 * how a folder is made (it holds the client, the name prompt and the toasts);
 * the sheet asks for a folder and moves the messages into it once it exists.
 */
export type NewFolderForMove = (onCreated: (mailboxId: string) => void) => void;

interface NewFolderState {
  create: NewFolderForMove | null;
  register: (create: NewFolderForMove | null) => void;
}

export const useKitoNewFolderStore = create<NewFolderState>((set) => ({
  create: null,
  register: (create) => set({ create }),
}));

/** Undefined where Mail isn't mounted, so nothing offers the row. */
export function useNewFolderForMove(): NewFolderForMove | undefined {
  return useKitoNewFolderStore((s) => s.create) ?? undefined;
}

"use client";

// Recent mail searches, surfaced as suggestions under the search bar (#845).
// Only the raw text queries are kept (never filter panel state), most recent
// first, deduplicated, and capped so the dropdown stays scannable.
//
// kitomail (r8v): one list per account. A second account in the same browser is not offered
// what the first one searched for, and an account that signs out takes its list along.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { onSealedStorageBack } from "@/lib/app-lock/sealed-stores";
import { useAccountStore } from "./account-store";

export const MAX_RECENT_SEARCHES = 10;

interface SearchHistoryState {
  /** The list of `accountId`, the account on screen. */
  recentSearches: string[];
  accountId: string | null;
  byAccount: Record<string, string[]>;
  /** Another account is on screen now (stores/auth-store). */
  showAccount: (accountId: string | null) => void;
  addRecentSearch: (query: string) => void;
  removeRecentSearch: (query: string) => void;
  /** Every account's list goes: a full sign-out. */
  clearRecentSearches: () => void;
  forgetAccount: (accountId: string) => void;
}

const isListOfText = (value: unknown): value is string[] => Array.isArray(value) && value.every((entry) => typeof entry === "string");

/** What was kept: a list per account, or until r8v one list for the browser. */
function readKept(kept: unknown): Record<string, string[]> {
  const { byAccount, recentSearches } = (kept ?? {}) as { byAccount?: unknown; recentSearches?: unknown };
  if (byAccount && typeof byAccount === "object") {
    return Object.fromEntries(Object.entries(byAccount).filter((entry): entry is [string, string[]] => isListOfText(entry[1])));
  }
  // The old list is an account's only where there is just one; else nobody can tell whose it was.
  const { accounts } = useAccountStore.getState();
  return accounts.length === 1 && isListOfText(recentSearches) ? { [accounts[0].id]: recentSearches } : {};
}

export const useSearchHistoryStore = create<SearchHistoryState>()(
  persist(
    (set, get) => {
      const change = (next: (list: string[]) => string[]) => set((state) => {
        const recentSearches = next(state.recentSearches);
        return { recentSearches, ...(state.accountId ? { byAccount: { ...state.byAccount, [state.accountId]: recentSearches } } : {}) };
      });
      return {
        recentSearches: [],
        accountId: null,
        byAccount: {},

        showAccount: (accountId) => set((state) => ({ accountId, recentSearches: state.byAccount[accountId ?? ""] ?? [] })),

        addRecentSearch: (query) => {
          const trimmed = query.trim();
          if (!trimmed) return;
          change((list) => [
            trimmed,
            ...list.filter((q) => q.toLowerCase() !== trimmed.toLowerCase()),
          ].slice(0, MAX_RECENT_SEARCHES));
        },

        removeRecentSearch: (query) => change((list) => list.filter((q) => q !== query)),

        clearRecentSearches: () => set({ recentSearches: [], byAccount: {} }),

        forgetAccount: (accountId) => {
          const { [accountId]: gone, ...byAccount } = get().byAccount;
          if (gone) set({ byAccount, ...(accountId === get().accountId ? { recentSearches: [] } : {}) });
        },
      };
    },
    {
      name: "search-history-storage",
      partialize: (state) => ({ byAccount: state.byAccount }),
      merge: (kept, current) => {
        const byAccount = readKept(kept);
        const accountId = useAccountStore.getState().activeAccountId;
        return { ...current, byAccount, accountId, recentSearches: byAccount[accountId ?? ""] ?? [] };
      },
    },
  ),
);

onSealedStorageBack(() => useSearchHistoryStore.persist.rehydrate());

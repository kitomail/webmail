"use client";

import dynamic from "next/dynamic";
import { useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Filter } from "@/components/icons";
import { MobileHeader } from "@/components/layout/mobile-header";
import { SearchBox, type ContactSearchField } from "@/components/search/search-box";
import { InlineNameField } from "@/components/ui/inline-name-field";
import { useKitoSearchScrollLock } from "@/hooks/use-kito-search-scroll-lock";
import { activeFilterCount, isFilterEmpty, type SavedSearch, type SearchFilters } from "@/lib/jmap/search-utils";
import type { Mailbox } from "@/lib/jmap/types";
import { localizeMailboxName } from "@/lib/mailbox-label";
import { groupSearchScopeFolders, SEARCH_SCOPE_ALL_FOLDERS } from "@/lib/search-scope-folders";
import type { ContactSuggestion } from "@/lib/search-suggestions";

// The filter sheet pulls in the settings rows (switches, select pages) and their stylesheets.
// It is mounted when the search is first opened, not with the mail list: React holds a drawing
// back until a new part's stylesheets are there, so the closed sheet kept the first mails
// waiting at every start (cold-start budget, lib/__tests__/boot-import-graph).
const KitoSearchFilterSheet = dynamic(
  () => import("@/components/search/kito-search-filter-sheet").then((m) => m.KitoSearchFilterSheet),
  { ssr: false },
);

export interface KitoPhoneSearchProps {
  /** On a phone; elsewhere nothing is drawn. */
  phone: boolean;
  pageOpen: boolean;
  setPageOpen: (open: boolean) => void;
  disabled: boolean;
  query: string;
  setQuery: (query: string) => void;
  onSearch: (query: string) => void;
  onClear: () => unknown;
  onSelectContact: (contact: ContactSuggestion, field: ContactSearchField) => void;
  filters: SearchFilters;
  setFilters: (filters: Partial<SearchFilters>) => void;
  clearFilters: () => void;
  filtersOpen: boolean;
  toggleFilters: () => void;
  /** Runs the search with its filters: at once, a moment after typing, or as the panel's button does. */
  runNow: () => Promise<void>;
  runSoon: () => void;
  run: () => unknown;
  /** Whether a change is still waiting to run (runSoon). */
  isWaiting: () => boolean;
  /** The folder to search in; left out where the results span several logins. */
  folder?: { mailboxes: Mailbox[]; value: string; onChange: (mailboxId: string) => void };
  save?: { onSave: (existing?: SavedSearch) => void; canSave: boolean; help?: string; selected?: SavedSearch; naming?: { onSave: (name: string) => void; onClose: () => void } | null };
}

/**
 * kitomail (Style Guide, Mail-Suche am Handy, 10.12.2026): the search in the head pill, its
 * suggestions as a list under it, the filters as a sheet. The list makes way for the
 * suggestions on the list's own background.
 */
export function useKitoPhoneSearch(p: KitoPhoneSearchProps): { active: boolean; filterButton: ReactNode; page: (title: string) => ReactNode } {
  const t = useTranslations();
  const tSaved = useTranslations("saved_searches");
  const [suggestHost, setSuggestHost] = useState<HTMLElement | null>(null);
  const [sheetWanted, setSheetWanted] = useState(false);
  if (!sheetWanted && (p.pageOpen || p.filtersOpen)) setSheetWanted(true);
  const filtersBefore = useRef<SearchFilters | null>(null);
  // The page stays put under the search (the filter sheet scrolls on its own).
  useKitoSearchScrollLock(p.phone && p.pageOpen && !p.filtersOpen, suggestHost);
  const active = !!p.query || !isFilterEmpty(p.filters);
  if (!p.phone) return { active, filterButton: null, page: () => null };

  const count = activeFilterCount(p.filters);
  const filterButton = (
    <button
      type="button"
      data-kito-search-filter=""
      onClick={() => {
        filtersBefore.current = { ...p.filters };
        if (!p.filtersOpen) p.toggleFilters();
      }}
      disabled={p.disabled}
      aria-label={t("advanced_search.toggle_filters")}
      className="relative flex-shrink-0 h-10 w-10 flex items-center justify-center rounded-full"
    >
      <Filter className="w-5 h-5" />
      {count > 0 && <span data-kito-filter-count="">{count}</span>}
    </button>
  );
  const folders = p.folder && groupSearchScopeFolders(p.folder.mailboxes);
  const folderOption = (mb: { id: string; depth: number; role?: string; name: string }) => ({
    value: mb.id,
    label: `${"\u00A0".repeat(mb.depth * 3)}${localizeMailboxName(mb.role, mb.name, (k) => t(`sidebar.mailboxes.${k}`))}`,
  });
  const page = (title: string) => (
    <>
      {p.pageOpen && (
        <div data-kito-search-page="" className="fixed inset-0 z-50 flex flex-col overflow-hidden overscroll-none bg-background pt-[var(--app-top-inset)]">
          <MobileHeader
            title={title}
            searchBack={{ onBack: () => p.setPageOpen(false), label: t('sidebar.mobile.go_back') }}
            searchField={
              <SearchBox
                value={p.query}
                onChange={p.setQuery}
                autoFocus
                placeholder={t('sidebar.search_placeholder')}
                suggestionsHost={suggestHost}
                onSubmit={(query) => { p.onSearch(query); p.setPageOpen(false); }}
                // kitomail (r7i, 22.12.2026): ✕ leaves the search for the folder, as in Files and as the
                // results' own ✕. It only emptied the field: the page stayed, with nothing under the pill.
                onClear={() => { void p.onClear(); p.setPageOpen(false); }}
                onSelectContact={(contact, field) => {
                  p.onSelectContact(contact, field);
                  p.setPageOpen(false);
                }}
                disabled={p.disabled}
                trailing={filterButton}
              />
            }
          />
          {/* Only the suggestions scroll; the pill stays where it is (10.12.2026). */}
          <div ref={setSuggestHost} data-kito-suggest-host="" className="flex-1 min-h-0 overflow-y-auto overscroll-contain" />
        </div>
      )}
      {sheetWanted && (
        <KitoSearchFilterSheet
          isOpen={p.filtersOpen}
          filters={p.filters}
          onChange={(patch, mode) => {
            p.setFilters(patch);
            if (mode === "debounced") p.runSoon();
            else void p.runNow();
          }}
          onClearAll={() => { p.clearFilters(); void p.runNow(); }}
          onDone={() => {
            if (p.isWaiting()) void p.runNow();
            filtersBefore.current = null;
            p.toggleFilters();
            p.setPageOpen(false);
          }}
          onCancel={() => {
            const before = filtersBefore.current;
            filtersBefore.current = null;
            if (before) { p.setFilters(before); void p.runNow(); }
            p.toggleFilters();
          }}
          folder={p.folder && folders ? {
            value: p.folder.value,
            groups: [
              {
                options: [
                  { value: "", label: t("advanced_search.all_folders_except_spam_trash") },
                  { value: SEARCH_SCOPE_ALL_FOLDERS, label: t("advanced_search.all_folders") },
                  ...folders.own.map(folderOption),
                ],
              },
              ...folders.shared.map((group) => ({ label: group.label, options: group.mailboxes.map(folderOption) })),
            ],
            // The default scope, shortened in the row (10.12.2026); the picker keeps the full name.
            shownLabel: p.folder.value === "" ? t("advanced_search.except_spam_trash_short") : undefined,
            onChange: (value) => {
              p.folder!.onChange(value);
              if (p.query.trim() || !isFilterEmpty(p.filters)) p.run();
            },
          } : undefined}
          save={p.save ? {
            onSave: () => p.save!.onSave(),
            disabled: !p.save.canSave,
            help: p.save.help,
            update: p.save.selected ? () => p.save!.onSave(p.save!.selected) : undefined,
          } : undefined}
        />
      )}
      {p.save?.naming && (
        <InlineNameField
          label={tSaved("name")}
          placeholder={tSaved("name")}
          sheet={{ title: tSaved("save"), confirmText: tSaved("save") }}
          {...p.save.naming}
        />
      )}
    </>
  );
  return { active, filterButton, page };
}

"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations, useLocale } from "next-intl";
import { Search, BookUser, Trash2, Users, Download, X, UserPlus, CheckSquare, Square, Filter, Mail, Phone, Image as ImageIcon, RotateCcw, Menu, ArrowDownAZ, Loader2, MoveTo, Upload, Printer, Merge, Send, MoreVertical } from "@/components/icons";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { ToolbarButton, ToolbarSearch, ToolbarSearchAction } from "@/components/ui/toolbar";
import { ContactListItem } from "./contact-list-item";
import { ContactContextMenu } from "./contact-context-menu";
import { useContactExportBusy } from "./contact-export";
import { ContactListPrint } from "./contact-print-views";
import { PluginActions } from "@/components/plugins/plugin-actions";
import { isContextMenuKey, useContextMenu } from "@/hooks/use-context-menu";
import { PhoneHeaderActions } from "@/components/layout/phone-header-actions";
import { cn } from "@/lib/utils";
import type { AnniversaryDate, ContactCard } from "@/lib/jmap/types";
import { getContactDisplayName, getContactSortName, hasContactPhoto } from "@/stores/contact-store";
import { useSettingsStore } from "@/stores/settings-store";
import { isAppShortcutBlocked, shortcutKey } from "@/lib/keyboard";
import { isSingleKeyShortcutOff } from "@/lib/single-key-shortcuts";
import { useDesktopCommands } from "@/lib/desktop/commands";
import { ContactRowsSkeleton } from "@/components/boot-skeleton/contacts-skeleton";
import { useKitoPhone } from "@/hooks/use-kito-phone";
import { useKitoStep } from "@/hooks/use-kito-step";
import { MobileHeader } from "@/components/layout/mobile-header";
import { ContextMenu, ContextMenuHeader, ContextMenuItem } from "@/components/ui/context-menu";
import { KitoContactFilterSheet } from "./kito-contact-filter-sheet";
import { KitoContactWindow, type KitoContactRowPlace, type KitoContactWindowHandle } from "./kito-contact-window";

type TriState = boolean | null;

interface ListFilters {
  organization: string;
  jobTitle: string;
  location: string;
  emailDomain: string;
  birthdayMonth: number | null;
  hasEmail: TriState;
  hasPhone: TriState;
  hasPhoto: TriState;
}

const EMPTY_FILTERS: ListFilters = {
  organization: "",
  jobTitle: "",
  location: "",
  emailDomain: "",
  birthdayMonth: null,
  hasEmail: null,
  hasPhone: null,
  hasPhoto: null,
};

function cycleTri(v: TriState): TriState {
  return v === null ? true : v === true ? false : null;
}

function countActiveFilters(f: ListFilters): number {
  let n = 0;
  if (f.organization.trim()) n++;
  if (f.jobTitle.trim()) n++;
  if (f.location.trim()) n++;
  if (f.emailDomain.trim()) n++;
  if (f.birthdayMonth !== null) n++;
  if (f.hasEmail !== null) n++;
  if (f.hasPhone !== null) n++;
  if (f.hasPhoto !== null) n++;
  return n;
}

function matchTri(actual: boolean, filter: TriState): boolean {
  if (filter === null) return true;
  return actual === filter;
}

function getAnniversaryMonth(date: AnniversaryDate): number | null {
  if (typeof date === "string") {
    const iso = date.match(/^(\d{4})-(\d{2})/);
    if (iso) return parseInt(iso[2], 10);
    const partial = date.match(/^--(\d{2})/);
    if (partial) return parseInt(partial[1], 10);
    return null;
  }
  if ("month" in date && date.month) return date.month;
  if ("utc" in date && date.utc) {
    const d = new Date(date.utc);
    return isNaN(d.getTime()) ? null : d.getUTCMonth() + 1;
  }
  return null;
}

function ToggleChip({ icon, label, value, onClick }: { icon: React.ReactNode; label: string; value: TriState; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition-colors border",
        value === true && "bg-primary/10 border-primary/30 text-primary",
        value === false && "bg-muted border-border text-muted-foreground line-through",
        value === null && "bg-background border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

interface ContactListProps {
  contacts: ContactCard[];
  /** A contact in an address book shared read-only: its menu has no Edit, Move or Delete. */
  isContactReadOnly?: (contact: ContactCard) => boolean;
  selectedContactId: string | null;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onSelectContact: (id: string) => void;
  onCreateNew: () => void;
  className?: string;
  selectedContactIds: Set<string>;
  onToggleSelection: (id: string) => void;
  onSelectRangeContacts: (id: string, sortedIds: string[]) => void;
  onSelectAll: (ids: string[]) => void;
  onClearSelection: () => void;
  onBulkDelete: () => void;
  onBulkAddToGroup: () => void;
  onBulkExport: () => void;
  onEditContact: (id: string) => void;
  onDeleteContact: (contact: ContactCard) => void;
  onAddContactToGroup: (id: string) => void;
  /** Opens the app's composer to the contact. */
  onComposeContact?: (contact: ContactCard) => void;
  /** "Merge with…" for one contact. */
  onMergeContact?: (contact: ContactCard) => void;
  /** Two or more ticked: merge them. */
  onBulkMerge?: () => void;
  /** One new message to everyone ticked. */
  onBulkCompose?: () => void;
  /** A line over the list, e.g. "Possible duplicates (2)". */
  banner?: React.ReactNode;
  /** Move contacts to another address book; undefined where there is none. */
  onMoveContacts?: (ids: string[]) => void;
  /** Show a burger button at the start that opens the (overlay) categories sidebar. */
  onMenuClick?: () => void;
  /** kitomail: that sidebar is open (the phone pill's ☰ shows ✕ then, as in Mail). */
  menuOpen?: boolean;
  /** The list shows one address book, category or group, not the whole account. */
  emptyView?: boolean;
  onImport?: () => void;
  /** Contacts' own entries in the phone header's ⋮. */
  phoneMenuItems?: (close: () => void) => React.ReactNode;
  /** The first fetch is still running: show placeholders, not "No contacts yet". */
  isLoading?: boolean;
  /** Print the list as it is on screen (filtered, sorted, grouped). */
  onPrint?: () => void;
  /** Set while the list is being printed: the name of what it shows. */
  printTitle?: string | null;
}

export function ContactList({
  contacts,
  isContactReadOnly,
  selectedContactId,
  searchQuery,
  onSearchChange,
  onSelectContact,
  onCreateNew,
  className,
  selectedContactIds,
  onToggleSelection,
  onSelectRangeContacts,
  onSelectAll,
  onClearSelection,
  onBulkDelete,
  onBulkAddToGroup,
  onBulkExport,
  onEditContact,
  onDeleteContact,
  onAddContactToGroup,
  onComposeContact,
  onMergeContact,
  onBulkMerge,
  onBulkCompose,
  banner,
  onMoveContacts,
  onMenuClick,
  menuOpen = false,
  phoneMenuItems,
  emptyView = false,
  onImport,
  isLoading = false,
  onPrint,
  printTitle,
}: ContactListProps) {
  const t = useTranslations("contacts");
  const kitoPhone = useKitoPhone();
  const tx = useTranslations("ux_pim_contact");
  const tMerge = useTranslations("ux_pim_cimport");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const density = useSettingsStore((state) => state.density);
  const groupByLetter = useSettingsStore((state) => state.groupContactsByLetter);
  const sortByLastName = useSettingsStore((state) => state.sortContactsByLastName);
  const updateSetting = useSettingsStore((state) => state.updateSetting);
  const { contextMenu, openContextMenu, openContextMenuFrom, closeContextMenu, menuRef } = useContextMenu<ContactCard>();
  // Opened by a long-press: the menu also offers Select, as touch has no Ctrl+click.
  const [menuByTouch, setMenuByTouch] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<ListFilters>(EMPTY_FILTERS);
  const activeFilters = countActiveFilters(filters);
  const exporting = useContactExportBusy();
  // kitomail (12.12.2026): on the phone the head is Mail's pill (☰, search, ⋮, avatar);
  // a tap in the search turns ☰ into ← and gives the field the whole pill.
  // r8i: back from a contact among the results the search is still there, without the keyboard.
  const [kitoSearchOpen, setKitoSearchOpen] = useState(() => kitoPhone && searchQuery !== "");
  const kitoSearchFocus = useRef(!kitoSearchOpen);
  // The ⋮ of the phone's selection bar: what has no button of its own there.
  const selectionMore = useContextMenu<null>();

  const monthNames = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { month: "long" });
    return Array.from({ length: 12 }, (_, i) => fmt.format(new Date(2000, i, 1)));
  }, [locale]);

  const filtered = useMemo(() => {
    const lower = searchQuery.trim().toLowerCase();
    const orgLower = filters.organization.trim().toLowerCase();
    const jobLower = filters.jobTitle.trim().toLowerCase();
    const locLower = filters.location.trim().toLowerCase();
    const domainLower = filters.emailDomain.trim().toLowerCase().replace(/^@/, "");

    return contacts.filter((c) => {
      const emails = c.emails ? Object.values(c.emails) : [];
      const phones = c.phones ? Object.values(c.phones) : [];
      const orgs = c.organizations ? Object.values(c.organizations) : [];
      const titles = c.titles ? Object.values(c.titles) : [];
      const addresses = c.addresses ? Object.values(c.addresses) : [];
      const anniversaries = c.anniversaries ? Object.values(c.anniversaries) : [];

      if (!matchTri(emails.length > 0, filters.hasEmail)) return false;
      if (!matchTri(phones.length > 0, filters.hasPhone)) return false;
      if (!matchTri(hasContactPhoto(c), filters.hasPhoto)) return false;

      if (orgLower) {
        const match = orgs.some((o) => {
          if (o.name?.toLowerCase().includes(orgLower)) return true;
          if (o.units?.some((u) => u.name?.toLowerCase().includes(orgLower))) return true;
          return false;
        });
        if (!match) return false;
      }

      if (jobLower) {
        if (!titles.some((ti) => ti.name?.toLowerCase().includes(jobLower))) return false;
      }

      if (locLower) {
        const match = addresses.some((a) => {
          const parts: string[] = [];
          if (a.full) parts.push(a.full);
          if (a.fullAddress) parts.push(a.fullAddress);
          if (a.locality) parts.push(a.locality);
          if (a.region) parts.push(a.region);
          if (a.country) parts.push(a.country);
          if (a.postcode) parts.push(a.postcode);
          if (a.street) parts.push(a.street);
          if (a.components) {
            for (const comp of a.components) {
              if (comp.value) parts.push(comp.value);
            }
          }
          return parts.some((p) => p.toLowerCase().includes(locLower));
        });
        if (!match) return false;
      }

      if (domainLower) {
        const match = emails.some((e) => {
          const at = e.address?.toLowerCase().split("@");
          return at && at.length > 1 && at[1].includes(domainLower);
        });
        if (!match) return false;
      }

      if (filters.birthdayMonth !== null) {
        const target = filters.birthdayMonth;
        const match = anniversaries.some((a) => a.kind === "birth" && getAnniversaryMonth(a.date) === target);
        if (!match) return false;
      }

      if (!lower) return true;
      const name = getContactDisplayName(c).toLowerCase();
      if (name.includes(lower)) return true;
      if (emails.some((e) => e.address?.toLowerCase().includes(lower))) return true;
      if (phones.some((p) => p.number?.toLowerCase().includes(lower))) return true;
      if (orgs.some((o) => o.name?.toLowerCase().includes(lower))) return true;
      return false;
    });
  }, [contacts, searchQuery, filters]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const nameA = getContactSortName(a, sortByLastName).toLowerCase();
      const nameB = getContactSortName(b, sortByLastName).toLowerCase();
      return nameA.localeCompare(nameB);
    });
  }, [filtered, sortByLastName]);

  const sortedIds = useMemo(() => sorted.map(c => c.id), [sorted]);

  // Group sorted contacts by first letter of the sort name (display name, or
  // surname when sorting by last name). Non-letter starters (digits, symbols,
  // empty) collect under "#" which sorts last.
  const groupedSections = useMemo(() => {
    const collator = new Intl.Collator(locale, { sensitivity: "base" });
    const groups = new Map<string, ContactCard[]>();
    for (const contact of sorted) {
      const name = getContactSortName(contact, sortByLastName).trim();
      const first = name.charAt(0);
      const letter = first && first.toLocaleUpperCase(locale).match(/\p{L}/u)
        ? first.toLocaleUpperCase(locale)
        : "#";
      const bucket = groups.get(letter);
      if (bucket) bucket.push(contact);
      else groups.set(letter, [contact]);
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => {
        if (a === "#") return 1;
        if (b === "#") return -1;
        return collator.compare(a, b);
      })
      .map(([letter, items]) => ({ letter, items }));
  }, [sorted, locale, sortByLastName]);

  const kitoSections = useMemo(() => groupByLetter ? groupedSections : [{ letter: "", items: sorted }], [groupByLetter, groupedSections, sorted]);

  const hasSelection = selectedContactIds.size > 0;
  const pluginContext = useMemo(() => ({ contactIds: [...selectedContactIds] }), [selectedContactIds]);
  const allSelected = sorted.length > 0 && sorted.every(c => selectedContactIds.has(c.id));

  // ---- Keyboard (R8): the list keys Mail and Files share --------------------
  // One row takes Tab (roving focus): the open contact, else the first.
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const cursorId = focusedId && sortedIds.includes(focusedId)
    ? focusedId
    : selectedContactId && sortedIds.includes(selectedContactId) ? selectedContactId : sortedIds[0] ?? null;
  // kitomail (r7s): on the phone only the rows around the screen are on the page.
  const kitoWindow = useRef<KitoContactWindowHandle>(null);
  const focusRow = useCallback((id: string) => {
    setFocusedId(id);
    const find = () => listRef.current?.querySelector<HTMLElement>(`[data-contact-id="${CSS.escape(id)}"]`);
    const row = find();
    if (!row && kitoWindow.current) {
      kitoWindow.current.reveal(id);
      requestAnimationFrame(() => requestAnimationFrame(() => find()?.focus({ preventScroll: true })));
      return;
    }
    row?.focus();
    row?.scrollIntoView?.({ block: "nearest" });
  }, []);

  // kitomail (13.12.2026): coming back to the list on the phone, the open contact is in
  // view again - not the top of the list. Once per visit, as soon as its row is there.
  const kitoScrolledTo = useRef(false);
  const kitoRowsReady = sorted.length > 0;
  useLayoutEffect(() => {
    if (!kitoPhone || kitoScrolledTo.current || !selectedContactId || !kitoRowsReady) return;
    const row = listRef.current?.querySelector<HTMLElement>(`[data-contact-id="${CSS.escape(selectedContactId)}"]`);
    if (!row) return;
    kitoScrolledTo.current = true;
    // Scroll only the list itself: scrollIntoView would also move every outer box (even the
    // page, by a few pixels) and push the head pill out of place (13.12.2026).
    const list = listRef.current!;
    const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    list.scrollTop = Math.max(0, offset - (list.clientHeight - row.offsetHeight) / 2);
  }, [kitoPhone, selectedContactId, kitoRowsReady]);

  const handleListKeyDown = (e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable=true]")) return;
    const mod = e.ctrlKey || e.metaKey;
    const index = cursorId ? sortedIds.indexOf(cursorId) : -1;
    const contact = cursorId ? sorted.find((c) => c.id === cursorId) : undefined;
    const moveTo = (next: number, extend: boolean) => {
      if (sortedIds.length === 0) return;
      const id = sortedIds[Math.max(0, Math.min(sortedIds.length - 1, next))];
      focusRow(id);
      if (extend) onSelectRangeContacts(id, sortedIds);
      else if (!hasSelection) onSelectContact(id);
    };
    if (isContextMenuKey(e) && contact) {
      e.preventDefault();
      const row = listRef.current?.querySelector<HTMLElement>(`[data-contact-id="${CSS.escape(contact.id)}"]`);
      if (row) openContextMenuFrom(row, contact);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      moveTo(index + (e.key === "ArrowDown" ? 1 : -1), e.shiftKey);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      moveTo(e.key === "Home" ? 0 : sortedIds.length - 1, e.shiftKey);
    } else if (e.key === "Enter" && contact) {
      e.preventDefault();
      onSelectContact(contact.id);
    } else if (e.key === " " && contact) {
      e.preventDefault();
      onToggleSelection(contact.id);
    } else if (mod && shortcutKey(e) === "a") {
      e.preventDefault();
      onSelectAll(sortedIds);
    } else if ((e.key === "Delete" || e.key === "Backspace") && !e.altKey) {
      // Backspace deletes too (⌘⌫ on a Mac), as in Mail and Files.
      if (hasSelection) {
        e.preventDefault();
        onBulkDelete();
      } else if (contact) {
        e.preventDefault();
        onDeleteContact(contact);
      }
    } else if (e.key === "Escape") {
      if (hasSelection) {
        e.preventDefault();
        onClearSelection();
      } else if (searchQuery) {
        e.preventDefault();
        onSearchChange("");
      }
    }
  };

  // "/" goes to the search from anywhere in Contacts, as in Mail.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isAppShortcutBlocked(e) || isSingleKeyShortcutOff(e)) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // Edit > Search contacts in the desktop app's menus.
  useDesktopCommands({ "edit.search": () => searchRef.current?.focus() }, { "edit.search": true });

  const leaveKitoSearch = () => {
    kitoSearchFocus.current = true;
    setKitoSearchOpen(false);
    onSearchChange("");
  };
  // kitomail (r8i): the open search is one step for Back, ticked contacts another.
  useKitoStep({ levels: kitoPhone && kitoSearchOpen ? 1 : 0, onBack: leaveKitoSearch, stays: true });
  useKitoStep({ levels: kitoPhone && selectedContactIds.size > 0 ? 1 : 0, onBack: onClearSelection });

  return (
    <div className={cn("flex flex-col h-full", className)}>
      {kitoPhone ? (
        <MobileHeader
          title={t("title")}
          onMenu={onMenuClick}
          menuOpen={menuOpen}
          onOpenSearch={kitoSearchOpen ? undefined : () => setKitoSearchOpen(true)}
          searchPlaceholder={t("search_placeholder")}
          searchActive={!!searchQuery}
          onClearSearch={() => onSearchChange("")}
          searchBack={kitoSearchOpen ? { onBack: leaveKitoSearch, label: t("clear_search") } : undefined}
          searchField={kitoSearchOpen ? (
            <div role="search" className="w-full">
              <ToolbarSearch
                ref={searchRef}
                autoFocus={kitoSearchFocus.current}
                placeholder={t("search_placeholder")}
                aria-label={t("search_placeholder")}
                autoComplete="off"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); leaveKitoSearch(); } }}
                onClear={() => onSearchChange("")}
                clearLabel={t("clear_search")}
                data-testid="kito-contact-search"
              />
            </div>
          ) : undefined}
          menuItems={(close) => (
            <>
              <ContextMenuItem icon={Filter} label={t("filters.title")} onClick={() => { close(); setFiltersOpen(true); }} />
              {phoneMenuItems?.(close)}
            </>
          )}
          selection={hasSelection ? {
            label: t("bulk.selected", { count: selectedContactIds.size }),
            clearLabel: t("bulk.clear"),
            selectAllLabel: t("bulk.select_all"),
            onClear: onClearSelection,
            onSelectAll: allSelected ? undefined : () => onSelectAll(sortedIds),
          } : undefined}
        />
      ) : (
      <div className="border-b border-border bg-background">
        <div className="px-3 h-14 flex items-center">
          <div className="flex items-center gap-1 w-full">
            {onMenuClick && (
              <ToolbarButton label={t("open_categories")} onClick={onMenuClick}>
                <Menu />
              </ToolbarButton>
            )}
            <ToolbarButton
              label={hasSelection ? (allSelected ? t("bulk.clear") : t("bulk.select_all")) : t("filters.select")}
              onClick={() => {
                if (hasSelection) {
                  if (allSelected) onClearSelection();
                  else onSelectAll(sortedIds);
                } else if (sortedIds.length > 0) {
                  const target = selectedContactId && sortedIds.includes(selectedContactId)
                    ? selectedContactId
                    : sortedIds[0];
                  onToggleSelection(target);
                }
              }}
              active={hasSelection}
            >
              {hasSelection ? <CheckSquare /> : <Square />}
            </ToolbarButton>
            <ToolbarSearch
              ref={searchRef}
              className="flex-1"
              placeholder={t("search_placeholder")}
              aria-label={t("search_placeholder")}
              autoComplete="off"
              shortcut="/"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onClear={() => onSearchChange("")}
              clearLabel={t("clear_search")}
              trailing={
                <ToolbarSearchAction
                  aria-label={t("filters.toggle")}
                  title={t("filters.toggle")}
                  onClick={() => setFiltersOpen((v) => !v)}
                  aria-expanded={filtersOpen}
                  active={filtersOpen || activeFilters > 0}
                >
                  <Filter className="w-4 h-4" />
                  {!filtersOpen && activeFilters > 0 && (
                    <span className="absolute -top-1 -end-1 flex items-center justify-center w-4 h-4 text-[0.625rem] font-bold rounded-full bg-primary text-primary-foreground">
                      {activeFilters}
                    </span>
                  )}
                </ToolbarSearchAction>
              }
            />
            {onPrint && (
              <ToolbarButton label={tCommon("print")} onClick={onPrint} className="hidden md:inline-flex">
                <Printer />
              </ToolbarButton>
            )}
            <PhoneHeaderActions below="md" menuItems={phoneMenuItems} />
          </div>
        </div>

      </div>
      )}

      {kitoPhone && (
        <KitoContactFilterSheet
          isOpen={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          filters={filters}
          onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
          onClear={() => setFilters(EMPTY_FILTERS)}
          activeCount={activeFilters}
          monthNames={monthNames}
          sortByLastName={sortByLastName}
          onSortByLastName={(byLast) => updateSetting("sortContactsByLastName", byLast)}
        />
      )}

      {filtersOpen && !kitoPhone && (
        <div className="border-b border-border bg-muted/30 animate-in slide-in-from-top-2 fade-in duration-200">
          <div className="px-4 py-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-foreground">{t("filters.title")}</span>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setFilters(EMPTY_FILTERS)}
                >
                  <RotateCcw className="w-3 h-3 me-1" />
                  {t("filters.clear")}
                </Button>
                <IconButton label={t("filters.close")} onClick={() => setFiltersOpen(false)}>
                  <X />
                </IconButton>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">{t("filters.organization")}</label>
                <Input
                  aria-label={t("filters.organization")}
                  value={filters.organization}
                  onChange={(e) => setFilters((f) => ({ ...f, organization: e.target.value }))}
                  placeholder={t("filters.organization_placeholder")}
                  className="h-8 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">{t("filters.job_title")}</label>
                <Input
                  aria-label={t("filters.job_title")}
                  value={filters.jobTitle}
                  onChange={(e) => setFilters((f) => ({ ...f, jobTitle: e.target.value }))}
                  placeholder={t("filters.job_title_placeholder")}
                  className="h-8 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">{t("filters.location")}</label>
                <Input
                  aria-label={t("filters.location")}
                  value={filters.location}
                  onChange={(e) => setFilters((f) => ({ ...f, location: e.target.value }))}
                  placeholder={t("filters.location_placeholder")}
                  className="h-8 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">{t("filters.email_domain")}</label>
                <Input
                  aria-label={t("filters.email_domain")}
                  value={filters.emailDomain}
                  onChange={(e) => setFilters((f) => ({ ...f, emailDomain: e.target.value }))}
                  placeholder={t("filters.email_domain_placeholder")}
                  className="h-8 text-sm"
                />
              </div>
            </div>

            <div data-testid="contact-filter-birthday">
              <label className="text-xs text-muted-foreground mb-1 block">{t("filters.birthday_month")}</label>
              <select
                value={filters.birthdayMonth ?? ""}
                onChange={(e) => setFilters((f) => ({ ...f, birthdayMonth: e.target.value === "" ? null : Number(e.target.value) }))}
                className="h-8 w-full text-sm rounded-md border border-input bg-background px-2"
                aria-label={t("filters.birthday_month")}
              >
                <option value="">{t("filters.any_month")}</option>
                {monthNames.map((name, i) => (
                  <option key={i} value={i + 1}>{name}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <ToggleChip
                icon={<Mail className="w-3.5 h-3.5" />}
                label={t("filters.has_email")}
                value={filters.hasEmail}
                onClick={() => setFilters((f) => ({ ...f, hasEmail: cycleTri(f.hasEmail) }))}
              />
              <ToggleChip
                icon={<Phone className="w-3.5 h-3.5" />}
                label={t("filters.has_phone")}
                value={filters.hasPhone}
                onClick={() => setFilters((f) => ({ ...f, hasPhone: cycleTri(f.hasPhone) }))}
              />
              <ToggleChip
                icon={<ImageIcon className="w-3.5 h-3.5" />}
                label={t("filters.has_photo")}
                value={filters.hasPhoto}
                onClick={() => setFilters((f) => ({ ...f, hasPhoto: cycleTri(f.hasPhoto) }))}
              />
            </div>

            {/* Sort order (persisted setting, also on /settings/contacts) */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/50">
              <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                <ArrowDownAZ className="w-3.5 h-3.5" />
                {t("filters.sort_by")}
              </span>
              <ToggleChip
                icon={null}
                label={t("filters.sort_first_name")}
                value={sortByLastName ? null : true}
                onClick={() => updateSetting("sortContactsByLastName", false)}
              />
              <ToggleChip
                icon={null}
                label={t("filters.sort_last_name")}
                value={sortByLastName ? true : null}
                onClick={() => updateSetting("sortContactsByLastName", true)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Bulk action bar (the phone's floats at the bottom, below) */}
      {hasSelection && !kitoPhone && (
        // One line at any width: below 28rem the buttons show only their icons.
        <div className="@container px-3 py-1.5 border-b border-border bg-accent/30 flex items-center gap-1 flex-nowrap min-w-0">
          <button
            type="button"
            role="checkbox"
            aria-checked={allSelected ? true : "mixed"}
            aria-label={allSelected ? t("bulk.clear") : t("bulk.select_all")}
            title={allSelected ? t("bulk.clear") : t("bulk.select_all")}
            onClick={() => {
              if (allSelected) {
                onClearSelection();
              } else {
                onSelectAll(sortedIds);
              }
            }}
            className="p-1 rounded hover:bg-muted/50 transition-colors"
          >
            {allSelected ? (
              <CheckSquare className="w-4 h-4 text-primary" />
            ) : (
              <Square className="w-4 h-4 text-muted-foreground" />
            )}
          </button>
          <span className="text-xs font-medium text-foreground whitespace-nowrap">
            {t("bulk.selected", { count: selectedContactIds.size })}
          </span>
          <div className="flex-1" />
          <Button variant="ghost" size="xs" onClick={onBulkAddToGroup} aria-label={t("bulk.add_to_group")} title={t("bulk.add_to_group")} className="shrink-0">
            <Users className="w-3.5 h-3.5 @md:me-1" />
            <span className="hidden @md:inline">{t("bulk.add_to_group")}</span>
          </Button>
          {onMoveContacts && (
            <Button variant="ghost" size="xs" onClick={() => onMoveContacts([...selectedContactIds])} aria-label={t("address_books.move_to")} title={t("address_books.move_to")} className="shrink-0">
              <MoveTo className="w-3.5 h-3.5 @md:me-1" />
              <span className="hidden @md:inline">{t("address_books.move_to")}</span>
            </Button>
          )}
          {onBulkMerge && selectedContactIds.size > 1 && (
            <Button variant="ghost" size="xs" onClick={onBulkMerge} aria-label={tMerge("merge_selected")} title={tMerge("merge_selected")} className="shrink-0">
              <Merge className="w-3.5 h-3.5 @md:me-1" />
              <span className="hidden @md:inline">{tMerge("merge_selected")}</span>
            </Button>
          )}
          <Button variant="ghost" size="xs" onClick={onBulkExport} disabled={exporting} aria-busy={exporting} aria-label={t("bulk.export")} title={t("bulk.export")} className="shrink-0">
            {exporting
              ? <Loader2 className="w-3.5 h-3.5 @md:me-1 animate-spin" />
              : <Download className="w-3.5 h-3.5 @md:me-1" />}
            <span className="hidden @md:inline">{exporting ? t("export.exporting") : t("bulk.export")}</span>
          </Button>
          <Button
            variant="ghost"
            size="xs"
            onClick={onBulkDelete}
            aria-label={t("bulk.delete")}
            title={t("bulk.delete")}
            className="shrink-0 text-destructive hover:text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="w-3.5 h-3.5 @md:me-1" />
            <span className="hidden @md:inline">{t("bulk.delete")}</span>
          </Button>
          <PluginActions surface="contact-list-actions" context={pluginContext} />
          <IconButton label={t("bulk.clear")} onClick={onClearSelection}>
            <X />
          </IconButton>
        </div>
      )}

      {/* Contact list. The banner scrolls with it: it comes with the loaded
          contacts, and above the scroll area it pushed the whole list down.
          The loading rows stand in for the list, not inside it, so the list
          that replaces them is new and nothing on screen moves. */}
      <div ref={listRef} className="flex-1 overflow-y-auto max-md:pb-20">
      {sorted.length === 0 && isLoading && !searchQuery && activeFilters === 0 ? (
        // The rows the page skeleton drew, at the same density.
        <ContactRowsSkeleton density={density} letters={groupByLetter} />
      ) : (<>
      {!hasSelection && banner}
      <div
        role="listbox"
        aria-label={t("title")}
        aria-multiselectable
        onKeyDown={handleListKeyDown}
      >
        {sorted.length === 0 ? (
          searchQuery || activeFilters > 0 ? (
            <EmptyState
              compact
              icon={activeFilters > 0 && !searchQuery ? Filter : Search}
              title={searchQuery ? t("empty_search") : t("empty_filtered")}
              description={searchQuery ? t("empty_search_hint") : t("empty_filtered_hint")}
              actions={
                <>
                  {searchQuery && (
                    <Button variant="outline" size="sm" onClick={() => onSearchChange("")}>
                      {t("clear_search")}
                    </Button>
                  )}
                  {activeFilters > 0 && (
                    <Button variant="outline" size="sm" onClick={() => setFilters(EMPTY_FILTERS)}>
                      <RotateCcw className="w-3.5 h-3.5 me-1" />
                      {t("filters.clear")}
                    </Button>
                  )}
                </>
              }
            />
          ) : (
            // The whole account is empty, or only the address book, category
            // or group on screen: each says so, and both offer New and Import.
            <EmptyState
              compact
              // kitomail r5j (17.12.2026): on the phone the people of the navigation bar's Contacts.
              icon={kitoPhone ? Users : BookUser}
              title={emptyView ? t("empty_view_title") : t("empty_state_title")}
              // kitomail (12.12.2026, A): both texts offer an import, which the phone has not.
              description={kitoPhone ? undefined : emptyView ? t("empty_view_hint") : t("empty_state_subtitle")}
              actions={
                <>
                  <Button size="sm" onClick={onCreateNew}>
                    <UserPlus className="w-4 h-4 me-1.5" />
                    {t("create_new")}
                  </Button>
                  {onImport && (
                    <Button variant="outline" size="sm" onClick={onImport}>
                      <Upload className="w-4 h-4 me-1.5" />
                      {tx("import_menu")}
                    </Button>
                  )}
                </>
              }
            />
          )
        ) : (
          (() => {
            const renderItem = (contact: ContactCard, place?: KitoContactRowPlace) => (
              <ContactListItem
                key={contact.id}
                place={place}
                contact={contact}
                isSelected={contact.id === selectedContactId}
                isChecked={selectedContactIds.has(contact.id)}
                hasSelection={hasSelection}
                isFocused={contact.id === cursorId}
                isMenuTarget={contextMenu.isOpen && contextMenu.data?.id === contact.id}
                onFocus={() => setFocusedId(contact.id)}
                density={density}
                selectedContactIds={selectedContactIds}
                onClick={(e) => {
                  // The open contact counts as selected, as a clicked file does
                  // in Files: Ctrl/⌘+click and Shift+click build on it.
                  const startFromOpen = !hasSelection && !!selectedContactId
                    && selectedContactId !== contact.id && sortedIds.includes(selectedContactId);
                  if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    if (startFromOpen) onToggleSelection(selectedContactId);
                    onToggleSelection(contact.id);
                  } else if (e.shiftKey) {
                    e.preventDefault();
                    if (startFromOpen) onToggleSelection(selectedContactId);
                    onSelectRangeContacts(contact.id, sortedIds);
                  } else if (kitoPhone && hasSelection) {
                    // As in Mail: while selecting, a tap ticks or unticks.
                    onToggleSelection(contact.id);
                  } else {
                    if (hasSelection) onClearSelection();
                    onSelectContact(contact.id);
                  }
                }}
                onCheckboxClick={(e) => {
                  e.stopPropagation();
                  onToggleSelection(contact.id);
                }}
                onContextMenu={(e, c) => {
                  // kitomail: on the phone a long press selects (as in Mail); no menu.
                  if (kitoPhone) { e.preventDefault(); return; }
                  setMenuByTouch(false); openContextMenu(e, c);
                }}
                onLongPress={(row) => {
                  if (kitoPhone) { onToggleSelection(contact.id); return; }
                  setMenuByTouch(true); openContextMenuFrom(row, contact);
                }}
              />
            );
            if (kitoPhone) {
              return (
                <KitoContactWindow
                  ref={kitoWindow}
                  sections={kitoSections}
                  letters={groupByLetter}
                  density={density}
                  startAt={selectedContactId}
                  renderRow={renderItem}
                />
              );
            }
            return groupByLetter ? (
              <div>
                {groupedSections.map(({ letter, items }) => (
                  <section key={letter} role="group" aria-label={letter}>
                    <div aria-hidden className="sticky top-0 z-10 px-4 py-0.5 bg-background/90 backdrop-blur-sm text-[0.6875rem] font-medium text-muted-foreground">
                      {letter}
                    </div>
                    {items.map((contact) => renderItem(contact))}
                  </section>
                ))}
              </div>
            ) : (
              <div>{sorted.map((contact) => renderItem(contact))}</div>
            );
          })()
        )}
      </div>
      </>)}
      </div>

      {/* kitomail (12.12.2026): the selection's actions float at the bottom, as in Mail and
          Files: Send email, Add to group, Move to, Delete, and ⋮ with Merge. No vCard export
          on the phone (as no .eml export and no import there). */}
      {kitoPhone && hasSelection && typeof document !== "undefined" && createPortal(
        <div data-kito-select-bar="" className="fixed inset-x-0 bottom-0 z-40 flex justify-center pointer-events-none pb-[calc(env(safe-area-inset-bottom)+8px)]">
          <div className="pointer-events-auto rounded-full border border-border bg-background shadow-lg">
            <div data-kito-select-bar-inner="" data-testid="kito-contact-select-bar" className="flex items-center gap-1 px-2 py-1.5">
              {onBulkCompose && (
                <IconButton label={t("context_menu.send_email")} onClick={onBulkCompose}><Send /></IconButton>
              )}
              <IconButton label={t("bulk.add_to_group")} onClick={onBulkAddToGroup}><Users /></IconButton>
              {onMoveContacts && (
                <IconButton label={t("address_books.move_to")} onClick={() => onMoveContacts([...selectedContactIds])}><MoveTo /></IconButton>
              )}
              <IconButton label={t("bulk.delete")} onClick={onBulkDelete} className="text-destructive hover:text-destructive"><Trash2 /></IconButton>
              {onBulkMerge && (
                <IconButton
                  label={t("detail.more_actions")}
                  aria-haspopup="menu"
                  aria-expanded={selectionMore.contextMenu.isOpen}
                  onClick={(e) => selectionMore.openContextMenuFrom(e.currentTarget, null, "end")}
                >
                  <MoreVertical />
                </IconButton>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
      {kitoPhone && onBulkMerge && (
        <ContextMenu ref={selectionMore.menuRef} isOpen={selectionMore.contextMenu.isOpen} position={selectionMore.contextMenu.position} onClose={selectionMore.closeContextMenu}>
          <ContextMenuHeader>{t("bulk.selected", { count: selectedContactIds.size })}</ContextMenuHeader>
          <ContextMenuItem
            icon={Merge}
            label={tMerge("merge_selected")}
            disabled={selectedContactIds.size < 2}
            onClick={() => { selectionMore.closeContextMenu(); onBulkMerge(); }}
          />
        </ContextMenu>
      )}

      {printTitle != null && (
        <ContactListPrint
          title={printTitle}
          contacts={sorted}
          sections={groupByLetter ? groupedSections : null}
          searchQuery={searchQuery}
        />
      )}

      {contextMenu.data && (
        <ContactContextMenu
          contact={contextMenu.data}
          position={contextMenu.position}
          isOpen={contextMenu.isOpen}
          onClose={closeContextMenu}
          menuRef={menuRef}
          isMultiSelect={selectedContactIds.has(contextMenu.data.id)}
          selectedCount={selectedContactIds.size}
          onOpen={() => onSelectContact(contextMenu.data!.id)}
          onSelect={menuByTouch ? () => onToggleSelection(contextMenu.data!.id) : undefined}
          onEdit={() => onEditContact(contextMenu.data!.id)}
          onDelete={() => onDeleteContact(contextMenu.data!)}
          onAddToGroup={() => onAddContactToGroup(contextMenu.data!.id)}
          onCompose={onComposeContact ? () => onComposeContact(contextMenu.data!) : undefined}
          onMergeWith={onMergeContact ? () => onMergeContact(contextMenu.data!) : undefined}
          onMoveTo={onMoveContacts ? () => onMoveContacts([contextMenu.data!.id]) : undefined}
          onBatchMoveTo={onMoveContacts ? () => onMoveContacts([...selectedContactIds]) : undefined}
          onBatchExport={onBulkExport}
          onBatchAddToGroup={onBulkAddToGroup}
          onBatchDelete={onBulkDelete}
          onBatchMerge={onBulkMerge}
          onBatchCompose={onBulkCompose}
          readOnly={isContactReadOnly?.(contextMenu.data) ?? false}
        />
      )}
    </div>
  );
}

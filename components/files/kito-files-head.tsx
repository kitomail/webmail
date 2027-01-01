"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import {
  Menu, ChevronRight, Search, X, ArrowUpDown, LayoutGrid, LayoutList, Download, Trash2, Scissors, Copy, Pencil, Share,
  Clipboard, MoreHorizontal, MoreVertical, FolderOpen, Folder, RefreshCw, RotateCcw, MoveTo, CheckCircle, Info,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { ToolbarButton, ToolbarSearch } from "@/components/ui/toolbar";
import { ContextMenu, ContextMenuCheckItem, ContextMenuItem, ContextMenuSeparator } from "@/components/ui/context-menu";
import { MobileHeader } from "@/components/layout/mobile-header";
import { PhoneHeaderActions, PhoneHeaderMenu } from "@/components/layout/phone-header-actions";
import { useContextMenu } from "@/hooks/use-context-menu";
import { useKitoStep } from "@/hooks/use-kito-step";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/cn";
import type { Crumb, FilesHeaderProps } from "./files-header";

/** What the phone's bar and its ⋮ do with the ticked items (file-browser.tsx). */
export interface KitoFilesSelection {
  count: number;
  /** Files among the selection, for the download. */
  fileCount: number;
  canOpen: boolean;
  canRename: boolean;
  canShare: boolean;
  onOpen: () => void;
  onDownload: () => void;
  onShare: () => void;
  onRename: () => void;
  /** Move to… a folder picked from the tree; undefined where items can't move. */
  onMoveTo?: () => void;
  onCut: () => void;
  onCopy: () => void;
  onDelete: () => void;
  onClear: () => void;
  /** Ticks every item shown; undefined once all are. */
  onSelectAll?: () => void;
  /** Items in the trash: Restore and Delete permanently, nothing else. */
  trash?: boolean;
  onRestore?: () => void;
  /** ⓘ in the bar (r5u, 17.12.2026): the details of the one ticked item. */
  onDetails?: () => void;
}

export type KitoFilesHeadProps = Pick<FilesHeaderProps,
  "crumbs" | "onNavigateCrumb" | "onMenuClick" | "menuOpen" | "searchQuery" | "onSearchChange" | "searchInputRef" | "sortKey" | "sortDir" | "onSortChange"
  | "viewMode" | "onViewModeChange" | "clipboardCount" | "onPaste" | "onRefresh" | "isLoading"> & {
  /** "Select" in the ⋮ (r5r) - starts the selection mode. */
  onSelect?: () => void;
  selection: KitoFilesSelection | null;
  /** In the trash: "Empty trash" in the ⋮. */
  emptyTrash?: { onEmpty: () => void; disabled: boolean };
};

/**
 * kitomail: the phone's head of Files (Style Guide, Dateien): Mail's pill with the search and
 * the ⋮, while selecting ✕, the count and "Select all" with the actions floating at the bottom.
 * Wider screens have Bulwark's (files-header.tsx).
 */
export function KitoFilesHead({
  onSelect, crumbs, onNavigateCrumb, onMenuClick, menuOpen, searchQuery, onSearchChange, searchInputRef, sortKey, sortDir, onSortChange,
  viewMode, onViewModeChange, clipboardCount, onPaste, onRefresh, isLoading, selection, emptyTrash,
}: KitoFilesHeadProps) {
  const t = useTranslations("files");
  const tMenu = useTranslations("menuAudit");
  const tTopBar = useTranslations("top_bar");
  const tContacts = useTranslations("contacts");
  const sortMenu = useContextMenu<null>();
  const overflowMenu = useContextMenu<Crumb[]>();
  const selectionMoreMenu = useContextMenu<null>();
  const barMoreRef = useRef<HTMLSpanElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  // Upright: sort and view are in the ⋮.
  const narrow = useMediaQuery("(max-width: 30rem)");
  // kitomail (r8i): the open search is one step for Back.
  useKitoStep({ levels: searchOpen ? 1 : 0, onBack: () => { onSearchChange(""); setSearchOpen(false); }, stays: true });

  const headerClass = "flex items-center gap-1 px-3 h-14 box-content border-b border-border min-w-0 flex-shrink-0";

  const treeButton = onMenuClick && (
    <ToolbarButton
      label={t("open_folder_tree")}
      onClick={onMenuClick}
      aria-expanded={menuOpen}
    >
      <Menu />
    </ToolbarButton>
  );

  if (selection && !selection.trash) {
    return (
      <>
        <MobileHeader
          title={t("selected_count", { count: selection.count })}
          selection={{
            label: t("selected_count", { count: selection.count }),
            clearLabel: t("clear_selection"),
            selectAllLabel: t("select_all"),
            onClear: selection.onClear,
            onSelectAll: selection.onSelectAll,
          }}
        />
        {selection.count > 0 && typeof document !== "undefined" && createPortal(
          <div data-kito-select-bar="" className="fixed inset-x-0 bottom-0 z-40 flex justify-center pointer-events-none pb-[calc(env(safe-area-inset-bottom)+8px)]">
            {/* kitomail: two layers as in Mail and Contacts - kitomail.css puts the glass on the outer one. */}
            <div className="pointer-events-auto rounded-full border border-border bg-background shadow-lg">
            <div data-kito-select-bar-inner="" data-testid="kito-files-select-bar" className="flex items-center gap-1 px-2 py-1.5">
              {selection.canShare && <ToolButton icon={Share} label={tMenu("files_share_button")} onClick={selection.onShare} compact />}
              {selection.onMoveTo && <ToolButton icon={MoveTo} label={t("move_to")} onClick={selection.onMoveTo} compact />}
              {selection.fileCount > 0 && <ToolButton icon={Download} label={t("download")} onClick={selection.onDownload} compact />}
              {/* kitomail (r5u, 17.12.2026): ⓘ between Download and Delete; greyed out unless exactly one item is ticked. */}
              {selection.onDetails && <ToolButton icon={Info} label={t("details")} onClick={selection.onDetails} disabled={selection.count !== 1} compact />}
              <ToolButton icon={Trash2} label={t("delete")} onClick={selection.onDelete} compact destructive />
              <ToolButton icon={MoreVertical} label={tTopBar("more")} onClick={() => { if (barMoreRef.current) selectionMoreMenu.openContextMenuFrom(barMoreRef.current, null, "end"); }} compact />
              <span ref={barMoreRef} aria-hidden="true" />
            </div>
            </div>
          </div>,
          document.body,
        )}
        <ContextMenu ref={selectionMoreMenu.menuRef} isOpen={selectionMoreMenu.contextMenu.isOpen} position={selectionMoreMenu.contextMenu.position} onClose={selectionMoreMenu.closeContextMenu} label={tTopBar("more")} sheet>
          {selection.canOpen && <ContextMenuItem icon={FolderOpen} label={t("open")} onClick={() => { selectionMoreMenu.closeContextMenu(); selection.onOpen(); }} />}
          {selection.canRename && <ContextMenuItem icon={Pencil} label={t("rename")} onClick={() => { selectionMoreMenu.closeContextMenu(); selection.onRename(); }} />}
          <ContextMenuItem icon={Copy} label={t("copy")} onClick={() => { selectionMoreMenu.closeContextMenu(); selection.onCopy(); }} />
          <ContextMenuItem icon={Scissors} label={t("cut")} onClick={() => { selectionMoreMenu.closeContextMenu(); selection.onCut(); }} />
        </ContextMenu>
      </>
    );
  }

  // In the trash Bulwark's row stays: where you are, ✕, the count, Restore and Delete permanently.
  if (selection) {
    const here = crumbs[crumbs.length - 1];
    return (
      <div role="toolbar" aria-label={t("selection_actions")} className={cn(headerClass, "bg-accent/40")}>
        {treeButton}
        <nav aria-label={t("breadcrumbs")} className="min-w-0 shrink max-w-[40%] me-1" data-testid="selection-breadcrumbs">
          <ol className="flex items-center text-sm min-w-0">
            {crumbs.length > 1 && (
              <li className="flex items-center shrink-0">
                <button
                  type="button"
                  className="px-1.5 py-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                  aria-label={t("show_path")}
                  aria-haspopup="menu"
                  onClick={(e) => overflowMenu.openContextMenuFrom(e.currentTarget, crumbs.slice(0, -1))}
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </li>
            )}
            <li className="flex items-center min-w-0 shrink first:shrink-0 last:shrink-[0.25]">
              {crumbs.length > 1 && <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden />}
              <button type="button" onClick={() => onNavigateCrumb(here)} aria-current="page" title={here.name} className="px-1.5 py-1 rounded-md transition-colors truncate max-w-[16rem] font-semibold text-foreground">
                {here.name}
              </button>
            </li>
          </ol>
        </nav>
        <div className="h-5 w-px bg-border shrink-0 me-1" aria-hidden="true" />
        <IconButton label={t("clear_selection")} onClick={selection.onClear}>
          <X />
        </IconButton>
        <span className="text-sm font-medium me-2 whitespace-nowrap" aria-live="polite">
          {t("selected_count", { count: selection.count })}
        </span>
        <div className="flex items-center gap-0.5 min-w-0 overflow-x-auto">
          {selection.onRestore && <ToolButton icon={RotateCcw} label={t("restore")} onClick={selection.onRestore} compact />}
          <ToolButton icon={Trash2} label={t("delete_forever")} onClick={selection.onDelete} compact destructive />
        </div>
        <div className="flex-1" />
        <ContextMenu ref={overflowMenu.menuRef} isOpen={overflowMenu.contextMenu.isOpen} position={overflowMenu.contextMenu.position} onClose={overflowMenu.closeContextMenu}>
          {(overflowMenu.contextMenu.data ?? []).map((crumb) => (
            <ContextMenuItem key={crumb.path} icon={Folder} label={crumb.name} onClick={() => { overflowMenu.closeContextMenu(); onNavigateCrumb(crumb); }} />
          ))}
        </ContextMenu>
      </div>
    );
  }

  const sortMenuEl = (
    <ContextMenu ref={sortMenu.menuRef} isOpen={sortMenu.contextMenu.isOpen} position={sortMenu.contextMenu.position} onClose={sortMenu.closeContextMenu}>
      {([["name", t("name")], ["modified", t("modified")], ["size", t("size")]] as const).map(([key, label]) => (
        <ContextMenuCheckItem
          kind="radio"
          key={key}
          label={label}
          checked={sortKey === key}
          onClick={() => { onSortChange(key, sortKey === key ? sortDir : key === "name" ? "asc" : "desc"); sortMenu.closeContextMenu(); }}
        />
      ))}
      <ContextMenuSeparator />
      <ContextMenuCheckItem
        kind="radio"
        label={t("settings_ascending")}
        checked={sortDir === "asc"}
        onClick={() => { onSortChange(sortKey, "asc"); sortMenu.closeContextMenu(); }}
      />
      <ContextMenuCheckItem
        kind="radio"
        label={t("settings_descending")}
        checked={sortDir === "desc"}
        onClick={() => { onSortChange(sortKey, "desc"); sortMenu.closeContextMenu(); }}
      />
    </ContextMenu>
  );

  // kitomail (r6r, 20.12.2026): the phone's pill is Mail's, with no room for Paste and Empty trash -
  // they come into the ⋮, only while they apply: Paste on top in a card of its own, Empty trash
  // red at the bottom in one of its own (Bulwark still asks first). Same handlers as the buttons.
  const phoneMenuItems = (close: () => void) => (
    <>
      {clipboardCount > 0 && (
        <>
          <ContextMenuItem icon={Clipboard} label={t("paste_count", { count: clipboardCount })} onClick={() => { close(); onPaste(); }} />
          <ContextMenuSeparator />
        </>
      )}
      {/* kitomail (r5s, 17.12.2026): "Select" first in the phone's ⋮. */}
      {onSelect && <ContextMenuItem icon={CheckCircle} label={tContacts("filters.select")} onClick={() => { close(); onSelect(); }} />}
      {narrow && <ContextMenuItem icon={ArrowUpDown} label={t("sort_by")} onClick={() => { close(); if (toolsRef.current) sortMenu.openContextMenuFrom(toolsRef.current, null, "end"); }} />}
      {narrow && (viewMode === "list"
        ? <ContextMenuItem icon={LayoutGrid} label={t("grid_view")} onClick={() => { close(); onViewModeChange("grid"); }} />
        : <ContextMenuItem icon={LayoutList} label={t("list_view")} onClick={() => { close(); onViewModeChange("list"); }} />)}
      {/* The phone header has no room for Refresh as a button. */}
      <ContextMenuItem icon={RefreshCw} label={t("refresh")} onClick={() => { close(); onRefresh(); }} disabled={isLoading} />
      {emptyTrash && (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem icon={Trash2} label={t("empty_trash")} onClick={() => { close(); emptyTrash.onEmpty(); }} disabled={emptyTrash.disabled} destructive />
        </>
      )}
    </>
  );

  const searchField = (
    <ToolbarSearch
      ref={searchInputRef}
      className="flex-1"
      role="searchbox"
      aria-label={t("search_placeholder")}
      placeholder={t("search_placeholder")}
      autoComplete="off"
      shortcut="/"
      value={searchQuery}
      onChange={(e) => onSearchChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          onSearchChange("");
          setSearchOpen(false);
          (e.target as HTMLInputElement).blur();
        }
      }}
      autoFocus
      onClear={() => { onSearchChange(""); setSearchOpen(false); }}
      clearLabel={t("clear_search")}
      alwaysShowClear
    />
  );


  // kitomail (13.12.2026, variant B): on the phone the search opens in the same pill - same
  // size and shape, no ← (we stay on the same level): ☰, the field, ⋮; title, magnifier and
  // avatar make room. ✕ empties and closes the search.
  if (searchOpen) {
    return (
      <div role="toolbar" aria-label={t("toolbar")} className={headerClass} data-kito-files-head="" data-kito-files-searching="">
        {treeButton}
        {searchField}
        <PhoneHeaderMenu menuItems={phoneMenuItems} />
      </div>
    );
  }

  // kitomail (r6r, 20.12.2026, variant B): on the phone the pill is Mail's - ☰, a search field
  // that opens the search in the pill (as the magnifier did), ⋮ and the avatar. No path: where you
  // are stands as the title under the pill (file-browser.tsx), folders change in the drawer.
  return (
    <div role="toolbar" aria-label={t("toolbar")} className={headerClass} data-kito-files-head="" data-kito-files-mailstyle="">
      {treeButton}
      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        aria-label={t("search_placeholder")}
        className="flex flex-1 min-w-0 items-center gap-2 text-start text-muted-foreground"
        data-kito-files-search-open=""
      >
        <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{t("search_placeholder")}</span>
      </button>
      <div ref={toolsRef} className="flex items-center gap-1 shrink-0">
        <PhoneHeaderActions below="md" menuItems={phoneMenuItems} />
      </div>
      {sortMenuEl}
    </div>
  );
}

function ToolButton({ icon: Icon, label, onClick, compact, destructive, disabled }: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
  compact?: boolean;
  destructive?: boolean;
  disabled?: boolean;
}) {
  return (
    <Button
      variant="ghost"
      size={compact ? "icon-sm" : "xs"}
      className={cn("shrink-0", !compact && "gap-1.5", destructive && "text-destructive hover:text-destructive hover:bg-destructive/10")}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
    >
      <Icon className="w-4 h-4" />
      {!compact && <span>{label}</span>}
    </Button>
  );
}

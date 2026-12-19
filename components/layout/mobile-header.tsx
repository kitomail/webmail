"use client";

import type { ReactNode } from "react";
import { Menu, ArrowLeft, Plus, Search, X } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { useUIStore } from "@/stores/ui-store";
import { useShallow } from "zustand/react/shallow";
import { useSettingsStore } from "@/stores/settings-store";
import { useIsDesktop } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import { AccountSwitcher } from "@/components/layout/account-switcher";
import { PhoneHeaderMenu } from "@/components/layout/phone-header-actions";

interface MobileHeaderProps {
  title: string;
  showBack?: boolean;
  onBack?: () => void;
  onCompose?: () => void;
  onSearch?: () => void;
  className?: string;
  /** Id of the sidebar this header's menu button toggles. */
  sidebarId?: string;
  /**
   * When set, the mailbox title is replaced by a tappable search field and
   * this fires instead. The folder name stays visible in the drawer, so the
   * bar spends its width on the thing you act on rather than a label.
   */
  onOpenSearch?: () => void;
  /** Placeholder shown inside the search field. */
  searchPlaceholder?: string;
  /** Clears the active query without opening the search panel. */
  onClearSearch?: () => void;
  /** Whether a query is currently applied, which reveals the clear button. */
  searchActive?: boolean;
  /** Mountain View: opens the merged across-accounts inbox from the avatar's popover. */
  onSelectAllInboxes?: () => void;
  allInboxesSelected?: boolean;
  /** The app's entries at the top of the ⋮ menu; `close` shuts the menu. */
  menuItems?: (close: () => void) => ReactNode;
  /**
   * kitomail: rows are ticked. The bar becomes the selection's header - an X
   * that clears it, how many are ticked, and Select all - while the actions
   * float at the bottom.
   */
  selection?: {
    label: string;
    clearLabel: string;
    selectAllLabel: string;
    onClear: () => void;
    onSelectAll?: () => void;
  };
  /**
   * kitomail (Style Guide, Mail-Suche am Handy, 10.12.2026): the search lives in this
   * pill. With `searchBack` the menu button becomes ← (closing the search, or leaving the
   * results) and ⋮ and the avatar make room; `searchField` replaces the tappable field with
   * the input itself while typing; `searchTrailing` (the filter button) closes the field.
   */
  searchBack?: { onBack: () => void; label: string };
  searchField?: ReactNode;
  searchTrailing?: ReactNode;
  /**
   * kitomail: ☰ of another app's drawer (the calendar's) instead of the mail
   * sidebar; `menuOpen` is that drawer's state.
   */
  onMenu?: () => void;
  menuOpen?: boolean;
}

export function MobileHeader({
  title,
  showBack = false,
  onBack,
  onCompose,
  onSearch,
  className,
  sidebarId,
  onOpenSearch,
  searchPlaceholder,
  onClearSearch,
  searchActive = false,
  onSelectAllInboxes,
  allInboxesSelected = false,
  menuItems,
  selection,
  searchBack,
  searchField,
  searchTrailing,
  onMenu,
  menuOpen,
}: MobileHeaderProps) {
  const t = useTranslations('sidebar');
  const { toggleSidebar, goBack, sidebarOpen } = useUIStore(useShallow((state) => ({ toggleSidebar: state.toggleSidebar, goBack: state.goBack, sidebarOpen: state.sidebarOpen })));
  const mountainView = useSettingsStore((state) => state.interfaceLayout === 'mountain-view');
  // Pane-aware: in Pro split mode the viewport is desktop-wide while the
  // pane is narrow. The Tailwind `desk:hidden` variant alone would never fire
  // there, so we additionally hide via JS when the surrounding pane is
  // desktop-sized. Outside of Pro this still returns the viewport value.
  const isPaneDesktop = useIsDesktop();
  if (isPaneDesktop) return null;

  if (selection) {
    return (
      <header
        data-mobile-mail-header=""
        data-plugin-list-avoid=""
        data-kito-select-head=""
        className={cn(
          "flex items-center justify-between gap-2 h-14 shrink-0",
          mountainView
            ? "mx-2 mt-2 mb-1 rounded-full border-0 bg-muted px-2 shadow-sm"
            : "border-b border-border bg-background px-4",
          className
        )}
      >
        <IconButton onClick={selection.onClear} label={selection.clearLabel} className="h-11 w-11 flex-shrink-0">
          <X className="h-5 w-5" />
        </IconButton>
        <div className="flex-1 min-w-0 font-semibold text-lg truncate" aria-live="polite">{selection.label}</div>
        {selection.onSelectAll && (
          <button
            type="button"
            onClick={selection.onSelectAll}
            data-kito-select-all=""
            className="flex-shrink-0 px-3 h-11 text-sm font-medium text-[#534474] dark:text-[#E3DDF3]"
          >
            {selection.selectAllLabel}
          </button>
        )}
      </header>
    );
  }

  const handleLeftAction = () => {
    if (searchBack) {
      searchBack.onBack();
    } else if (showBack && onBack) {
      onBack();
    } else if (showBack) {
      goBack();
    } else if (onMenu) {
      onMenu();
    } else {
      toggleSidebar();
    }
  };
  const drawerOpen = onMenu ? !!menuOpen : sidebarOpen;

  return (
    <header
      data-mobile-mail-header=""
      data-plugin-list-avoid=""
      className={cn(
        "flex items-center justify-between h-14 shrink-0",
        mountainView
          ? "mx-2 mt-2 mb-1 rounded-full border-0 bg-muted px-2 shadow-sm"
          : "border-b border-border bg-background px-4",
        className
      )}
    >
      {/* Left action: Menu or Back button */}
      <div className="flex items-center gap-2 min-w-0 flex-shrink-0">
        <Button
          variant="ghost"
          size="icon"
          onClick={handleLeftAction}
          className={cn(
            "h-11 w-11",
            !showBack && !searchBack && drawerOpen && "bg-accent"
          )}
          data-sidebar-toggle={!showBack && !searchBack ? "" : undefined}
          data-kito-search-back={searchBack ? "" : undefined}
          aria-label={searchBack ? searchBack.label : showBack ? t('mobile.go_back') : t('mobile.toggle_menu')}
          aria-expanded={!showBack && !searchBack ? drawerOpen : undefined}
          aria-controls={!showBack && !searchBack ? sidebarId : undefined}
        >
          {searchBack || showBack ? (
            <ArrowLeft className="h-5 w-5" />
          ) : drawerOpen ? (
            <X className="h-5 w-5" />
          ) : (
            <Menu className="h-5 w-5" />
          )}
        </Button>

        {/* Title, unless the bar is in search-first mode */}
        {/* Not a heading: the app's h1 already names the folder ("Inbox – Mail"). */}
        {/* kitomail: no folder name while the search field is in the pill. */}
        {!onOpenSearch && !searchField && <div className="font-semibold text-lg truncate">{title}</div>}
      </div>

      {searchField && (
        <div data-mobile-mail-search="" data-kito-search-field="" className="flex-1 min-w-0 h-10 flex items-center rounded-full pe-1 mx-0 bg-transparent ps-2">
          {searchField}
        </div>
      )}

      {onOpenSearch && !searchField && (
        /* Not a single button: the clear control is a button of its own, and
           nesting one inside another is invalid markup. */
        <div
          data-mobile-mail-search=""
          data-tour="search-input"
          className={cn(
            "flex-1 min-w-0 h-10 flex items-center rounded-full pe-1",
            mountainView ? "mx-0 bg-transparent ps-2" : "mx-1 bg-muted ps-3"
          )}
        >
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex-1 min-w-0 h-full flex items-center gap-2 text-start text-muted-foreground"
            aria-label={searchPlaceholder || title}
          >
            <Search className="h-4 w-4 flex-shrink-0" />
            <span className="truncate text-sm">{searchPlaceholder || title}</span>
          </button>
          {searchActive && onClearSearch && (
            <IconButton
              onClick={onClearSearch}
              className="flex-shrink-0 rounded-full text-muted-foreground hover:bg-background/60"
              label={t('clear_search')}
            >
              <X />
            </IconButton>
          )}
          {searchTrailing}
        </div>
      )}

      {/* Right actions */}
      <div className="flex items-center gap-1 flex-shrink-0">
        {onSearch && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onSearch}
            className="h-11 w-11"
            aria-label={t('mobile.search')}
          >
            <Search className="h-5 w-5" />
          </Button>
        )}
        {onCompose && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onCompose}
            className="h-11 w-11 text-primary"
            aria-label={t('mobile.compose')}
          >
            <Plus className="h-5 w-5" />
          </Button>
        )}

        {!searchBack && <PhoneHeaderMenu menuItems={menuItems} />}

        {/* Which account you are reading is otherwise only visible after
            opening the drawer. Last in this group so it sits on the far
            edge — opposite the menu button, and mirrored under RTL because
            the header is laid out with flex rather than fixed sides. */}
        {!searchBack && (
          <AccountSwitcher
            variant="header"
            onSelectAllInboxes={onSelectAllInboxes}
            allInboxesSelected={allInboxesSelected}
          />
        )}
      </div>
    </header>
  );
}

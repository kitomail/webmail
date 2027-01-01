"use client";

import { useRef, type HTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { ChevronDown, ChevronRight, MoreVertical, Settings } from "@/components/icons";
import { IconButton } from "@/components/ui/icon-button";
import { isContextMenuKey } from "@/hooks/use-context-menu";
import { useLongPress } from "@/hooks/use-long-press";
import { cn } from "@/lib/cn";
import type { SidebarItemMenu } from "@/components/layout/sidebar/sidebar-parts";

/*
 * kitomail (30.12.2026): the rows and headings of the phone's drawers of Contacts (r6q) and Files
 * (r6s). Bulwark 1.26 draws every sidebar with sidebar-parts.tsx, with other distances, lines
 * between the sections and a menu button on every row; the phone keeps its rows as they are.
 * kitomail.css reaches them by data-kito-row, data-selected and data-kito-section.
 */

const ROW_STYLE = { paddingBlock: "var(--density-sidebar-py, 4px)" } as const;
const INDENT = 14;

type RowAttributes = HTMLAttributes<HTMLElement> & { [data: `data-${string}`]: string | undefined };

export interface KitoSidebarItemProps {
  /**
   * menu: a row with ⋮ (address books, groups); tree: a folder, with room for its chevron;
   * plain: one button across the row (All, Directory, Trash), list: the same further in
   * (favourites, recent files).
   */
  kind: "menu" | "tree" | "plain" | "list";
  icon: ReactNode;
  label: string;
  title?: string;
  marks?: ReactNode;
  count?: number;
  depth?: number;
  expanded?: boolean;
  onExpandToggle?: () => void;
  expandLabel?: string;
  /** plain: keeps the chevron's room, below a tree. */
  lead?: boolean;
  isSelected?: boolean;
  current?: "page" | "true";
  onSelect?: () => void;
  isDropTarget?: boolean;
  menu?: SidebarItemMenu;
  rowProps?: RowAttributes;
  buttonProps?: Record<string, unknown>;
}

const Lead = () => <span className="w-3.5 -ms-1 shrink-0" />;
/** The icon stands in the button itself, as kitomail.css expects it. */
const ICON = "[&>svg]:size-4 [&>svg]:shrink-0";

export function KitoSidebarItem({
  kind, icon, label, title, marks, count, depth = 0, expanded, onExpandToggle, expandLabel, lead, isSelected = false,
  current = "page", onSelect, isDropTarget, menu, rowProps, buttonProps,
}: KitoSidebarItemProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const withDots = kind === "menu" && !!menu;
  const longPress = useLongPress(() => {
    if (rowRef.current && menu) menu.onOpen(rowRef.current);
  }, withDots);
  const menuKey = menu ? (e: KeyboardEvent<HTMLElement>) => {
    if (!isContextMenuKey(e)) return;
    e.preventDefault();
    menu.onOpen(e.currentTarget);
  } : undefined;
  const look = cn(
    "group w-full flex items-center gap-2 text-sm transition-colors text-start min-h-8 pointer-coarse:min-h-11",
    isSelected ? "bg-accent text-accent-foreground font-medium" : "text-foreground hover:bg-muted",
    isDropTarget && "bg-primary/20 ring-2 ring-primary/50",
  );
  const mark = { "data-kito-row": "", "data-selected": isSelected ? "true" : undefined };
  const ariaCurrent = isSelected ? current : undefined;

  if (kind === "plain" || kind === "list") {
    return (
      <button
        type="button"
        {...rowProps}
        {...buttonProps}
        {...mark}
        onClick={onSelect}
        onKeyDown={menuKey}
        onContextMenu={menu?.onContextMenu}
        aria-current={ariaCurrent}
        title={title}
        className={cn(look, ICON, "px-3")}
        style={kind === "list" || lead ? { ...ROW_STYLE, paddingInlineStart: kind === "list" ? "26px" : "12px" } : ROW_STYLE}
      >
        {lead && <Lead />}
        {icon}
        <span className="truncate">{label}</span>
        {count !== undefined && <span className="ms-auto text-xs text-muted-foreground tabular-nums">{count}</span>}
      </button>
    );
  }

  return (
    <div
      ref={rowRef}
      {...rowProps}
      {...(withDots ? longPress.handlers : {})}
      {...mark}
      onContextMenu={menu?.onContextMenu}
      className={cn(look, "select-none", kind === "menu" ? "ps-5 pe-1" : "pe-3")}
      style={kind === "tree" ? { ...ROW_STYLE, paddingInlineStart: `${12 + depth * INDENT}px` } : ROW_STYLE}
    >
      {kind === "tree" && (expanded !== undefined ? (
        <button
          type="button"
          onClick={onExpandToggle}
          aria-expanded={expanded}
          aria-label={expandLabel}
          className="flex items-center justify-center size-6 -ms-[7px] -me-[3px] -my-[3px] rounded hover:bg-foreground/10 text-muted-foreground shrink-0"
        >
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>
      ) : <Lead />)}
      <button
        type="button"
        {...buttonProps}
        onClick={onSelect}
        onKeyDown={menuKey}
        aria-current={ariaCurrent}
        title={title}
        className={cn("flex flex-1 min-w-0 items-center gap-2 text-start", ICON, kind === "menu" && "self-stretch rounded-sm outline-none focus-inset")}
      >
        {icon}
        <span className="truncate" title={kind === "menu" ? label : undefined}>{label}</span>
        {marks && <span className="ms-auto shrink-0" aria-hidden="true">{marks}</span>}
        {count !== undefined && <span className={cn("pe-2 text-xs text-muted-foreground tabular-nums", !marks && "ms-auto")}>{count}</span>}
      </button>
      {withDots && (
        <IconButton label={menu.label} aria-haspopup="menu" aria-expanded={menu.isOpen ?? false} onClick={(e) => menu.onOpen(e.currentTarget)} className="shrink-0">
          <MoreVertical />
        </IconButton>
      )}
    </div>
  );
}

/** A section's heading: its name folds it; the cog, where there is one, leads to its settings. */
export function KitoSidebarHeading({ label, icon, expanded, onToggle, onSettings, settingsTitle, strong }: {
  label: string;
  icon?: ReactNode;
  expanded: boolean;
  onToggle: () => void;
  onSettings?: () => void;
  settingsTitle?: string;
  /** An account's heading, above those of its sections. */
  strong?: boolean;
}) {
  const inner = (
    <>
      {expanded ? <ChevronDown className="w-3 h-3 text-muted-foreground" /> : <ChevronRight className="w-3 h-3 text-muted-foreground" />}
      {icon}
      <span className={cn("text-xs truncate", strong ? "font-semibold text-foreground/90" : "font-medium text-muted-foreground")}>{label}</span>
    </>
  );
  if (!onSettings || !settingsTitle) {
    return (
      <button type="button" onClick={onToggle} aria-expanded={expanded} data-kito-section="" className="flex items-center gap-1 px-3 py-1 w-full text-start">
        {inner}
      </button>
    );
  }
  return (
    <div className="flex items-center px-3 py-1 group" data-kito-section="">
      <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex items-center gap-1 flex-1 min-w-0 text-start">
        {inner}
      </button>
      <IconButton label={settingsTitle} onClick={onSettings} className="transition-opacity duration-150">
        <Settings className="text-muted-foreground" />
      </IconButton>
    </div>
  );
}

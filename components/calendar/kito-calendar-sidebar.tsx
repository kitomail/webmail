"use client";

import { useRef, type ReactNode, type TouchEvent } from "react";
import { Check, ChevronDown, ChevronRight, ListTodo, MoreVertical, Plus, User } from "@/components/icons";
import { IconButton } from "@/components/ui/icon-button";
import { useLongPress } from "@/hooks/use-long-press";
import { cn } from "@/lib/cn";
import { readableTextOn } from "@/lib/color-transform";
import type { SidebarItemMenu } from "@/components/layout/sidebar/sidebar-parts";

/**
 * kitomail: the parts of the calendar's drawer on the phone (Style Guide, Seitenleiste; kitomail.css
 * draws them). Wider screens have Bulwark's own rows and headings (layout/sidebar/sidebar-parts).
 */

/** "Tasks" on top, with how many are open and how many are late. */
export function KitoTasksEntry({ label, pending, overdue, onOpen }: { label: string; pending: number; overdue: string | null; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      data-kito-tasks-entry=""
      className="flex items-center gap-2 w-full px-3 mb-2 min-h-8 pointer-coarse:min-h-11 text-sm text-foreground hover:bg-muted transition-colors"
      style={{ paddingBlock: "var(--density-sidebar-py, 4px)" }}
    >
      <ListTodo className="w-4 h-4 text-muted-foreground" />
      <span>{label}</span>
      {pending > 0 && <span className="ms-auto text-xs text-muted-foreground">{pending}</span>}
      {overdue && <span className="text-xs text-destructive font-medium">{overdue}</span>}
    </button>
  );
}

/** "My calendars" and the like: folds away what is under it. */
export function KitoCalendarHeading({ label, expanded, onToggle, onAdd, addLabel }: {
  label: string;
  expanded: boolean;
  onToggle: () => void;
  onAdd?: () => void;
  addLabel: string;
}) {
  const Chevron = expanded ? ChevronDown : ChevronRight;
  return (
    <div className="group flex items-center gap-1 pe-3" data-kito-cal-section="">
      <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex-1 min-w-0 flex items-center gap-1 ps-3 py-1 text-start">
        <Chevron className="w-3 h-3 text-muted-foreground flex-shrink-0" />
        <span className="text-xs font-medium text-muted-foreground truncate" title={label}>{label}</span>
      </button>
      {onAdd && (
        <IconButton
          onClick={onAdd}
          className="text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 hover:text-foreground transition-opacity"
          label={addLabel}
        >
          <Plus />
        </IconButton>
      )}
    </div>
  );
}

/** One of several logins, with its calendars under it. */
export function KitoCalendarAccount({ label, title, expanded, onToggle, onAdd, addLabel }: {
  label: string;
  title: string;
  expanded: boolean;
  onToggle: () => void;
  onAdd?: () => void;
  addLabel: string;
}) {
  const Chevron = expanded ? ChevronDown : ChevronRight;
  return (
    <button onClick={onToggle} aria-expanded={expanded} className="group w-full flex items-center gap-1.5 px-3 py-1 hover:bg-muted/40 transition-colors">
      <Chevron className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
      <User className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
      <span className="text-xs font-semibold text-foreground/90 truncate" title={title} data-testid="calendar-account-group">{label}</span>
      {onAdd && (
        <span
          role="button"
          tabIndex={0}
          onClick={(e) => { e.stopPropagation(); onAdd(); }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            e.stopPropagation();
            onAdd();
          }}
          className="ms-auto p-0.5 rounded text-muted-foreground/70 pointer-coarse:opacity-100 hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          title={addLabel}
        >
          <Plus className="w-3 h-3" />
        </span>
      )}
    </button>
  );
}

/** "My calendars" or an owner's name inside a login. */
export function KitoCalendarSubheading({ children }: { children: ReactNode }) {
  return <div className="ps-5 pe-3 py-0.5 text-2xs font-medium text-muted-foreground flex items-center gap-1">{children}</div>;
}

/** A calendar or task list: a tap shows or hides it, ⋮ and a long press open its menu. */
export function KitoCalendarRow({ name, color, isVisible, onToggle, marks, menu, buttonProps }: {
  name: string;
  color: string;
  isVisible: boolean;
  onToggle: () => void;
  marks?: ReactNode;
  menu?: SidebarItemMenu;
  buttonProps: Record<`data-${string}`, string | boolean | undefined>;
}) {
  const pressed = useRef<HTMLElement | null>(null);
  const press = useLongPress(() => { if (pressed.current) menu?.onOpen(pressed.current); });
  return (
    <div className="relative group/cal">
      <button
        onClick={onToggle}
        onContextMenu={menu?.onContextMenu}
        {...(menu ? {
          onTouchStart: (e: TouchEvent<HTMLButtonElement>) => { pressed.current = e.currentTarget; press.onTouchStart(e); },
          onTouchMove: press.onTouchMove,
          onTouchEnd: press.onTouchEnd,
          onTouchCancel: press.onTouchCancel,
        } : {})}
        role="checkbox"
        aria-checked={isVisible}
        {...buttonProps}
        className={cn(
          "flex items-center gap-2 w-full ps-5 pe-3 min-h-8 pointer-coarse:min-h-11 text-sm text-foreground transition-colors duration-150",
          "hover:bg-muted",
          menu && "pe-11",
        )}
        style={{ paddingBlock: "var(--density-sidebar-py, 4px)" }}
      >
        {/* A checkbox filled in the calendar colour, empty when hidden. */}
        <span
          className={cn(
            "w-3.5 h-3.5 rounded-sm border-2 flex-shrink-0 flex items-center justify-center transition-colors",
            !isVisible && "border-muted-foreground/40 bg-transparent",
          )}
          style={isVisible ? { backgroundColor: color, borderColor: color, color: readableTextOn(color) } : undefined}
          aria-hidden="true"
        >
          {isVisible && <Check className="w-2.5 h-2.5" stroke={3.5} />}
        </span>
        <span className={cn("truncate", !isVisible && "text-muted-foreground")} title={name}>{name}</span>
        {marks}
      </button>
      {menu && (
        <IconButton
          onClick={(e) => menu.onOpen(e.currentTarget)}
          aria-haspopup="menu"
          className={cn(
            "absolute end-1 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-opacity",
            "opacity-0 group-hover/cal:opacity-100 group-focus-within/cal:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100",
            menu.isOpen && "opacity-100",
          )}
          label={menu.label}
        >
          <MoreVertical />
        </IconButton>
      )}
    </div>
  );
}

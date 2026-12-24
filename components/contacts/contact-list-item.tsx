"use client";

import { useCallback, useRef, type DragEvent } from "react";
import { useLongPress } from "@/hooks/use-long-press";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { ContactCard } from "@/lib/jmap/types";
import { getContactDisplayName, getContactPhotoRef, getContactPrimaryEmail } from "@/stores/contact-store";
import { CheckSquare, Square } from "@/components/icons";
import { densityShowsAvatar, type Density } from "@/lib/density";
import { useKitoPhone } from "@/hooks/use-kito-phone";
import { SelectableAvatar } from "@/components/email/selectable-avatar";
import type { KitoContactRowPlace } from "./kito-contact-window";

interface ContactListItemProps {
  contact: ContactCard;
  isSelected: boolean;
  isChecked: boolean;
  hasSelection: boolean;
  density: Density;
  selectedContactIds: Set<string>;
  onClick: (e: React.MouseEvent) => void;
  onCheckboxClick: (e: React.MouseEvent) => void;
  onContextMenu?: (e: React.MouseEvent, contact: ContactCard) => void;
  /** The keyboard cursor: the row that takes Tab and shows a focus ring. */
  isFocused?: boolean;
  onFocus?: () => void;
  /** Long-press on touch: the row's menu, as right-click does (R7). */
  onLongPress?: (row: HTMLElement) => void;
  /** The row's menu is open: it keeps the hover colour, so it's clear whose menu it is. */
  isMenuTarget?: boolean;
  /** kitomail (r7s): the row's place in a list that draws only part of its rows. */
  place?: KitoContactRowPlace;
}

export function ContactListItem({ contact, isSelected, isChecked, hasSelection, density, selectedContactIds, onClick, onCheckboxClick, onContextMenu, isFocused = false, onFocus, onLongPress, isMenuTarget = false, place }: ContactListItemProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const measureRef = place?.measureRef;
  const setRow = useCallback((row: HTMLDivElement | null) => {
    rowRef.current = row;
    measureRef?.(row);
  }, [measureRef]);
  const longPress = useLongPress(() => {
    if (rowRef.current) onLongPress?.(rowRef.current);
  }, !!onLongPress);
  const t = useTranslations("contacts");
  // kitomail (12.12.2026): selecting on the phone looks as in Mail - the avatar turns
  // into a check mark, the row is tinted; no checkbox in front.
  const kitoPhone = useKitoPhone();
  const name = getContactDisplayName(contact);
  const email = getContactPrimaryEmail(contact);
  const org = contact.organizations
    ? Object.values(contact.organizations)[0]?.name
    : undefined;

  const handleDragStart = useCallback((e: DragEvent<HTMLDivElement>) => {
    // Drag all selected contacts if this one is selected, otherwise just this one
    const ids = selectedContactIds.has(contact.id)
      ? Array.from(selectedContactIds)
      : [contact.id];

    e.dataTransfer.effectAllowed = "copyMove";
    e.dataTransfer.setData("application/x-contact-ids", JSON.stringify(ids));
    e.dataTransfer.setData("text/plain", name || email || contact.id);

    // Custom drag preview
    const preview = document.createElement("div");
    preview.style.cssText = `
      position: fixed; top: -9999px; left: 0;
      padding: 8px 16px; background-color: var(--color-primary, #3b82f6);
      color: var(--color-primary-foreground, #ffffff); border-radius: 8px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15); font-size: 14px; font-weight: 500;
      z-index: 9999; white-space: nowrap; pointer-events: none;
    `;
    preview.textContent = ids.length === 1 && name ? name : t("drag_count", { count: ids.length });
    document.body.appendChild(preview);
    e.dataTransfer.setDragImage(preview, 0, 0);
    requestAnimationFrame(() => preview.remove());
  }, [contact.id, name, email, selectedContactIds, t]);

  return (
    <div
      ref={setRow}
      {...(onLongPress ? longPress.handlers : {})}
      role="option"
      aria-selected={isSelected || isChecked}
      tabIndex={isFocused ? 0 : -1}
      data-contact-id={contact.id}
      data-index={place?.index}
      aria-posinset={place ? place.index + 1 : undefined}
      aria-setsize={place?.count}
      data-menu-open={isMenuTarget || undefined}
      data-checked={isChecked ? "" : undefined}
      // kitomail (13.12.2026): on the phone the open contact shows only by its avatar.
      data-kito-contact-row={kitoPhone ? "" : undefined}
      data-kito-line={place?.line ? "" : undefined}
      data-kito-active={kitoPhone && isSelected ? "" : undefined}
      onFocus={onFocus}
      draggable
      onDragStart={handleDragStart}
      onClick={onClick}
      onContextMenu={onContextMenu ? (e) => onContextMenu(e, contact) : undefined}
      className={cn(
        "w-full flex items-center cursor-pointer select-none transition-all duration-200 border-b border-border outline-none focus-inset",
        kitoPhone
          ? "bg-background"
          : isSelected
            ? "bg-selection shadow-sm"
            : isMenuTarget ? "bg-muted shadow-sm" : "bg-background hover:bg-muted hover:shadow-sm",
        isChecked && !isSelected && (kitoPhone ? "ring-2 ring-primary/20 bg-accent/40" : "ring-2 ring-primary/20 bg-selection/60"),
      )}
      style={{ gap: 'var(--density-item-gap)', paddingInline: '16px', paddingBlock: 'var(--density-item-py)' }}
    >
      {hasSelection && !(kitoPhone && densityShowsAvatar(density)) && (
        <button
          type="button"
          role="checkbox"
          aria-checked={isChecked}
          aria-label={t("select_contact", { name: name || email || "-" })}
          onClick={onCheckboxClick}
          className={cn(
            "p-1 rounded flex-shrink-0 transition-all duration-200",
            "hover:bg-muted/50 hover:scale-110",
            "active:scale-95",
            "animate-in fade-in zoom-in-95 duration-150",
            isChecked && "text-primary"
          )}
        >
          {isChecked ? (
            <CheckSquare className="w-4 h-4 animate-in zoom-in-50 duration-200" />
          ) : (
            <Square className="w-4 h-4 text-muted-foreground opacity-60 hover:opacity-100 transition-opacity" />
          )}
        </button>
      )}

      {densityShowsAvatar(density) && (kitoPhone ? (
        <SelectableAvatar
          name={name}
          email={email}
          contactPhoto={getContactPhotoRef(contact) ?? null}
          size="sm"
          checked={isChecked}
          onToggle={onCheckboxClick}
          selectLabel={t("select_contact", { name: name || email || "-" })}
        />
      ) : (
        <Avatar name={name} email={email} contactPhoto={getContactPhotoRef(contact) ?? null} size="sm" className="flex-shrink-0" />
      ))}

      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium truncate">
          {name || email || "-"}
        </div>
        {density !== 'extra-compact' && email && name && (
          <div className="text-xs text-muted-foreground truncate">{email}</div>
        )}
        {density === 'comfortable' && org && (
          <div className="text-xs text-muted-foreground truncate">{org}</div>
        )}
      </div>
    </div>
  );
}

"use client";

import { activeLogin, markDrag } from "@/lib/drag-origin";
import { useCallback, useRef, type DragEvent } from "react";
import { useLongPress } from "@/hooks/use-long-press";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";
import type { ContactCard } from "@/lib/jmap/types";
import { getContactDisplayName, getContactPhotoRef, getContactPrimaryEmail } from "@/stores/contact-store";
import { SelectBox } from "@/components/ui/select-box";
import { densityShowsAvatar, type Density } from "@/lib/density";
import { setTextDragImage } from "@/lib/drag-image";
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
  onCheckboxToggle: () => void;
  /** Touch layout: no checkbox until something is selected (long-press selects). */
  touch?: boolean;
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

export function ContactListItem({ contact, isSelected, isChecked, hasSelection, density, selectedContactIds, onClick, onCheckboxToggle, touch = false, onContextMenu, isFocused = false, onFocus, onLongPress, isMenuTarget = false, place }: ContactListItemProps) {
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
    markDrag(e.dataTransfer, activeLogin());

    setTextDragImage(e.dataTransfer, ids.length === 1 && name ? name : t("drag_count", { count: ids.length }));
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
      data-contact-row=""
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
        "group w-full flex items-center cursor-pointer select-none transition-all duration-200 border-b border-border outline-none focus-inset",
        kitoPhone
          ? "bg-background"
          : isSelected
            ? "bg-selection shadow-sm"
            : isMenuTarget ? "bg-muted shadow-sm" : "bg-background hover:bg-muted hover:shadow-sm",
        isChecked && !isSelected && (kitoPhone ? "ring-2 ring-primary/20 bg-accent/40" : "bg-selection"),
      )}
      style={{ gap: 'var(--density-item-gap)', paddingInline: '16px', paddingBlock: 'var(--density-item-py)' }}
    >
      {/* The row's one selection control. With a mouse it keeps its place and
          shows on hover, so names never move; on touch it comes with a selection.
          kitomail: on the phone the picture is the control. */}
      {(hasSelection || !touch) && !(kitoPhone && densityShowsAvatar(density)) && (
        <SelectBox
          inOption
          checked={isChecked}
          visible={hasSelection}
          onToggle={onCheckboxToggle}
          label={t("select_contact", { name: name || email || "-" })}
        />
      )}

      {densityShowsAvatar(density) && (kitoPhone ? (
        <SelectableAvatar
          name={name}
          email={email}
          contactPhoto={getContactPhotoRef(contact) ?? null}
          size="sm"
          checked={isChecked}
          onToggle={onCheckboxToggle}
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

import type { ComponentType } from "react";
import { CursorText, FilterCog, FolderInput, FolderX, Filter, MailForward, MoveTo, Paperclip, Pencil, Share, TrashX, Users } from "@/components/icons";

type Icon = ComponentType<{ className?: string }>;

/**
 * kitomail: Bulwark 1.25 and 1.26 gave many menu entries another icon. The phone's sheets keep
 * the ones of the Style Guide; wider screens show Bulwark's (components/ui/context-menu.tsx).
 */
const PHONE_ICONS = new Map<Icon, Icon>([
  [CursorText, Pencil],
  [FilterCog, Filter],
  [FolderInput, MoveTo],
  [MailForward, Paperclip],
  [Share, Users],
  [TrashX, FolderX],
]);

export function kitoPhoneIcon(icon: Icon): Icon {
  return PHONE_ICONS.get(icon) ?? icon;
}

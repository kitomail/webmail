"use client";

import type { ComponentType } from "react";
import { FolderInput, MoveTo } from "@/components/icons";
import { isKitoPhone } from "@/hooks/use-kito-phone";

type IconType = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false"; stroke?: string | number }>;

/** kitomail: a symbol that stays the phone's own (Style Guide) where Bulwark draws another. */
export function kitoIcon(phone: IconType, elsewhere: IconType): IconType {
  return function KitoIcon(props) {
    const Icon = isKitoPhone() ? phone : elsewhere;
    return <Icon {...props} />;
  };
}

/** "Move to". */
export const MoveIcon = kitoIcon(MoveTo, FolderInput);

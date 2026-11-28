"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { BookUser, Folder, User } from "@/components/icons";

/**
 * kitomail: a window in the middle of the page when the server refuses a new
 * folder, identity or address book because the plan's limit is reached
 * (Stalwart answers `overQuota`). A toast at the bottom was easy to miss.
 */
export type KitomailLimit = "folders" | "identities" | "address_books";

let current: KitomailLimit | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Opens the limit window for this kind of item. */
export function showKitomailLimit(kind: KitomailLimit): void {
  current = kind;
  emit();
}

function closeKitomailLimit(): void {
  current = null;
  emit();
}

const ICONS = { folders: Folder, identities: User, address_books: BookUser } as const;

export function KitomailLimitDialog() {
  const kind = useSyncExternalStore(subscribe, () => current, () => null);
  const t = useTranslations("kitomail_limits");
  const Icon = ICONS[kind ?? "folders"];

  return (
    <Dialog
      isOpen={kind !== null}
      onClose={closeKitomailLimit}
      role="alertdialog"
      title={t("title")}
      description={kind ? t(kind) : ""}
      showClose={false}
      icon={
        <div className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center bg-[#E3DDF3] text-[#534474] dark:bg-[#3B2F57] dark:text-[#E3DDF3]">
          <Icon className="w-5 h-5" />
        </div>
      }
      footer={
        <Button autoFocus onClick={closeKitomailLimit}>
          {t("ok")}
        </Button>
      }
    />
  );
}

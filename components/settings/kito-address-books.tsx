"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Book, ChevronRight, Plus } from "@/components/icons";
import { Dialog } from "@/components/ui/dialog";
import { KitoCard, KitoGroupLabel, KitoRowButton } from "@/components/kitomail/kito-rows";
import { kitoCloseSettings } from "@/components/kitomail/kito-choice";
import { KitoActionSheet } from "@/components/kitomail/action-sheet";
import { MailAppsSetup } from "./mail-apps-setup";
import type { AddressBook } from "@/lib/jmap/types";

/**
 * kitomail (Style Guide, Kontakte, 10.12.2026): the address books on the phone. One card with
 * the books (book symbol, name, „Standard“ under the default one, ›), „+ Neues Adressbuch“ in
 * its own card, and „In anderen Apps nutzen ›“, which opens the Zugangsdaten page. A book opens
 * as a form sheet: name, Set as default, Delete address book (not for the default one).
 * No sharing, no categories (KITOMAIL_FEATURES).
 */
export function KitoAddressBooks({
  books, nameOf, canCreate, isLoading, canRename, canSetDefault, canDelete,
  onRename, onCreate, onSetDefault, onDelete,
}: {
  books: AddressBook[];
  nameOf: (book: AddressBook) => string;
  canCreate: boolean;
  isLoading: boolean;
  canRename: (book: AddressBook) => boolean;
  canSetDefault: (book: AddressBook) => boolean;
  canDelete: (book: AddressBook) => boolean;
  onRename: (book: AddressBook, name: string) => Promise<void>;
  onCreate: (name: string) => Promise<void>;
  onSetDefault: (book: AddressBook) => Promise<void>;
  onDelete: (book: AddressBook) => Promise<void>;
}) {
  const t = useTranslations("contacts.address_books");
  const tSettings = useTranslations("settings.contacts");
  const tWording = useTranslations("uxs_wording");
  const tApps = useTranslations("uxs_wording.mail_apps");
  const tSecurity = useTranslations("settings.security");
  const tCommon = useTranslations("common");
  const tShell = useTranslations("shell");

  // null: closed; "new": New address book; else the book's id.
  const [form, setForm] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [askDelete, setAskDelete] = useState(false);
  const [appsOpen, setAppsOpen] = useState(false);

  const editing = form && form !== "new" ? books.find((b) => b.id === form) : undefined;
  const close = () => { setForm(null); setAskDelete(false); };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || isLoading) return;
    if (form === "new") await onCreate(trimmed);
    else if (editing && trimmed !== nameOf(editing) && canRename(editing)) await onRename(editing, trimmed);
    close();
  };

  return (
    <div data-kito-sec="" data-kito-contacts="" data-testid="kito-address-books">
      <KitoGroupLabel>{tSettings("manage_title")}</KitoGroupLabel>
      {books.length > 0 && (
        <KitoCard testId="kito-books">
          {books.map((book) => (
            <button
              key={book.id}
              type="button"
              data-kito-row=""
              data-kito-row-with-icon=""
              data-kito-row-two={book.isDefault ? "" : undefined}
              data-testid={`kito-book-${book.id}`}
              onClick={() => { setForm(book.id); setName(nameOf(book)); }}
            >
              <span data-kito-row-icon="" aria-hidden="true"><Book /></span>
              <span data-kito-row-label="">
                <span>{nameOf(book)}</span>
                {book.isDefault && <span data-kito-row-sub="">{t("default")}</span>}
              </span>
              <ChevronRight aria-hidden="true" data-kito-row-chevron="" />
            </button>
          ))}
        </KitoCard>
      )}
      {canCreate && (
        <KitoCard>
          <KitoRowButton icon={<Plus />} label={t("create")} tone="action" onClick={() => { setForm("new"); setName(""); }} testId="kito-book-new" />
        </KitoCard>
      )}

      <KitoGroupLabel>{tApps("carddav")}</KitoGroupLabel>
      <KitoCard>
        <KitoRowButton label={tWording("use_in_other_apps")} onClick={() => setAppsOpen(true)} testId="kito-contacts-other-apps" />
      </KitoCard>

      {/* A book, or New address book: a form sheet, ✕ cancels, the check mark saves. */}
      <Dialog
        isOpen={!!form}
        onClose={close}
        title={form === "new" ? t("create") : (editing ? nameOf(editing) : "")}
        sheetSave={{ onSave: () => { void save(); }, disabled: !name.trim() || isLoading, label: form === "new" ? t("create_confirm") : t("rename") }}
      >
        <div data-kito-page="" data-testid="kito-book-form">
          <KitoCard>
            <div data-kito-row="" data-kito-row-static="">
              <input
                data-kito-input=""
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void save(); } }}
                placeholder={t("name_label")}
                aria-label={t("name_label")}
                readOnly={!!editing && !canRename(editing)}
                data-testid="kito-book-name"
              />
            </div>
          </KitoCard>
          {editing && canSetDefault(editing) && (
            <KitoCard>
              <KitoRowButton label={t("set_default")} tone="action" disabled={isLoading} onClick={() => { void onSetDefault(editing).then(close); }} testId="kito-book-default" />
            </KitoCard>
          )}
          {editing && canDelete(editing) && (
            <KitoCard>
              <KitoRowButton label={t("delete")} tone="danger" disabled={isLoading} onClick={() => setAskDelete(true)} testId="kito-book-delete" />
            </KitoCard>
          )}
        </div>
      </Dialog>

      {/* The same page as Password & sign-in › Zugangsdaten (as in Calendar). */}
      <Dialog
        isOpen={appsOpen}
        onClose={() => setAppsOpen(false)}
        title={tSecurity("email_client.kito_title")}
        sheetBack={{ onBack: () => setAppsOpen(false), label: tShell("back"), onCloseAll: () => { setAppsOpen(false); kitoCloseSettings(); } }}
      >
        <div data-kito-page="" data-testid="kito-contacts-apps-page">
          {appsOpen && <MailAppsSetup />}
        </div>
      </Dialog>

      <KitoActionSheet
        isOpen={askDelete && !!editing}
        onClose={() => setAskDelete(false)}
        message={editing ? t("confirm_delete", { name: nameOf(editing) }) : undefined}
        actions={[{ label: t("delete"), destructive: true, onSelect: () => { if (editing) void onDelete(editing); close(); } }]}
        cancelText={tCommon("cancel")}
        testId="kito-book-delete-sheet"
      />
    </div>
  );
}

"use client";

import { useCallback, useState } from "react";
import { armCloseOnBackAhead, useCloseOnBack } from "@/hooks/use-close-on-back";
import { useKitoPhone } from "@/hooks/use-kito-phone";
import { useContactStore } from "@/stores/contact-store";
import { toast } from "@/stores/toast-store";
import { firstEntryToSave } from "./contact-form-model";
import type { ContactsEditorGuard } from "./use-contacts-editor-guard";
import type { ContactsShell } from "./use-contacts-shell";

/** kitomail: what the phone's Contacts do beside Bulwark's: Back steps, the note in the open contact, the form as a sheet. */
export function useKitoContactsPhone(shell: ContactsShell, editorGuard: ContactsEditorGuard) {
  const { client, clearSelection, isEmbedded, returnToEmail, setView, supportsSync, t, updateContact, updateLocalContact, view, viewRef } = shell;
  const { guard, handleCancelRef } = editorGuard;
  const phone = useKitoPhone() && !isEmbedded;

  // kitomail (r4m, 13.12.2026): on the phone the back swipe goes one level back, as ←
  // does - from a contact to the list, from its form to the contact (or the list). A contact
  // opened from an email keeps Bulwark's way: Back goes to the email.
  // r8h (27.12.2026): the form of a contact is a sheet with a step of its own over the contact
  // (components/ui/dialog.tsx); groups, duplicates and the directory are one level too.
  // r8i: after a visit to another area Back finds the contact open again.
  useCloseOnBack({ active: phone && !returnToEmail && view !== "list" && view !== "create", keeps: view === "detail", onBack: () => {
    const was = viewRef.current;
    if (was === "group-create" || was === "group-edit" || was === "bulk-add-to-group") {
      guard(() => handleCancelRef.current())();
    } else {
      setView("list");
      clearSelection();
    }
  } });
  /** The step is made on the tap, so iOS pictures the list, not the contact. */
  const armLevelAhead = useCallback(() => {
    if (phone && !returnToEmail && viewRef.current === "list") armCloseOnBackAhead();
  }, [phone, returnToEmail, viewRef]);

  // kitomail (r7s): the note typed right in the contact view on the phone. Quiet when it worked;
  // the message of a failed save is the form's.
  const handleSaveNote = useCallback(async (contactId: string, text: string) => {
    const contact = useContactStore.getState().contacts.find((c) => c.id === contactId);
    if (!contact) return false;
    const notes = firstEntryToSave(contact.notes, "n0", text ? { note: text } : null);
    try {
      return supportsSync && client
        ? await updateContact(client, contactId, { notes })
        : (await updateLocalContact(contactId, { notes })) !== false;
    } catch (error) {
      console.error("Failed to save the note:", error);
      toast.error(t("toast.error_update"));
      return false;
    }
  }, [supportsSync, client, updateContact, updateLocalContact, t]);

  // kitomail (r7t): where the phone's form opens: at the top, or at the notes (their text tapped).
  const [editAt, setEditAt] = useState<"note" | undefined>(undefined);
  const handleEditNote = useCallback(() => {
    setEditAt("note");
    setView("edit");
  }, [setView]);

  return { armLevelAhead, handleSaveNote, editAt, setEditAt, handleEditNote };
}

"use client";

import { useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Upload, Download, Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { SettingsSection, SettingItem, ToggleSwitch } from "./settings-section";
import { ContactImportDialog } from "@/components/contacts/contact-import-dialog";
import { exportContacts, useContactExportBusy } from "@/components/contacts/contact-export";
import { useContactStore, type NotImported } from "@/stores/contact-store";
import type { ContactCard } from "@/lib/jmap/types";
import { useAuthStore } from "@/stores/auth-store";
import { useSettingsStore } from "@/stores/settings-store";
import { usePolicyStore } from "@/stores/policy-store";
import { toast } from "@/stores/toast-store";
import { KITOMAIL_FEATURES } from "@/lib/kitomail-features";
import { useKitoPhone } from "@/hooks/use-kito-phone";
import { KitoCard, KitoHint, KitoRowButton } from "@/components/kitomail/kito-rows";
import { KitoSwitchRow } from "@/components/kitomail/kito-choice";

export function ContactsSettings() {
  const t = useTranslations("contacts");
  const tSettings = useTranslations("settings.contacts");
  const { client } = useAuthStore();
  const {
    contacts,
    supportsSync,
    importContacts,
  } = useContactStore();
  const groupContactsByLetter = useSettingsStore((s) => s.groupContactsByLetter);
  const sortContactsByLastName = useSettingsStore((s) => s.sortContactsByLastName);
  const showContactsDirectory = useSettingsStore((s) => s.showContactsDirectory);
  const directoryLocked = usePolicyStore((s) => s.isSettingLocked("showContactsDirectory"));
  const directoryHidden = usePolicyStore((s) => s.isSettingHidden("showContactsDirectory"));
  const groupByLetterLocked = usePolicyStore((s) => s.isSettingLocked("groupContactsByLetter"));
  const groupByLetterHidden = usePolicyStore((s) => s.isSettingHidden("groupContactsByLetter"));
  const sortByLastNameLocked = usePolicyStore((s) => s.isSettingLocked("sortContactsByLastName"));
  const sortByLastNameHidden = usePolicyStore((s) => s.isSettingHidden("sortContactsByLastName"));
  const updateSetting = useSettingsStore((s) => s.updateSetting);
  const [showImport, setShowImport] = useState(false);
  const exporting = useContactExportBusy();
  // kitomail („gute Standardwerte statt Schalter“, 10.12.2026): grouping by letter is always on
  // and the directory always off (policy.json); only sorting by last name stays.
  const few = KITOMAIL_FEATURES.fewSettings;
  const kitoPhone = useKitoPhone() && few;

  const individuals = contacts.filter(c => c.kind !== "group");

  // kitomail (r8f): with the progress and Cancel, as in Contacts.
  const handleImport = useCallback(async (importedContacts: ContactCard[], addressBookId?: string, onNotImported?: (left: NotImported) => void, onProgress?: (done: number) => void, signal?: AbortSignal) => {
    return importContacts(
      supportsSync && client ? client : null,
      importedContacts,
      addressBookId,
      onNotImported,
      onProgress,
      signal,
    );
  }, [supportsSync, client, importContacts]);
  const loadContactsBeforeImport = useCallback(() => useContactStore.getState().contactsBeforeImport(client), [client]);

  const handleExport = async () => {
    if (contacts.length > 0 && await exportContacts(contacts)) {
      toast.success(t("export.success", { count: contacts.length }));
    }
  };

  if (showImport) {
    return (
      <div className="border border-border rounded-lg overflow-hidden" style={{ minHeight: 400 }}>
        <ContactImportDialog
          existingContacts={contacts}
          loadExisting={loadContactsBeforeImport}
          onImport={handleImport}
          onClose={() => setShowImport(false)}
        />
      </div>
    );
  }

  if (kitoPhone) {
    return (
      <div data-kito-sec="" data-kito-contacts="" data-testid="kito-contacts-settings">
        <KitoCard>
          <KitoSwitchRow
            label={tSettings("sort_by_last_name_label")}
            checked={sortContactsByLastName}
            onChange={(checked) => updateSetting("sortContactsByLastName", checked)}
            testId="kito-contacts-sort"
          />
        </KitoCard>
        <KitoHint>{tSettings("sort_by_last_name_description")}</KitoHint>
        <KitoCard>
          <KitoRowButton icon={<Upload />} label={t("import.title")} tone="action" onClick={() => setShowImport(true)} testId="kito-contacts-import" />
          <KitoRowButton
            icon={exporting ? <Loader2 className="animate-spin" /> : <Download />}
            label={exporting ? t("export.exporting") : t("export.title")}
            tone="action"
            onClick={() => { void handleExport(); }}
            disabled={individuals.length === 0 || exporting}
            testId="kito-contacts-export"
          />
        </KitoCard>
      </div>
    );
  }

  return (
    <SettingsSection
      id="contacts"
      title={tSettings("title")}
      description={tSettings("description")}
    >
      {!few && !groupByLetterHidden && (
      <SettingItem
        label={tSettings("group_by_letter_label")}
        description={tSettings("group_by_letter_description")}
        locked={groupByLetterLocked}
      >
        <ToggleSwitch
          checked={groupContactsByLetter}
          onChange={(checked) => updateSetting("groupContactsByLetter", checked)}
        />
      </SettingItem>
      )}

      {!sortByLastNameHidden && (
      <SettingItem
        label={tSettings("sort_by_last_name_label")}
        description={tSettings("sort_by_last_name_description")}
        locked={sortByLastNameLocked}
      >
        <ToggleSwitch
          checked={sortContactsByLastName}
          onChange={(checked) => updateSetting("sortContactsByLastName", checked)}
        />
      </SettingItem>
      )}

      {!few && !!client?.supportsPrincipals() && !directoryHidden && (
        <SettingItem
          label={tSettings("show_directory_label")}
          description={tSettings("show_directory_description")}
          locked={directoryLocked}
        >
          <ToggleSwitch
            checked={showContactsDirectory}
            onChange={(checked) => updateSetting("showContactsDirectory", checked)}
          />
        </SettingItem>
      )}

      <SettingItem
        label={tSettings("import_label")}
        description={tSettings("import_description")}
        term="vcard"
      >
        <Button variant="outline" size="sm" onClick={() => setShowImport(true)}>
          <Upload className="w-4 h-4 me-2" />
          {t("import.title")}
        </Button>
      </SettingItem>

      <SettingItem
        label={tSettings("export_label")}
        description={tSettings("export_description")}
      >
        <Button
          variant="outline"
          size="sm"
          onClick={handleExport}
          disabled={contacts.length === 0 || exporting}
          aria-busy={exporting}
        >
          {exporting
            ? <Loader2 className="w-4 h-4 me-2 animate-spin" />
            : <Download className="w-4 h-4 me-2" />}
          {exporting ? t("export.exporting") : t("export.title")}
        </Button>
      </SettingItem>
    </SettingsSection>
  );
}

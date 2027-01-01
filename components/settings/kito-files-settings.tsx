"use client";

import { useTranslations } from "next-intl";
import { KitoCard } from "@/components/kitomail/kito-rows";
import { KitoSelectRow } from "@/components/kitomail/kito-choice";
import { useFilesSettings, type FilesSettings } from "@/components/files/files-settings";
import { useKitoPhone } from "@/hooks/use-kito-phone";
import { RadioGroup, SettingItem, SettingsSection } from "./settings-section";

/**
 * kitomail („gute Standardwerte statt Schalter“, 10.12.2026): Settings > Files keeps only the
 * sorting. List or grid is the Files toolbar's switch; symbols, previews and hidden files are
 * fixed (KITO_FIXED_FILES_SETTINGS).
 */
export function KitoFilesSettings() {
  const t = useTranslations("settings.files");
  const [settings, update] = useFilesSettings();
  const phone = useKitoPhone();
  const sortOptions = (["name", "size", "modified"] as const).map((value) => ({ value, label: t(`default_sort.${value}`) }));
  const dirOptions = [
    { value: "asc", label: t("sort_direction.ascending") },
    { value: "desc", label: t("sort_direction.descending") },
  ];
  const setKey = (value: string) => update({ defaultSortKey: value as FilesSettings["defaultSortKey"] });
  const setDir = (value: string) => update({ defaultSortDir: value as FilesSettings["defaultSortDir"] });

  if (phone) {
    return (
      <div data-kito-sec="" data-testid="kito-files-settings">
        <KitoCard>
          <KitoSelectRow label={t("default_sort.label")} value={settings.defaultSortKey} options={sortOptions} onChange={setKey} testId="kito-files-sort" />
          <KitoSelectRow label={t("sort_direction.label")} value={settings.defaultSortDir} options={dirOptions} onChange={setDir} testId="kito-files-dir" />
        </KitoCard>
      </div>
    );
  }

  return (
    <SettingsSection id="display" title={t("display.title")} description={t("display.description")}>
      <SettingItem label={t("default_sort.label")} description={t("default_sort.description")}>
        <RadioGroup value={settings.defaultSortKey} onChange={setKey} options={sortOptions} />
      </SettingItem>
      <SettingItem label={t("sort_direction.label")} description={t("sort_direction.description")}>
        <RadioGroup value={settings.defaultSortDir} onChange={setDir} options={dirOptions} />
      </SettingItem>
    </SettingsSection>
  );
}

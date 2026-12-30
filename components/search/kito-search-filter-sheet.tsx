"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Mail, Paperclip, Star, Tag } from "@/components/icons";
import { Dialog } from "@/components/ui/dialog";
import { KitoCard, KitoHint, KitoRowButton } from "@/components/kitomail/kito-rows";
import { KitoSelectRow, KitoSwitchRow, type KitoSelectGroup } from "@/components/kitomail/kito-choice";
import { KitoDateInput } from "@/components/kitomail/kito-date-input";
import { activeFilterCount, type SearchFilters } from "@/lib/jmap/search-utils";
import { daysAgo, type FilterChangeMode } from "./search-filter-panel";

const DATE_PRESETS = [
  { key: "past_week", days: 7 },
  { key: "past_month", days: 30 },
  { key: "past_year", days: 365 },
] as const;
const SIZE_PRESETS_MB = [1, 5, 10, 25] as const;

function datePresetOf(filters: SearchFilters): string {
  if (!filters.dateAfter && !filters.dateBefore) return "any";
  if (!filters.dateBefore) {
    const preset = DATE_PRESETS.find((p) => daysAgo(p.days) === filters.dateAfter);
    if (preset) return preset.key;
  }
  return "custom";
}

function sizePresetOf(filters: SearchFilters): string {
  if (!filters.minSizeKb && !filters.maxSizeKb) return "any";
  if (!filters.maxSizeKb) {
    const mb = SIZE_PRESETS_MB.find((m) => String(m * 1024) === filters.minSizeKb);
    if (mb) return `mb${mb}`;
  }
  return "custom";
}

/**
 * kitomail (Style Guide, Mail-Suche am Handy, 10.12.2026): the search filters as a form
 * sheet - ✕ puts back what was set when it opened, ✓ searches. Switches for Unread, Starred,
 * Attachments and No tags; From, To and Subject as rows; Date, Size and Search in as rows with
 * iOS's picker, „Custom“ opening a sub-page with ←; Save search and Clear all as actions.
 * Without „Read“ and „Has the words“ (10.12.2026). Changes run the search as Bulwark's
 * panel does, so the list behind already shows the result.
 */
export function KitoSearchFilterSheet({
  isOpen, filters, onChange, onClearAll, onDone, onCancel, folder, save,
}: {
  isOpen: boolean;
  filters: SearchFilters;
  onChange: (patch: Partial<SearchFilters>, mode: FilterChangeMode) => void;
  onClearAll: () => void;
  onDone: () => void;
  /** ✕: the filters as they were when the sheet opened. */
  onCancel: () => void;
  folder?: { value: string; groups: KitoSelectGroup[]; onChange: (value: string) => void; shownLabel?: string };
  save?: { onSave: () => void; disabled: boolean; help?: string | null; update?: () => void };
}) {
  const t = useTranslations("advanced_search");
  const tSaved = useTranslations("saved_searches");
  const tShell = useTranslations("shell");
  const [page, setPage] = useState<"date" | "size" | null>(null);
  const datePreset = page === "date" ? "custom" : datePresetOf(filters);
  const sizePreset = page === "size" ? "custom" : sizePresetOf(filters);
  const count = activeFilterCount(filters);

  const dateOptions = [
    { value: "any", label: t("any_time") },
    ...DATE_PRESETS.map((p) => ({ value: p.key, label: t(p.key) })),
    { value: "custom", label: t("custom_range") },
  ];
  const sizeOptions = [
    { value: "any", label: t("any_size") },
    ...SIZE_PRESETS_MB.map((mb) => ({ value: `mb${mb}`, label: t("larger_than_mb", { size: mb }) })),
    { value: "custom", label: t("custom_size") },
  ];

  const field = (key: "from" | "to" | "subject", label: string, placeholder?: string) => (
    <div data-kito-row="" data-kito-row-static="" data-kito-field-row="" data-kito-search-field-row="" data-search-label={label}>
      <span data-kito-field-label="">{label}</span>
      <input
        data-kito-input=""
        value={filters[key]}
        placeholder={placeholder}
        aria-label={label}
        onChange={(e) => onChange({ [key]: e.target.value }, "debounced")}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onDone(); } }}
        data-testid={`kito-search-${key}`}
      />
    </div>
  );

  return (
    <>
      <Dialog
        isOpen={isOpen}
        onClose={onCancel}
        title={t("toggle_filters")}
        sheetSave={{ onSave: onDone, label: t("search") }}
      >
        <div data-kito-page="" data-testid="kito-search-filters">
          <KitoCard>
            <KitoSwitchRow label={t("unread")} checked={filters.isUnread === true} onChange={(on) => onChange({ isUnread: on ? true : null }, "now")} testId="kito-filter-unread" icon={<Mail />} />
            <KitoSwitchRow label={filters.isStarred === false ? t("not_starred") : t("starred")} checked={filters.isStarred !== null} onChange={(on) => onChange({ isStarred: on ? true : null }, "now")} testId="kito-filter-starred" icon={<Star />} />
            <KitoSwitchRow label={filters.hasAttachment === false ? t("no_attachment") : t("has_attachment")} checked={filters.hasAttachment !== null} onChange={(on) => onChange({ hasAttachment: on ? true : null }, "now")} testId="kito-filter-attachment" icon={<Paperclip />} />
            <KitoSwitchRow label={t("no_tags")} checked={filters.untagged} onChange={(on) => onChange({ untagged: on }, "now")} testId="kito-filter-untagged" icon={<Tag />} />
          </KitoCard>
          <KitoCard>
            {field("from", t("from"), t("name_or_address"))}
            {field("to", t("to"), t("name_or_address"))}
            {field("subject", t("subject"))}
          </KitoCard>
          <KitoCard>
            <KitoSelectRow
              label={t("date_within")}
              value={datePreset}
              options={dateOptions}
              onChange={(key) => {
                if (key === "custom") { setPage("date"); return; }
                const preset = DATE_PRESETS.find((p) => p.key === key);
                onChange({ dateAfter: preset ? daysAgo(preset.days) : "", dateBefore: "" }, "now");
              }}
              testId="kito-filter-date"
            />
            <KitoSelectRow
              label={t("size")}
              value={sizePreset}
              options={sizeOptions}
              onChange={(key) => {
                if (key === "custom") { setPage("size"); return; }
                const mb = SIZE_PRESETS_MB.find((m) => `mb${m}` === key);
                onChange({ minSizeKb: mb ? String(mb * 1024) : "", maxSizeKb: "" }, "now");
              }}
              testId="kito-filter-size"
            />
            {folder && (
              <KitoSelectRow label={t("search_in")} value={folder.value} groups={folder.groups} onChange={folder.onChange} shownLabel={folder.shownLabel} testId="kito-filter-folder" />
            )}
          </KitoCard>
          <KitoCard>
            {save && <KitoRowButton label={tSaved("save")} tone="action" disabled={save.disabled} onClick={save.onSave} testId="kito-filter-save" />}
            {save?.update && <KitoRowButton label={tSaved("update")} tone="action" disabled={save.disabled} onClick={save.update} testId="kito-filter-update" />}
            <KitoRowButton label={t("clear_all")} tone="danger" disabled={count === 0} onClick={onClearAll} testId="kito-filter-clear" />
          </KitoCard>
          {save?.help && <KitoHint>{save.help}</KitoHint>}
        </div>
      </Dialog>

      {/* „Custom range“ and „Custom size“: a sub-page with ←. */}
      <Dialog
        isOpen={isOpen && page === "date"}
        onClose={() => setPage(null)}
        title={t("custom_range")}
        sheetBack={{ onBack: () => setPage(null), label: tShell("back"), onCloseAll: () => { setPage(null); onCancel(); } }}
      >
        <div data-kito-page="" data-testid="kito-filter-date-page">
          <KitoCard>
            {(["dateAfter", "dateBefore"] as const).map((key) => (
              <div key={key} data-kito-row="" data-kito-row-static="" data-kito-select-row="">
                <span data-kito-row-label="">{key === "dateAfter" ? t("date_after") : t("date_before")}</span>
                <span data-kito-row-value="">{filters[key] ? new Date(`${filters[key]}T00:00`).toLocaleDateString() : t("any_time")}</span>
                <KitoDateInput
                  over
                  data-kito-date=""
                  aria-label={key === "dateAfter" ? t("date_after") : t("date_before")}
                  value={filters[key]}
                  onChange={(date) => onChange({ [key]: date }, "now")}
                  data-testid={`kito-filter-${key}`}
                />
              </div>
            ))}
          </KitoCard>
        </div>
      </Dialog>
      <Dialog
        isOpen={isOpen && page === "size"}
        onClose={() => setPage(null)}
        title={t("custom_size")}
        sheetBack={{ onBack: () => setPage(null), label: tShell("back"), onCloseAll: () => { setPage(null); onCancel(); } }}
      >
        <div data-kito-page="" data-testid="kito-filter-size-page">
          <KitoCard>
            {(["minSizeKb", "maxSizeKb"] as const).map((key) => (
              <div key={key} data-kito-row="" data-kito-row-static="" data-kito-field-row="" data-kito-search-field-row="">
                <span data-kito-field-label="">{key === "minSizeKb" ? t("size_min") : t("size_max")}</span>
                <input
                  data-kito-input=""
                  type="number"
                  min={1}
                  inputMode="numeric"
                  aria-label={key === "minSizeKb" ? t("size_min") : t("size_max")}
                  value={filters[key]}
                  onChange={(e) => onChange({ [key]: e.target.value }, "debounced")}
                  data-testid={`kito-filter-${key}`}
                />
              </div>
            ))}
          </KitoCard>
        </div>
      </Dialog>
    </>
  );
}

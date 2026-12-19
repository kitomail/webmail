"use client";

import { useTranslations } from "next-intl";
import { Mail, Phone, Image as ImageIcon } from "@/components/icons";
import { Dialog } from "@/components/ui/dialog";
import { KitoCard, KitoGroupLabel, KitoRowButton } from "@/components/kitomail/kito-rows";
import { KitoSelectRow, KitoSwitchRow } from "@/components/kitomail/kito-choice";

export interface KitoContactFilters {
  location: string;
  emailDomain: string;
  birthdayMonth: number | null;
  hasEmail: boolean | null;
  hasPhone: boolean | null;
  hasPhoto: boolean | null;
}

/**
 * kitomail (Style Guide, Kontakte › Advanced filters; 12.12.2026): the list's filters as a
 * sheet on the phone, opened from the ⋮. Location and Email domain as rows without a frame,
 * Birthday in with iOS's picker, Has email / phone / photo as switches, Sort by as a segment,
 * Clear as an action row. Company and Job title are left out (Style Guide 03.12.2026). The list
 * behind filters as the values change, as Bulwark's panel does.
 */
export function KitoContactFilterSheet({
  isOpen, onClose, filters, onChange, onClear, activeCount, monthNames, sortByLastName, onSortByLastName,
}: {
  isOpen: boolean;
  onClose: () => void;
  filters: KitoContactFilters;
  onChange: (patch: Partial<KitoContactFilters>) => void;
  onClear: () => void;
  activeCount: number;
  monthNames: string[];
  sortByLastName: boolean;
  onSortByLastName: (byLast: boolean) => void;
}) {
  const t = useTranslations("contacts");

  const field = (key: "location" | "emailDomain", label: string, placeholder: string) => (
    <div data-kito-row="" data-kito-row-static="" data-kito-field-row="" data-kito-search-field-row="">
      <span data-kito-field-label="">{label}</span>
      <input
        data-kito-input=""
        value={filters[key]}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        onChange={(e) => onChange({ [key]: e.target.value })}
        data-testid={`kito-contact-filter-${key}`}
      />
    </div>
  );

  const monthOptions = [
    { value: "", label: t("filters.any_month") },
    ...monthNames.map((name, i) => ({ value: String(i + 1), label: name })),
  ];

  return (
    <Dialog isOpen={isOpen} onClose={onClose} title={t("filters.title")}>
      <div data-kito-page="" data-testid="kito-contact-filters">
        <KitoCard>
          {field("location", t("filters.location"), t("filters.location_placeholder"))}
          {field("emailDomain", t("filters.email_domain"), t("filters.email_domain_placeholder"))}
        </KitoCard>
        <KitoCard>
          <KitoSelectRow
            label={t("filters.birthday_month")}
            value={filters.birthdayMonth === null ? "" : String(filters.birthdayMonth)}
            options={monthOptions}
            onChange={(v) => onChange({ birthdayMonth: v === "" ? null : Number(v) })}
            testId="kito-contact-filter-birthday"
          />
        </KitoCard>
        <KitoCard>
          <KitoSwitchRow label={t("filters.has_email")} checked={filters.hasEmail === true} onChange={(on) => onChange({ hasEmail: on ? true : null })} testId="kito-contact-filter-email" icon={<Mail />} />
          <KitoSwitchRow label={t("filters.has_phone")} checked={filters.hasPhone === true} onChange={(on) => onChange({ hasPhone: on ? true : null })} testId="kito-contact-filter-phone" icon={<Phone />} />
          <KitoSwitchRow label={t("filters.has_photo")} checked={filters.hasPhoto === true} onChange={(on) => onChange({ hasPhoto: on ? true : null })} testId="kito-contact-filter-photo" icon={<ImageIcon />} />
        </KitoCard>
        <KitoGroupLabel>{t("filters.sort_by")}</KitoGroupLabel>
        <div role="radiogroup" aria-label={t("filters.sort_by")} data-kito-contact-seg="" data-kito-seg-on-sheet="">
          {[{ last: false, label: t("filters.sort_first_name") }, { last: true, label: t("filters.sort_last_name") }].map(({ last, label }) => (
            <button key={label} type="button" role="radio" aria-checked={sortByLastName === last} data-kito-seg-active={sortByLastName === last ? "" : undefined} onClick={() => onSortByLastName(last)}>
              {label}
            </button>
          ))}
        </div>
        <KitoCard>
          <KitoRowButton label={t("filters.clear")} tone="action" disabled={activeCount === 0} onClick={onClear} testId="kito-contact-filter-clear" />
        </KitoCard>
      </div>
    </Dialog>
  );
}

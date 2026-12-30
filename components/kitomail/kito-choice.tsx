"use client";

import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Check, ChevronRight, Search, Volume2 } from '@/components/icons';
import { Dialog } from '@/components/ui/dialog';
import { ToggleSwitch } from '@/components/settings/settings-section';
import { KitoCard, KitoGroupLabel, KitoHint } from '@/components/kitomail/kito-rows';
import { KITO_CLOSE_SETTINGS_SHEET } from '@/components/identity/identity-manager-modal';

/** The X of a settings sub-page: closes the whole settings sheet. */
export function kitoCloseSettings() {
  window.dispatchEvent(new CustomEvent(KITO_CLOSE_SETTINGS_SHEET));
}

/** A row with a label and a switch on the right (Style Guide, Schalter). */
export function KitoSwitchRow({ label, searchLabel, checked, onChange, disabled, testId, icon }: {
  label: string;
  /** The settings search's name for the row, where that is another one. */
  searchLabel?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  testId?: string;
  /** A symbol on the left, as in the search filters (Style Guide: symbols left in #1A191E). */
  icon?: ReactNode;
}) {
  return (
    <div data-kito-row="" data-kito-row-static="" data-kito-row-with-icon={icon ? "" : undefined} data-search-label={searchLabel ?? label}>
      {icon && <span data-kito-row-icon="" aria-hidden="true">{icon}</span>}
      <span data-kito-row-label="">{label}</span>
      <ToggleSwitch checked={checked} onChange={onChange} disabled={disabled} ariaLabel={label} testId={testId} />
    </div>
  );
}

export interface KitoChoiceOption {
  value: string;
  label: string;
  /** Grey on the right, e.g. a time zone's offset. */
  hint?: string;
  /** More words the search finds it by. */
  keywords?: string;
  /** Shorter, for a wheel (kito-select-wheel.tsx), where a line has no second one. */
  short?: string;
}

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * A choice as a sub-page (Style Guide, Auswahl, decided 08.12.2026): back, title, X;
 * the options in a card, the chosen one with a check mark. With `preview`, a
 * speaker on each row plays that option without choosing it.
 */
export function KitoChoicePage({ isOpen, title, hint, options, groups, searchLabel, value, onSelect, onBack, preview, previewLabel, testId }: {
  isOpen: boolean;
  title: string;
  hint?: string;
  options?: KitoChoiceOption[];
  /** Instead of options: grouped (a grey label over each card). */
  groups?: { label?: string; options: KitoChoiceOption[] }[];
  /** A search field on top (Style Guide: long lists, decided 08.12.2026). */
  searchLabel?: string;
  value: string;
  onSelect: (value: string) => void;
  onBack: () => void;
  preview?: (value: string) => void;
  previewLabel?: string;
  testId?: string;
}) {
  const tShell = useTranslations('shell');
  const [query, setQuery] = useState('');
  const close = () => { setQuery(''); onBack(); };
  const q = fold(query.trim());
  const allGroups: { label?: string; options: KitoChoiceOption[] }[] = groups ?? [{ options: options ?? [] }];
  const shown = q
    ? (() => {
      const seen = new Set<string>();
      const hits = allGroups.flatMap((g) => g.options).filter((o) => {
        if (seen.has(o.value)) return false;
        seen.add(o.value);
        return fold(`${o.label} ${o.hint ?? ''} ${o.keywords ?? ''}`).includes(q);
      });
      return [{ label: undefined, options: hits }];
    })()
    : allGroups;
  const row = (option: KitoChoiceOption) => (
    <div key={option.value} data-kito-row="" data-kito-row-static="" data-kito-choice="">
      <button type="button" data-kito-choice-pick="" aria-pressed={option.value === value} onClick={() => onSelect(option.value)}>
        <span data-kito-row-label="">{option.label}</span>
        {option.hint && <span data-kito-row-value="">{option.hint}</span>}
        {option.value === value && <Check aria-hidden="true" data-kito-choice-check="" />}
      </button>
      {preview && (
        <button type="button" data-kito-choice-preview="" aria-label={`${previewLabel ?? ''} ${option.label}`.trim()} onClick={() => preview(option.value)}>
          <Volume2 aria-hidden="true" />
        </button>
      )}
    </div>
  );
  return (
    <Dialog
      isOpen={isOpen}
      onClose={close}
      title={title}
      sheetBack={{ onBack: close, label: tShell('back'), onCloseAll: () => { close(); kitoCloseSettings(); } }}
    >
      <div data-kito-page="" data-testid={testId}>
        {searchLabel && (
          <label data-kito-search="">
            <Search aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={searchLabel} aria-label={searchLabel}
              autoCapitalize="off" autoCorrect="off" spellCheck={false} data-testid={testId ? `${testId}-search` : undefined} />
          </label>
        )}
        {hint && <KitoHint>{hint}</KitoHint>}
        {shown.map((group, i) => group.options.length > 0 && (
          <div key={i} data-kito-choice-group="">
            {group.label && <KitoGroupLabel>{group.label}</KitoGroupLabel>}
            <KitoCard>{group.options.map(row)}</KitoCard>
          </div>
        ))}
      </div>
    </Dialog>
  );
}

export interface KitoSelectGroup { label?: string; options: KitoChoiceOption[] }

/**
 * Only the value of a choice, for a settings row that already has its label and
 * hint (Bulwark's SettingItem): the chosen option grey with a chevron, the
 * phone's own menu over the row (kitomail.css lets the select cover the row).
 */
export function KitoSelectValue({ value, options, onChange, ariaLabel, testId }: {
  value: string;
  options: KitoChoiceOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  testId?: string;
}) {
  const current = options.find((o) => o.value === value)?.label ?? value;
  return (
    <span data-kito-select-value="">
      <span data-kito-select-value-text="">{current}</span>
      <ChevronRight aria-hidden="true" data-kito-row-chevron="" />
      <select data-kito-select="" aria-label={ariaLabel} value={value} onChange={(event) => onChange(event.target.value)} data-testid={testId}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </span>
  );
}

/**
 * A short, self-explaining choice as the phone's own menu (Style Guide, Auswahl, decided
 * 08.12.2026): a row with label, value and chevron; a see-through select over the whole
 * row opens the iOS menu at the row. Choices that need a hint or a try go to KitoChoicePage.
 */
export function KitoSelectRow({ label, value, options, groups, onChange, testId, disabled, shownLabel, wide }: {
  label: string;
  value: string;
  /** A shorter text for the chosen value in the row; the picker keeps the option's own. */
  shownLabel?: string;
  options?: KitoChoiceOption[];
  /** Instead of options: grouped, e.g. common time zones first. */
  groups?: KitoSelectGroup[];
  onChange: (value: string) => void;
  testId?: string;
  /** Only one choice (or fixed by policy): the value without a menu. */
  disabled?: boolean;
  /** A long value beside a short label: it may take more than half the row (r8x). */
  wide?: boolean;
}) {
  const all = groups ? groups.flatMap((g) => g.options) : options ?? [];
  const current = shownLabel ?? all.find((o) => o.value === value)?.label ?? value;
  return (
    <div data-kito-row="" data-kito-row-static="" data-kito-select-row="" data-kito-select-wide={wide ? "" : undefined} data-search-label={label}>
      <span data-kito-row-label="">{label}</span>
      <span data-kito-row-value="">{current}</span>
      {!disabled && <ChevronRight aria-hidden="true" data-kito-row-chevron="" />}
      {!disabled && <select data-kito-select="" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} data-testid={testId}>
        {groups
          ? groups.map((group, i) => group.label
            ? <optgroup key={i} label={group.label}>{group.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</optgroup>
            : group.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>))
          : all.map((o) => <option key={o.value} value={o.value} data-short={o.short}>{o.label}</option>)}
      </select>}
    </div>
  );
}

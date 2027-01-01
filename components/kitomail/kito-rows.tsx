'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronRight, Copy } from '@/components/icons';
import { useKitoTitleRepeat } from '@/components/kitomail/kito-page-title';

/**
 * kitomail: the Style Guide's building blocks for phone sheets, for pages that
 * Bulwark lays out as plain sections: a grey group label, a white card with
 * rows, a hint under the card. The look is in kitomail.css ([data-kito-row] …).
 */

export function KitoGroupLabel({ children }: { children: ReactNode }) {
  // A label that only repeats the page title keeps its space but is not shown.
  const repeat = useKitoTitleRepeat(children);
  return <p data-kito-group-label="" data-kito-title-repeat={repeat ? '' : undefined} aria-hidden={repeat || undefined}>{children}</p>;
}

export function KitoCard({ children, testId }: { children: ReactNode; testId?: string }) {
  return <div data-kito-card="" data-testid={testId}>{children}</div>;
}

export function KitoHint({ children }: { children: ReactNode }) {
  return <p data-kito-hint="">{children}</p>;
}

/** A row that opens something: icon, label, grey value, chevron. */
export function KitoRowButton({
  icon, label, value, onClick, tone, searchLabel, testId, chevron = true, disabled,
}: {
  icon?: ReactNode;
  label: ReactNode;
  value?: ReactNode;
  onClick: () => void;
  /** action: #534474 text (+ Add …); danger: #DC2626 (Delete). */
  tone?: 'action' | 'danger';
  searchLabel?: string;
  testId?: string;
  chevron?: boolean;
  /** Greyed out, e.g. Clear… while offline. */
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      data-kito-row=""
      data-kito-row-with-icon={icon ? '' : undefined}
      data-kito-tone={tone}
      data-search-label={searchLabel}
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
    >
      {icon && <span data-kito-row-icon="" aria-hidden="true">{icon}</span>}
      <span data-kito-row-label="">{label}</span>
      {value !== undefined && value !== null && <span data-kito-row-value="">{value}</span>}
      {chevron && !tone && <ChevronRight aria-hidden="true" data-kito-row-chevron="" />}
    </button>
  );
}

/**
 * A value to copy (Style Guide, Kopieren): label small and grey on top, the
 * whole value under it, the copy symbol on the right. A tap on the row copies;
 * the symbol turns into a check mark for 2 s.
 */
export function KitoCopyRow({
  label, value, detail, copyLabel, mono, testId,
}: {
  label?: ReactNode;
  value: string;
  detail?: ReactNode;
  /** The button's name for screen readers, e.g. "Copy User name". */
  copyLabel: string;
  mono?: boolean;
  testId?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  const copy = () => {
    void navigator.clipboard?.writeText(value).then(() => {
      setCopied(true);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    });
  };
  return (
    <button type="button" data-kito-row="" data-kito-copy-row="" data-copied={copied ? '' : undefined} aria-label={copyLabel} onClick={copy} data-testid={testId}>
      <span data-kito-copy-text="">
        {label && <span data-kito-copy-label="">{label}</span>}
        <span data-kito-copy-value="" data-kito-mono={mono ? '' : undefined} dir="ltr">{value}</span>
        {detail && <span data-kito-copy-label="">{detail}</span>}
      </span>
      {copied ? <Check aria-hidden="true" data-kito-copy-icon="" /> : <Copy aria-hidden="true" data-kito-copy-icon="" />}
    </button>
  );
}

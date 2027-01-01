"use client";

import type { MouseEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ArrowUp, Clock, MoreVertical, Type } from "@/components/icons";
import { KitoCard, KitoGroupLabel } from "@/components/kitomail/kito-rows";
import { ComposerToolbarMenu, KitoOptionChoiceRow, KitoOptionSwitchRow } from "@/components/email/composer-toolbar-menu";
import { cn } from "@/lib/cn";

/**
 * kitomail: the phone's parts of the composer (Style Guide, Verfassen) that Bulwark draws
 * differently: Send and Schedule send as round buttons in the head, Format after Attach and
 * Options as the ⋮ at the end of the bar. The composer decides what they do; these only draw.
 */

type Toggle = { checked: boolean; toggle: () => void };

/** The head's right end: the clock (Schedule send, or More actions where plugins add to Send), then Send. */
export function KitoComposerSend({ disabled, tooltip, onSend, arrow }: {
  disabled: boolean;
  tooltip?: string;
  onSend: () => void;
  arrow?: { label: string; clock: boolean; schedules: boolean; open: boolean; onClick: (event: MouseEvent<HTMLElement>) => void };
}) {
  const t = useTranslations("email_composer");
  const send = (
    <Button
      onClick={() => onSend()}
      disabled={disabled}
      title={tooltip}
      aria-label={t("send")}
      data-testid="composer-send"
      className={cn("h-12 w-12 min-w-12 rounded-full p-0", !arrow && "md:hidden")}
      data-kito-compose-send=""
    >
      <ArrowUp className="w-6 h-6" aria-hidden="true" />
    </Button>
  );
  if (!arrow) return send;
  return (
    <div className="inline-flex items-center gap-2 md:hidden" data-kito-compose-actions="">
      <Button
        type="button"
        variant="ghost"
        onMouseDown={(e) => { if (arrow.open) e.stopPropagation(); }}
        onClick={arrow.onClick}
        disabled={disabled}
        title={arrow.label}
        aria-label={arrow.label}
        className="h-12 w-12 min-w-12 rounded-full p-0"
        aria-haspopup={arrow.schedules ? "dialog" : "menu"}
        aria-expanded={arrow.schedules ? undefined : arrow.open}
        data-kito-compose-schedule=""
      >
        {arrow.clock ? <Clock className="w-6 h-6" aria-hidden="true" /> : <MoreVertical className="w-6 h-6" aria-hidden="true" />}
      </Button>
      {send}
    </div>
  );
}

/** Format, in the bar after Attach. */
export function KitoComposerFormatButton({ pressed, onClick }: { pressed: boolean; onClick: () => void }) {
  const t = useTranslations("email_composer");
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={onClick}
      className={cn("h-9 w-9 max-md:h-11 max-md:w-11", pressed && "bg-accent text-accent-foreground")}
      title={t("formatting")}
      aria-label={t("formatting")}
      aria-pressed={pressed}
    >
      <Type className="w-4 h-4" />
    </Button>
  );
}

/**
 * Options as the ⋮ after the bin (Style Guide, Verfassen › Optionen; variant B, 09.12.2026):
 * a card of switches with their hints, Wichtigkeit as a group below.
 */
export function KitoComposerOptions({ plain, receipt, dsn, tls, priority, onPriority, activeCount }: {
  plain: Toggle;
  receipt: Toggle;
  dsn?: Toggle;
  tls?: Toggle;
  priority: "high" | "normal" | "low";
  onPriority: (level: "high" | "normal" | "low") => void;
  activeCount: number;
}) {
  const t = useTranslations("email_composer");
  const tWords = useTranslations("compose_words");
  return (
    <ComposerToolbarMenu icon={MoreVertical} label={t("options")} activeCount={activeCount} testId="composer-options-menu">
      {() => (
        <div data-kito-sec="" data-kito-composer-options="">
          <KitoCard>
            <KitoOptionSwitchRow checked={plain.checked} onToggle={plain.toggle} description={t("option_plain_text_hint")} testId="composer-format-toggle">
              {t("option_plain_text")}
            </KitoOptionSwitchRow>
            <KitoOptionSwitchRow checked={receipt.checked} onToggle={receipt.toggle} description={t("option_read_receipt_hint")} testId="composer-read-receipt-toggle">
              {t("option_read_receipt")}
            </KitoOptionSwitchRow>
            {dsn && (
              <KitoOptionSwitchRow checked={dsn.checked} onToggle={dsn.toggle} description={t("option_dsn_hint")} testId="composer-dsn-toggle">
                {t("option_dsn")}
              </KitoOptionSwitchRow>
            )}
            {tls && (
              <KitoOptionSwitchRow checked={tls.checked} onToggle={tls.toggle} description={tWords("require_tls_hint")} testId="composer-require-tls-toggle">
                {tWords("require_tls")}
              </KitoOptionSwitchRow>
            )}
          </KitoCard>
          <KitoGroupLabel>{t("option_priority")}</KitoGroupLabel>
          <KitoCard testId="composer-priority">
            <div role="radiogroup" aria-label={t("option_priority")}>
              {(["high", "normal", "low"] as const).map((level) => (
                <KitoOptionChoiceRow key={level} checked={priority === level} onSelect={() => onPriority(level)} testId={`composer-priority-${level}`}>
                  {t(`option_priority_${level}`)}
                </KitoOptionChoiceRow>
              ))}
            </div>
          </KitoCard>
        </div>
      )}
    </ComposerToolbarMenu>
  );
}

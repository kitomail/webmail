"use client";

import type { ComponentType, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * kitomail: a notice above a message on the phone, as the Style Guide has it - a card with the
 * icon in front, the text and the buttons as pills. Its classes are the ones kitomail.css knows
 * (rubric "Hinweise"); wider screens draw Bulwark's row (reader-banners.tsx).
 */
export const KITO_NOTICE_ACTION_CLASS = "inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground px-3 py-1.5 rounded-md border border-border hover:bg-muted transition-colors min-h-[36px] disabled:opacity-50 disabled:cursor-not-allowed";

const CHIP = {
  muted: "bg-info/15 text-info",
  foreground: "bg-info/15 text-info",
  success: "bg-success/15 text-success",
  warning: "bg-warning/15 text-warning",
  destructive: "bg-destructive/15 text-destructive",
} as const;

export function KitoReaderNotice({ icon: Icon, tone, label, children, actions, testId, as: Root, rootProps, closing, card }: {
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  tone: keyof typeof CHIP;
  label?: string;
  children: ReactNode;
  actions?: ReactNode;
  testId?: string;
  as: "div" | "section";
  rootProps?: HTMLAttributes<HTMLElement> & Record<`data-${string}`, string | undefined>;
  /** The notice folds away (kitomail.css animates it). */
  closing?: boolean;
  /** A card that draws its own title and text (invitation, booking); its icon's colours. */
  card?: string;
}) {
  if (card !== undefined) {
    return (
      <Root role={label && Root === "div" ? "group" : undefined} aria-label={label} data-testid={testId} {...rootProps} className={cn("flex items-start gap-3", rootProps?.className)}>
        <div aria-hidden="true" className={cn("w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 shadow-sm", card)}>
          <Icon className="w-5 h-5" aria-hidden />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          {children}
          {actions && <div className="flex flex-wrap items-center gap-1.5 pt-0.5">{actions}</div>}
        </div>
      </Root>
    );
  }
  return (
    <Root
      role={label && Root === "div" ? "group" : undefined}
      aria-label={label}
      data-reader-notice=""
      data-testid={testId}
      data-closing={closing ? "" : undefined}
      {...rootProps}
      className={cn("flex items-start gap-3 py-1", rootProps?.className)}
    >
      <div className={cn("w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 shadow-sm", CHIP[tone])}>
        <Icon className="w-5 h-5" aria-hidden />
      </div>
      <div className="flex-1 min-w-0 space-y-2">
        <div>
          {label && <div className="text-[0.6875rem] font-semibold text-muted-foreground" aria-hidden="true">{label}</div>}
          <div className="text-sm font-medium text-foreground break-words">{children}</div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-1.5 pt-0.5">{actions}</div>}
      </div>
    </Root>
  );
}

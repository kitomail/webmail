"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, ShieldAlert } from "@/components/icons";
import { useKitoPhone } from "@/hooks/use-kito-phone";
import { cn } from "@/lib/cn";
import type { Email } from "@/lib/jmap/types";
import { senderCheckText } from "./message-details";
import { ReaderNotice } from "./reader-banners";

/** kitomail: on the phone in the notice's own weight, under its bold name. */
function SenderCheckText({ children }: { children: ReactNode }) {
  return <span className={useKitoPhone() ? "block" : "block font-medium"}>{children}</span>;
}

/** kitomail: on the phone the caution is quieter than what the check says. */
function SenderCheckCaution({ children }: { children: ReactNode }) {
  return <span className={useKitoPhone() ? "block font-normal text-muted-foreground" : "block"}>{children}</span>;
}

/**
 * The sender check in words, under a message's header: the receiving
 * server's checks don't back the From address. Nothing when they do. A
 * function for the reader, which has the check at hand and draws often;
 * SenderCheckNotice is the same for a message of a conversation.
 */
export function renderSenderCheckNotice(
  t: ReturnType<typeof useTranslations>,
  { verification, label, message }: ReturnType<typeof senderCheckText>,
  padding = "px-6",
): ReactNode {
  if (!verification) return null;
  return (
    <div className="border-b border-border bg-muted/30 isolate" data-notice-bar="" data-reader-security-warnings="" data-plugin-list-avoid="">
      <div className={cn(padding, "py-1.5")}>
        <ReaderNotice
          icon={AlertTriangle}
          kitoIcon={ShieldAlert}
          tone={verification.status === "failed" ? "destructive" : "warning"}
          label={label}
          testId="sender-check-warning"
        >
          <SenderCheckText>{message}</SenderCheckText>
          <SenderCheckCaution>{t("sender_check.caution")}</SenderCheckCaution>
        </ReaderNotice>
      </div>
    </div>
  );
}

/** The sender check of an unfolded message of a conversation, as the open message has it. */
export function SenderCheckNotice({ email, padding }: { email: Email; padding: string }) {
  const t = useTranslations("email_viewer");
  return renderSenderCheckNotice(t, senderCheckText(email, t), padding);
}

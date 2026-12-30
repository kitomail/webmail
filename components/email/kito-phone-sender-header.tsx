"use client";

import type { MouseEvent, ReactNode } from "react";
import { BrandVerifiedBadge } from "@/components/email/brand-verified-badge";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime } from "@/lib/date-format";
import { emailListDate } from "@/lib/email-date";
import { MessageRecipientsLine } from "./message-details";
import { senderLineButton, type ReaderSenderHeaderProps } from "./reader-sender-header";
import { RecipientPopover } from "./recipient-popover";

/**
 * kitomail: the open message's header on the phone (Style Guide "Mail lesen"): picture, name and
 * recipients, the date at the end. The address stays in the details. Bulwark 1.26 gives the
 * address and each kind of recipient a line of its own; that is for wider screens.
 */
export function KitoPhoneSenderHeader({ p, avatar, chips, onFold }: {
  p: ReaderSenderHeaderProps;
  avatar: ReactNode;
  chips: ReactNode;
  /** In a conversation a tap on the header folds the message. */
  onFold?: (e: MouseEvent<HTMLDivElement>) => void;
}) {
  const { t, email, sender, mvMobileViewer, mvOpenIndex, mvBefore, viewContact, timeFormat } = p;
  const [reply, replyAll] = p.barActions.replies;
  return (
    <div
      className={cn("desk:hidden bg-background border-b border-border px-4", mvOpenIndex >= 0 && "cursor-pointer", mvOpenIndex >= 0 && mvBefore.length > 0 && "border-t")}
      style={{ paddingBlock: 'var(--density-header-py)' }}
      data-mv-open-header-mobile={mvOpenIndex >= 0 ? "" : undefined}
      data-mobile-sender-header=""
      data-kito-message-start=""
      data-plugin-list-avoid=""
      onClick={onFold}
    >
      <div className="flex items-start" style={{ gap: 'var(--density-item-gap)' }}>
        {avatar}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            {sender?.email ? (
              <RecipientPopover
                name={sender?.name}
                email={sender.email}
                onViewContact={viewContact}
                className="text-sm font-semibold text-start"
              />
            ) : (
              <span className="text-sm font-semibold text-foreground">{t('unknown_sender')}</span>
            )}
            <BrandVerifiedBadge domain={p.brandDomain} exact={p.brandExact} />
            {chips}
          </div>
          {/* The address under the name - Mountain View keeps it in the details */}
          {!mvMobileViewer && sender?.email && sender?.name && (
            <div className="text-xs text-muted-foreground mt-0.5 truncate">{sender.email}</div>
          )}
          <MessageRecipientsLine
            email={email}
            currentUserEmail={p.currentUserEmail}
            onViewContact={viewContact}
            expanded={p.showFullHeaders}
            onToggle={() => p.setShowFullHeaders(!p.showFullHeaders)}
            phone
          />
        </div>
        <div className="sm:hidden flex-shrink-0 text-end ms-2">
          <span className="text-xs text-muted-foreground whitespace-nowrap" data-mobile-sender-date="">
            {mvMobileViewer
              ? formatDate(emailListDate(email))
              : formatDateTime(emailListDate(email), timeFormat, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
          </span>
        </div>
        {/* Mountain View phone: reply from the top of the message, not
            only from the row under a long body (#1475). */}
        {mvMobileViewer && !p.isDraft && !p.isScheduled && (
          <span className="flex items-center -my-2 -me-2 flex-shrink-0" data-mv-mobile-sender-actions="">
            {senderLineButton(reply)}
            {p.onReplyAll && senderLineButton(replyAll)}
          </span>
        )}
      </div>
    </div>
  );
}

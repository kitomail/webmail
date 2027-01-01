"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Copy } from "@/components/icons";
import { Dialog } from "@/components/ui/dialog";
import { PaneSpinner } from "@/components/ui/spinner";
import { copyWithToast } from "@/lib/clipboard";
import { formatFileSize } from "@/lib/file-size";
import type { Email } from "@/lib/jmap/types";
import type { EmailBlobContext } from "@/stores/email/types";
import { SOURCE_DISPLAY_LIMIT } from "./email-source-view";

type SourceState =
  | { status: "loading" }
  | { status: "ready"; text: string }
  | { status: "error" };

/**
 * kitomail (12.12.2026, variant B): "View source" on a phone. A sheet with Copy as a round button
 * in its head beside the X, no footer and no export; the source sits in a white card. Wider
 * screens show the source in the message's place (email-source-view.tsx).
 */
export function KitoSourceSheet({ email, source: { client, accountId }, onClose }: { email: Pick<Email, "blobId">; source: Pick<EmailBlobContext, "client" | "accountId">; onClose: () => void }) {
  const t = useTranslations("email_viewer");
  const tNotifications = useTranslations("notifications");
  const [source, setSource] = useState<SourceState>({ status: "loading" });
  const { blobId } = email;

  useEffect(() => {
    if (!blobId || !client) {
      setSource({ status: "error" });
      return;
    }
    let cancelled = false;
    setSource({ status: "loading" });
    client.fetchBlob(blobId, "message.eml", "message/rfc822", accountId)
      .then((blob) => blob.text())
      .then((text) => { if (!cancelled) setSource({ status: "ready", text }); })
      .catch((error) => {
        console.error("Failed to load the message source:", error);
        if (!cancelled) setSource({ status: "error" });
      });
    return () => { cancelled = true; };
  }, [blobId, client, accountId]);

  const text = source.status === "ready" ? source.text : "";
  const truncated = text.length > SOURCE_DISPLAY_LIMIT;

  return (
    <Dialog
      isOpen
      onClose={onClose}
      title={t("email_source")}
      size="full-on-phone"
      className="sm:max-w-4xl"
      bodyClassName="flex flex-col"
      sheetActions={(
        <button
          type="button"
          data-kito-sheet-more=""
          data-testid="kito-source-copy"
          aria-label={t("copy_source")}
          onClick={() => void copyWithToast(text, { copied: tNotifications("source_copied"), failed: t("source_copy_failed") })}
          disabled={source.status !== "ready"}
        >
          <Copy aria-hidden="true" />
        </button>
      )}
    >
      {source.status === "loading" ? (
        <PaneSpinner label={t("source_loading")} className="min-h-40" />
      ) : source.status === "error" ? (
        <p role="alert" className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {t("source_load_failed")}
        </p>
      ) : (
        <>
          {truncated && (
            <p className="mt-4 text-sm text-muted-foreground">
              {t("source_truncated", { size: formatFileSize(SOURCE_DISPLAY_LIMIT) })}
            </p>
          )}
          <pre
            dir="ltr"
            data-testid="email-source"
            className="mt-4 text-xs font-mono text-foreground whitespace-pre-wrap break-words p-4 bg-card rounded-2xl"
          >
            {truncated ? text.slice(0, SOURCE_DISPLAY_LIMIT) : text}
          </pre>
        </>
      )}
    </Dialog>
  );
}

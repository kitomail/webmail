"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { Email } from "@/lib/jmap/types";
import type { EmailBlobContext } from "@/stores/email/types";
import { useSettingsStore } from "@/stores/settings-store";
import { toast } from "@/stores/toast-store";
import { getAttachmentDisplayName } from "@/lib/attachment-name";
import { attachmentDownloadFilename, attachmentsBundleFilename, renamedAttachmentFilename } from "@/lib/download-filename";
import { downloadAllowed, saveBlobAs } from "@/lib/download-guard";
import { createUniqueNamer } from "@/lib/attachments/save-to-folder";
import { imageBlobUrl } from "@/lib/file-preview";
import { AttachmentPluginMenu } from "./reader-plugin-surfaces";
import { ReaderAttachments, type ReaderAttachmentItem } from "./reader-attachments";
import { RenameAttachmentDialog } from "./rename-attachment-dialog";
import type { SaveableAttachment } from "./save-to-files-dialog";
import type { EffectiveAttachment } from "@/hooks/use-effective-attachments";
import type { ConversationAttachment } from "./conversation-attachments";
import type { ConversationAttachmentHandler } from "./thread-conversation-view";

/** The reader's limit for a picture shown on its card. */
const THUMB_MAX = 10_000_000;

type Item = ReaderAttachmentItem & { renamed?: boolean; decoded?: EffectiveAttachment };

interface KitoConversationAttachmentsProps {
  email: Email;
  attachments: ConversationAttachment[];
  /** The login and account the message's files are fetched from. */
  source: EmailBlobContext;
  opensPreview: (attachment: ReaderAttachmentItem) => boolean;
  downloadsOff: boolean;
  /** Opens or, with the last argument, saves one file; the same handler as the open message's. */
  onDownloadAttachment?: ConversationAttachmentHandler;
  /** Opens or saves a part the browser decoded itself (winmail.dat, an attached message). */
  openDecodedPart?: (attachment: EffectiveAttachment) => Promise<void>;
  onSaveToFiles?: (attachment: SaveableAttachment) => void;
}

/**
 * kitomail (r7m, 23.12.2026, phone, Mizu, variant B): the files of a conversation's other
 * messages, drawn with the open message's own block (ReaderAttachments) instead of Bulwark's
 * chips: "2 attachments", Download all, and cards with a picture, Save to Files, Rename and
 * Download. What each button does is the reader's (email-viewer.tsx).
 */
export function KitoConversationAttachments({
  email, attachments, source, opensPreview, downloadsOff, onDownloadAttachment, openDecodedPart, onSaveToFiles,
}: KitoConversationAttachmentsProps) {
  const tFiles = useTranslations("files");
  const t = useTranslations("email_viewer");
  const { client, accountId } = source;
  const previews = useSettingsStore((state) => state.attachmentImagePreviewsEnabled);
  const template = useSettingsStore((state) => state.attachmentDownloadTemplate);
  const spaceReplacement = useSettingsStore((state) => state.filenameSpaceReplacement);
  const lowercase = useSettingsStore((state) => state.filenameLowercase);
  const stripDiacritics = useSettingsStore((state) => state.filenameStripDiacritics);
  const collapseSeparators = useSettingsStore((state) => state.filenameCollapseSeparators);

  // A name typed here is for saved copies only; the message stays as it is.
  const [names, setNames] = useState<Record<string, string>>({});
  const [renaming, setRenaming] = useState<Item | null>(null);
  const [zipping, setZipping] = useState(false);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  const items = useMemo<Item[]>(() => attachments.map((a, index) => {
    const id = a.blobId || `${a.name || "attachment"}-${index}`;
    const base = { id, name: a.name ?? null, type: a.type, size: a.size, blobId: a.blobId, decoded: a.decoded };
    return names[id] === undefined ? base : { ...base, name: names[id], renamed: true };
  }), [attachments, names]);

  // The pictures on the cards. One key for the list, so a new email object with the same files loads nothing again.
  const pictures = previews ? attachments.filter((a): a is ConversationAttachment & { blobId: string } => !!a.blobId && (a.type || "").startsWith("image/") && a.size <= THUMB_MAX) : [];
  const pictureKey = pictures.map((a) => a.blobId).join("|");
  const picturesRef = useRef(pictures);
  picturesRef.current = pictures;
  useEffect(() => {
    if (!pictureKey || !client) return;
    let cancelled = false;
    const created: string[] = [];
    void Promise.all(picturesRef.current.map(async (a) => {
      try {
        // imageBlobUrl keeps a sender's SVG out of the webmail's origin.
        const url = await imageBlobUrl(await client.fetchBlob(a.blobId, a.name || "thumb", a.type, accountId), a.type);
        if (!url) return;
        if (cancelled) { URL.revokeObjectURL(url); return; }
        created.push(url);
        setThumbs((prev) => ({ ...prev, [a.blobId]: url }));
      } catch {
        // No picture: the card keeps its symbol.
      }
    }));
    return () => {
      cancelled = true;
      created.forEach((url) => URL.revokeObjectURL(url));
      setThumbs({});
    };
  }, [pictureKey, client, accountId]);

  const downloadName = (item: Item): string => {
    if (item.renamed && item.name) return renamedAttachmentFilename(item.name);
    return attachmentDownloadFilename(email, { name: item.name, type: item.type }, { template, spaceReplacement, lowercase, stripDiacritics, collapseSeparators })
      || item.name || "download";
  };

  const open = (item: Item) => {
    if (item.decoded) { void openDecodedPart?.(item.decoded); return; }
    if (item.blobId) onDownloadAttachment?.(item.blobId, downloadName(item), item.type, source);
  };
  const download = (item: Item) => {
    if (item.decoded) { void openDecodedPart?.(item.decoded); return; }
    if (item.blobId && downloadAllowed("attachment", email)) onDownloadAttachment?.(item.blobId, downloadName(item), item.type, source, true);
  };

  const downloadAll = useCallback(async () => {
    if (zipping || !client || !downloadAllowed("attachment", email)) return;
    setZipping(true);
    try {
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      const unique = createUniqueNamer();
      let added = 0;
      for (const item of items) {
        if (!item.blobId) continue;
        try {
          const name = unique(item.renamed && item.name ? renamedAttachmentFilename(item.name) : getAttachmentDisplayName(item.name, item.type));
          zip.file(name, await client.fetchBlob(item.blobId, item.name || name, item.type, accountId));
          added++;
        } catch {
          // One failed file doesn't sink the rest.
        }
      }
      if (added === 0) { toast.error(tFiles("download_error")); return; }
      const blob = await zip.generateAsync({ type: "blob", mimeType: "application/zip" });
      if (!saveBlobAs(blob, attachmentsBundleFilename(email), { kind: "attachment", subject: email })) return;
      if (added < items.length) toast.warning(t("download_all_partial", { count: items.length - added }));
    } catch {
      toast.error(tFiles("download_error"));
    } finally {
      setZipping(false);
    }
  }, [zipping, client, accountId, email, items, t, tFiles]);

  const rename = (item: Item, name: string) => {
    const original = attachments.find((a, index) => (a.blobId || `${a.name || "attachment"}-${index}`) === item.id);
    setNames((prev) => {
      const next = { ...prev };
      // Back to its own name: the download template applies again.
      if (original && name === getAttachmentDisplayName(original.name ?? null, original.type)) delete next[item.id];
      else next[item.id] = name;
      return next;
    });
  };

  return (
    <>
      <ReaderAttachments
        attachments={items}
        thumbUrls={thumbs}
        opensPreview={opensPreview}
        onOpen={open}
        onDownload={download}
        onDownloadAll={() => void downloadAll()}
        downloadingAll={zipping}
        downloadsOff={downloadsOff}
        onSaveToFiles={downloadsOff ? undefined : onSaveToFiles}
        onRename={downloadsOff ? undefined : setRenaming}
        pluginMenu={(item) => <AttachmentPluginMenu emailId={email.id} attachment={item} className="p-2 rounded-md" />}
      />
      <RenameAttachmentDialog
        isOpen={renaming !== null}
        name={renaming ? getAttachmentDisplayName(renaming.name, renaming.type) : ""}
        onClose={() => setRenaming(null)}
        onRename={(name) => { if (renaming) rename(renaming, name); }}
      />
    </>
  );
}

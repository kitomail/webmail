"use client";

import { useCallback, useState } from "react";
import type { useEventDisplay } from "@/components/calendar/event-modal";
import type { useEventFiles } from "@/components/calendar/use-event-guests";
import type { PendingAttachment } from "@/components/calendar/event-attachments";
import { formatFileSize } from "@/lib/file-size";
import type { IJMAPClient } from "@/lib/jmap/client-interface";
import type { FileNode } from "@/lib/jmap/types";
import { generateUUID } from "@/lib/uuid";
import { usePolicyStore } from "@/stores/policy-store";
import { toast } from "@/stores/toast-store";

/**
 * kitomail: what an event's save uploads for a picked file. One from the Files app is fetched and
 * uploaded again, so the event keeps its own copy. A shared file's id carries its account
 * ("accountId:id"); an own one is in the login's files account.
 */
export async function pendingAttachmentFile(client: IJMAPClient, { file, fromFiles }: PendingAttachment): Promise<File> {
  if (!fromFiles) return file as File;
  const sep = fromFiles.nodeId.indexOf(":");
  const accountId = sep > 0 ? fromFiles.nodeId.slice(0, sep) : client.getFilesAccountId();
  const blob = await client.fetchBlob(fromFiles.blobId, file.name, file.type, accountId);
  return new File([blob], file.name, { type: file.type || blob.type || "application/octet-stream" });
}

/** kitomail: "Attach from Files" in the phone's event form, for accounts that have them (kito plus, kito max). */
export function useKitoEventFiles(
  { t }: Pick<ReturnType<typeof useEventDisplay>, "t">,
  { attachTarget, setPendingAttachments }: ReturnType<typeof useEventFiles>,
) {
  const [open, setOpen] = useState(false);
  const filesFeature = usePolicyStore((st) => st.isFeatureEnabled("filesEnabled"));
  const client = attachTarget?.client ?? null;
  const offered = filesFeature && !!client?.supportsFiles?.();
  const pick = useCallback((nodes: FileNode[]) => {
    setOpen(false);
    const max = client?.getMaxSizeUpload() ?? 0;
    const fitting = nodes.filter((node) => {
      if (!node.blobId) return false;
      if (max > 0 && node.size > max) {
        toast.error(t("attachments.too_large", { name: node.name, max: formatFileSize(max) }));
        return false;
      }
      return true;
    });
    if (fitting.length === 0) return;
    setPendingAttachments((p) => [...p, ...fitting.map((node) => ({
      id: generateUUID(),
      file: { name: node.name, size: node.size, type: node.type || "application/octet-stream" },
      fromFiles: { blobId: node.blobId!, nodeId: node.id },
    }))]);
  }, [client, setPendingAttachments, t]);
  return { client, offered, open, setOpen, pick };
}

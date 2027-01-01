"use client";

import { useCallback, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronRight, Folder, Loader2, Search, Users } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { getFileIconByName } from "@/components/files/file-icons";
import { getFilesSettings } from "@/components/files/files-settings";
import { Thumbnail, canShowThumbnail } from "@/components/files/file-item-parts";
import { imageBlobUrl } from "@/lib/file-preview";
import { formatFileSize } from "@/lib/file-size";
import type { IJMAPClient } from "@/lib/jmap/client-interface";
import type { FileNode } from "@/lib/jmap/types";

export interface KitoFilePickerProps {
  client: IJMAPClient;
  onClose: () => void;
  onPick: (files: FileNode[]) => void;
  /** The folders open, the last one on screen. */
  trail: { id: string; name: string }[];
  setTrail: (trail: { id: string; name: string }[]) => void;
  query: string;
  setQuery: (query: string) => void;
  /** The query as searched for: empty while browsing. */
  needle: string;
  /** Null until the files are here. */
  nodes: FileNode[] | null;
  failed: boolean;
  retry: () => void;
  entries: FileNode[];
  isFolder: (node: FileNode) => boolean;
  /** The id of the level with what others share, where there is something. */
  sharedLevel: string | null;
  openFolder: (id: string, name: string) => void;
  selected: Map<string, FileNode>;
  toggle: (node: FileNode) => void;
  folderPath: (node: FileNode) => string;
  sharedBy: (node: FileNode) => string | undefined;
}

/**
 * kitomail (r7k, 22.12.2026): a picture's preview in the phone's picker, as Files' own list shows it
 * (40 px, from the same cache, fetched once the row is on screen); its symbol until then, for the
 * other files, and with previews switched off in Settings > Files.
 */
function KitoPickerIcon({ node, client }: { node: FileNode; client: IJMAPClient }) {
  const [showThumbnails] = useState(() => getFilesSettings().showThumbnails);
  const { blobId, name, size } = node;
  const type = node.type ?? undefined;
  const getImageUrl = useCallback(
    async () => {
      if (!blobId) throw new Error("No blob");
      return imageBlobUrl(await client.fetchBlob(blobId, name, type), type);
    },
    [client, blobId, name, type],
  );
  const icon = getFileIconByName(name, "sm");
  const resource = { name, blobId: blobId ?? null, contentLength: size ?? 0, isDirectory: false, isSymlink: false };
  if (!canShowThumbnail(resource, { showThumbnails })) return icon;
  return <Thumbnail resource={resource} getImageUrl={getImageUrl} wrapperClassName="w-10 h-10" className="w-10 h-10 rounded-lg object-cover" fallback={icon} />;
}

/**
 * kitomail: on the phone the picker is a sheet like Add recipients (Style Guide): X, title,
 * check mark (attaches, dimmed while nothing is chosen); search pill; the folder's
 * entries in a card, folders with ›, files with a round choice on the right;
 * file symbols in ink (11.12.2026: always black).
 */
export function KitoFilePicker({
  client, onClose, onPick, trail, setTrail, query, setQuery, needle, nodes, failed, retry, entries, isFolder, sharedLevel, openFolder, selected, toggle, folderPath, sharedBy,
}: KitoFilePickerProps) {
  const t = useTranslations("files");
  const tComposer = useTranslations("email_composer");
  const atRoot = trail.length === 0;
  const shared = atRoot && !needle ? sharedLevel : null;
  const kitoFolder = (key: string, name: string, icon: ReactNode, onOpen: () => void, detail?: string) => (
    <button key={key} type="button" data-kito-row="" data-kito-row-with-icon="" data-kito-fp-row="" onClick={onOpen}>
      <span data-kito-row-icon="" data-kito-fp-icon="" aria-hidden="true">{icon}</span>
      <span data-kito-row-label="">
        {name}
        {detail && <span data-kito-row-sub="">{detail}</span>}
      </span>
      <ChevronRight aria-hidden="true" data-kito-row-chevron="" />
    </button>
  );
  const kitoFile = (node: FileNode, detail?: string) => {
    const checked = selected.has(node.id);
    return (
      <button key={node.id} type="button" role="checkbox" aria-checked={checked} data-kito-row="" data-kito-row-with-icon="" data-kito-fp-row="" onClick={() => toggle(node)}>
        <span data-kito-row-icon="" data-kito-fp-icon="" aria-hidden="true"><KitoPickerIcon node={node} client={client} /></span>
        <span data-kito-row-label="">
          {node.name}
          <span data-kito-row-sub="">{detail ? `${detail} · ` : ""}<bdi dir="ltr">{formatFileSize(node.size)}</bdi></span>
        </span>
        <span data-kito-fp-choice="" data-checked={checked ? "" : undefined} aria-hidden="true">{checked && <Check />}</span>
      </button>
    );
  };
  let body: ReactNode;
  if (failed) {
    body = (
      <div data-kito-fp-state="">
        <p>{tComposer("files_picker.load_failed")}</p>
        <Button variant="outline" size="sm" onClick={retry}>{t("retry")}</Button>
      </div>
    );
  } else if (!nodes) {
    body = <div data-kito-fp-state=""><Loader2 className="w-5 h-5 animate-spin" /></div>;
  } else if (entries.length === 0 && !shared) {
    body = (
      <div data-kito-fp-state="">
        {needle ? t("no_results") : atRoot ? t("empty_state_title") : tComposer("files_picker.empty_folder")}
      </div>
    );
  } else {
    body = (
      <div data-kito-card="">
        {shared && kitoFolder(
          shared, t("shared_with_me"), <Users />, () => openFolder(shared, t("shared_with_me")),
        )}
        {entries.map((node) =>
          isFolder(node)
            ? kitoFolder(node.id, node.name, <Folder />, () => openFolder(node.id, node.name), sharedBy(node))
            : kitoFile(node, needle ? folderPath(node) : sharedBy(node)),
        )}
      </div>
    );
  }
  return (
    <Dialog
      isOpen
      onClose={onClose}
      title={tComposer("attach_from_files")}
      sheetSave={{
        onSave: () => onPick([...selected.values()]),
        disabled: selected.size === 0,
        label: tComposer("files_picker.attach", { count: selected.size }),
      }}
      testId="file-picker-dialog"
    >
      <div data-kito-page="" data-kito-file-picker="">
        <label data-kito-fp-search="">
          <Search aria-hidden="true" />
          <input
            type="search"
            aria-label={t("search_placeholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search_placeholder")}
          />
        </label>
        {!needle && (
          <nav data-kito-fp-crumbs="" aria-label={t("path")}>
            <button type="button" onClick={() => setTrail([])} data-current={trail.length === 0 ? "" : undefined}>{t("my_files")}</button>
            {trail.map((crumb, i) => (
              <span key={crumb.id}>
                <ChevronRight aria-hidden="true" />
                <button type="button" onClick={() => setTrail(trail.slice(0, i + 1))} data-current={i === trail.length - 1 ? "" : undefined}>{crumb.name}</button>
              </span>
            ))}
          </nav>
        )}
        {body}
      </div>
    </Dialog>
  );
}

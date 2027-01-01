"use client";

import { useTranslations } from "next-intl";
import { Dialog } from "@/components/ui/dialog";
import { KitoCard } from "@/components/kitomail/kito-rows";
import type { FileResource } from "@/stores/file-store";
import {
  FileSize, ResourceIcon, Thumbnail, canShowThumbnail, formatFullDate, type IconOptions,
} from "@/components/files/file-item-parts";
import { kindOf } from "@/components/files/file-details-panel";

/**
 * kitomail (r5u, 17.12.2026): the phone's details of one ticked item, opened by ⓘ in the
 * selection bar - a sheet as the other Mizu sheets: the preview, name and kind, then a card with
 * Bulwark's rows (Type, Size, Modified, Sharing, Path). Bulwark's buttons (Preview, Download,
 * Share, Star) stay out: the bar has them, and a tap on the item opens it. Look: kitomail.css
 * ([data-kito-details-preview] …).
 */
export function KitoFileDetailsSheet({ resource, path, iconOptions, getImageUrl, onClose }: {
  resource: FileResource | null;
  path: string;
  iconOptions: IconOptions;
  getImageUrl: (name: string) => Promise<string>;
  onClose: () => void;
}) {
  const t = useTranslations("files");
  return (
    <Dialog isOpen={!!resource} onClose={onClose} title={t("details")} testId="kito-file-details">
      {resource && <Body resource={resource} path={path} iconOptions={iconOptions} getImageUrl={getImageUrl} />}
    </Dialog>
  );
}

function Body({ resource, path, iconOptions, getImageUrl }: {
  resource: FileResource;
  path: string;
  iconOptions: IconOptions;
  getImageUrl: (name: string) => Promise<string>;
}) {
  const t = useTranslations("files");
  const sharedWith = resource.shareWith ? Object.keys(resource.shareWith).length : 0;
  const sharing = resource.isShared
    ? (resource.ownerName ? t("shared_by", { name: resource.ownerName }) : t("shared_with_me"))
    : sharedWith > 0 ? t("shared_with_count", { count: sharedWith }) : t("only_you");
  const bigIcon = <ResourceIcon resource={resource} size="xl" options={{ showIcons: true, coloredIcons: false }} />;
  const type = resource.isDirectory || resource.isSymlink ? kindOf(resource, t) : (resource.contentType || kindOf(resource, t));
  const row = (label: string, value: React.ReactNode) => (
    <div data-kito-row="" data-kito-row-static="">
      <span data-kito-row-label="">{label}</span>
      <span data-kito-row-value="">{value}</span>
    </div>
  );
  return (
    <div data-kito-page="" data-testid="kito-file-details-page">
      <div data-kito-details-preview="">
        {canShowThumbnail(resource, iconOptions) ? (
          <Thumbnail resource={resource} getImageUrl={getImageUrl} wrapperClassName="w-full h-full" className="w-full h-full object-contain" fallback={bigIcon} />
        ) : bigIcon}
      </div>
      <div data-kito-details-head="">
        <p data-kito-details-name="" dir="auto">{resource.name}</p>
        <p data-kito-details-kind="">{kindOf(resource, t)}</p>
      </div>
      <KitoCard testId="kito-file-details-rows">
        {row(t("type"), type)}
        {!resource.isDirectory && !resource.isSymlink && row(t("size"), <FileSize bytes={resource.contentLength} />)}
        {resource.lastModified && row(t("modified"), formatFullDate(resource.lastModified))}
        {row(t("sharing"), sharing)}
        <div data-kito-row="" data-kito-row-static="" data-kito-row-two="">
          <span data-kito-row-label="">
            <span>{t("path")}</span>
            <span data-kito-row-sub="" dir="ltr">{path}</span>
          </span>
        </div>
      </KitoCard>
    </div>
  );
}

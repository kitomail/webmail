"use client";

import { useCallback, useMemo } from "react";
import { isImageFile, isPdfFile } from "@/components/files/file-icons";
import { useKitoFolderSteps } from "@/hooks/use-kito-folder-steps";
import { useKitoPhone } from "@/hooks/use-kito-phone";
import { kitoQuerSwipeNames, useKitoQuerMark, useKitoQuerScreen } from "@/hooks/use-kito-quer";
import { appPath } from "@/lib/deep-links";
import { isSharedLocation, useFileStore } from "@/stores/file-store";
import type { FilesShell } from "./use-files-shell";

/**
 * kitomail (r4m, 13.12.2026): on the phone the back swipe goes one folder up, as the arrow
 * does (hooks/use-kito-folder-steps). Shared drives, the Pro shell and embedded pages keep
 * Bulwark's way. True: Back opens the folder, nothing else to do.
 */
export function useKitoFilesStep({ currentPath, isEmbedded }: Pick<FilesShell, "currentPath" | "isEmbedded">, proInterfaceActive: boolean) {
  const phone = useKitoPhone();
  const folderStep = useKitoFolderSteps({
    enabled: phone && !isEmbedded && !proInterfaceActive,
    currentPath,
    openPath: (path) => { void useFileStore.getState().navigateByPath(path); },
    stillHere: () => window.location.pathname.startsWith(appPath("/files")),
  });
  return useCallback((path: string, resourceId?: string | null) => (
    resourceId !== "__account_root__" && !(resourceId && isSharedLocation(resourceId))
      && !isSharedLocation(useFileStore.getState().currentParentId) && folderStep(path)
  ), [folderStep]);
}

/**
 * kitomail: the phone's preview of a folder's files. Held on its side (r5x, 18.12.2026) it keeps
 * the phone's view (hooks/use-kito-quer.ts); ‹ › and a swipe then go only from photo to photo,
 * and every other file is shown alone. A PDF opens in the picture slides (r5n); turned wide it is
 * the file preview again.
 */
export function useKitoFilesPreview({ getFileContent, getImageUrl, infoFile, previewFile, previewImage, resources }: Pick<FilesShell, "getFileContent" | "getImageUrl" | "infoFile" | "previewFile" | "previewImage" | "resources">) {
  const phone = useKitoPhone();
  const shownName = previewFile ?? previewImage ?? infoFile;
  const querScreen = useKitoQuerScreen();
  const quer = querScreen && !!shownName;
  useKitoQuerMark(quer);
  const loadPdf = useCallback(async (name: string) => (await getFileContent(name)).blob, [getFileContent]);
  const getPdfBlob = phone ? loadPdf : undefined;
  const swipeNames = useCallback(
    (all: string[]) => (quer && shownName ? kitoQuerSwipeNames(all, shownName, isImageFile) : all),
    [quer, shownName],
  );
  // How a neighbour shows while it slides in on the phone (r5o).
  const peek = useMemo(() => ({
    imageUrl: getImageUrl,
    pdfBlob: getPdfBlob,
    size: (name: string) => resources.find((r) => r.name === name)?.contentLength,
  }), [getImageUrl, getPdfBlob, resources]);
  const slidesName = previewImage ?? (phone && previewFile && isPdfFile(previewFile) ? previewFile : null);
  return { quer, getPdfBlob, swipeNames, peek, slidesName };
}

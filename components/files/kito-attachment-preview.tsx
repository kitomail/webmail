"use client";

import { useCallback, type ComponentProps } from "react";
import { FilePreviewModal } from "@/components/files/file-preview-modal";
import { ImagePreviewModal } from "@/components/files/image-preview-modal";
import { isImageFile, isPdfFile } from "@/components/files/file-icons";
import { useKitoPhone } from "@/hooks/use-kito-phone";
import { KitoQuerContext, useKitoQuerMark, useKitoQuerScreen } from "@/hooks/use-kito-quer";
import { useDevicePolicy, useStrictestDevices } from "@/hooks/use-device-policy";

/**
 * kitomail (r5z, 18.12.2026, variant A): an attachment of a mail previewed like a file in
 * Files. Upright on the phone a PDF shows page by page (r5n); held on its side every attachment
 * keeps the phone's view (r5x) - a PDF fills the width and scrolls, a text runs across the width,
 * the bars come with a tap. An attachment opens alone, so there is no ‹ ›. Everywhere else it is
 * Bulwark's preview as before.
 *
 * r6c (18.12.2026): a picture opens on the phone - upright and on its side - in the same
 * picture view as a photo in Files (fitted between the bands, 1z-z118/1z-z119; Fit and Rotate in
 * the bar, no Print), not in Bulwark's preview.
 */
export function KitoAttachmentPreview(props: ComponentProps<typeof FilePreviewModal>) {
  const { name, onClose, onDownload, getFileContent, policyAccount } = props;
  const quer = useKitoQuerScreen();
  useKitoQuerMark(quer);
  const phone = useKitoPhone();
  // The same device policy as Bulwark's preview: the message's account, else the strictest.
  const ownDevices = useDevicePolicy(policyAccount ?? undefined);
  const strictestDevices = useStrictestDevices();
  const downloadsOff = (policyAccount === undefined ? strictestDevices : ownDevices).noDownloads;
  const getPdfBlob = useCallback(async () => (await getFileContent()).blob, [getFileContent]);
  const noPicture = useCallback(async (): Promise<string> => { throw new Error("not a picture"); }, []);
  // The picture view lets go of each URL it is given (image-preview-modal.tsx), so a fresh one.
  const pictureUrl = useCallback(async () => URL.createObjectURL((await getFileContent()).blob), [getFileContent]);
  const picture = (phone || quer) && isImageFile(name);

  return (
    <KitoQuerContext.Provider value={quer}>
      {picture ? (
        <ImagePreviewModal
          name={name}
          onClose={onClose}
          onDownload={downloadsOff ? undefined : async () => { await onDownload(); }}
          getImageUrl={pictureUrl}
        />
      ) : phone && !quer && isPdfFile(name) ? (
        <ImagePreviewModal
          name={name}
          onClose={onClose}
          onDownload={downloadsOff ? undefined : async () => { await onDownload(); }}
          getImageUrl={noPicture}
          getPdfBlob={getPdfBlob}
        />
      ) : (
        <FilePreviewModal {...props} />
      )}
    </KitoQuerContext.Provider>
  );
}

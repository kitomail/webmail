"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { MIZU_KLAR_WELCOME_EVENT } from "@/hooks/use-mizu-klar";

/**
 * kitomail (Mizu 2.0, 17.12.2026): the small window that greets the insider
 * extra when five taps on "Appearance" turn it on - the design chosen (variant B):
 * the large K like the app icon (#8467D6 → #534474) over water rings that keep
 * rippling, "Welcome to mizu2.0" (English for everyone), on glass as clear as
 * the Mizu 2.0 sheets. No ✕: a tap anywhere or Escape closes it; screen readers
 * get Bulwark's "Close". Look and motion: kitomail.css ([data-kito-mz2-welcome], 1z-z131).
 */
export function KitoMizu2Welcome() {
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId().replace(/:/g, "");

  useEffect(() => {
    const onWelcome = () => setOpen(true);
    window.addEventListener(MIZU_KLAR_WELCOME_EVENT, onWelcome);
    return () => window.removeEventListener(MIZU_KLAR_WELCOME_EVENT, onWelcome);
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open || dialog.open) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }, [open]);

  if (!open) return null;
  const close = () => { ref.current?.close?.(); setOpen(false); };
  return (
    <dialog
      ref={ref}
      data-kito-mz2-welcome=""
      aria-labelledby={`${id}-title`}
      onClick={close}
      onCancel={(e) => { e.preventDefault(); close(); }}
    >
      <button type="button" data-kito-mz2-close="" onClick={close}>{tCommon("close")}</button>
      <svg data-kito-mz2-art="" viewBox="0 0 360 192" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-iris`} gradientUnits="userSpaceOnUse" x1="30" y1="16" x2="190" y2="232">
            <stop stopColor="#8467D6" /><stop offset="1" stopColor="#534474" />
          </linearGradient>
          <linearGradient id={`${id}-rim`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="225">
            <stop stopColor="white" stopOpacity=".85" /><stop offset=".53" stopColor="white" stopOpacity="0" /><stop offset="1" stopColor="white" stopOpacity=".5" />
          </linearGradient>
          <linearGradient id={`${id}-reflect`}>
            <stop stopColor="#8467D6" /><stop offset=".52" stopColor="#E3DDF3" /><stop offset="1" stopColor="#8467D6" />
          </linearGradient>
          <radialGradient id={`${id}-light`}>
            <stop stopColor="#E3DDF3" stopOpacity=".78" /><stop offset=".28" stopColor="#8467D6" stopOpacity=".55" /><stop offset="1" stopColor="#8467D6" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="180" cy="155" rx="90" ry="25" fill={`url(#${id}-light)`} />
        <g data-kito-mz2-rings="" fill="none" stroke={`url(#${id}-reflect)`} strokeWidth=".75">
          <ellipse cx="180" cy="155" rx="40" ry="5" opacity=".8" />
          <ellipse cx="180" cy="155" rx="60" ry="8" opacity=".62" />
          <ellipse cx="180" cy="155" rx="83" ry="12" opacity=".45" />
        </g>
        <g transform="translate(126.47 35.5) scale(.415)">
          <g fill={`url(#${id}-iris)`}>
            <path d="M44 16C29 16 17 28 17 43V207C17 222 29 234 44 234S71 222 71 207V43C71 28 59 16 44 16Z" />
            <path d="M51 111L143 34C154 25 169 27 178 38C187 49 185 64 174 73L82 150Z" />
            <path d="M61 112C89 142 125 169 160 178C188 185 209 182 228 168C235 163 242 168 241 179C239 211 216 231 184 232C131 235 86 200 57 166Z" />
          </g>
          <path d="M17 120V43C17 28 29 16 44 16S71 28 71 43V90M143 34C154 25 169 27 178 38C187 49 185 64 174 73M160 178C188 185 209 182 228 168C235 163 242 168 241 179C239 211 216 231 184 232M71 207C71 222 59 234 44 234S17 222 17 207V120" fill="none" stroke={`url(#${id}-rim)`} strokeWidth="1.5" opacity=".7" />
        </g>
      </svg>
      <h2 id={`${id}-title`} data-kito-mz2-title="" lang="en">Welcome to <strong>mizu2.0</strong></h2>
    </dialog>
  );
}

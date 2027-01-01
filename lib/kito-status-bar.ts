// kitomail (r6b, 18.12.2026): iOS 26 lays a Home Screen web app under the status bar once the
// phone has been turned on its side and back, and paints the bar itself in the colour then at the
// top of the page - black when a preview was open, and it stays so after the preview is gone. A
// band at the top edge makes iOS take the colour again (tried on the iPhone: 30 px for 0.15 s does,
// 1 px does not). It has the colour of the status bar of our design (Mizu: --mz-statusleiste),
// else the page's, so it matches the top of the page and is not seen.

export const KITO_STATUS_NUDGE_PX = 30;
export const KITO_STATUS_NUDGE_MS = 150;

/** Lays the band at the top edge for a moment. */
export function kitoNudgeStatusBar(): void {
  if (typeof document === "undefined" || !document.body) return;
  const body = getComputedStyle(document.body);
  const colour = body.getPropertyValue("--mz-statusleiste").trim() || body.backgroundColor || "#FFFFFF";
  const band = document.createElement("div");
  band.setAttribute("data-kito-status-nudge", "");
  band.setAttribute("aria-hidden", "true");
  band.style.cssText = `position:fixed;top:0;left:0;right:0;height:${KITO_STATUS_NUDGE_PX}px;background:${colour};z-index:2147483647;pointer-events:none`;
  document.body.append(band);
  window.setTimeout(() => band.remove(), KITO_STATUS_NUDGE_MS);
}

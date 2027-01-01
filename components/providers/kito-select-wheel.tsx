"use client";

import { useEffect, useRef, useState } from "react";
import { KitoChoiceSheet, type KitoWheelItem } from "@/components/kitomail/kito-wheels";
import { useKitoWheels } from "@/hooks/use-kito-wheels";

/** Beyond this a wheel is no help: such a list stays the browser's. */
const MOST = 60;
/** Letters that fit on a line of the narrowest phone. */
const LINE = 30;

interface Asked { select: HTMLSelectElement; title: string; items: KitoWheelItem[]; values: string[]; index: number }

function nameOf(select: HTMLSelectElement): string {
  if (select.dataset.title) return select.dataset.title;
  const by = select.getAttribute("aria-labelledby")?.split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim()).filter(Boolean).join(" ");
  return by || select.getAttribute("aria-label") || select.labels?.[0]?.textContent?.trim() || "";
}

/** The choices of a select, or null when it keeps the browser's own menu. */
export function kitoSelectAsked(target: EventTarget | null): Asked | null {
  const select = target instanceof Element ? target.closest("select") : null;
  // A wheel's own list is for a screen reader and stays as it is.
  if (!select || select.disabled || select.multiple || select.size > 1 || select.closest("[data-kito-wheel]")) return null;
  const options = [...select.options].filter((o) => !o.disabled && !o.hidden);
  if (options.length === 0 || options.length > MOST) return null;
  return {
    select,
    title: nameOf(select),
    items: options.map((o) => o.dataset.short || o.label).map((text) => ({ text, long: text.length > LINE })),
    values: options.map((o) => o.value),
    index: Math.max(0, options.findIndex((o) => o.value === select.value)),
  };
}

/** Sets the value as a choice in the browser's menu does: React hears it as a change. */
export function kitoSelectTo(select: HTMLSelectElement, value: string) {
  if (!select.isConnected || select.value === value) return;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(select, value);
  select.dispatchEvent(new Event("input", { bubbles: true }));
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

/**
 * kitomail (r8x, 30.12.2026): on Android a select opens kitomail's wheel, as dates and times do
 * since r8o. The browser's own menu fills the screen there, dark or light as the phone is, and a
 * page cannot style it. Every select of the app at once, Bulwark's own too; nothing is changed
 * at the fields themselves. The iPhone and the desktop keep their menus.
 */
export function KitoSelectWheel() {
  const wheels = useKitoWheels();
  const [asked, setAsked] = useState<Asked | null>(null);
  const [open, setOpen] = useState(false);
  const last = useRef<Asked | null>(null);
  last.current = asked;

  useEffect(() => {
    if (!wheels) return;
    // The browser opens its menu on this event; held back, it stays shut.
    const onDown = (event: MouseEvent) => {
      if (event.button !== 0) return;
      const next = kitoSelectAsked(event.target);
      if (!next) return;
      event.preventDefault();
      // The focus comes back to where it was: here, not to the form's first field with its keyboard.
      next.select.focus({ preventScroll: true });
      setAsked(next);
      setOpen(true);
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }, [wheels]);

  if (!wheels || !asked) return null;
  return (
    <KitoChoiceSheet
      isOpen={open}
      title={asked.title}
      items={asked.items}
      index={asked.index}
      onClose={() => setOpen(false)}
      onPick={(index) => {
        setOpen(false);
        if (last.current) kitoSelectTo(last.current.select, last.current.values[index]);
      }}
    />
  );
}

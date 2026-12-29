"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "@/components/icons";

/**
 * kitomail (29.12.2026): an event's place as plain text with a copy button, shown while
 * third-party traffic is off - a tap would hand the address to a maps service.
 * The check mark stands for 2 s, as in the contact view.
 */
export function KitoEventPlace({ name, copyLabel }: { name: string; copyLabel: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  const copy = () => {
    void navigator.clipboard?.writeText(name).then(() => {
      setCopied(true);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    });
  };
  return (
    <>
      <span className="text-sm text-foreground min-w-0 break-words select-text" data-kito-ev-place="">{name}</span>
      <button type="button" onClick={copy} title={copyLabel} aria-label={copyLabel} data-kito-cv-copy="" data-kito-ev-place-copy="" className="ms-auto p-0.5 text-muted-foreground hover:text-foreground flex-shrink-0">
        {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" data-kito-copy-icon="" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" data-kito-copy-icon="" />}
      </button>
    </>
  );
}

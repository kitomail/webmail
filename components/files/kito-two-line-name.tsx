"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * kitomail (r5q, 17.12.2026): a file's name in the phone's grid on at most two lines, as in
 * Apple's Files - when it is longer, it is cut in the middle and its end (with the extension)
 * stays. The lines break at any character (kitomail.css), so a line is counted character by
 * character, as the browser fills it.
 */
export function twoLineName(name: string, width: number, measure: (text: string) => number): string {
  if (!(width > 0)) return name;
  const lines = (text: string) => {
    let n = 1;
    let line = 0;
    for (const ch of text) {
      const w = measure(ch);
      if (line + w > width) { n++; line = w; } else line += w;
    }
    return n;
  };
  if (lines(name) <= 2) return name;
  const dot = name.lastIndexOf(".");
  const tail = name.slice(dot > 0 ? Math.max(dot - 4, 0) : Math.max(name.length - 6, 0));
  let head = name.slice(0, name.length - tail.length);
  if (!head) return name;
  while (head.length && lines(`${head}…${tail}`) > 2) head = head.slice(0, -1);
  return `${head}…${tail}`;
}

let canvas: HTMLCanvasElement | null = null;

export function KitoTwoLineName({ name, className }: { name: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(name);
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const fit = () => {
      canvas ??= document.createElement("canvas");
      const ctx = canvas.getContext?.("2d");
      if (!ctx) { setShown(name); return; }
      const cs = getComputedStyle(el);
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      setShown(twoLineName(name, box.clientWidth, (t) => ctx.measureText(t).width));
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [name]);
  return (
    <span ref={ref} data-kito-two-line="" className={className} title={name} dir="auto">{shown}</span>
  );
}

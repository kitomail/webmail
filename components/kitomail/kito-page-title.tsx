'use client';

import { createContext, useContext } from 'react';

/**
 * kitomail (Style Guide, Einstellungen; decided 09.12.2026): on the top level of a
 * phone settings page, a group label that only repeats the page title is not shown.
 * Its space stays (kitomail.css, [data-kito-title-repeat]), so every page starts at
 * the same distance below its title. The settings sheet provides its title; every
 * dialog resets it, so a sub-page keeps its own labels.
 */
const KitoPageTitleContext = createContext<string | null>(null);

export const KitoPageTitleProvider = KitoPageTitleContext.Provider;

const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

export function isKitoTitleRepeat(pageTitle: string | null, text: unknown): boolean {
  if (!pageTitle || typeof text !== 'string' || !text.trim()) return false;
  return normalize(pageTitle) === normalize(text);
}

/** Whether `text` repeats the title of the settings page it sits on. */
export function useKitoTitleRepeat(text: unknown): boolean {
  return isKitoTitleRepeat(useContext(KitoPageTitleContext), text);
}

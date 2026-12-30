"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useKitoPhone } from "@/hooks/use-kito-phone";
import { useKitoStep } from "@/hooks/use-kito-step";
import type { FileResource } from "@/stores/file-store";
import type { KitoFilesSelection } from "./kito-files-head";
import { useKitoSelectMode } from "./kito-select-mode";

/** kitomail (r8i): on the phone Back from a folder opened from the results finds them again. */
export function useKitoFoundAgain(currentPath: string, searchQuery: string, setSearchQuery: (query: string) => void) {
  const phone = useKitoPhone();
  const last = useRef({ path: currentPath, query: "", kept: new Map<string, string>() });
  useEffect(() => {
    const found = last.current;
    if (found.path === currentPath) { found.query = searchQuery; return; }
    if (found.query) found.kept.set(found.path, found.query);
    found.path = currentPath;
    found.query = "";
    const again = phone ? found.kept.get(currentPath) : undefined;
    found.kept.delete(currentPath);
    if (again) setSearchQuery(again);
  }, [currentPath, searchQuery, phone, setSearchQuery]);
  return useCallback((query: string) => {
    if (!query) last.current.kept.clear();
    setSearchQuery(query);
  }, [setSearchQuery]);
}

const nothing = () => {};

interface Options extends Omit<KitoFilesSelection, "count" | "onClear" | "onSelectAll" | "trash" | "onDetails"> {
  currentPath: string;
  inTrash: boolean;
  /** Whether anything is listed to tick. */
  listed: boolean;
  list: FileResource[];
  allSelected: boolean;
  selectAll: () => void;
  clear: () => void;
}

/**
 * kitomail: ticking files on the phone (Style Guide, Dateien). The selection mode (r5r, variant A)
 * starts with "Select" in the ⋮ or a long press, shows a round box at every item and lasts until ✕
 * (r5s: or until nothing is ticked any more, kito-select-mode.ts); another folder ends it. ⓘ shows
 * the details of the one ticked item in a sheet (r5u). Ticked files are one step for Back (r8i).
 */
export function useKitoFilesSelection({ currentPath, inTrash, listed, list, allSelected, selectAll, clear, onRestore, onDelete, ...actions }: Options) {
  const phone = useKitoPhone();
  const [selectMode, setSelectMode] = useKitoSelectMode(list.length, currentPath);
  const [details, setDetails] = useState<FileResource | null>(null);
  useEffect(() => { setDetails(null); }, [currentPath]);
  const single = list.length === 1 ? list[0] : null;
  const end = () => { setSelectMode(false); clear(); };

  let selection: KitoFilesSelection | null = null;
  if (phone && list.length > 0 && inTrash) {
    selection = {
      count: list.length, fileCount: 0, canOpen: false, canRename: false, canShare: false, trash: true, onRestore,
      onOpen: nothing, onDownload: nothing, onShare: nothing, onRename: nothing, onCut: nothing, onCopy: nothing, onDelete, onClear: clear,
    };
  } else if (phone && list.length > 0) {
    selection = {
      ...actions, count: list.length, onDelete, onClear: end, onSelectAll: allSelected ? undefined : selectAll,
      onDetails: () => { if (single) setDetails(single); },
    };
  } else if (phone && selectMode && !inTrash) {
    // The selection mode with nothing ticked yet - the head shows "0 selected" and ✕, no bar.
    selection = {
      count: 0, fileCount: 0, canOpen: false, canRename: false, canShare: false,
      onOpen: nothing, onDownload: nothing, onShare: nothing, onRename: nothing, onCut: nothing, onCopy: nothing, onDelete: nothing,
      onClear: end, onSelectAll: listed ? selectAll : undefined,
    };
  }
  useKitoStep({ levels: selection ? 1 : 0, onBack: end });
  return {
    selection,
    selectMode: phone && selectMode,
    startSelecting: phone && !inTrash && listed ? () => setSelectMode(true) : undefined,
    details,
    setDetails,
  };
}

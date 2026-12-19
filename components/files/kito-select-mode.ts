"use client";

import { useEffect, useRef, useState } from "react";

// kitomail (r5r/r5s, 17.12.2026): the selection mode in Files on the phone. Ticking something
// starts it; another folder ends it. Once something was ticked, it also ends by itself when nothing
// is ticked any more (unticked by hand, "Deselect all", or after an action from the bar). Started
// with "Select" and nothing ticked yet, it stays until something is ticked or ✕.
export function useKitoSelectMode(selectedCount: number, currentPath: string) {
  const [mode, setMode] = useState(false);
  const hadSelection = useRef(false);
  useEffect(() => { setMode(false); }, [currentPath]);
  useEffect(() => {
    if (selectedCount > 0) { hadSelection.current = true; setMode(true); }
    else if (hadSelection.current) { hadSelection.current = false; setMode(false); }
  }, [selectedCount]);
  return [mode, setMode] as const;
}

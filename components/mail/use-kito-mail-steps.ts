"use client";

import { useEffect, useRef } from "react";
import { useKitoStep } from "@/hooks/use-kito-step";
import { kitoStepBack, kitoStepsSettled, takeKitoComposeBack } from "@/lib/kito-steps";
import type { Email } from "@/lib/jmap/types";

/**
 * kitomail (r8h/r8i): what Back takes one step at a time on the phone in Mail - the open
 * composer, the search from its page to its results, ticked messages.
 */
export function useKitoMailSteps({
  phoneSteps, showComposer, closeComposer, searchOn, searchPageOpen, setSearchPageOpen, clearSearch, selectedEmail, ticked, clearSelection,
}: {
  /** On the phone, and not inside a Pro pane. */
  phoneSteps: boolean;
  showComposer: boolean;
  closeComposer: () => void;
  /** A search or filter is on. */
  searchOn: boolean;
  searchPageOpen: boolean;
  setSearchPageOpen: (open: boolean) => void;
  clearSearch: () => unknown;
  selectedEmail: Email | null;
  /** Any message is ticked. */
  ticked: boolean;
  clearSelection: () => void;
}) {
  // The open composer is one step for Back, which closes it the way its X does:
  // the text is kept as a draft, with "Draft saved".
  useKitoStep({ levels: showComposer && phoneSteps ? 1 : 0, onBack: closeComposer });
  // r8i: a message written from a contact and closed unsent (Back, X) goes back to the contact.
  const composeBack = useRef(false);
  const composerWas = useRef(false);
  useEffect(() => {
    const was = composerWas.current;
    composerWas.current = showComposer;
    if (!phoneSteps || was === showComposer) return;
    if (showComposer) composeBack.current = takeKitoComposeBack();
    else if (composeBack.current) {
      composeBack.current = false;
      void kitoStepsSettled().then(kitoStepBack);
    }
  }, [showComposer, phoneSteps]);
  // r8i: so is the search, from its page to its results; opened again over the results,
  // its page is one more. It stays below a message from the results, and does not start under one
  // that is open already (back from another area). Ticked messages are a step as well.
  const searchOver = useRef(false);
  if (!searchPageOpen) searchOver.current = searchOn;
  const searchSteps = !phoneSteps ? 0 : searchPageOpen ? (searchOver.current ? 2 : 1) : searchOn ? 1 : 0;
  const searchHeld = useRef(false);
  searchHeld.current = searchSteps > 0 && (searchHeld.current || !selectedEmail);
  useKitoStep({
    levels: searchHeld.current ? searchSteps : 0,
    onBack: () => {
      const over = searchPageOpen && searchOver.current;
      setSearchPageOpen(false);
      if (!over) void clearSearch();
    },
    stays: true,
  });
  useKitoStep({ levels: phoneSteps && ticked ? 1 : 0, onBack: clearSelection });
  /** Sent: Mail stays, as "Undo" opens the message here again. */
  const composeSent = () => { composeBack.current = false; };
  return { composeSent };
}

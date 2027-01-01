"use client";

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";

/** How long typing must rest before the note is saved, besides on leaving the field (ms). */
export const KITO_NOTE_REST_MS = 1500;

export interface KitoContactNoteHandle {
  /** Saves what is not saved yet and resolves when that is through. */
  flush: () => Promise<void>;
}

/**
 * kitomail (r7s, 24.12.2026): a contact's note, written right in the contact view on the phone.
 * It saves by itself: when the field is left, after a short rest while typing (Android closes
 * the keyboard without leaving the field), when the app goes to the background and when the
 * contact is closed. If saving fails, the text stays in the field and goes out with the next try.
 *
 * r7t (24.12.2026): not a textarea but an editable text, as the composer's. So the keyboard host
 * treats it the same way (kito-keyboard-host.tsx): the keyboard opens on a tiny field at the top,
 * the text moves above it, and only then the caret goes in; the contact ends at the keyboard and
 * scrolls in what is left (kitomail.css, 1z-z205). With a textarea both phones pushed the page, on
 * Android again with every key, as the field was measured anew for each.
 *
 * Give it the contact's id as `key`: it writes to the contact it was opened with.
 */
export function KitoContactNote({ note, label, placeholder, onSave, ref }: {
  note: string;
  label: string;
  placeholder: string;
  /** Saves the text; false or a rejection means it was not saved. */
  onSave: (text: string) => Promise<boolean>;
  ref?: Ref<KitoContactNoteHandle>;
}) {
  const field = useRef<HTMLDivElement>(null);
  const draft = useRef(note);
  const saved = useRef(note.trim());
  const running = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const save = useRef(onSave);
  useEffect(() => { save.current = onSave; });

  const flush = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    // One at a time, so an older text never lands on a newer one.
    while (running.current) await running.current;
    const next = draft.current.trim();
    if (next === saved.current) return;
    const run = save.current(next).then((ok) => { if (ok) saved.current = next; }, () => {});
    running.current = run;
    await run;
    running.current = null;
  }, []);

  useImperativeHandle(ref, () => ({ flush }), [flush]);

  // Changed elsewhere (the form, another device): shown, unless there is something typed here.
  useEffect(() => {
    if (draft.current.trim() !== saved.current || note.trim() === saved.current) return;
    saved.current = note.trim();
    draft.current = note;
    if (field.current) field.current.textContent = note;
  }, [note]);

  // The text is the browser's from here on; React puts it in once.
  useLayoutEffect(() => { if (field.current) field.current.textContent = draft.current; }, []);

  useEffect(() => {
    const onHidden = () => { if (document.visibilityState === "hidden") void flush(); };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      void flush();
    };
  }, [flush]);

  return (
    <div
      ref={field}
      data-kito-cv-note-field=""
      contentEditable="plaintext-only"
      role="textbox"
      aria-multiline="true"
      aria-label={label}
      aria-placeholder={placeholder}
      data-placeholder={placeholder}
      dir="auto"
      onInput={(event) => {
        const el = event.currentTarget;
        draft.current = noteText(el);
        // Emptied, browsers leave a line break behind: without it the placeholder shows again.
        if (!draft.current.trim() && !draft.current.includes("\n\n") && el.childNodes.length > 0) el.textContent = "";
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => { void flush(); }, KITO_NOTE_REST_MS);
      }}
      onBlur={() => { void flush(); }}
    />
  );
}

/** The text as it stands there, with its line breaks (jsdom has no innerText). */
function noteText(el: HTMLElement): string {
  return typeof el.innerText === "string" ? el.innerText : el.textContent ?? "";
}

/**
 * Whether notes are written right in the contact view (kitomail.css sets `--kito-note-inline: 1`),
 * else a tap on the note opens the form at the notes. Read once per contact view.
 */
export function useKitoNoteInline(): boolean {
  const [inline, setInline] = useState(false);
  useLayoutEffect(() => {
    setInline(getComputedStyle(document.documentElement).getPropertyValue("--kito-note-inline").trim() === "1");
  }, []);
  return inline;
}

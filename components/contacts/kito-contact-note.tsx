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
  const [text, setText] = useState(note);
  const field = useRef<HTMLTextAreaElement>(null);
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
    setText(note);
  }, [note]);

  useEffect(() => {
    const onHidden = () => { if (document.visibilityState === "hidden") void flush(); };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      void flush();
    };
  }, [flush]);

  // As tall as its text; the page scrolls, not the field.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  return (
    <textarea
      ref={field}
      data-kito-cv-note-field=""
      rows={1}
      dir="auto"
      value={text}
      aria-label={label}
      placeholder={placeholder}
      onChange={(event) => {
        draft.current = event.target.value;
        setText(event.target.value);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => { void flush(); }, KITO_NOTE_REST_MS);
      }}
      onBlur={() => { void flush(); }}
    />
  );
}

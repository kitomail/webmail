"use client";

import { useLayoutEffect, useRef, useState } from "react";
import {
  closeKitoLayer, kitoLayersOpenAbove, kitoStepsBusy, kitoStepsSettled, kitoTopStep, onKitoSteps, openKitoLayer, sleepKitoLayer, type KitoLayer,
} from "@/lib/kito-steps";

interface UseKitoStepOptions {
  /** How many steps the layer is right now: 0 closed, 1 open, 2 with a page of its own on top. */
  levels: number;
  /** Back: close the layer, or go from its page back to it. */
  onBack: () => void;
  /** A sub-page: the sheet it came from closes, and opens again on Back. */
  sub?: boolean;
  /** The page hears of the Back as well. */
  loud?: boolean;
  /** Back stays on the layer (it asks first): its step is made again at once. */
  hold?: () => boolean;
  /** r8i: a search: its step stays below a message or page opened from the results. */
  stays?: boolean;
  /** r8i: its page opens it again by its address: the step is still there after a visit to another area. */
  keeps?: boolean;
}

export interface KitoStep {
  /** The layer stayed open after a Back: hold its step again. */
  rearm: () => void;
  armed: () => boolean;
}

/** How long a layer may take to close after Back before its step is made again. */
const STAYED_OPEN_MS = 500;

/**
 * kitomail (r8h, 27.12.2026, phone): an open layer is one step for Back; see lib/kito-steps.ts.
 * Pass `levels: 0` on the desktop.
 */
export function useKitoStep({ levels, onBack, sub = false, loud = false, hold, stays = false, keeps = false }: UseKitoStepOptions): KitoStep {
  const latest = useRef({ levels, onBack, sub, hold, keeps });
  latest.current = { levels, onBack, sub, hold, keeps };
  const [step] = useState(() => {
    const ids: string[] = [];
    let gone = false;
    let waiting = false;
    // The entry Back landed on: what opens above it was opened by this layer, to ask with.
    let floor: string | null = null;
    let watch: { timer: ReturnType<typeof setTimeout> | null; off: () => void } | null = null;
    const endWatch = () => {
      if (watch?.timer) clearTimeout(watch.timer);
      watch?.off();
      watch = null;
    };
    const wanted = () => (gone ? 0 : latest.current.levels);
    const close = () => {
      while (ids.length > wanted()) closeKitoLayer(ids.pop() as string);
    };
    const open = () => {
      if (ids.length >= wanted()) return;
      if (kitoStepsBusy()) {
        if (waiting) return;
        waiting = true;
        void kitoStepsSettled().then(() => { waiting = false; open(); });
        return;
      }
      while (ids.length < wanted()) ids.push(openKitoLayer(layer, latest.current.sub || ids.length > 0, latest.current.keeps));
    };
    // Still open a while after Back (it asks first, or is saving): it gets its step again,
    // once what it asked with is gone.
    const look = () => {
      if (watch?.timer) return;
      if (ids.length >= wanted()) { endWatch(); return; }
      if (kitoLayersOpenAbove(floor)) return;
      endWatch();
      open();
    };
    const startWatch = () => {
      endWatch();
      floor = kitoTopStep();
      const off = onKitoSteps(look);
      watch = { off, timer: setTimeout(() => { if (watch) watch.timer = null; look(); }, STAYED_OPEN_MS) };
    };
    const layer: KitoLayer = {
      loud,
      stays,
      onPop: (count) => {
        ids.splice(Math.max(0, ids.length - count), count);
        if (latest.current.hold?.()) open();
        else startWatch();
        latest.current.onBack();
      },
      onLost: () => { ids.length = 0; startWatch(); },
    };
    return {
      open, close,
      mount: () => { gone = false; },
      unmount: () => {
        gone = true;
        endWatch();
        if (latest.current.keeps) for (const id of ids.splice(0)) sleepKitoLayer(id);
        close();
      },
      api: { rearm: () => { endWatch(); open(); }, armed: () => ids.length > 0 } satisfies KitoStep,
    };
  });

  // Closed layers give their entry back before others in the same commit open.
  useLayoutEffect(() => {
    step.open();
    return () => step.close();
  }, [levels, step]);
  useLayoutEffect(() => {
    step.mount();
    step.open();
    return () => step.unmount();
  }, [step]);

  return step.api;
}

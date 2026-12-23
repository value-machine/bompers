import { useCallback, useEffect, useRef, useState } from "react";
import type { InputSource, MenuInput } from "@/shared/types/gameInput.types";
import { INPUT_DEVICES, inputSourceKey } from "@/shared/utils/gameInputMapping";

/** How long a player alone holds Start before the round begins (owner, options page 3A). */
export const START_HOLD_SECONDS = 1;
/** A frame counts for at most this much, so a stall never completes a hold by itself. */
const MAX_FRAME_SECONDS = 0.1;

export interface StartHold {
  /** 0–1 of the hold, for the button's fill. */
  progress: number;
  /** Starts a hold by a device's confirm button, or by the pointer on the button. */
  begin: (holder: InputSource | "pointer") => void;
  /** Once per animation frame: `allowed` false (someone joined, the cursor left) ends the hold. */
  step: (menus: readonly MenuInput[], allowed: boolean) => void;
}

const indexOfDevice = (device: InputSource): number =>
  INPUT_DEVICES.findIndex((one) => inputSourceKey(one) === inputSourceKey(device));

/** Counts a one-second hold on Start and calls `onHeld` when it is full. Letting go resets it. */
export function useStartHold(onHeld: () => void): StartHold {
  const [progress, setProgress] = useState(0);
  const hold = useRef<{ device: number | "pointer"; seconds: number; at: number } | null>(null);

  const cancel = useCallback((): void => {
    hold.current = null;
    setProgress(0);
  }, []);
  const begin = useCallback((holder: InputSource | "pointer"): void => {
    const device = holder === "pointer" ? holder : indexOfDevice(holder);
    hold.current = { device, seconds: 0, at: performance.now() };
  }, []);

  useEffect(() => {
    const release = (): void => {
      if (hold.current?.device === "pointer") cancel();
    };
    const events = ["pointerup", "pointercancel", "blur"] as const;
    events.forEach((name) => window.addEventListener(name, release));
    return () => events.forEach((name) => window.removeEventListener(name, release));
  }, [cancel]);

  const step = (menus: readonly MenuInput[], allowed: boolean): void => {
    const current = hold.current;
    if (!current) return;
    const held = current.device === "pointer" || menus[current.device]?.confirm === true;
    if (!allowed || !held) return cancel();
    const now = performance.now();
    current.seconds += Math.min(MAX_FRAME_SECONDS, (now - current.at) / 1000);
    current.at = now;
    if (current.seconds >= START_HOLD_SECONDS) {
      cancel();
      onHeld();
    } else {
      setProgress(current.seconds / START_HOLD_SECONDS);
    }
  };
  return { progress, begin, step };
}

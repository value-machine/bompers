import type { PlanetSteering } from "@/features/planet-steering/types/planetSteering.types";

export const PLANET_STEERING_STORAGE_KEY = "bompers.controls.planets";
export const DEFAULT_PLANET_STEERING: PlanetSteering = "stick";

/** The menu row's name and values, the same in the lobby and the pause menu. */
export const PLANET_STEERING_ROW = "Planet controls";
export const PLANET_STEERING_LABEL: Record<PlanetSteering, string> = {
  stick: "Where you push",
  ground: "Along the ground",
};

/** Shown next to the value: other levels have no use for it, and keyboards do not follow it yet. */
export const PLANET_STEERING_NOTE = "Only on round planets. Keyboards always go along the ground.";

/** The one setting everybody shares: in effect at once and kept across reloads. */
export interface SteeringSetting {
  current: () => PlanetSteering;
  /** The other of the two. */
  toggle: () => void;
  subscribe: (listener: () => void) => () => void;
}

function readStored(storage: () => Storage): PlanetSteering {
  try {
    // "screen", the choice this one took the place of, reads as the default too.
    return storage().getItem(PLANET_STEERING_STORAGE_KEY) === "ground"
      ? "ground"
      : DEFAULT_PLANET_STEERING;
  } catch {
    return DEFAULT_PLANET_STEERING;
  }
}

/** `storage` is asked on use: reading `window.localStorage` itself can throw when it is blocked. */
export function createSteeringSetting(storage: () => Storage): SteeringSetting {
  let steering = readStored(storage);
  const listeners = new Set<() => void>();
  return {
    current: () => steering,
    toggle: () => {
      steering = steering === "ground" ? "stick" : "ground";
      try {
        storage().setItem(PLANET_STEERING_STORAGE_KEY, steering);
      } catch {
        // Storage unavailable (private mode): the choice lasts for this page only.
      }
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

let shared: SteeringSetting | null = null;

/** The app's one instance, created on first use (lobby, pause menu and match share it). */
export function getSteeringSetting(): SteeringSetting {
  shared ??= createSteeringSetting(() => window.localStorage);
  return shared;
}

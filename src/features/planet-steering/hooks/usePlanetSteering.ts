import { useSyncExternalStore } from "react";
import { getSteeringSetting } from "@/features/planet-steering/services/steeringSetting";
import type { PlanetSteering } from "@/features/planet-steering/types/planetSteering.types";

/** The shared planet controls setting, for the menus that show it. */
export function usePlanetSteering(): PlanetSteering {
  const setting = getSteeringSetting();
  return useSyncExternalStore(setting.subscribe, setting.current);
}

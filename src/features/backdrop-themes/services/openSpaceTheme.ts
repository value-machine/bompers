import { GAME_PALETTE } from "@/shared/config/gamePalette";
import type { BackdropTheme } from "@/features/backdrop-themes/types/backdropTheme.types";

const SPACE = GAME_PALETTE.backdropThemes.openSpace;

/** Out in space (owner, planet-gravity D32): stars all round, a far planet with a ring, no ground. */
export const OPEN_SPACE_THEME: BackdropTheme = {
  id: "open-space",
  label: "Open space",
  description: "Deep violet space with stars all around, a far ringed planet and no ground.",
  sky: SPACE.sky,
  discs: [
    {
      kind: "ringed-planet",
      color: SPACE.planet,
      shadeColor: SPACE.planetShade,
      ringColor: SPACE.ring,
      at: { x: 0.83, y: 0.22 },
      radius: 64,
      parallax: 0.02,
    },
    {
      kind: "far-planet",
      color: SPACE.planet,
      shadeColor: SPACE.planetShade,
      at: { x: 0.1, y: 0.74 },
      radius: 26,
    },
  ],
  ceiling: null,
  far: null,
  near: null,
  clouds: null,
  ambient: { kind: "starfield", count: 90, colors: SPACE.stars },
  light: { tint: 0x8f86ff, strength: 0 },
};

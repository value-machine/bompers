import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { WeaponItemId } from "@/shared/types/weaponItems.types";
import { ALL_WEAPON_ITEM_IDS } from "@/shared/config/weaponItems";
import type { LevelSettings } from "@/features/level/api/levelApi";
import { applyLevelSettings } from "@/features/match/api/matchApi";
import type { ComputerSkill, MatchSettings, SkillView } from "@/features/lobby/types/lobby.types";

/** Match lengths players can pick, in seconds. Must contain the engine default (180). */
export const DURATION_OPTIONS: readonly number[] = [60, 90, 120, 180, 300];

/** Gravity multipliers players can pick, light to heavy. */
export const GRAVITY_OPTIONS: readonly number[] = [0.6, 0.8, 1, 1.25, 1.5];

/**
 * The computers' skills, weakest first: the name on the row and the number the brain plays by
 * (0–1, `bots`; lobby-computers D2, D8).
 */
const COMPUTER_SKILLS: readonly { id: ComputerSkill; label: string; skill: number }[] = [
  { id: "easy", label: "Easy", skill: 0.2 },
  { id: "normal", label: "Normal", skill: 0.5 },
  { id: "hard", label: "Hard", skill: 0.85 },
];

const skillIndex = (id: ComputerSkill): number =>
  COMPUTER_SKILLS.findIndex((option) => option.id === id);

/** The brain's skill number. */
export const skillNumber = (id: ComputerSkill): number =>
  COMPUTER_SKILLS[skillIndex(id)]?.skill ?? 0.5;

export const skillView = (id: ComputerSkill): SkillView => ({
  label: COMPUTER_SKILLS[skillIndex(id)]?.label ?? id,
  level: skillIndex(id) + 1,
  levels: COMPUTER_SKILLS.length,
});

/** Skills players can pick, weakest first. */
export const SKILL_OPTIONS: readonly ComputerSkill[] = COMPUTER_SKILLS.map(({ id }) => id);

/** The lobby's starting settings: the engine defaults. */
export const defaultMatchSettings = (tunables: GameTunables): MatchSettings => ({
  durationSeconds: tunables.match.durationSeconds,
  gravityScale: 1,
  weaponsOff: [],
});

/** The lobby's weapons: every weapon the game has, minus the ones switched off. */
export const lobbyWeaponIds = (settings: MatchSettings): WeaponItemId[] =>
  ALL_WEAPON_ITEM_IDS.filter((id) => !settings.weaponsOff.includes(id));

/** Switches one weapon on or off; any combination is allowed (all off = no weapons). */
export function toggleWeapon(settings: MatchSettings, weaponId: WeaponItemId): MatchSettings {
  const off = settings.weaponsOff.includes(weaponId)
    ? settings.weaponsOff.filter((id) => id !== weaponId)
    : [...settings.weaponsOff, weaponId];
  return { ...settings, weaponsOff: off };
}

/** The next option after `current` in `step` direction, wrapping; an unknown value starts over. */
export function cycleOption<T>(options: readonly T[], current: T, step: 1 | -1): T {
  const index = options.indexOf(current);
  if (index === -1) return options[0] ?? current;
  return options[(index + step + options.length) % options.length] ?? current;
}

/**
 * The lobby's settings on top of the engine tunables: what the match gets as `tunables`.
 * The level's own settings apply after this, inside `createGameState` (see `effectiveSettings`).
 */
export function applyMatchSettings(tunables: GameTunables, settings: MatchSettings): GameTunables {
  return {
    ...tunables,
    world: { ...tunables.world, gravity: tunables.world.gravity * settings.gravityScale },
    match: {
      ...tunables.match,
      durationSeconds: settings.durationSeconds,
      weaponIds: lobbyWeaponIds(settings),
    },
  };
}

export interface EffectiveSettings {
  durationSeconds: number;
  /** The level sets its own match length, so the lobby's choice does not apply. */
  durationSetByLevel: boolean;
  weaponIds: readonly WeaponItemId[];
  /** The level sets its own weapons, so the lobby's choice does not apply. */
  weaponsSetByLevel: boolean;
  /** Lobby gravity × the level's gravity multiplier. */
  gravityScale: number;
}

/**
 * What a round on a level with `levelSettings` will really use, computed through the same
 * `applyLevelSettings` the match calls. Precedence (lobby D2): gravity multiplies (engine ×
 * lobby × level, so a level built for low gravity stays relatively low); a level's
 * `matchDurationS` and `weaponIds` win over the lobby's (weapons-match-setting D1).
 */
export function effectiveSettings(
  tunables: GameTunables,
  settings: MatchSettings,
  levelSettings: LevelSettings
): EffectiveSettings {
  const final = applyLevelSettings(applyMatchSettings(tunables, settings), levelSettings);
  return {
    durationSeconds: final.match.durationSeconds,
    durationSetByLevel: levelSettings.matchDurationS !== undefined,
    weaponIds: final.match.weaponIds,
    weaponsSetByLevel: levelSettings.weaponIds !== undefined,
    gravityScale: final.world.gravity / tunables.world.gravity,
  };
}

/** `1.25×`-style label. */
export const formatGravity = (scale: number): string => `${Number(scale.toFixed(2))}×`;

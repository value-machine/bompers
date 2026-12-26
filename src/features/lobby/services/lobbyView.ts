import type { GameTunables } from "@/shared/types/gameTunables.types";
import { INPUT_DEVICES, inputSourceKey } from "@/shared/utils/gameInputMapping";
import { clockText } from "@/shared/utils/clockText";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import { VOLUME_STEPS, type SoundSettings } from "@/features/sound/api/soundApi";
import {
  PLANET_STEERING_LABEL,
  type PlanetSteering,
} from "@/features/planet-steering/api/planetSteeringApi";
import {
  blockedLevelIds,
  canStart,
  focusedRow,
  openWorlds,
  selectedWorld,
} from "@/features/lobby/services/lobbyMenu";
import {
  computerSlots,
  deviceIn,
  deviceKeys,
  deviceLabel,
  joinedCount,
  peopleCount,
  slotOfDevice,
} from "@/features/lobby/services/lobbySlots";
import {
  effectiveSettings,
  formatGravity,
  lobbyWeaponIds,
  skillView,
  type EffectiveSettings,
} from "@/features/lobby/services/matchSettings";
import type {
  LobbyContext,
  LobbyState,
  LobbyView,
  SlotView,
} from "@/features/lobby/types/lobby.types";
import type { WeaponItemId } from "@/shared/types/weaponItems.types";
import { ALL_WEAPON_ITEM_IDS } from "@/shared/config/weaponItems";
import { resolveCatalogEntry } from "@/features/content-catalog/api/contentCatalogApi";

const deviceIndexOf = (key: string): number =>
  INPUT_DEVICES.findIndex((device) => inputSourceKey(device) === key);

export interface LobbyViewArgs {
  tunables: GameTunables;
  context: LobbyContext;
  /** The level a round would play now, or null while none is playable. */
  level: LevelDefinition | null;
  /** The player's sound settings (volumes shown on the volume rows). */
  sound: SoundSettings;
  planetSteering: PlanetSteering;
}

type WeaponsView = Pick<LobbyView, "weapons" | "weaponsNote" | "weaponsLocked">;

/**
 * The crate toggles show what the round will really use: the lobby's choice, or the level's when
 * it sets its own (then locked, with a note). All on reads "All weapons" (auto), all off "No
 * weapons" (weapons-match-setting D6).
 */
function weaponsView(state: LobbyState, effective: EffectiveSettings | null): WeaponsView {
  const locked = effective?.weaponsSetByLevel ?? false;
  const on: readonly WeaponItemId[] = effective?.weaponIds ?? lobbyWeaponIds(state.settings);
  const onRow = focusedRow(state) === "weapons";
  const weapons = ALL_WEAPON_ITEM_IDS.map((weaponId, index) => ({
    weaponId,
    label: resolveCatalogEntry("item", weaponId).entry?.label ?? weaponId,
    on: on.includes(weaponId),
    focused: onRow && index === state.weaponCursor,
  }));
  let weaponsNote: string | null = null;
  if (locked) weaponsNote = "Set by the level";
  else if (on.length === ALL_WEAPON_ITEM_IDS.length) weaponsNote = "All weapons";
  else if (on.length === 0) weaponsNote = "No weapons";
  return { weapons, weaponsNote, weaponsLocked: locked };
}

function slotView(state: LobbyState, slot: number): SlotView {
  const holder = state.slots[slot];
  const device = deviceIn(holder);
  return {
    slot,
    deviceIndex: device ? deviceIndexOf(inputSourceKey(device)) : -1,
    deviceLabel: device ? deviceLabel(device) : null,
    leaveKey: device ? deviceKeys(device).leave : null,
    computer: holder?.kind === "computer" ? skillView(state.computerSkill) : null,
  };
}

const formatVolume = (volume: number): string => String(Math.round(volume * VOLUME_STEPS));

export function lobbyView(
  state: LobbyState,
  { tunables, context, level, sound, planetSteering }: LobbyViewArgs
): LobbyView {
  const effective = level ? effectiveSettings(tunables, state.settings, level.settings) : null;
  const levelGravity = level?.settings.gravity ?? 1;
  const worldId = selectedWorld(state, context)?.id;
  const open = openWorlds(state, context);
  return {
    players: joinedCount(state.slots),
    people: peopleCount(state.slots),
    computers: computerSlots(state.slots).length,
    computerSkill: skillView(state.computerSkill),
    blockedLevelIds: blockedLevelIds(state, context),
    worlds: context.worlds.map((world) => ({
      id: world.id,
      label: world.label,
      color: world.color,
      picked: world.id === worldId,
      peopleOnly: !open.includes(world),
    })),
    startable: canStart(state, context),
    focusedRow: focusedRow(state),
    slots: state.slots.map((_, slot) => slotView(state, slot)),
    devices: INPUT_DEVICES.map((device) => ({
      key: inputSourceKey(device),
      label: deviceLabel(device),
      slot: slotOfDevice(state.slots, device),
    })),
    duration: clockText(Math.round(state.settings.durationSeconds)),
    gravity: formatGravity(state.settings.gravityScale),
    levelDuration: effective?.durationSetByLevel
      ? clockText(Math.round(effective.durationSeconds))
      : null,
    ...weaponsView(state, effective),
    levelGravity:
      effective && levelGravity !== 1
        ? `${formatGravity(levelGravity)} = ${formatGravity(effective.gravityScale)}`
        : null,
    musicVolume: formatVolume(sound.musicVolume),
    sfxVolume: formatVolume(sound.sfxVolume),
    planetControls: PLANET_STEERING_LABEL[planetSteering],
  };
}

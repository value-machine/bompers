import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { SoundChannel } from "@/features/sound/api/soundApi";
import type {
  LobbyAction,
  LobbyButton,
  LobbyContext,
  LobbyEffect,
  LobbyRow,
  LobbyState,
  LobbyWorld,
  VolumeRow,
} from "@/features/lobby/types/lobby.types";
import type { InputSource } from "@/shared/types/gameInput.types";
import {
  claimSlot,
  createLobbySlots,
  joinedCount,
  leaveSlot,
  slotOfDevice,
} from "@/features/lobby/services/lobbySlots";
import {
  cycleOption,
  defaultMatchSettings,
  DURATION_OPTIONS,
  GRAVITY_OPTIONS,
  toggleWeapon,
} from "@/features/lobby/services/matchSettings";
import { ALL_WEAPON_ITEM_IDS } from "@/shared/config/weaponItems";

/**
 * Menu rows top to bottom; the cursor starts on Start so joined players can go at once. The
 * volume rows sit below Start: they are player preferences, not match settings.
 */
export const LOBBY_ROWS: readonly LobbyRow[] = [
  "world",
  "level",
  "loadFile",
  "duration",
  "weapons",
  "gravity",
  "start",
  "musicVolume",
  "sfxVolume",
];

/** The sound channel each volume row steps. */
const CHANNEL_OF_VOLUME_ROW: Record<VolumeRow, SoundChannel> = {
  musicVolume: "music",
  sfxVolume: "sfx",
};

export const channelOfVolumeRow = (row: VolumeRow): SoundChannel => CHANNEL_OF_VOLUME_ROW[row];

const isVolumeRow = (row: LobbyRow): row is VolumeRow => row in CHANNEL_OF_VOLUME_ROW;

/** A volume row's effect, or null for any other row. */
function volumeEffect(row: LobbyRow, step: 1 | -1, wrap: boolean): LobbyEffect {
  return isVolumeRow(row) ? { type: "volume", row, step, wrap } : null;
}

const START_ROW = LOBBY_ROWS.indexOf("start");

export const createLobbyState = (tunables: GameTunables): LobbyState => ({
  slots: createLobbySlots(tunables.match.maxPlayers),
  cursor: START_ROW,
  worldId: null,
  levelId: null,
  settings: defaultMatchSettings(tunables),
  weaponCursor: 0,
});

const WEAPON_COUNT = ALL_WEAPON_ITEM_IDS.length;

/**
 * Weapons row: the crates are toggles with their own in-row cursor (owner, weapons-match-setting
 * D5). Left / right move it (wrapping); confirm switches that crate. Nothing changes while the
 * level sets its own weapons.
 */
function moveWeaponCursor(state: LobbyState, step: 1 | -1): LobbyState {
  return { ...state, weaponCursor: (state.weaponCursor + step + WEAPON_COUNT) % WEAPON_COUNT };
}

function toggleWeaponAt(state: LobbyState, index: number, context: LobbyContext): LobbyState {
  const weaponId = ALL_WEAPON_ITEM_IDS[index];
  if (!weaponId) return state;
  const moved = { ...state, weaponCursor: index };
  if (context.weaponsSetByLevel) return moved;
  return { ...moved, settings: toggleWeapon(state.settings, weaponId) };
}

export interface LobbyResult {
  state: LobbyState;
  effect: LobbyEffect;
}

const worldOfLevel = (context: LobbyContext, levelId: string | null): LobbyWorld | undefined =>
  levelId === null ? undefined : context.worlds.find((world) => world.levelIds.includes(levelId));

/**
 * The world the strip shows: the chosen one while it has levels, else the chosen level's world,
 * else the first playable level's world (world-switcher D4).
 */
export function selectedWorld(state: LobbyState, context: LobbyContext): LobbyWorld | null {
  return (
    context.worlds.find((world) => world.id === state.worldId) ??
    worldOfLevel(context, state.levelId) ??
    worldOfLevel(context, context.playableLevelIds[0] ?? null) ??
    null
  );
}

/** The level ids the Level row cycles through: the selected world's levels. */
const levelIdsInView = (state: LobbyState, context: LobbyContext): readonly string[] =>
  selectedWorld(state, context)?.levelIds ?? context.playableLevelIds;

/** The level a round would play: the chosen one while it is in the shown world, else the world's first. */
export function selectedLevelId(state: LobbyState, context: LobbyContext): string | null {
  const ids = levelIdsInView(state, context);
  if (state.levelId !== null && ids.includes(state.levelId)) return state.levelId;
  return ids[0] ?? null;
}

/** Steps through a list by id, wrapping; the current id missing counts as before the first. */
function stepId(ids: readonly string[], current: string | null, step: 1 | -1): string | null {
  if (ids.length === 0) return null;
  const index = ids.indexOf(current ?? "");
  return ids[(index + step + ids.length) % ids.length] ?? null;
}

/** At least one player (1 = playing alone, GDD § 1) and a playable level. */
export const canStart = (state: LobbyState, context: LobbyContext): boolean =>
  joinedCount(state.slots) > 0 && selectedLevelId(state, context) !== null;

const none = (state: LobbyState): LobbyResult => ({ state, effect: null });

interface CycleArgs {
  row: LobbyRow | undefined;
  step: 1 | -1;
  context: LobbyContext;
}

function cycleRow(state: LobbyState, { row, step, context }: CycleArgs): LobbyState {
  const { settings } = state;
  switch (row) {
    case "duration":
      return {
        ...state,
        settings: {
          ...settings,
          durationSeconds: cycleOption(DURATION_OPTIONS, settings.durationSeconds, step),
        },
      };
    case "gravity":
      return {
        ...state,
        settings: {
          ...settings,
          gravityScale: cycleOption(GRAVITY_OPTIONS, settings.gravityScale, step),
        },
      };
    case "world": {
      const ids = context.worlds.map((world) => world.id);
      const next = stepId(ids, selectedWorld(state, context)?.id ?? null, step);
      return next === null ? state : { ...state, worldId: next };
    }
    case "level": {
      const next = stepId(levelIdsInView(state, context), selectedLevelId(state, context), step);
      return next === null ? state : { ...state, levelId: next };
    }
    default:
      return state;
  }
}

/** Start: one press with two or more players, a hold for a player alone. */
function startEffect(state: LobbyState, context: LobbyContext): LobbyEffect {
  if (!canStart(state, context)) return null;
  return joinedCount(state.slots) === 1 ? "holdToStart" : "start";
}

function activateRow(state: LobbyState, row: LobbyRow, context: LobbyContext): LobbyResult {
  if (row === "start") return { state, effect: startEffect(state, context) };
  if (row === "loadFile") return { state, effect: "pickFile" };
  if (row === "weapons") return none(toggleWeaponAt(state, state.weaponCursor, context));
  const volume = volumeEffect(row, 1, true);
  if (volume) return { state, effect: volume };
  return none(cycleRow(state, { row, step: 1, context }));
}

/** Left / right (keys, pads or the pointer's steppers) on a row. */
function stepRow(state: LobbyState, args: CycleArgs): LobbyResult {
  if (args.row === "weapons") return none(moveWeaponCursor(state, args.step));
  const volume = args.row ? volumeEffect(args.row, args.step, false) : null;
  return volume ? { state, effect: volume } : none(cycleRow(state, args));
}

const moveCursor = (state: LobbyState, step: 1 | -1): LobbyState => ({
  ...state,
  cursor: (state.cursor + step + LOBBY_ROWS.length) % LOBBY_ROWS.length,
});

const STEP_OF: Partial<Record<LobbyButton, 1 | -1>> = { up: -1, down: 1, left: -1, right: 1 };

/**
 * A device's button press. A device without a slot joins with confirm (and does nothing
 * else); a joined device drives the shared menu: up / down move the cursor, left / right
 * change the row's value, confirm activates the row, back leaves the slot.
 */
function press(
  state: LobbyState,
  { device, button }: { device: InputSource; button: LobbyButton },
  context: LobbyContext
): LobbyResult {
  const slot = slotOfDevice(state.slots, device);
  if (slot === -1) {
    return button === "confirm"
      ? none({ ...state, slots: claimSlot(state.slots, device) })
      : none(state);
  }
  const row = LOBBY_ROWS[state.cursor] ?? "start";
  const step = STEP_OF[button];
  if (button === "back") return none({ ...state, slots: leaveSlot(state.slots, slot) });
  if (button === "confirm") return activateRow(state, row, context);
  if (step === undefined) return none(state);
  if (button === "up" || button === "down") return none(moveCursor(state, step));
  return stepRow(state, { row, step, context });
}

/** The lobby's state machine: pure, so every input path (keys, pads, pointer) shares it. */
export function reduceLobby(
  state: LobbyState,
  action: LobbyAction,
  context: LobbyContext
): LobbyResult {
  switch (action.type) {
    case "press":
      return press(state, action, context);
    case "activate":
      return activateRow(
        { ...state, cursor: Math.max(0, LOBBY_ROWS.indexOf(action.row)) },
        action.row,
        context
      );
    case "cycle":
      return stepRow(state, { row: action.row, step: action.step, context });
    case "selectLevel":
      // A level the context does not know yet (a fresh import before the library re-renders):
      // null lets the world follow the level once it shows up.
      return none({
        ...state,
        levelId: action.levelId,
        worldId: worldOfLevel(context, action.levelId)?.id ?? null,
      });
    case "selectWorld":
      return none({ ...state, worldId: action.worldId });
    case "toggleWeapon": {
      const onRow = { ...state, cursor: LOBBY_ROWS.indexOf("weapons") };
      return none(toggleWeaponAt(onRow, ALL_WEAPON_ITEM_IDS.indexOf(action.weaponId), context));
    }
    case "leave":
      return none({ ...state, slots: leaveSlot(state.slots, action.slot) });
  }
}

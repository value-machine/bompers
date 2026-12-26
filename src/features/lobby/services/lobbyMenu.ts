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
  computerSlots,
  createLobbySlots,
  joinedCount,
  leaveSlot,
  maxComputers,
  peopleCount,
  removeComputers,
  slotOfDevice,
  stepComputers,
} from "@/features/lobby/services/lobbySlots";
import {
  cycleOption,
  SKILL_OPTIONS,
  defaultMatchSettings,
  DURATION_OPTIONS,
  GRAVITY_OPTIONS,
  toggleWeapon,
} from "@/features/lobby/services/matchSettings";
import { ALL_WEAPON_ITEM_IDS } from "@/shared/config/weaponItems";

/**
 * Menu rows top to bottom; the cursor starts on Start so joined players can go at once. The
 * volume and planet controls rows sit below Start: they are player preferences, not match settings.
 */
export const LOBBY_ROWS: readonly LobbyRow[] = [
  "computers",
  "computerSkill",
  "world",
  "level",
  "loadFile",
  "duration",
  "weapons",
  "gravity",
  "start",
  "musicVolume",
  "sfxVolume",
  "planetControls",
];

/** The sound channel each volume row steps. */
const CHANNEL_OF_VOLUME_ROW: Record<VolumeRow, SoundChannel> = {
  musicVolume: "music",
  sfxVolume: "sfx",
};

export const channelOfVolumeRow = (row: VolumeRow): SoundChannel => CHANNEL_OF_VOLUME_ROW[row];

const isVolumeRow = (row: LobbyRow): row is VolumeRow => row in CHANNEL_OF_VOLUME_ROW;

/** A preference row's effect (the settings live in their own features), or null for any other row. */
function preferenceEffect(row: LobbyRow, step: 1 | -1, wrap: boolean): LobbyEffect {
  if (row === "planetControls") return "togglePlanetControls";
  return isVolumeRow(row) ? { type: "volume", row, step, wrap } : null;
}

const hasComputers = (state: LobbyState): boolean => computerSlots(state.slots).length > 0;

/** The skill row is only there while a computer has joined. */
const isShown = (state: LobbyState, row: LobbyRow | undefined): boolean =>
  row !== "computerSkill" || hasComputers(state);

/** The row the cursor is on; the computers row once the skill row went away under it. */
export function focusedRow(state: LobbyState): LobbyRow {
  const row = LOBBY_ROWS[state.cursor] ?? "start";
  return isShown(state, row) ? row : "computers";
}

const START_ROW = LOBBY_ROWS.indexOf("start");

export const createLobbyState = (tunables: GameTunables): LobbyState => ({
  slots: createLobbySlots(tunables.match.maxPlayers),
  cursor: START_ROW,
  worldId: null,
  levelId: null,
  settings: defaultMatchSettings(tunables),
  computerSkill: "normal",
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

const worldOfLevel = (
  worlds: readonly LobbyWorld[],
  levelId: string | null
): LobbyWorld | undefined =>
  levelId === null ? undefined : worlds.find((world) => world.levelIds.includes(levelId));

/** Levels nobody can pick now: the people-only ones, while a computer has joined. */
export const blockedLevelIds = (state: LobbyState, context: LobbyContext): ReadonlySet<string> =>
  (hasComputers(state) && context.peopleOnlyLevelIds) || new Set();

/** Those of `ids` a round could play now. */
const openIds = (
  ids: readonly string[],
  state: LobbyState,
  context: LobbyContext
): readonly string[] => {
  const blocked = blockedLevelIds(state, context);
  return ids.filter((id) => !blocked.has(id));
};

/** The worlds with a level that can be picked now, in tab order. */
export const openWorlds = (state: LobbyState, context: LobbyContext): readonly LobbyWorld[] =>
  context.worlds.filter((world) => openIds(world.levelIds, state, context).length > 0);

/**
 * The world the strip shows: the chosen one while it has levels, else the chosen level's world,
 * else the first playable level's world (world-switcher D4). A world with only people-only levels
 * counts as having none while a computer has joined; the choice itself is kept, so it is back once
 * the computers are gone (lobby-computers D6, D7).
 */
export function selectedWorld(state: LobbyState, context: LobbyContext): LobbyWorld | null {
  const worlds = openWorlds(state, context);
  const playable = openIds(context.playableLevelIds, state, context);
  return (
    worlds.find((world) => world.id === state.worldId) ??
    worldOfLevel(worlds, state.levelId) ??
    worldOfLevel(worlds, playable[0] ?? null) ??
    null
  );
}

/** The level ids the Level row cycles through: the selected world's levels that can be picked. */
const levelIdsInView = (state: LobbyState, context: LobbyContext): readonly string[] =>
  openIds(selectedWorld(state, context)?.levelIds ?? context.playableLevelIds, state, context);

/** The level a round would play: the chosen one while it can be picked in the shown world, else the world's first. */
export function selectedLevelId(state: LobbyState, context: LobbyContext): string | null {
  const ids = levelIdsInView(state, context);
  if (state.levelId !== null && ids.includes(state.levelId)) return state.levelId;
  return ids[0] ?? null;
}

/** At least one person (1 = playing alone, GDD § 1) and a playable level. */
export const canStart = (state: LobbyState, context: LobbyContext): boolean =>
  peopleCount(state.slots) > 0 && selectedLevelId(state, context) !== null;

const none = (state: LobbyState): LobbyResult => ({ state, effect: null });

interface CycleArgs {
  row: LobbyRow | undefined;
  step: 1 | -1;
  context: LobbyContext;
}

/** The two rows about computers: how many, and how good. */
function cycleComputerRow(state: LobbyState, row: LobbyRow | undefined, step: 1 | -1): LobbyState {
  if (row === "computers") return { ...state, slots: stepComputers(state.slots, step) };
  if (row !== "computerSkill") return state;
  return { ...state, computerSkill: cycleOption(SKILL_OPTIONS, state.computerSkill, step) };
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
      const ids = openWorlds(state, context).map((world) => world.id);
      const next = cycleOption(ids, selectedWorld(state, context)?.id ?? null, step);
      return next === null ? state : { ...state, worldId: next };
    }
    case "level": {
      const next = cycleOption(
        levelIdsInView(state, context),
        selectedLevelId(state, context),
        step
      );
      return next === null ? state : { ...state, levelId: next };
    }
    default:
      return cycleComputerRow(state, row, step);
  }
}

/** Start: one press with two or more players (computers count), a hold for a player alone. */
function startEffect(state: LobbyState, context: LobbyContext): LobbyEffect {
  if (!canStart(state, context)) return null;
  return joinedCount(state.slots) === 1 ? "holdToStart" : "start";
}

/** Confirm on the computers row: one more, and from full back to none. */
function wrapComputers(state: LobbyState): LobbyState {
  const { slots } = state;
  const full = computerSlots(slots).length >= maxComputers(slots);
  return { ...state, slots: full ? removeComputers(slots) : stepComputers(slots, 1) };
}

function activateRow(state: LobbyState, row: LobbyRow, context: LobbyContext): LobbyResult {
  if (row === "start") return { state, effect: startEffect(state, context) };
  if (row === "computers") return none(wrapComputers(state));
  if (row === "loadFile") return { state, effect: "pickFile" };
  if (row === "weapons") return none(toggleWeaponAt(state, state.weaponCursor, context));
  const preference = preferenceEffect(row, 1, true);
  if (preference) return { state, effect: preference };
  return none(cycleRow(state, { row, step: 1, context }));
}

/** Left / right (keys, pads or the pointer's steppers) on a row. */
function stepRow(state: LobbyState, args: CycleArgs): LobbyResult {
  if (args.row === "weapons") return none(moveWeaponCursor(state, args.step));
  const preference = args.row ? preferenceEffect(args.row, args.step, false) : null;
  return preference ? { state, effect: preference } : none(cycleRow(state, args));
}

/** The next row that is there, wrapping. */
function moveCursor(state: LobbyState, step: 1 | -1): LobbyState {
  const count = LOBBY_ROWS.length;
  let cursor = LOBBY_ROWS.indexOf(focusedRow(state));
  do cursor = (cursor + step + count) % count;
  while (!isShown(state, LOBBY_ROWS[cursor]));
  return { ...state, cursor };
}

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
  const row = focusedRow(state);
  const step = STEP_OF[button];
  if (button === "back") return none({ ...state, slots: leaveSlot(state.slots, slot) });
  if (button === "confirm") return activateRow(state, row, context);
  if (step === undefined) return none(state);
  if (button === "up" || button === "down") return none(moveCursor(state, step));
  return stepRow(state, { row, step, context });
}

/** Picks a level (the world follows it), unless it is people-only now. */
function selectLevel(state: LobbyState, levelId: string, context: LobbyContext): LobbyState {
  if (blockedLevelIds(state, context).has(levelId)) return state;
  // A level the context does not know yet (a fresh import before the library re-renders):
  // null lets the world follow the level once it shows up.
  return { ...state, levelId, worldId: worldOfLevel(context.worlds, levelId)?.id ?? null };
}

/** Picks a world tab, unless nothing in it can be played now. */
function selectWorld(state: LobbyState, worldId: string, context: LobbyContext): LobbyState {
  const isOpen = openWorlds(state, context).some((world) => world.id === worldId);
  return isOpen ? { ...state, worldId } : state;
}

/** A cursor whose row went away moves for good, so it does not jump back when the row returns. */
const settleCursor = (state: LobbyState): LobbyState =>
  isShown(state, LOBBY_ROWS[state.cursor])
    ? state
    : { ...state, cursor: LOBBY_ROWS.indexOf(focusedRow(state)) };

/** The lobby's state machine: pure, so every input path (keys, pads, pointer) shares it. */
export function reduceLobby(
  state: LobbyState,
  action: LobbyAction,
  context: LobbyContext
): LobbyResult {
  const { state: next, effect } = applyAction(state, action, context);
  return { state: settleCursor(next), effect };
}

function applyAction(state: LobbyState, action: LobbyAction, context: LobbyContext): LobbyResult {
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
      return none(selectLevel(state, action.levelId, context));
    case "selectWorld":
      return none(selectWorld(state, action.worldId, context));
    case "toggleWeapon": {
      const onRow = { ...state, cursor: LOBBY_ROWS.indexOf("weapons") };
      return none(toggleWeaponAt(onRow, ALL_WEAPON_ITEM_IDS.indexOf(action.weaponId), context));
    }
    case "leave":
      return none({ ...state, slots: leaveSlot(state.slots, action.slot) });
  }
}

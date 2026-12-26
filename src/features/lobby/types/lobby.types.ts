import type { InputSource } from "@/shared/types/gameInput.types";
import type { WeaponItemId } from "@/shared/types/weaponItems.types";

/** Match settings the players choose (GDD § 7). Gravity is a multiplier of the engine default. */
export interface MatchSettings {
  durationSeconds: number;
  gravityScale: number;
  /**
   * Weapons switched off. Stored as the off set, so "all on" is auto: a weapon added to the game
   * later is on without touching the setting (level-direction D6).
   */
  weaponsOff: readonly WeaponItemId[];
}

/** How good every computer plays (owner, lobby-computers D2). */
export type ComputerSkill = "easy" | "normal" | "hard";

/** A slot a computer plays. */
export interface ComputerPlayer {
  kind: "computer";
}

/** Player slots 0–3: the device that claimed each slot, a computer, or null when free. */
export type LobbySlots = readonly (InputSource | ComputerPlayer | null)[];

/** The lobby menu, top to bottom. */
export type LobbyRow =
  | "computers"
  /** Only there while a computer has joined. */
  | "computerSkill"
  | "world"
  | "level"
  | "loadFile"
  | "duration"
  | "weapons"
  | "gravity"
  | "start"
  | VolumeRow
  | "planetControls";

export interface LobbyState {
  slots: LobbySlots;
  /** Index into `LOBBY_ROWS` of the row the shared menu cursor is on. */
  cursor: number;
  /** Chosen world id; null (or a world without levels) = the world of the chosen level. */
  worldId: string | null;
  /** Chosen level library id; null (or not in the world) = the world's first level. */
  levelId: string | null;
  settings: MatchSettings;
  computerSkill: ComputerSkill;
  /** Index into `ALL_WEAPON_ITEM_IDS` of the crate the in-row cursor is on (weapons row). */
  weaponCursor: number;
}

/** A menu button of one device (see `MenuInput`). */
export type LobbyButton = "up" | "down" | "left" | "right" | "confirm" | "back";

export type LobbyAction =
  /** A device pressed a menu button (keyboard half or gamepad). */
  | { type: "press"; device: InputSource; button: LobbyButton }
  /** Pointer: put the cursor on a row and activate it (like confirm by a joined player). */
  | { type: "activate"; row: LobbyRow }
  /** Pointer: step a value row. */
  | { type: "cycle"; row: LobbyRow; step: 1 | -1 }
  /** Pointer, or a fresh import: pick a level (the world follows it). */
  | { type: "selectLevel"; levelId: string }
  /** Pointer: pick a world tab. */
  | { type: "selectWorld"; worldId: string }
  /** Pointer: switch one weapon on or off (puts both cursors on it). */
  | { type: "toggleWeapon"; weaponId: WeaponItemId }
  /** Pointer: free a slot. */
  | { type: "leave"; slot: number };

/** The menu rows that set a volume. */
export type VolumeRow = "musicVolume" | "sfxVolume";

/** Step a volume row (the setting lives in the sound feature, not the lobby; see `channelOfVolumeRow`). */
export interface VolumeEffect {
  type: "volume";
  row: VolumeRow;
  step: 1 | -1;
  /** Confirm steps up and wraps from full to 0; left / right stop at the ends. */
  wrap: boolean;
}

/** What the screen must do after an action (side effects stay out of the reducer). */
export type LobbyEffect =
  | "start"
  /** A player alone pressed Start: it starts once the press is held (round-flow D1). */
  | "holdToStart"
  | "pickFile"
  /** Switch what left / right mean on a planet (the setting lives in planet-steering). */
  | "togglePlanetControls"
  | VolumeEffect
  | null;

/** A world as the lobby sees it: its playable levels, in picker order. */
export interface LobbyWorld {
  id: string;
  label: string;
  /** CSS colour of the world's tab mark. */
  color: string;
  levelIds: readonly string[];
}

export interface LobbyContext {
  /** Ids of the levels that can be played now, in picker order. */
  playableLevelIds: readonly string[];
  /** Worlds that hold at least one playable level, in world order (world-switcher D3). */
  worlds: readonly LobbyWorld[];
  /** Levels nobody can pick while a computer has joined (lobby-computers D4). */
  peopleOnlyLevelIds?: ReadonlySet<string>;
  /** The chosen level sets its own weapons, so the weapons row cannot change them. */
  weaponsSetByLevel?: boolean;
}

/** One crate toggle on the weapons row. */
export interface WeaponToggleView {
  weaponId: WeaponItemId;
  label: string;
  /** In the match: the lobby's choice, or the level's when it sets them. */
  on: boolean;
  /** The in-row cursor is here and the weapons row has the menu cursor. */
  focused: boolean;
}

/** The computers' skill as text and as filled dots. */
export interface SkillView {
  label: string;
  level: number;
  levels: number;
}

export interface SlotView {
  slot: number;
  /** Index into `INPUT_DEVICES` of the device in this slot, or -1 when free. */
  deviceIndex: number;
  deviceLabel: string | null;
  leaveKey: string | null;
  /** The computer's skill when one plays this slot, else null. */
  computer: SkillView | null;
}

export interface DeviceView {
  key: string;
  label: string;
  /** Slot the device holds, or -1. */
  slot: number;
}

/** Everything the lobby screen shows, as display values (components stay free of rules). */
/** One World tab. */
export interface WorldTabView {
  id: string;
  label: string;
  color: string;
  picked: boolean;
  /** It has only people-only levels, and a computer has joined. */
  peopleOnly: boolean;
}

export interface LobbyView {
  /** Everyone who has joined, computers included. */
  players: number;
  people: number;
  computers: number;
  computerSkill: SkillView;
  /** Levels that cannot be picked now, by id. */
  blockedLevelIds: ReadonlySet<string>;
  /** The World row's tabs. */
  worlds: WorldTabView[];
  startable: boolean;
  focusedRow: LobbyRow;
  slots: SlotView[];
  devices: DeviceView[];
  duration: string;
  gravity: string;
  /** "1:30" when the level's own match length overrides the lobby's, else null. */
  levelDuration: string | null;
  weapons: WeaponToggleView[];
  /** "All weapons" / "No weapons" / "Set by the level", else null (a mix speaks for itself). */
  weaponsNote: string | null;
  /** The level sets the weapons: the crates show its choice and do not toggle. */
  weaponsLocked: boolean;
  /** "0.8× = 1.2×" style note when the level scales gravity, else null. */
  levelGravity: string | null;
  /** Volumes as "0"–"10". */
  musicVolume: string;
  sfxVolume: string;
  planetControls: string;
}

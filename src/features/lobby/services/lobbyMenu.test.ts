import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import type { InputSource } from "@/shared/types/gameInput.types";
import type {
  LobbyAction,
  LobbyButton,
  LobbyContext,
  LobbyEffect,
  LobbyState,
  LobbyWorld,
} from "@/features/lobby/types/lobby.types";
import {
  canStart,
  createLobbyState,
  focusedRow,
  LOBBY_ROWS,
  reduceLobby,
  selectedLevelId,
  selectedWorld,
} from "@/features/lobby/services/lobbyMenu";

const LEFT: InputSource = { kind: "keyboard", layout: "left" };
const RIGHT: InputSource = { kind: "keyboard", layout: "right" };
const world = (id: string, levelIds: string[]): LobbyWorld => ({
  id,
  label: id,
  color: "#fff",
  levelIds,
});
const CONTEXT: LobbyContext = {
  playableLevelIds: ["a", "b"],
  worlds: [world("meadow", ["a", "b"])],
};
/** Two worlds: a, c in meadow; b in snow. */
const WORLDS_CONTEXT: LobbyContext = {
  playableLevelIds: ["a", "b", "c"],
  worlds: [world("meadow", ["a", "c"]), world("snow", ["b"])],
};

const press = (device: InputSource, button: LobbyButton): LobbyAction => ({
  type: "press",
  device,
  button,
});

/** Applies actions in order; returns the last state and effect. */
const run = (actions: LobbyAction[], start = createLobbyState(DEFAULT_GAME_TUNABLES)) =>
  actions.reduce((result, action) => reduceLobby(result.state, action, CONTEXT), {
    state: start,
    effect: null,
  } as { state: LobbyState; effect: LobbyEffect });

describe("lobbyMenu", () => {
  it("should ask a player alone to hold Start and start at once when a second one has joined", () => {
    const joined = run([press(LEFT, "confirm")]);
    expect(joined.state.slots[0]).toEqual(LEFT);
    expect(joined.effect).toBeNull();
    const again = [press(LEFT, "confirm"), press(LEFT, "confirm")];
    expect(run(again).effect).toBe("holdToStart");
    expect(run([press(RIGHT, "confirm"), ...again]).effect).toBe("start");
  });

  it("should ignore menu buttons from a device that has not joined", () => {
    const start = createLobbyState(DEFAULT_GAME_TUNABLES);
    const { state } = run([press(RIGHT, "up"), press(RIGHT, "back"), press(RIGHT, "right")], start);
    expect(state).toEqual(start);
  });

  it("should free the slot when a joined player presses back", () => {
    const { state } = run([press(LEFT, "confirm"), press(RIGHT, "confirm"), press(LEFT, "back")]);
    expect(state.slots).toEqual([null, RIGHT, null, null]);
  });

  it("should not start when nobody has joined", () => {
    const start = createLobbyState(DEFAULT_GAME_TUNABLES);
    expect(canStart(start, CONTEXT)).toBe(false);
    expect(run([{ type: "activate", row: "start" }]).effect).toBeNull();
  });

  it("should change the focused row's value with left and right when a joined player navigates", () => {
    const toDuration = LOBBY_ROWS.indexOf("start") - LOBBY_ROWS.indexOf("duration");
    const ups = Array.from({ length: toDuration }, () => press(LEFT, "up"));
    const { state } = run([press(LEFT, "confirm"), ...ups, press(LEFT, "right")]);
    expect(LOBBY_ROWS[state.cursor]).toBe("duration");
    expect(state.settings.durationSeconds).toBe(300);
  });

  it("should move the crate cursor with left and right and toggle that crate with confirm on the weapons row", () => {
    const toWeapons = LOBBY_ROWS.indexOf("start") - LOBBY_ROWS.indexOf("weapons");
    const ups = Array.from({ length: toWeapons }, () => press(LEFT, "up"));
    const { state } = run([
      press(LEFT, "confirm"),
      ...ups,
      press(LEFT, "right"),
      press(LEFT, "confirm"),
      press(LEFT, "left"),
      press(LEFT, "left"),
    ]);
    expect(LOBBY_ROWS[state.cursor]).toBe("weapons");
    expect(state.settings.weaponsOff).toEqual(["homing-launcher"]);
    expect(state.weaponCursor).toBe(3); // wrapped from the first crate to the last
  });

  it("should toggle a weapon by pointer and leave it alone when the level sets the weapons", () => {
    const action: LobbyAction = { type: "toggleWeapon", weaponId: "torch" };
    const { state } = run([action]);
    expect(state.settings.weaponsOff).toEqual(["torch"]);
    expect(LOBBY_ROWS[state.cursor]).toBe("weapons");
    expect(state.weaponCursor).toBe(2);
    const locked = reduceLobby(state, action, { ...CONTEXT, weaponsSetByLevel: true });
    expect(locked.state.settings.weaponsOff).toEqual(["torch"]);
  });

  it("should cycle levels and default to the first playable one when choosing a level", () => {
    const start = createLobbyState(DEFAULT_GAME_TUNABLES);
    expect(selectedLevelId(start, CONTEXT)).toBe("a");
    const { state } = run([{ type: "cycle", row: "level", step: 1 }]);
    expect(selectedLevelId(state, CONTEXT)).toBe("b");
    const gone = { ...state, levelId: "removed" };
    expect(selectedLevelId(gone, CONTEXT)).toBe("a");
  });

  it("should ask the screen to open the file picker when the load-file row is activated", () => {
    expect(run([{ type: "activate", row: "loadFile" }]).effect).toBe("pickFile");
  });

  it("should step the music volume without wrapping when a joined player presses left or right on it", () => {
    const { effect, state } = run([
      press(LEFT, "confirm"),
      press(LEFT, "down"),
      press(LEFT, "left"),
    ]);
    expect(LOBBY_ROWS[state.cursor]).toBe("musicVolume");
    expect(effect).toEqual({ type: "volume", row: "musicVolume", step: -1, wrap: false });
  });

  it("should switch the planet controls and nothing else when their row is confirmed or stepped", () => {
    const before = run([]).state;
    for (const action of [
      { type: "activate", row: "planetControls" },
      { type: "cycle", row: "planetControls", step: -1 },
    ] as const) {
      const { effect, state } = run([action]);
      expect(effect).toBe("togglePlanetControls");
      expect(state.settings).toEqual(before.settings);
    }
  });

  it("should step the sound volume up with wrap when its row is activated", () => {
    expect(run([{ type: "activate", row: "sfxVolume" }]).effect).toEqual({
      type: "volume",
      row: "sfxVolume",
      step: 1,
      wrap: true,
    });
    expect(run([{ type: "cycle", row: "sfxVolume", step: 1 }]).effect).toEqual({
      type: "volume",
      row: "sfxVolume",
      step: 1,
      wrap: false,
    });
  });
});

/** City holds one people-only level; meadow holds one next to an open one (lobby-computers D4–D7). */
const COMPUTER_CONTEXT: LobbyContext = {
  playableLevelIds: ["grove", "arena", "works", "bowl"],
  worlds: [world("meadow", ["grove", "arena"]), world("city", ["works"]), world("snow", ["bowl"])],
  peopleOnlyLevelIds: new Set(["grove", "works"]),
};

describe("lobbyMenu computers (lobby-computers D1–D7)", () => {
  const PAD: InputSource = { kind: "gamepad", padIndex: 0 };
  const go = (actions: LobbyAction[], start = createLobbyState(DEFAULT_GAME_TUNABLES)) =>
    actions.reduce((result, action) => reduceLobby(result.state, action, COMPUTER_CONTEXT), {
      state: start,
      effect: null,
    } as { state: LobbyState; effect: LobbyEffect });
  const add: LobbyAction = { type: "cycle", row: "computers", step: 1 };
  const take: LobbyAction = { type: "cycle", row: "computers", step: -1 };
  const kinds = (state: LobbyState) => state.slots.map((holder) => holder?.kind ?? null);
  const onRow = (state: LobbyState, row: string): LobbyState => ({
    ...state,
    cursor: LOBBY_ROWS.findIndex((one) => one === row),
  });

  it("should add and take away computers with left and right when a player is on the row", () => {
    const joined = onRow(go([press(PAD, "confirm")]).state, "computers");
    const two = go([press(PAD, "right"), press(PAD, "right")], joined).state;
    expect(kinds(two)).toEqual(["gamepad", "computer", "computer", null]);
    const full = go([press(PAD, "right"), press(PAD, "right")], two).state;
    expect(kinds(full)).toEqual(["gamepad", "computer", "computer", "computer"]);
    expect(kinds(go([press(PAD, "left")], full).state)).toEqual(kinds(two));
    // Confirm adds one, and from full goes back to none.
    expect(kinds(go([press(PAD, "confirm")], full).state)).toEqual(["gamepad", null, null, null]);
    expect(kinds(go([press(PAD, "left"), press(PAD, "left")], joined).state)).toEqual(
      kinds(joined)
    );
  });

  it("should always leave a place for a person when nobody has joined yet", () => {
    const { state } = go([add, add, add, add]);
    expect(kinds(state)).toEqual(["computer", "computer", "computer", null]);
    expect(canStart(state, COMPUTER_CONTEXT)).toBe(false);
    expect(go([{ type: "activate", row: "start" }], state).effect).toBeNull();
  });

  it("should give a joining person the last computer's place when all are taken", () => {
    const full = go([press(LEFT, "confirm"), add, add, add]).state;
    expect(kinds(go([press(RIGHT, "confirm")], full).state)).toEqual([
      "keyboard",
      "computer",
      "computer",
      "keyboard",
    ]);
  });

  it("should start with one press when a person plays against a computer", () => {
    const { effect } = go([press(LEFT, "confirm"), add, { type: "activate", row: "start" }]);
    expect(effect).toBe("start");
  });

  it("should skip the skill row while there is no computer and step it when there is", () => {
    const alone = onRow(go([press(LEFT, "confirm")]).state, "computers");
    expect(focusedRow(go([press(LEFT, "down")], alone).state)).toBe("world");
    const withComputer = go([add, press(LEFT, "down")], alone).state;
    expect(focusedRow(withComputer)).toBe("computerSkill");
    expect(go([press(LEFT, "right")], withComputer).state.computerSkill).toBe("hard");
    // The last computer goes while the cursor is on its row: the cursor stays on a row that is there.
    const gone = go([take], withComputer).state;
    expect(focusedRow(gone)).toBe("computers");
    expect(focusedRow(go([press(LEFT, "down")], gone).state)).toBe("world");
  });

  it("should keep the cursor on the computers row when the skill row went away and came back", () => {
    const joined = go([
      press(LEFT, "confirm"),
      add,
      { type: "activate", row: "computerSkill" },
      { type: "leave", slot: 1 },
      press(LEFT, "right"),
    ]).state;
    expect(kinds(joined)).toEqual(["keyboard", "computer", null, null]);
    expect(focusedRow(joined)).toBe("computers");
  });

  it("should leave a people-only level when a computer joins and return to it when it goes", () => {
    const chosen = go([{ type: "selectLevel", levelId: "grove" }]).state;
    const joined = go([add], chosen).state;
    expect(selectedLevelId(joined, COMPUTER_CONTEXT)).toBe("arena");
    expect(selectedLevelId(go([take], joined).state, COMPUTER_CONTEXT)).toBe("grove");
  });

  it("should leave a world with only people-only levels when a computer joins", () => {
    const city = go([{ type: "selectWorld", worldId: "city" }]).state;
    expect(selectedLevelId(city, COMPUTER_CONTEXT)).toBe("works");
    const joined = go([add], city).state;
    expect(selectedWorld(joined, COMPUTER_CONTEXT)?.id).toBe("meadow");
    expect(selectedLevelId(joined, COMPUTER_CONTEXT)).toBe("arena");
  });

  it("should never reach a people-only level or world by stepping or tapping when a computer has joined", () => {
    const joined = go([add]).state;
    const level: LobbyAction = { type: "cycle", row: "level", step: 1 };
    const next: LobbyAction = { type: "cycle", row: "world", step: 1 };
    expect(selectedLevelId(go([level], joined).state, COMPUTER_CONTEXT)).toBe("arena");
    expect(selectedWorld(go([next], joined).state, COMPUTER_CONTEXT)?.id).toBe("snow");
    expect(go([{ type: "selectLevel", levelId: "grove" }], joined).state).toEqual(joined);
    expect(go([{ type: "selectWorld", worldId: "city" }], joined).state).toEqual(joined);
  });
});

describe("lobbyMenu worlds", () => {
  const step = (state: LobbyState, action: LobbyAction): LobbyState =>
    reduceLobby(state, action, WORLDS_CONTEXT).state;
  const start = createLobbyState(DEFAULT_GAME_TUNABLES);

  it("should show the first playable level's world when no world is chosen", () => {
    expect(selectedWorld(start, WORLDS_CONTEXT)?.id).toBe("meadow");
    expect(selectedLevelId(start, WORLDS_CONTEXT)).toBe("a");
  });

  it("should switch the world and pick its first level when the World row steps", () => {
    const next = step(start, { type: "cycle", row: "world", step: 1 });
    expect(selectedWorld(next, WORLDS_CONTEXT)?.id).toBe("snow");
    expect(selectedLevelId(next, WORLDS_CONTEXT)).toBe("b");
    const wrapped = step(next, { type: "cycle", row: "world", step: 1 });
    expect(selectedWorld(wrapped, WORLDS_CONTEXT)?.id).toBe("meadow");
  });

  it("should cycle the Level row only through the shown world's levels when stepping levels", () => {
    const once = step(start, { type: "cycle", row: "level", step: 1 });
    expect(selectedLevelId(once, WORLDS_CONTEXT)).toBe("c");
    const twice = step(once, { type: "cycle", row: "level", step: 1 });
    expect(selectedLevelId(twice, WORLDS_CONTEXT)).toBe("a");
  });

  it("should move the world to the picked level's world when a level is selected", () => {
    const picked = step(start, { type: "selectLevel", levelId: "b" });
    expect(selectedWorld(picked, WORLDS_CONTEXT)?.id).toBe("snow");
    expect(selectedLevelId(picked, WORLDS_CONTEXT)).toBe("b");
  });

  it("should follow a level the context does not know yet once it shows up", () => {
    const picked = step(start, { type: "selectLevel", levelId: "new" });
    const later: LobbyContext = {
      playableLevelIds: [...WORLDS_CONTEXT.playableLevelIds, "new"],
      worlds: [world("meadow", ["a", "c"]), world("snow", ["b", "new"])],
    };
    expect(selectedWorld(picked, later)?.id).toBe("snow");
    expect(selectedLevelId(picked, later)).toBe("new");
  });

  it("should fall back to the level's world when the remembered world has no levels", () => {
    const remembered = { ...start, worldId: "lava" };
    expect(selectedWorld(remembered, WORLDS_CONTEXT)?.id).toBe("meadow");
  });

  it("should pick a world tab when the pointer selects it", () => {
    const picked = step(start, { type: "selectWorld", worldId: "snow" });
    expect(selectedLevelId(picked, WORLDS_CONTEXT)).toBe("b");
  });
});

import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import { createLobbyState, reduceLobby } from "@/features/lobby/services/lobbyMenu";
import { lobbyView } from "@/features/lobby/services/lobbyView";
import type { SoundSettings } from "@/features/sound/api/soundApi";

const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  sfxVolume: 1,
  musicVolume: 0.6,
  sfxEnabled: true,
  musicEnabled: true,
};

const PREFERENCES = { sound: DEFAULT_SOUND_SETTINGS, planetSteering: "ground" } as const;

const context = {
  playableLevelIds: ["a"],
  worlds: [{ id: "meadow", label: "Sunny meadow", color: "#fff", levelIds: ["a"] }],
};
const levelWith = (settings: LevelDefinition["settings"]): LevelDefinition =>
  ({ meta: { levelId: "a", title: "A" }, settings }) as LevelDefinition;

describe("lobbyView", () => {
  it("should show the joined device per slot and which slot each device holds", () => {
    const { state } = reduceLobby(
      createLobbyState(DEFAULT_GAME_TUNABLES),
      { type: "press", device: { kind: "gamepad", padIndex: 1 }, button: "confirm" },
      context
    );
    const view = lobbyView(state, {
      tunables: DEFAULT_GAME_TUNABLES,
      context,
      level: null,
      ...PREFERENCES,
    });
    expect(view.players).toBe(1);
    expect(view.slots[0]).toEqual({
      slot: 0,
      deviceIndex: 3,
      deviceLabel: "Pad 2",
      leaveKey: "B",
      computer: null,
    });
    expect(view.devices.find((d) => d.key === "gamepad:1")?.slot).toBe(0);
    expect(view.startable).toBe(true);
  });

  it("should show a computer's skill, count it as a player and grey out a closed world when one joins", () => {
    const closed = { ...context, peopleOnlyLevelIds: new Set(["a"]) };
    const { state } = reduceLobby(
      createLobbyState(DEFAULT_GAME_TUNABLES),
      { type: "cycle", row: "computers", step: 1 },
      closed
    );
    const view = lobbyView(state, {
      tunables: DEFAULT_GAME_TUNABLES,
      context: closed,
      level: null,
      ...PREFERENCES,
    });
    expect(view).toMatchObject({ players: 1, people: 0, computers: 1, startable: false });
    expect(view.slots[0]).toMatchObject({
      deviceIndex: -1,
      computer: { label: "Normal", level: 2, levels: 3 },
    });
    expect(view.worlds[0]).toMatchObject({ peopleOnly: true, picked: false });
    expect(view.blockedLevelIds.has("a")).toBe(true);
  });

  it("should show every crate on with an All weapons note when the lobby opens", () => {
    const view = lobbyView(createLobbyState(DEFAULT_GAME_TUNABLES), {
      tunables: DEFAULT_GAME_TUNABLES,
      context,
      level: levelWith({ cellSize: 8, gravity: 1 }),
      ...PREFERENCES,
    });
    expect(view.weapons.map((w) => [w.weaponId, w.on])).toEqual([
      ["rocket-launcher", true],
      ["homing-launcher", true],
      ["torch", true],
      ["freeze-ray", true],
    ]);
    expect(view.weapons[0]?.label).toBe("Rocket launcher");
    expect(view.weaponsNote).toBe("All weapons");
    expect(view.weaponsLocked).toBe(false);
  });

  it("should show the level's weapons locked with a note when the level sets them", () => {
    const view = lobbyView(createLobbyState(DEFAULT_GAME_TUNABLES), {
      tunables: DEFAULT_GAME_TUNABLES,
      context,
      level: levelWith({ cellSize: 8, gravity: 1, weaponIds: ["torch"] }),
      ...PREFERENCES,
    });
    expect(view.weapons.filter((w) => w.on).map((w) => w.weaponId)).toEqual(["torch"]);
    expect(view.weaponsNote).toBe("Set by the level");
    expect(view.weaponsLocked).toBe(true);
  });

  it("should note the level's own match length and gravity when the level sets them", () => {
    const state = createLobbyState(DEFAULT_GAME_TUNABLES);
    const level = levelWith({ cellSize: 8, gravity: 0.5, matchDurationS: 90 });
    const view = lobbyView(state, {
      tunables: DEFAULT_GAME_TUNABLES,
      context,
      level,
      ...PREFERENCES,
    });
    expect(view.duration).toBe("3:00");
    expect(view.levelDuration).toBe("1:30");
    expect(view.levelGravity).toBe("0.5× = 0.5×");
  });

  it("should show the volumes as 0 to 10 when sound settings are given", () => {
    const view = lobbyView(createLobbyState(DEFAULT_GAME_TUNABLES), {
      tunables: DEFAULT_GAME_TUNABLES,
      context,
      level: null,
      ...PREFERENCES,
    });
    expect(view.musicVolume).toBe("6");
    expect(view.sfxVolume).toBe("10");
    expect(view.planetControls).toBe("Along the ground");
  });
});

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import type { LevelLibraryEntry } from "@/features/level-file/api/levelFileApi";
import type { MatchSetup } from "@/features/match/api/matchApi";
import { groupByWorld } from "@/features/worlds/api/worldsApi";
import { useAudioEngine, useSoundSettings, withVolumeStep } from "@/features/sound/api/soundApi";
import {
  getSteeringSetting,
  usePlanetSteering,
} from "@/features/planet-steering/api/planetSteeringApi";
import {
  channelOfVolumeRow,
  blockedLevelIds,
  createLobbyState,
  reduceLobby,
  selectedLevelId,
  selectedWorld,
} from "@/features/lobby/services/lobbyMenu";
import { readLastWorld, writeLastWorld } from "@/features/lobby/services/lastWorldMemory";
import { computerSlots, slotSources } from "@/features/lobby/services/lobbySlots";
import { lobbyView } from "@/features/lobby/services/lobbyView";
import { applyMatchSettings, skillNumber } from "@/features/lobby/services/matchSettings";
import { PEOPLE_ONLY_LEVELS } from "@/features/lobby/services/peopleOnlyLevels";
import type {
  LobbyAction,
  LobbyContext,
  LobbyEffect,
  LobbyState,
  LobbyView,
  LobbyWorld,
} from "@/features/lobby/types/lobby.types";

export interface Lobby {
  state: LobbyState;
  context: LobbyContext;
  /** The entry a round would play now, or null. */
  selectedLevel: LevelLibraryEntry | null;
  /** The level strip's entries: the shown world's levels (world-switcher Q1). */
  worldEntries: readonly LevelLibraryEntry[];
  /** Display values for the screen. */
  view: LobbyView;
  /**
   * Runs one action (any input path) and returns the effect the screen must carry out. Volume and
   * planet controls effects are applied here, to the app's own settings.
   */
  dispatch: (action: LobbyAction) => LobbyEffect;
  /** What the match needs for a round with the current players, level and settings. */
  matchSetup: () => MatchSetup | null;
}

const isPeopleOnly = (level: LevelLibraryEntry["level"]): boolean =>
  level !== null &&
  level !== undefined &&
  // Computers cannot find their way around planets yet (planet-gravity).
  (PEOPLE_ONLY_LEVELS.has(level.meta.levelId) || (level.gravitySources?.length ?? 0) > 0);

/** What the lobby's rules need from the library: playable ids and the worlds they fall into. */
function lobbyContextOf(levels: readonly LevelLibraryEntry[]): LobbyContext {
  const playable = levels.filter((entry) => entry.level);
  return {
    playableLevelIds: playable.map((entry) => entry.id),
    // Only levels we ship were measured; a player's own level is always open (lobby-computers D10).
    peopleOnlyLevelIds: new Set(
      playable
        .filter(({ origin, level }) => origin === "built-in" && isPeopleOnly(level))
        .map((entry) => entry.id)
    ),
    // Themes = worlds (world-switcher Q2): the level's backdrop theme decides its world.
    worlds: groupByWorld(playable, (entry) => entry.level?.settings.themeId).map(
      ({ world, items }) => ({
        id: world.id,
        label: world.label,
        color: world.color,
        levelIds: items.map((entry) => entry.id),
      })
    ),
  };
}

/** The strip's entries: the shown world's levels, or all while no world is known yet. */
const entriesOfWorld = (
  levels: readonly LevelLibraryEntry[],
  world: LobbyWorld | null
): readonly LevelLibraryEntry[] =>
  world ? levels.filter((entry) => world.levelIds.includes(entry.id)) : levels;

/** Every level that can be picked now, world by world like the lobby's tabs: what the round result offers. */
const levelChoicesOf = (
  levels: readonly LevelLibraryEntry[],
  { worlds }: LobbyContext,
  blocked: ReadonlySet<string>
): MatchSetup["levels"] =>
  worlds
    .flatMap((world) => world.levelIds)
    .filter((id) => !blocked.has(id))
    .flatMap((id) => {
      const level = levels.find((entry) => entry.id === id)?.level;
      return level ? [{ id, level }] : [];
    });

/**
 * Lobby state that outlives the screen: players, level choice and settings survive a round,
 * so "back to the lobby" keeps them. Held in a ref too, so several presses in one frame
 * reduce in order without waiting for a render.
 */
export function useLobby(levels: readonly LevelLibraryEntry[]): Lobby {
  const [state, setState] = useState(
    (): LobbyState => ({ ...createLobbyState(DEFAULT_GAME_TUNABLES), worldId: readLastWorld() })
  );
  const stateRef = useRef(state);
  const context = useMemo(() => lobbyContextOf(levels), [levels]);
  const contextRef = useRef(context);
  contextRef.current = context;
  const engine = useAudioEngine();
  const sound = useSoundSettings(engine);
  const planetSteering = usePlanetSteering();

  const dispatch = useCallback(
    (action: LobbyAction): LobbyEffect => {
      // The weapons row locks while the chosen level sets its own weapons (weapons-match-setting D6).
      const chosenId = selectedLevelId(stateRef.current, contextRef.current);
      const chosen = levels.find((entry) => entry.id === chosenId)?.level;
      const weaponsSetByLevel = chosen?.settings.weaponIds !== undefined;
      const result = reduceLobby(stateRef.current, action, {
        ...contextRef.current,
        weaponsSetByLevel,
      });
      stateRef.current = result.state;
      setState(result.state);
      const { effect } = result;
      if (effect === "togglePlanetControls") getSteeringSetting().toggle();
      if (effect !== null && typeof effect === "object") {
        const channel = channelOfVolumeRow(effect.row);
        engine.updateSettings((settings) =>
          withVolumeStep(settings, { channel, step: effect.step, wrap: effect.wrap })
        );
      }
      return effect;
    },
    [engine, levels]
  );

  // Remember the world the players chose (world-switcher D5).
  useEffect(() => {
    if (state.worldId !== null) writeLastWorld(state.worldId);
  }, [state.worldId]);

  const levelId = selectedLevelId(state, context);
  const selectedLevel = levels.find((entry) => entry.id === levelId) ?? null;
  const worldEntries = entriesOfWorld(levels, selectedWorld(state, context));

  const matchSetup = useCallback((): MatchSetup | null => {
    const current = stateRef.current;
    const id = selectedLevelId(current, contextRef.current);
    const level = levels.find((entry) => entry.id === id)?.level;
    if (!id || !level) return null;
    return {
      level,
      levelId: id,
      levels: levelChoicesOf(
        levels,
        contextRef.current,
        blockedLevelIds(current, contextRef.current)
      ),
      tunables: applyMatchSettings(DEFAULT_GAME_TUNABLES, current.settings),
      inputSources: slotSources(current.slots),
      computers: {
        slots: computerSlots(current.slots),
        skill: skillNumber(current.computerSkill),
      },
    };
  }, [levels]);

  const view = lobbyView(state, {
    tunables: DEFAULT_GAME_TUNABLES,
    context,
    level: selectedLevel?.level ?? null,
    sound,
    planetSteering,
  });

  return { state, context, selectedLevel, worldEntries, view, dispatch, matchSetup };
}

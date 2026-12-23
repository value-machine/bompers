import { useMemo, useRef, useState } from "react";
import { clockText } from "@/shared/utils/clockText";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import { recordSurvival } from "@/features/round-result/services/survivalBests";
import { bestText, resultTitle } from "@/features/round-result/services/resultText";
import { countWin, winsOf } from "@/features/round-result/services/winTally";
import type { RoundOutcome, WinTally } from "@/features/round-result/types/roundResult.types";

/** A level the result screen can offer: its library id and what the match plays. */
export interface LevelChoice {
  id: string;
  level: LevelDefinition;
}

/** What the result screen shows; null between results. */
export interface RoundResultView {
  title: string;
  /** The winner whose colour the title wears; null for a draw or a round alone. */
  winnerSlot: number | null;
  /** Wins so far per player of the round; empty for a round alone. */
  wins: readonly { slot: number; isComputer: boolean; wins: number }[];
  /** "New best!" or the best time so far, after a solo survival round; else null. */
  best: string | null;
  /** The result has been up long enough: choices count from now on. */
  unlocked: boolean;
  /** The level the next round plays; null while no level list is known. */
  next: LevelChoice | null;
  /** `next` is the level just played. */
  sameLevel: boolean;
}

/** What the match session drives: the result comes up, unlocks, is steered and goes away. */
export interface RoundResultLink {
  /** The round ended (once per round): counts the win and shows the result. */
  show: (outcome: RoundOutcome) => void;
  /** The restart lock is over. Safe to call every frame. */
  unlock: () => void;
  /** A player steps the level choice. */
  steer: (step: number) => void;
  /** True once after a click on Play. */
  takePlay: () => boolean;
  /** The level the next round plays, or null to repeat the current one. */
  chosen: () => LevelChoice | null;
  /** The next round has started on the chosen level. */
  started: () => void;
}

export interface RoundResultOptions {
  /** Every level that can be played now, in picker order; read when the match opens. */
  levels: readonly LevelChoice[];
  /** The level the match starts on. */
  levelId: string;
  wins: WinTally;
  /** A round started on another level than the one before. */
  onLevelPlayed: (levelId: string) => void;
}

export interface RoundResultControl {
  view: RoundResultView | null;
  /** Stable for the component's lifetime (the session holds it). */
  link: RoundResultLink;
  /** Pointer: start the next round. */
  play: () => void;
}

/** Everything a result shows apart from the level choice. */
function resultOf(outcome: RoundOutcome, wins: WinTally, levelId: string) {
  const alone = outcome.players.length < 2;
  const survived = outcome.soloSurvivalSeconds;
  const survival = survived === null ? null : recordSurvival(levelId, survived);
  countWin(wins, outcome);
  return {
    title: survival ? clockText(survival.seconds) : resultTitle(outcome),
    winnerSlot: !alone && outcome.winners.length === 1 ? (outcome.winners[0] ?? null) : null,
    wins: winsOf(wins, outcome),
    best: survival && bestText(survival),
  };
}

/**
 * The round result for one match screen: counts wins and best times, and holds the level the
 * next round plays. The refs are the source of truth so the session's frame sees a choice at
 * once; React state mirrors them for the overlay.
 */
export function useRoundResult(options: RoundResultOptions): RoundResultControl {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const viewRef = useRef<RoundResultView | null>(null);
  const [view, setView] = useState<RoundResultView | null>(null);
  const levelIdRef = useRef(options.levelId);
  const playRef = useRef(false);

  const link = useMemo<RoundResultLink>(() => {
    const update = (next: RoundResultView | null): void => {
      viewRef.current = next;
      setView(next);
    };
    const choose = (index: number): Pick<RoundResultView, "next" | "sameLevel"> => {
      const next = optionsRef.current.levels[index] ?? null;
      return { next, sameLevel: next?.id === levelIdRef.current };
    };
    const indexOf = (id: string | undefined): number =>
      optionsRef.current.levels.findIndex((choice) => choice.id === id);
    return {
      show: (outcome) => {
        playRef.current = false;
        update({
          ...resultOf(outcome, optionsRef.current.wins, levelIdRef.current),
          ...choose(indexOf(levelIdRef.current)),
          unlocked: false,
        });
      },
      unlock: () => {
        const current = viewRef.current;
        if (current && !current.unlocked) update({ ...current, unlocked: true });
      },
      steer: (step) => {
        const current = viewRef.current;
        const count = optionsRef.current.levels.length;
        if (!current?.unlocked || count === 0 || step === 0) return;
        const index = (indexOf(current.next?.id) + step + count) % count;
        update({ ...current, ...choose(index) });
      },
      takePlay: () => {
        const asked = playRef.current;
        playRef.current = false;
        return asked;
      },
      chosen: () => viewRef.current?.next ?? null,
      started: () => {
        const next = viewRef.current?.next;
        update(null);
        if (!next || next.id === levelIdRef.current) return;
        levelIdRef.current = next.id;
        optionsRef.current.onLevelPlayed(next.id);
      },
    };
  }, []);

  const play = (): void => {
    if (viewRef.current?.unlocked) playRef.current = true;
  };
  return { view, link, play };
}

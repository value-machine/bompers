import { useRef } from "react";
import { GAME_PALETTE } from "@/shared/config/gamePalette";
import { usePixiApp } from "@/shared/hooks/usePixiApp";
import { DebugInkLegend } from "@/features/match/components/DebugInkLegend";
import { useGameSession, type MatchSetup } from "@/features/match/hooks/useGameSession";
import { PauseMenu, usePauseMenu } from "@/features/pause/api/pauseApi";
import {
  RoundResult,
  useRoundResult,
  type WinTally,
} from "@/features/round-result/api/roundResultApi";

export interface GameViewProps {
  /** One object per start from the lobby (a new object starts a new match). */
  setup: MatchSetup;
  /** Wins since the game was opened; the page keeps them across matches. */
  wins: WinTally;
  /** The players moved on to another level from the round result. */
  onLevelPlayed: (levelId: string) => void;
  /** Back after the round ended, or Main menu in the pause menu: return to the lobby (players and settings kept). */
  onExitToLobby: () => void;
}

/**
 * The game canvas: fills its parent and runs rounds of the lobby's setup (level, settings,
 * players). After a round: the result, with jump = play the shown level, back = lobby. Esc / Start pauses with the menu.
 */
export const GameView = ({ setup, wins, onLevelPlayed, onExitToLobby }: GameViewProps) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const app = usePixiApp(hostRef, { background: GAME_PALETTE.sky.top });
  const pause = usePauseMenu(onExitToLobby);
  const { levels, levelId } = setup;
  const result = useRoundResult({ levels, levelId, wins, onLevelPlayed });
  useGameSession(app, setup, { onExitToLobby, pause: pause.link, result: result.link });

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={hostRef} className="absolute inset-0" data-testid="game-canvas-host" />
      <DebugInkLegend />
      <RoundResult
        view={result.view}
        onSteer={result.link.steer}
        onPlay={result.play}
        onLobby={onExitToLobby}
      />
      <PauseMenu
        menu={pause.menu}
        focusedRow={pause.focusedRow}
        sound={pause.sound}
        planetSteering={pause.planetSteering}
        onAction={pause.dispatch}
      />
    </div>
  );
};

import { useRef } from "react";
import { GAME_PALETTE } from "@/shared/config/gamePalette";
import { usePixiApp } from "@/shared/hooks/usePixiApp";
import { DebugInkLegend } from "@/features/match/components/DebugInkLegend";
import { useGameSession, type MatchSetup } from "@/features/match/hooks/useGameSession";
import { PauseMenu, usePauseMenu } from "@/features/pause/api/pauseApi";

export interface GameViewProps {
  /** One object per start from the lobby (a new object starts a new match). */
  setup: MatchSetup;
  /** Back after the round ended, or Main menu in the pause menu: return to the lobby (players and settings kept). */
  onExitToLobby: () => void;
}

/**
 * The game canvas: fills its parent and runs rounds of the lobby's setup (level, settings,
 * players). After a round: jump = rematch, back = lobby. Esc / Start pauses with the menu.
 */
export const GameView = ({ setup, onExitToLobby }: GameViewProps) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const app = usePixiApp(hostRef, { background: GAME_PALETTE.sky.top });
  const pause = usePauseMenu(onExitToLobby);
  useGameSession(app, setup, { onExitToLobby, pause: pause.link });

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={hostRef} className="absolute inset-0" data-testid="game-canvas-host" />
      <DebugInkLegend />
      <PauseMenu
        menu={pause.menu}
        focusedRow={pause.focusedRow}
        sound={pause.sound}
        onAction={pause.dispatch}
      />
    </div>
  );
};

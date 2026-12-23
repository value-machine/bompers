import { useState } from "react";
import { useLevelLibrary } from "@/features/level-file/api/levelFileApi";
import { LobbyScreen, useLobby } from "@/features/lobby/api/lobbyApi";
import type { MatchSetup } from "@/features/match/api/matchApi";
import { GameView } from "@/features/match/components/GameView";
import { createWinTally } from "@/features/round-result/api/roundResultApi";
import { SoundStatusCorner } from "@/features/sound/api/soundApi";

/**
 * `/` — the game: lobby → round → result → back to the lobby (players, level and settings
 * kept) or another round inside the match. The wins live here, so they last until the page closes. Fills the viewport below the top bar.
 */
export const GamePage = () => {
  const library = useLevelLibrary();
  const lobby = useLobby(library.entries);
  const [match, setMatch] = useState<MatchSetup | null>(null);
  const [wins] = useState(createWinTally);

  return (
    <div className="relative h-[calc(100dvh-var(--app-toolbar-height))] w-full">
      {match ? (
        <GameView
          setup={match}
          wins={wins}
          onLevelPlayed={(levelId) => lobby.dispatch({ type: "selectLevel", levelId })}
          onExitToLobby={() => setMatch(null)}
        />
      ) : (
        <LobbyScreen lobby={lobby} library={library} onStart={setMatch} />
      )}
      <SoundStatusCorner placement={match ? "bottom-right" : "top-right"} />
    </div>
  );
};

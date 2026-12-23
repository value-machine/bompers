import { keepFocus } from "@/shared/utils/keepFocus";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/common/Button";
import { BlobBadge } from "@/features/blob-look/api/blobLookApi";
import { LevelThumbnail } from "@/features/level/api/levelApi";
import { GAME_PALETTE, toCssColor } from "@/shared/config/gamePalette";
import type { LevelChoice, RoundResultView } from "@/features/round-result/hooks/useRoundResult";

export interface RoundResultProps {
  view: RoundResultView | null;
  onSteer: (step: number) => void;
  onPlay: () => void;
  onLobby: () => void;
}

/** The winner's name in its colour with the ink outline, like the game's own lettering. */
const titleStyle = (slot: number | null) =>
  slot === null
    ? undefined
    : {
        color: toCssColor(GAME_PALETTE.players[slot] ?? GAME_PALETTE.ink),
        WebkitTextStroke: `6px ${toCssColor(GAME_PALETTE.ink)}`,
        paintOrder: "stroke fill",
      };

const winsLabel = (wins: number): string => (wins === 1 ? "1 win" : `${wins} wins`);

const Wins = ({ wins }: Pick<RoundResultView, "wins">) => (
  <ul className="flex justify-center gap-5" aria-label="Wins so far">
    {wins.map(({ slot, isComputer, wins: count }) => (
      <li key={slot} className="flex flex-col items-center" data-testid={`result-wins-${slot}`}>
        <BlobBadge slot={slot} size={56} antenna={isComputer} />
        <span className="font-bold">{winsLabel(count)}</span>
      </li>
    ))}
  </ul>
);

const NextLevel = ({
  next,
  sameLevel,
  disabled,
  onSteer,
}: {
  next: LevelChoice;
  sameLevel: boolean;
  disabled: boolean;
  onSteer: (step: number) => void;
}) => {
  const step = (by: 1 | -1) => ({
    size: "icon" as const,
    variant: "ghost" as const,
    disabled,
    onMouseDown: keepFocus,
    onClick: () => onSteer(by),
  });
  return (
    <div className="flex items-center gap-2" data-testid="result-next-level">
      <Button aria-label="Previous level" {...step(-1)}>
        <ChevronLeft aria-hidden="true" />
      </Button>
      <LevelThumbnail
        level={next.level}
        className="block aspect-[16/10] w-28 shrink-0 rounded-lg border-2 border-foreground"
      />
      <span className="w-32 leading-tight">
        <span className="block font-semibold">{next.level.meta.title}</span>
        <span className="text-sm text-muted-foreground">
          {sameLevel ? "Same level again" : "New level"}
        </span>
      </span>
      <Button aria-label="Next level" {...step(1)}>
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
};

/**
 * The result of a round over the finished arena (owner, options page 2A): who won and the wins so
 * far, or a solo survival time and the best one, then the level the next round plays. Any player
 * of the round steers it with its own controls; the buttons do the same for the pointer. Choices
 * count once the restart lock is over.
 */
export const RoundResult = ({ view, onSteer, onPlay, onLobby }: RoundResultProps) => {
  if (!view) return null;
  const { title, winnerSlot, wins, best, unlocked, next, sameLevel } = view;
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
      <section
        className="pointer-events-auto flex max-w-full flex-col items-center gap-3 rounded-3xl border-[3px] border-foreground bg-card px-6 py-4 text-card-foreground"
        aria-label="Round result"
        data-testid="round-result"
      >
        <h2 className="text-5xl font-bold" style={titleStyle(winnerSlot)} role="status">
          {title}
        </h2>
        {best && (
          <p className="text-lg font-semibold" data-testid="result-best">
            {best}
          </p>
        )}
        {wins.length > 0 && <Wins wins={wins} />}
        {next && (
          <NextLevel next={next} sameLevel={sameLevel} disabled={!unlocked} onSteer={onSteer} />
        )}
        <div className="flex gap-3">
          <Button disabled={!unlocked} onMouseDown={keepFocus} onClick={onPlay}>
            Play (jump)
          </Button>
          <Button variant="outline" disabled={!unlocked} onMouseDown={keepFocus} onClick={onLobby}>
            Lobby (back)
          </Button>
        </div>
      </section>
    </div>
  );
};

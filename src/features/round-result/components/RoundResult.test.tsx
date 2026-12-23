import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "tests/test-utils";
import { RoundResult } from "@/features/round-result/components/RoundResult";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import type { RoundResultView } from "@/features/round-result/hooks/useRoundResult";

const level: LevelDefinition = {
  formatVersion: 1,
  meta: { levelId: "t", title: "Crystal Gap" },
  settings: { cellSize: 8, gravity: 1 },
  worldSize: { w: 800, h: 400 },
  terrain: [],
  spawns: [],
  drops: [],
  collectibles: [],
  bounds: { x: 0, y: 0, w: 800, h: 400 },
};
const VIEW: RoundResultView = {
  title: "P1 wins!",
  winnerSlot: 0,
  wins: [
    { slot: 0, isComputer: false, wins: 1 },
    { slot: 1, isComputer: false, wins: 2 },
  ],
  best: null,
  unlocked: true,
  next: { id: "a", level },
  sameLevel: false,
};

const show = (view: Partial<RoundResultView>) => {
  const on = { onSteer: vi.fn(), onPlay: vi.fn(), onLobby: vi.fn() };
  renderWithProviders(<RoundResult view={{ ...VIEW, ...view }} {...on} />);
  return on;
};

describe("RoundResult", () => {
  it("should show the winner, the wins and the next level when a round ended", () => {
    const on = show({});
    expect(screen.getByRole("status")).toHaveTextContent("P1 wins!");
    expect(screen.getByTestId("result-wins-0")).toHaveTextContent("1 win");
    expect(screen.getByTestId("result-wins-1")).toHaveTextContent("2 wins");
    expect(screen.getByTestId("result-next-level")).toHaveTextContent("Crystal GapNew level");
    fireEvent.click(screen.getByRole("button", { name: "Next level" }));
    expect(on.onSteer).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole("button", { name: /play/i }));
    expect(on.onPlay).toHaveBeenCalledTimes(1);
  });

  it("should keep every button off when the result is still locked", () => {
    show({ unlocked: false });
    for (const button of screen.getAllByRole("button")) expect(button).toBeDisabled();
  });

  it("should show the best time when a survival round was played alone", () => {
    show({ title: "0:48", winnerSlot: null, wins: [], best: "Your best: 1:02" });
    expect(screen.getByTestId("result-best")).toHaveTextContent("Your best: 1:02");
    expect(screen.queryByLabelText("Wins so far")).not.toBeInTheDocument();
  });
});

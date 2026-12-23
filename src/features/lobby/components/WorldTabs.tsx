import { keepFocus } from "@/shared/utils/keepFocus";
import { useEffect, useRef } from "react";
import { cn } from "@/shared/utils/cn";
import type { WorldTabView } from "@/features/lobby/types/lobby.types";

export interface WorldTabsProps {
  worlds: readonly WorldTabView[];
  onSelect: (worldId: string) => void;
}

/**
 * The World row (owner pick A, world-switcher Q1): one tab per world that has levels, each with
 * its theme's sky colour as a mark. Left / right on the row step the world through the lobby
 * reducer; a click picks a tab. The picked tab scrolls into view like the level strip's card.
 */
export const WorldTabs = ({ worlds, onSelect }: WorldTabsProps) => {
  const tabsRef = useRef<HTMLDivElement>(null);
  const pickedId = worlds.find((world) => world.picked)?.id;
  useEffect(() => {
    const picked = tabsRef.current?.querySelector<HTMLElement>("[aria-pressed='true']");
    picked?.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [pickedId]);

  return (
    <div
      ref={tabsRef}
      className="flex w-full gap-2 overflow-x-auto px-1 py-1 contain-inline-size"
      data-testid="lobby-world-tabs"
    >
      {worlds.map((world) => (
        <button
          key={world.id}
          type="button"
          aria-pressed={world.picked}
          aria-disabled={world.peopleOnly || undefined}
          data-testid={`lobby-world-tab-${world.id}`}
          onMouseDown={keepFocus}
          onClick={() => onSelect(world.id)}
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-full border-2 border-border px-3 py-1 text-sm font-semibold transition-colors duration-(--duration-fast)",
            world.peopleOnly && "cursor-default text-muted-foreground",
            world.picked && "border-foreground bg-card elevation-md"
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "size-3 rounded-full border-2 border-foreground",
              world.peopleOnly && "opacity-40 grayscale"
            )}
            // The world's colour is data (its theme's sky), not a design token.
            style={{ backgroundColor: world.color }}
          />
          {world.label}
          {world.peopleOnly && <span className="font-normal">· People only</span>}
        </button>
      ))}
    </div>
  );
};

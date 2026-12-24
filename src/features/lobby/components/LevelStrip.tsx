import { keepFocus } from "@/shared/utils/keepFocus";
import { useEffect, useRef } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/shared/utils/cn";
import { LevelThumbnail } from "@/features/level/api/levelApi";
import type { LevelLibraryEntry, LevelMemoryState } from "@/features/level-file/api/levelFileApi";

/** The chip on an imported level's card (owner pick: the thumbnail strip, 2026-11-18). */
export const MEMORY_CHIP: Record<LevelMemoryState, { label: string; tone: string }> = {
  copy: { label: "Saved copy", tone: "text-muted-foreground" },
  linked: { label: "Linked", tone: "text-success" },
  updated: { label: "Updated", tone: "text-success" },
  needsPermission: { label: "Relink", tone: "text-warning" },
  missing: { label: "File missing", tone: "text-warning" },
};

/** On a level computers still play badly (owner, lobby-computers D4). */
const PEOPLE_ONLY_CHIP = { label: "People only", tone: "text-foreground" };

export interface LevelStripProps {
  entries: readonly LevelLibraryEntry[];
  selectedId: string | null;
  /** People-only levels while a computer has joined: greyed out, and a tap does nothing. */
  blockedIds: ReadonlySet<string>;
  onSelect: (id: string) => void;
  onLoad: () => void;
}

const CARD =
  "flex w-36 shrink-0 snap-center flex-col gap-1 rounded-xl border-2 border-transparent p-1.5 text-left transition-transform duration-(--duration-fast)";

/** The note over a card's picture: people-only, or how an import is remembered. */
const chipOf = ({ memory }: LevelLibraryEntry, blocked: boolean) => {
  if (blocked) return PEOPLE_ONLY_CHIP;
  return memory ? MEMORY_CHIP[memory] : null;
};

/** One level's card; nothing while its file has not loaded. */
const LevelCard = ({
  entry,
  picked,
  blocked,
  onSelect,
}: {
  entry: LevelLibraryEntry;
  picked: boolean;
  blocked: boolean;
  onSelect: (id: string) => void;
}) => {
  const { level } = entry;
  if (!level) return null;
  const chip = chipOf(entry, blocked);
  const dimmed = blocked && "opacity-40 grayscale";
  return (
    <button
      type="button"
      aria-pressed={picked}
      aria-disabled={blocked || undefined}
      data-testid={`lobby-level-card-${entry.id}`}
      onMouseDown={keepFocus}
      onClick={() => onSelect(entry.id)}
      className={cn(
        CARD,
        blocked && "cursor-default",
        picked && "-translate-y-1 border-foreground bg-card elevation-md"
      )}
    >
      <span className="relative block">
        <LevelThumbnail
          level={level}
          className={cn("block aspect-[16/10] w-full rounded-lg", dimmed)}
        />
        {chip && (
          <span
            className={cn(
              "absolute top-1 left-1 rounded-full border-2 border-foreground bg-card px-2 text-xs font-semibold",
              chip.tone
            )}
            data-testid={`lobby-level-chip-${entry.id}`}
          >
            {chip.label}
          </span>
        )}
      </span>
      <span className={cn("text-sm leading-tight font-semibold", dimmed)}>{level.meta.title}</span>
      <span className="text-xs text-muted-foreground">
        {entry.origin === "imported" ? "Your level" : (level.meta.author ?? "Built-in")}
      </span>
    </button>
  );
};

/**
 * The level picker as a strip of thumbnail cards: built-ins first, then the imported levels,
 * then a "Load level" card. The picked card lifts and scrolls into view; an imported card shows
 * how it is remembered. Left / right on the row still cycles the pick (the lobby reducer).
 */
export const LevelStrip = ({
  entries,
  selectedId,
  blockedIds,
  onSelect,
  onLoad,
}: LevelStripProps) => {
  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const picked = stripRef.current?.querySelector<HTMLElement>("[aria-pressed='true']");
    picked?.scrollIntoView?.({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [selectedId]);

  return (
    <div
      ref={stripRef}
      // contain-inline-size: the cards never size the strip (or the lobby around it), so a long
      // library scrolls inside the strip instead of widening the page.
      className="flex w-full snap-x gap-3 overflow-x-auto px-1 pt-2 pb-3 contain-inline-size"
      data-testid="lobby-level-strip"
    >
      {entries.map((entry) => (
        <LevelCard
          key={entry.id}
          entry={entry}
          picked={entry.id === selectedId}
          blocked={blockedIds.has(entry.id)}
          onSelect={onSelect}
        />
      ))}
      <button
        type="button"
        onMouseDown={keepFocus}
        onClick={onLoad}
        className={CARD}
        data-testid="lobby-level-card-load"
      >
        <span className="flex aspect-[16/10] w-full items-center justify-center gap-1 rounded-lg border-2 border-dashed border-border font-semibold text-muted-foreground">
          <Plus aria-hidden="true" className="size-4" />
          Load level
        </span>
        <span className="text-xs text-muted-foreground">or drop a file anywhere</span>
      </button>
    </div>
  );
};

/** Public seam of the bot-soak feature: headless bot rounds and their report (`scripts/bot-soak.mjs`). */
import { parseLevelFile } from "@/features/level-file/api/levelFileApi";
import { playSoakRound, type SoakRoundArgs } from "@/features/bot-soak/services/soakRound";
import type { RoundResult } from "@/features/bot-soak/types/botSoak.types";

export { soakReport } from "@/features/bot-soak/services/soakReport";
export type { RoundResult } from "@/features/bot-soak/types/botSoak.types";

/** Plays one round on a level file's text. */
export function playLevelText(text: string, args: Omit<SoakRoundArgs, "level">): RoundResult {
  const parsed = parseLevelFile(text);
  if (!parsed.ok) throw new Error("The level file does not import");
  return playSoakRound({ ...args, level: parsed.level });
}

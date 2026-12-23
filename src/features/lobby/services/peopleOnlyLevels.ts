/**
 * Built-in levels computers play badly (measured by the bot soak): greyed out while a computer has
 * joined (owner, lobby-computers D4). None since bot-levels; add a line here to close a level to
 * computers again. By the level file's `data-level-id`.
 */
export const PEOPLE_ONLY_LEVELS: ReadonlySet<string> = new Set<string>([]);

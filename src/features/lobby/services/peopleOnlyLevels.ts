/**
 * Built-in levels computers still play badly (measured by the bot soak): greyed out while a
 * computer has joined (owner, lobby-computers D4). Temporary: delete a line here to open that
 * level to computers again. By the level file's `data-level-id`. What each still
 * misses: `bot-soak/README.md`.
 */
export const PEOPLE_ONLY_LEVELS: ReadonlySet<string> = new Set(["bobsled-run", "crystal-gap"]);

import type { GameTunables } from "@/shared/types/gameTunables.types";
import { STREAM_LIMITS } from "@/features/streams/api/streamsApi";

/** Level-prompt lines for streams (planet-decor D8), with the numbers the game runs on. Pure. */

/** The `stream` row of the roles table. */
export const streamRoleRow = (): string =>
  '| `stream` | `<path>` | ≥ 0 | A river through the air that carries players, crates and balls along its line (§ Streams). `stroke-width` = its width, `data-color`, `data-speed`. `fill="none"`. |';

/** The "Streams" subsection of § 3. */
export function renderStreams({ world, player }: GameTunables): string {
  const { width, speed, defaultColor } = STREAM_LIMITS;
  const { stream } = world;
  return [
    "### Streams (optional)",
    "",
    "A river through the open air: a way to travel and a place to fight. The game draws foam and arrows running along it.",
    "",
    '- One `<path data-role="stream">` per river, one unbroken line, drawn in the direction it flows. `M L H V C S Q T A Z` all work. End with `Z` for a loop; an open one lets go of its riders at its end, at full speed.',
    `- It carries players at \`${stream.speed}\` units/s (running is \`${player.runSpeed}\`). \`data-speed\` multiplies that (\`${speed.min}\`–\`${speed.max}\`, default \`${speed.fallback}\`). \`stroke-width\` \`${width.min}\`–\`${width.max}\`, default \`${width.fallback}\`. \`data-color\`: a colour from § 4 (default \`${defaultColor}\`; \`milk\` is a pale one).`,
    "- Players get in by jumping or falling into it. They get out with a jump, a headbutt or crouch (drop through); a hard hit knocks them out. Weapon crates and balls that fall in float along, slower than players; bombs and rockets go straight through.",
    "- Keep its middle `85`–`120` above the ground where players should get in: high enough to run under, low enough to jump into.",
    "- Smooth, wide bends (radius `100` or more). Nothing solid in its way: keep trees, sweets and platforms at least half its width plus `20` from its line.",
    "- On a planet level it is the way from planet to planet: a loop past each planet's surface. Keep it far from a drain; the game leaves out a stream that runs past one.",
    "- Put `point-orb`s right on its line, and a `drop` point straight above it, so weapons float by.",
    "- One or two per level.",
    "",
    "```svg",
    `<path data-role="stream" data-color="milk" d="M 300 300 C 500 200 700 200 900 300 S 1300 400 1500 300" fill="none" stroke="#e4d9f7" stroke-width="${width.fallback}" />`,
    "```",
  ].join("\n");
}

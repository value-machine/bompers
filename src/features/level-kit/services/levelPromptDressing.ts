import {
  FACE_KIND,
  FACE_MOODS,
  exportDressingCatalog,
} from "@/features/ground-dressing/api/groundDressingApi";

/**
 * Level-prompt lines for what lies on the ground (planet-decor D1): generated from the pattern
 * list, so a new pattern shows up in the prompt with no prompt edit. Pure.
 */
const code = (text: string): string => `\`${text}\``;

const kinds = (): string =>
  [...exportDressingCatalog().map(({ id }) => id), FACE_KIND].map(code).join(", ");

/** The `dressing` row of the roles table. */
export const dressingRoleRow = (): string =>
  `| \`dressing\` | \`<circle>\`, \`<rect>\` | ≥ 0 | Looks lying on the ground, nobody collides with them (§ Dressing): \`data-kind\` (${kinds()}). A circle dresses the rim of the round terrain it lies on, a rect the top edge of a platform. \`fill="none"\`. |`;

/** The "Dressing" subsection of § 3. */
export function renderDressing(): string {
  return [
    "### Dressing (optional)",
    "",
    "Gives ground a character of its own: an iced donut, a cookie, a strawberry, a field with a face. It is only drawn: players run over it, and each small piece goes when a blast or fire takes the ground from under it.",
    "",
    '- One element per pattern, after the terrain it lies on: `<circle data-role="dressing">` with the same `cx`, `cy` and `r` as a round terrain shape (every side of a planet, underneath too), or `<rect data-role="dressing">` whose top edge is the top of a platform (`height` = how deep the pattern may go).',
    "- Lay several on one shape for more: later ones lie on top (icing first, then sprinkles).",
    "- `data-kind`, REQUIRED:",
    ...exportDressingCatalog().map(
      ({ id, looksLike, defaultColor }) =>
        `  - ${code(id)}: ${looksLike} (default colour ${code(defaultColor)}).`
    ),
    `  - ${code(FACE_KIND)} (circle only): a face that fills the circle. Its eyes follow the nearest player and it winces when a blast hits its ground. \`data-mood\`: ${FACE_MOODS.map(code).join(", ")} (sleepy wakes when a player is close). Put it on a planet's unbreakable core, a little larger than the core, with \`data-color\` = the core's colour. Use light colours: the lines are dark.`,
    "- `data-color`: optional, a colour from § 4. `data-seed`: optional whole number, for another arrangement.",
    '- `data-arc="from to"`: optional, circles only: only that part of the rim, in degrees clockwise from the top (`"-40 40"` = a crown on top).',
    "- Not on moving parts.",
    "",
    "```svg",
    '<circle data-role="terrain" data-material="earth" data-color="cardboard" cx="460" cy="570" r="190" fill="#c99a62" />',
    '<circle data-role="terrain" data-material="stone" data-color="cream" cx="460" cy="570" r="95" fill="#f1d9b8" />',
    '<circle data-role="dressing" data-kind="icing" data-color="rose" cx="460" cy="570" r="190" fill="none" />',
    '<circle data-role="dressing" data-kind="sprinkles" data-color="rose" cx="460" cy="570" r="190" fill="none" />',
    '<circle data-role="dressing" data-kind="face" data-mood="happy" data-color="cream" cx="460" cy="570" r="100" fill="none" />',
    "```",
  ].join("\n");
}

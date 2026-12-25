import type {
  AttackId,
  AttackTally,
  RoundProblem,
  RoundResult,
} from "@/features/bot-soak/types/botSoak.types";

/** Sums many bot rounds into the balance and trouble tables (markdown). */

/** `lost` findings written out; every other finding is always listed. */
const MAX_LOST_LISTED = 25;

const sum = (values: readonly number[]): number => values.reduce((total, n) => total + n, 0);
const per = (total: number, count: number): string =>
  count > 0 ? (total / count).toFixed(2) : "–";

const table = (head: readonly string[], rows: readonly (readonly (string | number)[])[]): string =>
  [head, head.map(() => "---"), ...rows].map((row) => `| ${row.join(" | ")} |`).join("\n");

function mergeAttacks(rounds: readonly RoundResult[]): Map<AttackId, AttackTally> {
  const merged = new Map<AttackId, AttackTally>();
  for (const round of rounds) {
    for (const [id, tally] of Object.entries(round.attacks) as [AttackId, AttackTally][]) {
      const total = merged.get(id) ?? { hits: 0, damage: 0, knockouts: 0, knockedOff: 0 };
      merged.set(id, {
        hits: total.hits + tally.hits,
        damage: total.damage + tally.damage,
        knockouts: total.knockouts + tally.knockouts,
        knockedOff: total.knockedOff + tally.knockedOff,
      });
    }
  }
  return merged;
}

const pickupsOf = (rounds: readonly RoundResult[], id: AttackId): number =>
  sum(rounds.map((round) => round.pickups[id as keyof RoundResult["pickups"]] ?? 0));

function attackTable(rounds: readonly RoundResult[]): string {
  const attacks = mergeAttacks(rounds);
  // A weapon that was taken but never hurt anyone is a result too.
  for (const id of rounds.flatMap((round) => Object.keys(round.pickups) as AttackId[])) {
    if (!attacks.has(id)) attacks.set(id, { hits: 0, damage: 0, knockouts: 0, knockedOff: 0 });
  }
  const rows = [...attacks]
    .sort(([, a], [, b]) => b.damage - a.damage)
    .map(([id, tally]) => {
      const pickups = pickupsOf(rounds, id);
      const out = tally.knockouts + tally.knockedOff;
      const cells = [id, tally.hits, tally.damage, tally.knockouts, tally.knockedOff];
      return [...cells, pickups || "–", per(tally.damage, pickups), per(out, pickups)];
    });
  const head = ["attack", "hits", "damage", "knockouts", "knocked off", "pickups"];
  return table([...head, "damage / pickup", "KO + off / pickup"], rows);
}

/** Average gap between the best and the worst score of a round. */
const averageGap = (rounds: readonly RoundResult[]): string =>
  per(sum(rounds.map(({ scores }) => Math.max(...scores) - Math.min(...scores))), rounds.length);

function levelTable(rounds: readonly RoundResult[]): string {
  const levels = [...new Set(rounds.map((round) => round.levelId))];
  const rows = levels.map((levelId) => {
    const own = rounds.filter((round) => round.levelId === levelId);
    const n = own.length;
    const of = (value: (round: RoundResult) => number): string => per(sum(own.map(value)), n);
    const problems = own.flatMap((round) => round.problems);
    const count = (kind: RoundProblem["kind"]): number =>
      problems.filter((problem) => problem.kind === kind).length;
    const damage = (round: RoundResult) =>
      sum(Object.values(round.attacks).map((tally) => tally.damage));
    return [
      own[0]?.survival ? `${levelId} (survival)` : levelId,
      n,
      of(damage),
      of((round) => sum(Object.values(round.pickups))),
      of((round) => round.points.orbs),
      of((round) => round.points.knockouts),
      of((round) => round.alone.falls),
      of((round) => round.alone.crushes),
      of((round) => sum(round.scores) / round.scores.length),
      averageGap(own),
      `${count("stuck")} / ${count("lost")} / ${problems.length - count("stuck") - count("lost")}`,
    ];
  });
  return table(
    [
      "level (per round)",
      "rounds",
      "damage",
      "weapon pickups",
      "orb points",
      "KO points",
      "falls alone",
      "crushed alone",
      "score / bot",
      "score gap",
      "stuck / lost / other",
    ],
    rows
  );
}

/** How often a versus round tied at 0:00, and how its one-heart duel went. */
function duelLine(versus: readonly RoundResult[]): string {
  const duels = versus.flatMap(({ duel }) => duel ?? []);
  if (duels.length === 0) return `Tied at 0:00: 0 of ${versus.length} rounds.`;
  const seconds = duels.map((duel) => duel.seconds);
  const restarted = duels.filter((duel) => duel.restarts > 0).length;
  const draws = duels.filter((duel) => duel.winners > 1).length;
  const [mean, longest] = [per(sum(seconds), duels.length), Math.max(...seconds).toFixed(1)];
  return `Tied at 0:00: ${duels.length} of ${versus.length} rounds. Their duels took ${mean} s on average, ${longest} s at most; ${restarted} started again after a double knockout, ${draws} ended in a draw.`;
}

/** Everything that points at the game first and in full, then the bot's own way-finding. */
function problemList(rounds: readonly RoundResult[]): string {
  const found = rounds.flatMap((round) =>
    round.problems.map(({ kind, atSeconds, slot, detail }) => {
      const who = slot === null ? "" : ` blob ${slot}`;
      const where = `${round.levelId} seed ${round.seed} · ${atSeconds.toFixed(1)} s${who}`;
      return { kind, line: `- ${kind} · ${where} · ${detail}` };
    })
  );
  if (found.length === 0) return "None.";
  const lost = found.filter(({ kind }) => kind === "lost");
  const more = lost.length - MAX_LOST_LISTED;
  return [
    ...found.filter(({ kind }) => kind !== "lost"),
    ...lost.slice(0, MAX_LOST_LISTED),
    ...(more > 0 ? [{ line: `- … and ${more} more \`lost\`` }] : []),
  ]
    .map(({ line }) => line)
    .join("\n");
}

/** The whole report. Survival scores seconds, so its rounds stay out of the attack totals. */
export function soakReport(rounds: readonly RoundResult[]): string {
  const versus = rounds.filter((round) => !round.survival);
  const survival = rounds.filter((round) => round.survival);
  const orbs = sum(versus.map((round) => round.points.orbs));
  const knockouts = sum(versus.map((round) => round.points.knockouts));
  return [
    "Bots are not people: read this as a hint, not as proof.",
    `## Attacks, versus levels (${versus.length} rounds)`,
    attackTable(versus),
    `Points from orbs: ${orbs}. Points from knockouts: ${knockouts}.`,
    duelLine(versus),
    ...(survival.length > 0
      ? [`## Attacks, survival levels (${survival.length} rounds)`, attackTable(survival)]
      : []),
    "## Levels",
    levelTable(rounds),
    "## Problems",
    problemList(rounds),
  ].join("\n\n");
}

import type { PlayerInput, PlayerInputs } from "@/shared/types/gameInput.types";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { playersInPlay, type GameState } from "@/features/match/api/matchApi";
import type { RoundProblem } from "@/features/bot-soak/types/botSoak.types";

/**
 * Watches a round for states it should never reach: a number that is not finite, and a blob that
 * keeps pushing its stick or jump for long without getting anywhere.
 */

/** A blob that stays within this distance is in the same place. */
const SAME_PLACE = 48;
/** Seconds of trying in the same place that count as stuck. */
export const STUCK_SECONDS = 10;

/** A blob that never got faster than this while trying is held; faster, it only finds no way. */
const HELD_SPEED = 150;
const SETTLE_SECONDS = 1;

interface Stay {
  at: Vec2;
  /** Fastest it got while trying, after `SETTLE_SECONDS`: the speed it arrived with is no sign. */
  topSpeed: number;
  tryingSeconds: number;
  reported: boolean;
}

/** Blobs, rockets, balls and wheels, with a name for the finding. */
const bodiesOf = (state: GameState) => [
  ...state.players.map((p) => ({
    name: `blob ${p.slot}`,
    slot: p.slot,
    values: [p.x, p.y, p.vx, p.vy],
  })),
  ...state.combat.rockets.map((r) => ({
    name: `rocket ${r.id}`,
    slot: r.ownerSlot,
    values: [r.x, r.y, r.dirX, r.dirY],
  })),
  ...state.physicsObjects.objects.map((o) => ({
    name: o.id,
    slot: null,
    values: [o.x, o.y, o.vx, o.vy],
  })),
];

/** The first body with a position or speed that is NaN or infinite. */
export function findNotFinite(state: GameState): RoundProblem | null {
  const broken = bodiesOf(state).find((body) => !body.values.every(Number.isFinite));
  if (!broken) return null;
  const detail = `${broken.name}: ${broken.values.join(", ")}`;
  return { kind: "not-finite", atSeconds: state.timeSeconds, slot: broken.slot, detail };
}

const isTrying = (input: PlayerInput | undefined): boolean =>
  input !== undefined && (input.moveX !== 0 || input.jump);

/** Call once per step with the inputs that step used; returns blobs newly found stuck or lost. */
export function createStuckWatch(): (
  state: GameState,
  inputs: PlayerInputs,
  dt: number
) => RoundProblem[] {
  const stays = new Map<number, Stay>();
  return (state, inputs, dt) => {
    const inPlay = playersInPlay(state);
    for (const slot of stays.keys()) {
      if (!inPlay.some((player) => player.slot === slot)) stays.delete(slot);
    }
    return inPlay.flatMap((player): RoundProblem[] => {
      const { slot, x, y } = player;
      const stay = stays.get(slot);
      if (!stay || Math.hypot(x - stay.at.x, y - stay.at.y) > SAME_PLACE) {
        stays.set(slot, { at: { x, y }, topSpeed: 0, tryingSeconds: 0, reported: false });
        return [];
      }
      if (isTrying(inputs[slot])) stay.tryingSeconds += dt;
      if (stay.tryingSeconds > SETTLE_SECONDS) {
        stay.topSpeed = Math.max(stay.topSpeed, Math.hypot(player.vx, player.vy));
      }
      if (stay.reported || stay.tryingSeconds < STUCK_SECONDS) return [];
      stay.reported = true;
      const where = `at ${Math.round(x)},${Math.round(y)}, ${player.grounded ? "grounded" : "in the air"}`;
      const kind = stay.topSpeed < HELD_SPEED ? "stuck" : "lost";
      return [{ kind, atSeconds: state.timeSeconds, slot, detail: where }];
    });
  };
}

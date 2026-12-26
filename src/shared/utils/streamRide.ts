import type { PlayerInput } from "@/shared/types/gameInput.types";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import { toBody } from "@/shared/utils/localDown";
import { flowOf, grabShare, streamAt } from "@/shared/utils/streams";
import type { LocalDown } from "@/shared/types/localDown.types";
import type { StreamHold } from "@/shared/types/stream.types";

/**
 * A blob in a stream (planet-decor D8). It is carried when it comes into one in the air. Out again:
 * a jump, a headbutt, or crouch to drop through; a hit that makes it roll knocks it out. A blob with
 * its feet on the ground stays where it stands. Whoever something solid stops in one drops out of
 * it after a moment, so nobody is ever stuck in the flow.
 */

/** What of a blob the ride reads and writes. */
export interface StreamRider {
  vx: number;
  vy: number;
  facing: number;
  down: LocalDown;
  gravityScale: number;
  jumpRising: boolean;
  airCarrySpeed: number;
  landCount: number;
  lastLandingSpeed: number;
  stream?: StreamHold;
}

/** What the flow does to a blob this step. */
export interface BodyFlow {
  /** Where the stream takes the blob, in the blob's own upright frame, units / s. */
  velocity: Vec2;
  grip: number;
}

/** Is a stream carrying this blob? */
export const isCarried = (player: StreamRider): boolean => (player.stream?.grip ?? 0) > 0;

/** Out of the stream at least this long, or getting back in is no new splash. */
const SPLASH_GAP_SECONDS = 0.15;

const OUT: StreamHold = {
  grip: 0,
  outSeconds: 1,
  stalledSeconds: 0,
  releaseSeconds: 0,
  catchCount: 0,
};

/** Something solid holds the blob still in the flow (slower than this share of it). */
const STALL_SHARE = 0.2;

/** What carries the blob this step, or null. Keeps `player.stream` up to date. */
export function bodyFlow(
  player: StreamRider,
  /** Its centre, or null while nothing may carry it (feet on the ground, crouch, a roll, a dive). */
  at: Vec2 | null,
  { tunables, dt }: { tunables: GameTunables; dt: number }
): BodyFlow | null {
  const { world } = tunables;
  if (!world.streams?.length) return null;
  const was = player.stream ?? OUT;
  const releaseSeconds = Math.max(0, was.releaseSeconds - dt);
  const pull = at && releaseSeconds === 0 ? streamAt(world, at) : null;
  if (!pull) {
    player.stream = { ...was, grip: 0, outSeconds: was.outSeconds + dt, releaseSeconds };
    return null;
  }
  const flow = flowOf(pull, world);
  const stalledSeconds = isStalled(player, flow) ? was.stalledSeconds + dt : 0;
  if (stalledSeconds >= world.stream.stallSeconds) {
    player.stream = {
      ...was,
      grip: 0,
      stalledSeconds: 0,
      releaseSeconds: world.stream.releaseSeconds,
    };
    return null;
  }
  player.stream = { ...was, grip: pull.grip, outSeconds: 0, stalledSeconds, releaseSeconds };
  if (was.outSeconds >= SPLASH_GAP_SECONDS) splash(player, player.stream);
  return { velocity: toBody(player.down, flow), grip: pull.grip };
}

const isStalled = ({ vx, vy }: StreamRider, flow: Vec2): boolean =>
  Math.hypot(vx, vy) < Math.hypot(flow.x, flow.y) * STALL_SHARE;

/** Getting in is a soft landing: the same squash and sound, by the speed it came in with. */
function splash(player: StreamRider, hold: StreamHold): void {
  hold.catchCount += 1;
  player.landCount += 1;
  player.lastLandingSpeed = Math.hypot(player.vx, player.vy);
}

/** The blob takes on the flow, with its own swimming to the side on top. */
export function carryBlob(
  player: StreamRider,
  input: PlayerInput,
  { flow, tunables, dt }: { flow: BodyFlow; tunables: GameTunables; dt: number }
): void {
  const { world } = tunables;
  if (input.moveX !== 0) player.facing = input.moveX > 0 ? 1 : -1;
  const share = grabShare(flow.grip, world, dt);
  const target = flow.velocity.x + input.moveX * world.stream.swimSpeed;
  player.vx += (target - player.vx) * share;
  const targetY = flow.velocity.y + (input.moveY ?? 0) * world.stream.swimSpeed;
  player.vy += (targetY - player.vy) * share;
  player.vy += player.down.strength * player.gravityScale * (1 - flow.grip) * dt;
  player.jumpRising = false;
  player.airCarrySpeed = 0;
}

/** A jump out of a stream keeps the flow's speed, and nothing takes the blob back for a moment. */
export function leaveStream(player: StreamRider, { world }: GameTunables): void {
  if (!player.stream || player.stream.grip === 0) return;
  const { releaseSeconds } = world.stream;
  player.stream = { ...player.stream, grip: 0, releaseSeconds };
  player.airCarrySpeed = Math.abs(player.vx);
}

/**
 * Which half of the helmet a computer's antenna stands on (lobby-computers D3). The weapon barrel
 * turns about the middle of the same helmet, so the antenna keeps to the half the barrel does not
 * point at and swings over when the aim crosses to its side: both stay readable.
 */
export interface AntennaSide {
  /** The side it is heading for, and where it is now: −1 left … 1 right. */
  target: -1 | 1;
  at: number;
  lastMs: number | null;
}

/** The aim has to lean this far (cosine) over the middle before the antenna changes sides. */
const CROSSED = 0.12;
/** Seconds from one side to the other. */
const SWING_SECONDS = 0.14;

export const createAntennaSide = (): AntennaSide => ({ target: 1, at: 1, lastMs: null });

export interface AntennaFrame {
  /** The barrel's angle on the helmet, radians (0 = right). */
  aimAngle: number;
  /** A rolling helmet spins under the aim: the antenna just goes round with it. */
  rolling: boolean;
  nowMs: number;
}

/** Moves the antenna for this frame and returns where it is, −1 … 1. */
export function stepAntennaSide(side: AntennaSide, frame: AntennaFrame): number {
  const across = Math.cos(frame.aimAngle);
  if (!frame.rolling && across * side.target > CROSSED) side.target = across > 0 ? -1 : 1;
  // The first frame it is simply there.
  const seconds = side.lastMs === null ? Infinity : Math.max(0, frame.nowMs - side.lastMs) / 1000;
  const step = (2 * seconds) / SWING_SECONDS;
  side.at += Math.max(-step, Math.min(step, side.target - side.at));
  side.lastMs = frame.nowMs;
  return side.at;
}

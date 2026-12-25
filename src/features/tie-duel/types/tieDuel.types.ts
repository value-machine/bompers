/** A versus round that went on after a tie at 0:00, for the blobs that shared the lead. */
export interface TieDuelState {
  /** The blobs in this bout, one heart each. Everyone else is out of play. */
  slots: readonly number[];
  /** Sim time the clock ran out and the duel was called. */
  startedAt: number;
  /** Bouts so far: 1, and one more for every restart after the last blobs went out together. */
  bouts: number;
  /** Sim time this bout was called. */
  boutAt: number;
  /** Combat's last event `seq` before this bout: only later knockouts count. */
  afterSeq: number;
  /** Slot → sim time it went out in this bout. */
  outAt: Map<number, number>;
}

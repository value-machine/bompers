/** A versus round that went on after a tie at 0:00, for the blobs that shared the lead. */
export interface TieDuelState {
  /** The tied blobs, one heart each. Everyone else is out of play. */
  slots: readonly number[];
  /** Sim time the clock ran out and the duel was called. */
  startedAt: number;
  /** Combat's last event `seq` before the duel: only later knockouts count. */
  afterSeq: number;
  /** Slot → sim time it went out. */
  outAt: Map<number, number>;
}

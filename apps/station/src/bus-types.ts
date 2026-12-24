/** One request, one reply. Rejects when the node doesn't answer. */
export interface Bus {
  request(addr: number, cmd: number, payload?: ArrayLike<number>): Promise<Uint8Array>;
  /** Broadcasts and other things nobody answers */
  send(addr: number, cmd: number, payload?: ArrayLike<number>): Promise<void>;
  readonly ok: boolean;
  /** The far end already looks twice before it says that an umbrella has gone */
  readonly sure?: boolean;
  /** Milliseconds since this slot last changed, where the bus knows it even for the time nobody was listening */
  age?(addr: number): number | null;
  close(): void;
}

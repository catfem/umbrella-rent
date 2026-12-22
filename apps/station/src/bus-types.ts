/** One request, one reply. Rejects when the node doesn't answer. */
export interface Bus {
  request(addr: number, cmd: number, payload?: ArrayLike<number>): Promise<Uint8Array>;
  /** Broadcasts and other things nobody answers */
  send(addr: number, cmd: number, payload?: ArrayLike<number>): Promise<void>;
  readonly ok: boolean;
  close(): void;
}

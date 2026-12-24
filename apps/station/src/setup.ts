import { ADDR_BROADCAST, ADDR_UNASSIGNED, Cmd, Light } from '@ckasa/core';
import type { Bus } from './bus-types.ts';

/** Stops the blinking. */
export const endSetup = (bus: Bus): Promise<void> => bus.send(ADDR_BROADCAST, Cmd.SetupBegin, [0]);

export type SetupStep = { s: 'press' | 'again' | 'done'; slot: number };

/**
 * Number the slots after building the station. Every slot blinks; press the switch at the back of
 * each throat from left to right, and each one takes the next number. Swapping a broken slot later
 * is the same with one number. `tell` hears what to ask for next.
 */
export async function setupSlots(bus: Bus, numbers: number[], tell: (step: SetupStep) => void, stop?: AbortSignal): Promise<void> {
  const seen = new Set<string>();
  await bus.send(ADDR_BROADCAST, Cmd.SetupBegin, [1]);
  for (const slot of numbers) {
    tell({ s: 'press', slot });
    while (!stop?.aborted) {
      let mac: Uint8Array;
      try {
        // Only a slot whose switch has just been pressed answers here
        mac = await bus.request(ADDR_UNASSIGNED, Cmd.Info);
      } catch {
        await new Promise((r) => setTimeout(r, 60));
        continue;
      }
      const id = Array.from(mac.slice(0, 6), (b) => b.toString(16).padStart(2, '0')).join(':');
      if (mac.length < 6 || seen.has(id)) continue;
      await bus.send(ADDR_BROADCAST, Cmd.Assign, [...mac.slice(0, 6), slot]);
      await new Promise((r) => setTimeout(r, 150));
      try {
        await bus.request(slot, Cmd.Light, [Light.Thanks]);
      } catch {
        tell({ s: 'again', slot });
        continue;
      }
      seen.add(id);
      tell({ s: 'done', slot });
      break;
    }
  }
  await endSetup(bus);
}

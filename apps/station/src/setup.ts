import { ADDR_BROADCAST, ADDR_UNASSIGNED, Cmd, Light } from '@ckasa/core';
import type { Bus } from './bus-types.ts';

/** Stops the blinking. */
export const endSetup = (bus: Bus): Promise<void> => bus.send(ADDR_BROADCAST, Cmd.SetupBegin, [0]);

/**
 * Number the slots after building the station. Every slot blinks; press the switch at the back of
 * each throat from left to right, and each one takes the next number. Swapping a broken slot later
 * is the same: `ckasa-station setup --only 3`, then press that slot.
 */
export async function setupSlots(bus: Bus, numbers: number[], say: (m: string) => void): Promise<void> {
  const seen = new Set<string>();
  await bus.send(ADDR_BROADCAST, Cmd.SetupBegin, [1]);
  for (const no of numbers) {
    say(`Press the switch at the back of slot ${no}...`);
    for (;;) {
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
      await bus.send(ADDR_BROADCAST, Cmd.Assign, [...mac.slice(0, 6), no]);
      await new Promise((r) => setTimeout(r, 150));
      try {
        await bus.request(no, Cmd.Light, [Light.Thanks]);
      } catch {
        say('  It did not take the number, press it again.');
        continue;
      }
      seen.add(id);
      say(`  Slot ${no} is ${id}`);
      break;
    }
  }
  await endSetup(bus);
  say('Done.');
}

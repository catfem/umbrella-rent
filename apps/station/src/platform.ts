/** Swapped for a pure JS version in the in-browser demo. */
import { createHmac, randomUUID } from 'node:crypto';

export const hmacHex = (key: string, data: string): string => createHmac('sha256', key).update(data).digest('hex');
export const uuid = (): string => randomUUID();

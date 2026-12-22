import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs';
import { dirname } from 'node:path';
import type { OutboxStore, QueuedEvent } from './link.ts';

/** Survives pulling the plug mid-write: the old file stays until the new one is safely on disk. */
export function fileStore(path: string, log: (m: string) => void = console.error): OutboxStore {
  mkdirSync(dirname(path), { recursive: true });
  let last = '[]';
  return {
    load() {
      if (!existsSync(path)) return [];
      try {
        const events = JSON.parse(readFileSync(path, 'utf8')) as QueuedEvent[];
        return Array.isArray(events) ? events : [];
      } catch {
        renameSync(path, `${path}.damaged-${Date.now()}`);
        log('the event queue was unreadable and has been set aside');
        return [];
      }
    },
    save(events) {
      const text = JSON.stringify(events);
      if (text === last) return;
      const tmp = `${path}.tmp`;
      const fd = openSync(tmp, 'w', 0o600);
      try {
        writeSync(fd, text);
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      renameSync(tmp, path);
      last = text;
    },
  };
}

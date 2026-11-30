import type { EventLogEntry } from '@neon/contracts';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export interface LogStore {
  append(entry: EventLogEntry): Promise<void>;
  list(limit?: number): Promise<EventLogEntry[]>;
}

/** Newest-first event log kept in memory and mirrored to a JSON file. */
export class FileLogStore implements LogStore {
  private logs: EventLogEntry[] = [];
  private readonly filePath: string;
  private readonly maxKeep: number;

  constructor(filePath: string, maxKeep = 500) {
    this.filePath = filePath;
    this.maxKeep = maxKeep;
  }

  async load(): Promise<void> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      this.logs = JSON.parse(raw) as EventLogEntry[];
    } catch {
      this.logs = [];
    }
  }

  async append(entry: EventLogEntry): Promise<void> {
    this.logs.unshift(entry);
    if (this.logs.length > this.maxKeep) this.logs.length = this.maxKeep;
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify(this.logs, null, 2), 'utf8');
  }

  async list(limit = 100): Promise<EventLogEntry[]> {
    return this.logs.slice(0, limit);
  }
}

export async function createLogStore(filePath: string): Promise<LogStore> {
  const store = new FileLogStore(filePath);
  await store.load();
  return store;
}

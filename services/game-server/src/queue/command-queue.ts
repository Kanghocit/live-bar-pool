import type { GameCommand, MoneyGunConfig } from '@neon/contracts';

export type QueueDropReason = 'overflow' | 'cooldown' | 'rate_limit';

export interface QueueResult {
  accepted: boolean;
  queued: boolean;
  reason?: QueueDropReason | 'ok';
  command?: GameCommand;
}

export class CommandQueue {
  private queue: GameCommand[] = [];
  private lastByUser = new Map<string, number>();
  private recentTimestamps: number[] = [];
  private draining = false;
  private onDispatch: (cmd: GameCommand) => void;
  private getConfig: () => MoneyGunConfig & { rateLimitPerSecond: number };
  private busyUntil = 0;

  constructor(
    getConfig: () => MoneyGunConfig & { rateLimitPerSecond: number },
    onDispatch: (cmd: GameCommand) => void,
  ) {
    this.getConfig = getConfig;
    this.onDispatch = onDispatch;
  }

  enqueue(command: GameCommand, userKey: string): QueueResult {
    const cfg = this.getConfig();
    const now = Date.now();

    // Rate limit (global)
    this.recentTimestamps = this.recentTimestamps.filter((t) => now - t < 1000);
    if (this.recentTimestamps.length >= cfg.rateLimitPerSecond) {
      return { accepted: false, queued: false, reason: 'rate_limit' };
    }

    // Per-user cooldown
    const last = this.lastByUser.get(userKey) || 0;
    if (now - last < cfg.cooldown) {
      return { accepted: false, queued: false, reason: 'cooldown' };
    }

    if (this.queue.length >= cfg.maxQueueSize) {
      return { accepted: false, queued: false, reason: 'overflow' };
    }

    this.recentTimestamps.push(now);
    this.lastByUser.set(userKey, now);
    this.queue.push(command);
    this.pump();
    return { accepted: true, queued: true, reason: 'ok', command };
  }

  size(): number {
    return this.queue.length;
  }

  clear(): void {
    this.queue = [];
  }

  private pump(): void {
    if (this.draining) return;
    this.draining = true;
    const tick = () => {
      const now = Date.now();
      if (now < this.busyUntil) {
        setTimeout(tick, Math.max(50, this.busyUntil - now));
        return;
      }
      const next = this.queue.shift();
      if (!next) {
        this.draining = false;
        return;
      }
      this.busyUntil = now + (next.durationMs || 1000);
      this.onDispatch(next);
      setTimeout(tick, 50);
    };
    tick();
  }
}

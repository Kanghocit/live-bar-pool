import { randomUUID } from 'node:crypto';
import type {
  InboundEvent,
  GameCommand,
  ServerConfig,
  EventLogEntry,
} from '@neon/contracts';
import { DedupCache } from '../event/dedup.js';
import { isPendingGiftStreak, validateInbound } from '../event/normalize.js';
import { applyGiftProgress, canTakeDj, isCommandChat, matchRule, parseDjChat, parseSwapSkin } from './rules.js';
import { CommandQueue } from '../queue/command-queue.js';
import type { LogStore } from '../db/store.js';
import type { WsHub } from '../websocket/hub.js';
import type { ConfigStore } from '../config/store.js';

export class EventProcessor {
  private dedup = new DedupCache();
  private diamonds = new Map<string, number>();
  /** Lifetime diamonds this session, for the DJ booth. Never spent. */
  private sessionDiamonds = new Map<string, number>();
  private djUserId: string | null = null;
  private queue: CommandQueue;
  private configStore: ConfigStore;
  private logs: LogStore;
  private hub: WsHub;

  constructor(configStore: ConfigStore, logs: LogStore, hub: WsHub) {
    this.configStore = configStore;
    this.logs = logs;
    this.hub = hub;
    this.queue = new CommandQueue(
      () => {
        const c = this.configStore.get();
        return { ...c.moneyGun, rateLimitPerSecond: c.rateLimitPerSecond };
      },
      (cmd) => {
        this.hub.broadcastCommand(cmd);
        void this.log({
          id: randomUUID(),
          at: Date.now(),
          command: cmd,
          result: 'accepted',
          reason: 'dispatched',
        });
      },
    );
  }

  getQueueSize(): number {
    return this.queue.size();
  }

  async process(event: InboundEvent): Promise<EventLogEntry> {
    const invalid = validateInbound(event);
    if (invalid) {
      return this.reject(event, 'rejected', invalid);
    }

    if (this.dedup.isDuplicate(event.eventId)) {
      return this.reject(event, 'dedup', 'duplicate eventId');
    }

    if (event.type === 'gift' && isPendingGiftStreak(event)) {
      return this.reject(event, 'streak_wait', 'waiting for gift streak repeatEnd');
    }

    const config = this.configStore.get();
    if (event.type === 'chat' && event.comment?.trim()) {
      const text = event.comment.trim();
      // Action keywords (hey / bơi / dj / …) already spawn a command — no speech bubble.
      if (!isCommandChat(text, config.mappings)) {
        this.hub.broadcastChat({
          userId: event.userId,
          nickname: event.nickname,
          text: text.slice(0, 120),
          avatar: event.avatar,
          at: Date.now(),
        });
      }
    }
    if (event.type === 'chat') {
      const dj = parseDjChat(event.comment || '');
      if (dj) return this.handleDjChat(event, dj, config.djThreshold);
      if (parseSwapSkin(event.comment || '')) {
        const total = this.sessionDiamonds.get(event.userId) || 0;
        return this.instant(event, this.command(event, 'swap_skin', 0, total), 'swap skin');
      }
    }
    let sessionTotal = this.sessionDiamonds.get(event.userId) || 0;
    if (event.type === 'gift') {
      sessionTotal += event.diamondCount || 0;
      this.sessionDiamonds.set(event.userId, sessionTotal);
      // Wings / title update right away, even if the gift's action waits in the queue or is dropped.
      this.hub.broadcastCommand(this.command(event, 'gift_tier', 0, sessionTotal));
    }
    const matched = matchRule(event, config.mappings);
    if (!matched) {
      return this.reject(event, 'rejected', 'no matching rule');
    }

    let action = matched.action;
    let durationMs = matched.durationMs;
    let progress: number | undefined;
    let progressMax: number | undefined;

    if (matched.action === 'money_gun' && !config.moneyGun.enabled) {
      return this.reject(event, 'disabled', 'money gun disabled');
    }
    // Every gift banks diamonds. Reaching the threshold upgrades it to the money gun;
    // otherwise a gift keeps its own rule (slide / dive) or cheers on the bar floor.
    if (event.type === 'gift' && config.moneyGun.enabled) {
      const threshold = config.moneyGun.giftThreshold;
      const banked = applyGiftProgress(this.diamonds.get(event.userId) || 0, event.diamondCount || 0, threshold);
      this.diamonds.set(event.userId, banked.total);
      progress = banked.shown;
      progressMax = threshold;
      if (banked.action === 'money_gun') {
        action = 'money_gun';
        durationMs = config.moneyGun.duration;
      } else if (matched.action === 'money_gun') {
        action = 'gift_cheer';
        durationMs = 1500;
      }
    }

    const command = this.command(event, action, durationMs, sessionTotal);
    command.progress = progress;
    command.progressMax = progressMax;

    if (action === 'join_bar' || action === 'join_pool' || action === 'join_rest') {
      // Moving between areas is instant and must not wait behind a money gun or slide.
      return this.instant(event, command, `matched ${matched.rule.id}`);
    }

    const q = this.queue.enqueue(command, event.userId);
    if (!q.accepted) {
      const result =
        q.reason === 'cooldown' ? 'cooldown' : q.reason === 'overflow' ? 'overflow' : 'rejected';
      return this.reject(event, result, q.reason || 'queue rejected');
    }

    const entry: EventLogEntry = {
      id: randomUUID(),
      at: Date.now(),
      inbound: event,
      command,
      result: 'queued',
      reason: `matched ${matched.rule.id}`,
    };
    await this.persist(entry);
    return entry;
  }

  /** Expose for unit tests */
  getConfig(): ServerConfig {
    return this.configStore.get();
  }

  getDedup(): DedupCache {
    return this.dedup;
  }

  private command(event: InboundEvent, action: GameCommand['action'], durationMs: number, sessionTotal: number): GameCommand {
    return {
      action,
      donorName: event.nickname,
      characterId: this.configStore.get().moneyGun.characterId,
      durationMs,
      commandId: randomUUID(),
      userId: event.userId,
      uniqueId: event.uniqueId,
      giftName: event.giftName,
      diamondCount: event.diamondCount,
      avatar: event.avatar,
      sessionTotal,
      issuedAt: Date.now(),
    };
  }

  /** Send now, outside the action queue (area moves, DJ swaps, gift decor). */
  private async instant(event: InboundEvent, command: GameCommand, reason: string): Promise<EventLogEntry> {
    this.hub.broadcastCommand(command);
    const entry: EventLogEntry = {
      id: randomUUID(),
      at: Date.now(),
      inbound: event,
      command,
      result: 'accepted',
      reason,
    };
    await this.persist(entry);
    return entry;
  }

  /** "dj" takes the booth if this viewer gifted enough this session; "nghi dj" gives it back. */
  private async handleDjChat(event: InboundEvent, kind: 'take' | 'leave', threshold: number): Promise<EventLogEntry> {
    const total = this.sessionDiamonds.get(event.userId) || 0;
    if (kind === 'leave') {
      if (this.djUserId !== event.userId) return this.reject(event, 'rejected', 'not the current DJ');
      this.djUserId = null;
      return this.instant(event, this.command(event, 'dj_leave', 0, total), 'dj stepped down');
    }
    if (this.djUserId === event.userId) return this.reject(event, 'rejected', 'already the DJ');
    if (!canTakeDj(total, threshold)) {
      return this.reject(event, 'threshold', `dj needs ${threshold} diamonds this session, has ${total}`);
    }
    this.djUserId = event.userId;
    const command = this.command(event, 'dj_takeover', 0, total);
    command.progress = total;
    command.progressMax = threshold;
    return this.instant(event, command, `dj takeover at ${total}/${threshold}`);
  }

  private async reject(
    event: InboundEvent,
    result: EventLogEntry['result'],
    reason: string,
  ): Promise<EventLogEntry> {
    const entry: EventLogEntry = {
      id: randomUUID(),
      at: Date.now(),
      inbound: event,
      result,
      reason,
    };
    await this.persist(entry);
    return entry;
  }

  private async persist(entry: EventLogEntry): Promise<void> {
    await this.logs.append(entry);
    this.hub.broadcastLog(entry);
  }

  private async log(entry: EventLogEntry): Promise<void> {
    await this.persist(entry);
  }
}

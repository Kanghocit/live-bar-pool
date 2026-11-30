import type { InboundEvent, MappingRule, GameAction, MoneyGunConfig } from '@neon/contracts';

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function matchesTrigger(rule: MappingRule, event: InboundEvent): boolean {
  if (rule.giftId && event.type === 'gift') {
    if (rule.giftId && event.giftId && String(rule.giftId) === String(event.giftId)) return true;
  }

  const triggers = (rule.trigger || '')
    .split(',')
    .map((t) => normalizeText(t))
    .filter(Boolean);

  if (triggers.length === 0) {
    // Empty trigger: gift rules match by diamonds / any gift; chat needs keywords
    if (event.type === 'gift' && rule.source === 'gift') return true;
    return false;
  }

  const haystacks: string[] = [];
  if (event.type === 'chat') haystacks.push(normalizeText(event.comment || ''));
  if (event.type === 'gift') {
    haystacks.push(normalizeText(event.giftName || ''));
    haystacks.push(normalizeText(event.giftId || ''));
  }

  for (const trigger of triggers) {
    for (const hay of haystacks) {
      if (rule.match === 'exact') {
        if (hay === trigger) return true;
      } else if (hay.includes(trigger)) {
        return true;
      }
    }
  }
  return false;
}

export interface RuleMatch {
  rule: MappingRule;
  action: GameAction;
  durationMs: number;
}

/**
 * Pick the first enabled mapping rule that matches.
 * Money Gun gifts must also pass per-user diamond threshold (checked separately).
 */
export function matchRule(event: InboundEvent, rules: MappingRule[]): RuleMatch | null {
  const candidates = rules.filter((r) => r.enabled && r.source === event.type);
  for (const rule of candidates) {
    if (!matchesTrigger(rule, event)) continue;
    if (rule.minDiamonds != null && event.type === 'gift') {
      if ((event.diamondCount || 0) < rule.minDiamonds) continue;
    }
    return { rule, action: rule.action, durationMs: rule.durationMs };
  }
  return null;
}

export interface GiftProgress {
  action: 'gift_cheer' | 'money_gun';
  /** Diamonds still banked after this gift. */
  total: number;
  /** Diamonds banked before spending a money-gun threshold. */
  shown: number;
}

/** Add one gift to a viewer's running total. Crossing the threshold spends it once. */
export function applyGiftProgress(previous: number, add: number, threshold: number): GiftProgress {
  const shown = Math.max(0, previous) + Math.max(0, add);
  if (threshold > 0 && shown >= threshold) {
    return { action: 'money_gun', total: shown - threshold, shown };
  }
  return { action: 'gift_cheer', total: shown, shown };
}

export type DjChat = 'take' | 'leave' | null;

/** "dj" / "!dj" / "lên dj" asks for the booth; "nghỉ dj" / "xuống dj" / "thoát dj" / "!nghi" steps down. */
export function parseDjChat(text: string): DjChat {
  const t = normalizeText(text).replace(/\s+/g, ' ');
  if (/^(!nghi|!stopdj)$/.test(t) || /\b(nghi|xuong|thoat|roi) dj\b/.test(t)) return 'leave';
  if (/^!?dj$/.test(t) || /\blen dj\b/.test(t)) return 'take';
  return null;
}

/**
 * Hidden character swap. Not a mapping, so it never shows on the overlay chips.
 * `đ` does not NFD-decompose, so strip it to `d` here.
 */
export function parseSwapSkin(text: string): boolean {
  const t = normalizeText(text)
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ');
  if (/^(!nv|!skin|!doi)$/.test(t)) return true;
  return /\bdoi (nv|nhan vat|skin|hinh)\b/.test(t);
}

/**
 * True when the comment is a mapped action (hey / bơi / nằm nghỉ / slide / dive / dj…).
 * Those lines run as commands and should not get a speech bubble.
 */
export function isCommandChat(comment: string, mappings: MappingRule[]): boolean {
  if (parseDjChat(comment) || parseSwapSkin(comment)) return true;
  return (
    matchRule(
      {
        type: 'chat',
        eventId: '',
        userId: '',
        uniqueId: '',
        nickname: '',
        comment,
      },
      mappings,
    ) != null
  );
}

/** A viewer may take the booth once their session gifts reach the threshold. 0 disables the booth. */
export function canTakeDj(sessionTotal: number, threshold: number): boolean {
  return threshold > 0 && sessionTotal >= threshold;
}

/** Per-user gift threshold: a single gift event's diamondCount must meet threshold. */
export function passesMoneyGunThreshold(event: InboundEvent, config: MoneyGunConfig): boolean {
  if (!config.enabled) return false;
  if (event.type !== 'gift') return false;
  return (event.diamondCount || 0) >= config.giftThreshold;
}

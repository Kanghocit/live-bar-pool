import type { InboundEvent } from '@neon/contracts';

let generatedEventSequence = 0;

function firstText(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return '';
}

function eventType(raw: Record<string, unknown> = {}): string {
  return firstText(raw.event, raw.eventType, raw.type, raw.name)
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

function avatarUrl(user: Record<string, unknown>, data: Record<string, unknown>): string {
  const details = (user.userDetails as Record<string, unknown>) || {};
  const candidates = [
    details.profilePictureUrls,
    user.profilePictureUrls,
    user.profilePictureUrl,
    user.avatarUrl,
    user.avatar,
    data.profilePictureUrl,
    data.avatarUrl,
  ]
    .flatMap((v) => (Array.isArray(v) ? v : [v]))
    .filter((v): v is string => typeof v === 'string' && /^https?:\/\//i.test(v));
  return candidates.find((u) => /\.(?:jpe?g|png)(?:[?#]|$)/i.test(u)) || candidates[0] || '';
}

function normalizeUser(data: Record<string, unknown>) {
  const user = ((data.user || data.userData || data.author || data) as Record<string, unknown>) || {};
  const uniqueId = firstText(user.uniqueId, user.unique_id, user.username, data.uniqueId);
  const nickname = firstText(user.nickname, user.displayName, user.name, data.nickname, uniqueId, 'TikTok user');
  const userId = firstText(user.userId, user.user_id, user.id, data.userId, uniqueId, nickname);
  return { userId, uniqueId: uniqueId || userId, nickname, avatar: avatarUrl(user, data) };
}

function normalizeOne(raw: Record<string, unknown>): InboundEvent | null {
  const data =
    raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
      ? (raw.data as Record<string, unknown>)
      : raw;
  const typeKey = eventType(raw) || eventType(data);
  const aliases: Record<string, InboundEvent['type']> = {
    chat: 'chat',
    comment: 'chat',
    message: 'chat',
    member: 'member',
    join: 'member',
    viewerjoin: 'member',
    gift: 'gift',
    like: 'like',
    follow: 'follow',
    share: 'share',
  };
  const type = aliases[typeKey];
  if (!type) return null;

  const id =
    firstText(raw.eventId, raw.msgId, raw.id, data.eventId, data.msgId, data.id) ||
    `tikfinity-${Date.now()}-${++generatedEventSequence}`;
  const base = { type, eventId: id, ...normalizeUser(data), receivedAt: Date.now() };

  if (type === 'chat') {
    return { ...base, comment: firstText(data.comment, data.message, data.text) };
  }
  if (type === 'like') {
    return {
      ...base,
      likeCount: Math.max(1, Number(data.likeCount ?? data.count) || 1),
      totalLikeCount: Math.max(0, Number(data.totalLikeCount ?? data.total) || 0),
    };
  }
  if (type !== 'gift') return base;

  const gift = ((data.gift || data.giftDetails || data.extendedGiftInfo || {}) as Record<string, unknown>);
  const repeatCount = Math.max(1, Number(data.repeatCount ?? data.repeat_count ?? data.count) || 1);
  const unitDiamonds = Math.max(
    0,
    Number(gift.diamondCount ?? gift.diamond_count ?? data.diamondCount ?? data.coins) || 0,
  );
  const totalDiamonds = Number(data.totalDiamondCount ?? data.giftValue ?? data.totalCoins);
  return {
    ...base,
    giftId: firstText(data.giftId, data.gift_id, gift.id, gift.giftId),
    giftName: firstText(data.giftName, gift.giftName, gift.name, 'Gift'),
    giftType: Number(data.giftType ?? gift.giftType) || 0,
    repeatCount,
    repeatEnd: data.repeatEnd === undefined ? true : Boolean(data.repeatEnd),
    unitDiamondCount: unitDiamonds,
    diamondCount:
      Number.isFinite(totalDiamonds) && totalDiamonds >= 0 ? totalDiamonds : unitDiamonds * repeatCount,
  };
}

export function normalizeTikFinityMessage(message: unknown): InboundEvent[] {
  let parsed: unknown = message;
  if (Buffer.isBuffer(parsed)) parsed = parsed.toString('utf8');
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }
  const items = Array.isArray(parsed) ? parsed : [parsed];
  return items
    .map((item) => (item && typeof item === 'object' ? normalizeOne(item as Record<string, unknown>) : null))
    .filter((e): e is InboundEvent => Boolean(e));
}

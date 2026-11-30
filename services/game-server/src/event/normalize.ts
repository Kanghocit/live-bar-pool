import type { InboundEvent, InboundEventType } from '@neon/contracts';

function firstText(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return '';
}

function avatarFrom(user: Record<string, unknown>, data: Record<string, unknown>): string {
  const profilePicture = (user.profilePicture as Record<string, unknown>) || {};
  const candidates = [
    profilePicture.urls,
    profilePicture.urlList,
    (user.avatarThumb as Record<string, unknown>)?.urlList,
    (user.avatarMedium as Record<string, unknown>)?.urlList,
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

export function normalizeUser(data: Record<string, unknown> = {}) {
  const user = ((data.user || data.userData || data.author || data) as Record<string, unknown>) || {};
  const uniqueId = firstText(user.uniqueId, user.unique_id, user.username, data.uniqueId, data.username);
  const nickname = firstText(user.nickname, user.displayName, user.name, data.nickname, uniqueId, 'Guest');
  const userId = firstText(user.userId, user.user_id, user.id, data.userId, uniqueId, nickname);
  return {
    userId: userId || `guest-${Date.now()}`,
    uniqueId: uniqueId || userId || `guest-${Date.now()}`,
    nickname: nickname || 'Guest',
    avatar: avatarFrom(user, data),
  };
}

function eventId(data: Record<string, unknown>): string {
  const event = (data.event as Record<string, unknown>) || {};
  const common = (data.common as Record<string, unknown>) || {};
  return firstText(event.msgId, common.msgId, data.msgId, data.eventId, data.id);
}

export function isPendingGiftStreak(event: InboundEvent): boolean {
  return event.giftType === 1 && !event.repeatEnd;
}

export function normalizeGift(data: Record<string, unknown>): InboundEvent {
  const details = ((data.giftDetails || data.extendedGiftInfo || data.gift || {}) as Record<string, unknown>);
  const repeatCount = Math.max(1, Number(data.repeatCount) || 1);
  const unit = Math.max(0, Number(details.diamondCount ?? data.diamondCount) || 0);
  return {
    type: 'gift',
    eventId: eventId(data) || `gift-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...normalizeUser(data),
    giftId: firstText(data.giftId, details.id, details.giftId),
    giftName: firstText(details.giftName, data.giftName, details.name, 'Gift'),
    giftType: Number(details.giftType ?? data.giftType) || 0,
    repeatCount,
    repeatEnd: data.repeatEnd === undefined ? true : Boolean(data.repeatEnd),
    unitDiamondCount: unit,
    diamondCount: unit * repeatCount,
    receivedAt: Date.now(),
  };
}

export function normalizeChat(data: Record<string, unknown>): InboundEvent {
  return {
    type: 'chat',
    eventId: eventId(data) || `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...normalizeUser(data),
    comment: firstText(data.comment, data.message, data.text),
    receivedAt: Date.now(),
  };
}

export function normalizeLike(data: Record<string, unknown>): InboundEvent {
  return {
    type: 'like',
    eventId: eventId(data) || `like-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...normalizeUser(data),
    likeCount: Math.max(1, Number(data.likeCount) || 1),
    totalLikeCount: Math.max(0, Number(data.totalLikeCount) || 0),
    receivedAt: Date.now(),
  };
}

export function normalizeMember(data: Record<string, unknown>): InboundEvent {
  return {
    type: 'member',
    eventId: eventId(data) || `member-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...normalizeUser(data),
    receivedAt: Date.now(),
  };
}

export function normalizeSocial(type: InboundEventType, data: Record<string, unknown>): InboundEvent {
  return {
    type,
    eventId: eventId(data) || `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...normalizeUser(data),
    receivedAt: Date.now(),
  };
}

const TYPE_ALIASES: Record<string, InboundEventType> = {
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

/** Normalize a raw TikTok / TikFinity / mock payload into InboundEvent(s). */
export function normalizeInbound(raw: unknown): InboundEvent[] {
  if (!raw || typeof raw !== 'object') return [];
  const root = raw as Record<string, unknown>;
  const data =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;

  const typeKey = firstText(root.event, root.eventType, root.type, root.name, data.type)
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  const type = TYPE_ALIASES[typeKey] || (TYPE_ALIASES[firstText(data.type).toLowerCase()]);

  if (!type && 'giftId' in data) return [normalizeGift(data)];
  if (!type && ('comment' in data || 'message' in data)) return [normalizeChat(data)];

  switch (type) {
    case 'gift':
      return [normalizeGift({ ...data, ...root, data: undefined })];
    case 'chat':
      return [normalizeChat({ ...data, ...root })];
    case 'like':
      return [normalizeLike({ ...data, ...root })];
    case 'member':
      return [normalizeMember({ ...data, ...root })];
    case 'follow':
    case 'share':
      return [normalizeSocial(type, { ...data, ...root })];
    default:
      return [];
  }
}

export function validateInbound(event: InboundEvent): string | null {
  if (!event.type) return 'missing type';
  if (!event.eventId) return 'missing eventId';
  if (!event.userId) return 'missing userId';
  if (!event.uniqueId) return 'missing uniqueId';
  if (!event.nickname) return 'missing nickname';
  if (event.type === 'gift') {
    if (event.diamondCount === undefined || Number.isNaN(event.diamondCount)) return 'gift missing diamondCount';
  }
  return null;
}

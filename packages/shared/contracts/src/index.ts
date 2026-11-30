/** Shared event / command contracts for Neon Pool Party */

export type InboundEventType = 'chat' | 'gift' | 'like' | 'member' | 'follow' | 'share';

export interface InboundEvent {
  type: InboundEventType;
  eventId: string;
  userId: string;
  uniqueId: string;
  nickname: string;
  avatar?: string;
  /** chat */
  comment?: string;
  /** gift */
  giftId?: string;
  giftName?: string;
  giftType?: number;
  repeatCount?: number;
  repeatEnd?: boolean;
  diamondCount?: number;
  unitDiamondCount?: number;
  giftPictureUrl?: string;
  /** like */
  likeCount?: number;
  totalLikeCount?: number;
  receivedAt?: number;
}

export type GameAction =
  | 'water_slide'
  | 'diving'
  | 'money_gun'
  | 'gift_cheer'
  /** Viewer goes to the bar light floor and dances. */
  | 'join_bar'
  /** Viewer jumps into the pool and swims. */
  | 'join_pool'
  /** Viewer lies down on a free sun lounger. */
  | 'join_rest'
  /** Viewer chatted "dj" with at least `djThreshold` session diamonds: they take the booth. */
  | 'dj_takeover'
  /** The viewer DJ chatted "nghi dj": they step down and the resident DJ returns. */
  | 'dj_leave'
  /** A gift that only updates the viewer's wings / title, no other action. */
  | 'gift_tier'
  /** Hidden chat: cycle this viewer's sprite. Not listed on the overlay guide. */
  | 'swap_skin';

export interface GameCommand {
  action: GameAction;
  donorName: string;
  characterId?: string;
  durationMs: number;
  commandId: string;
  userId?: string;
  uniqueId?: string;
  giftName?: string;
  diamondCount?: number;
  /** Viewer profile image. Empty when the source did not send one. */
  avatar?: string;
  /** Diamonds this viewer has banked toward the money gun. */
  progress?: number;
  progressMax?: number;
  /** All diamonds this viewer gave this session. Drives wings, title and sprite size. */
  sessionTotal?: number;
  issuedAt?: number;
}

/** A live chat line, sent to the game as a speech bubble over the speaker. */
export interface ChatLine {
  userId: string;
  nickname: string;
  text: string;
  avatar?: string;
  at: number;
}

export interface MoneyGunConfig {
  enabled: boolean;
  giftThreshold: number;
  duration: number;
  cooldown: number;
  maxQueueSize: number;
  particleLimit: number;
  podiumId: string;
  characterId: string;
}

export type EventSource = 'chat' | 'gift' | 'like' | 'member' | 'follow' | 'share';

export interface MappingRule {
  id: string;
  enabled: boolean;
  source: EventSource;
  /** comma-separated keywords / gift names */
  trigger: string;
  giftId?: string;
  match: 'exact' | 'contains';
  action: GameAction;
  /** minimum diamonds for gift rules (optional; Money Gun also uses MoneyGunConfig.giftThreshold) */
  minDiamonds?: number;
  durationMs: number;
  label?: string;
}

/** Session gift ladder: first matching `min` from the bottom of the list wins the wings. */
export interface GiftTierConfig {
  min: number;
  /** File stem under /decor, e.g. wings-ice. */
  wings: string;
  title: string;
  color: string;
  scale: number;
}

export const DEFAULT_GIFT_TIERS: GiftTierConfig[] = [
  { min: 10, wings: 'wings-ice', title: 'TÂN BINH', color: '#9ffcff', scale: 1.05 },
  { min: 20, wings: 'wings-neon', title: 'DÂN CHƠI', color: '#ff7ad1', scale: 1.12 },
  { min: 50, wings: 'wings-fire', title: 'VUA SÀN NHẢY', color: '#ffb14a', scale: 1.2 },
  { min: 100, wings: 'energy-wings-v2', title: 'CHỦ TỊCH', color: '#ffe27a', scale: 1.3 },
];

/** Keep the four wing looks; only mins / titles from a saved config are applied. */
export function normalizeGiftTiers(raw?: GiftTierConfig[] | null): GiftTierConfig[] {
  const src = raw && raw.length ? raw : DEFAULT_GIFT_TIERS;
  return DEFAULT_GIFT_TIERS.map((d, i) => {
    const t = src[i] ?? src.find((x) => x.wings === d.wings) ?? d;
    const n = Number(t.min);
    const min = Math.max(1, Number.isFinite(n) ? Math.floor(n) : d.min);
    const scale = typeof t.scale === 'number' && t.scale > 0 ? t.scale : d.scale;
    return {
      min,
      wings: d.wings,
      title: String(t.title || d.title).slice(0, 24),
      color: t.color || d.color,
      scale,
    };
  });
}

export interface ServerConfig {
  moneyGun: MoneyGunConfig;
  /** Session diamonds a viewer needs before chatting "dj" puts them in the booth. 0 turns it off. */
  djThreshold: number;
  /** Diamonds this session needed for each wing look. */
  giftTiers: GiftTierConfig[];
  /** Admin overlay switch: hide wing meshes without clearing gift progress. */
  showWings: boolean;
  mappings: MappingRule[];
  rateLimitPerSecond: number;
  spawnCap: number;
}

export interface WsClientMessage {
  type: 'hello' | 'ping' | 'subscribe';
  role?: 'game' | 'dashboard';
  clientId?: string;
}

export interface WsServerMessage {
  type: 'welcome' | 'pong' | 'command' | 'config' | 'status' | 'log' | 'error' | 'chat';
  payload?: unknown;
  ts?: number;
}

export interface EventLogEntry {
  id: string;
  at: number;
  inbound?: InboundEvent;
  command?: GameCommand;
  result: 'accepted' | 'rejected' | 'queued' | 'dedup' | 'cooldown' | 'threshold' | 'overflow' | 'disabled' | 'streak_wait';
  reason?: string;
}

export const DEFAULT_MONEY_GUN: MoneyGunConfig = {
  enabled: true,
  giftThreshold: 10,
  duration: 8000,
  cooldown: 5000,
  maxQueueSize: 8,
  particleLimit: 200,
  podiumId: 'podium-main',
  characterId: 'char-default',
};

export const DEFAULT_MAPPINGS: MappingRule[] = [
  {
    id: 'chat-bar',
    enabled: true,
    source: 'chat',
    trigger: '!bar, !san, hey, hello, len san, nhay san, quay len',
    match: 'contains',
    action: 'join_bar',
    durationMs: 300,
    label: 'Lên sàn bar',
  },
  {
    id: 'chat-pool',
    enabled: true,
    source: 'chat',
    trigger: 'boi, !ho, !swim, xuong ho, tam ho',
    match: 'contains',
    action: 'join_pool',
    durationMs: 300,
    label: 'Xuống hồ bơi',
  },
  {
    id: 'chat-rest',
    enabled: true,
    source: 'chat',
    trigger: '!nam, nam nghi, nam di, nghi ngoi, tam nang, !rest',
    match: 'contains',
    action: 'join_rest',
    durationMs: 300,
    label: 'Nằm ghế nghỉ',
  },
  {
    id: 'chat-slide',
    enabled: true,
    source: 'chat',
    trigger: '!slide, slide, trượt, truot',
    match: 'contains',
    action: 'water_slide',
    durationMs: 6000,
    label: 'Water Slide',
  },
  {
    id: 'chat-dive',
    enabled: true,
    source: 'chat',
    trigger: '!dive, dive, nhảy cầu, nhay cau',
    match: 'contains',
    action: 'diving',
    durationMs: 5000,
    label: 'Diving',
  },
  {
    id: 'gift-slide',
    enabled: true,
    source: 'gift',
    trigger: 'rose, hoa hồng, hoa hong',
    giftId: '5655',
    match: 'contains',
    action: 'water_slide',
    durationMs: 6000,
    label: 'Slide Gift',
  },
  {
    id: 'gift-dive',
    enabled: true,
    source: 'gift',
    trigger: 'finger heart, trái tim',
    giftId: '5487',
    match: 'contains',
    action: 'diving',
    durationMs: 5000,
    label: 'Dive Gift',
  },
  {
    id: 'gift-money-gun',
    enabled: true,
    source: 'gift',
    trigger: '',
    match: 'contains',
    action: 'money_gun',
    durationMs: 8000,
    label: 'Money Gun',
  },
];

export const DEFAULT_SERVER_CONFIG: ServerConfig = {
  moneyGun: DEFAULT_MONEY_GUN,
  djThreshold: 100,
  giftTiers: DEFAULT_GIFT_TIERS,
  showWings: true,
  mappings: DEFAULT_MAPPINGS,
  rateLimitPerSecond: 20,
  spawnCap: 8,
};

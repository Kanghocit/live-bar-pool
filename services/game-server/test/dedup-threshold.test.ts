import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DedupCache } from '../src/event/dedup.js';
import { normalizeGift, normalizeInbound, isPendingGiftStreak, validateInbound } from '../src/event/normalize.js';
import { applyGiftProgress, canTakeDj, isCommandChat, parseDjChat, parseSwapSkin, passesMoneyGunThreshold, matchRule } from '../src/engine/rules.js';
import { DEFAULT_GIFT_TIERS, DEFAULT_MAPPINGS, DEFAULT_MONEY_GUN, normalizeGiftTiers } from '@neon/contracts';

describe('DedupCache', () => {
  it('flags duplicate eventIds', () => {
    const d = new DedupCache();
    assert.equal(d.isDuplicate('abc'), false);
    assert.equal(d.isDuplicate('abc'), true);
    assert.equal(d.isDuplicate('xyz'), false);
  });
});

describe('normalizeGift + streak', () => {
  it('multiplies diamonds by repeatCount', () => {
    const g = normalizeGift({
      msgId: 'm1',
      user: { userId: 'u1', uniqueId: 'alice', nickname: 'Alice' },
      giftId: '5655',
      giftDetails: { giftName: 'Rose', diamondCount: 1, giftType: 1 },
      repeatCount: 5,
      repeatEnd: false,
    });
    assert.equal(g.diamondCount, 5);
    assert.equal(g.giftType, 1);
    assert.equal(isPendingGiftStreak(g), true);
    assert.equal(validateInbound(g), null);
  });

  it('completes streak on repeatEnd', () => {
    const g = normalizeGift({
      msgId: 'm2',
      user: { userId: 'u1', uniqueId: 'alice', nickname: 'Alice' },
      giftDetails: { diamondCount: 10, giftType: 1 },
      repeatCount: 3,
      repeatEnd: true,
    });
    assert.equal(isPendingGiftStreak(g), false);
    assert.equal(g.diamondCount, 30);
  });
});

describe('Money Gun per-user threshold', () => {
  it('accepts single gift meeting threshold', () => {
    const g = normalizeGift({
      msgId: 't1',
      user: { userId: 'u2', uniqueId: 'bob', nickname: 'Bob' },
      giftDetails: { diamondCount: 10 },
      repeatCount: 1,
      repeatEnd: true,
    });
    assert.equal(passesMoneyGunThreshold(g, DEFAULT_MONEY_GUN), true);
  });

  it('rejects gift below threshold (no multi-viewer sum)', () => {
    const g = normalizeGift({
      msgId: 't2',
      user: { userId: 'u3', uniqueId: 'cara', nickname: 'Cara' },
      giftDetails: { diamondCount: 5 },
      repeatCount: 1,
      repeatEnd: true,
    });
    assert.equal(passesMoneyGunThreshold(g, { ...DEFAULT_MONEY_GUN, giftThreshold: 10 }), false);
  });

  it('matches money_gun mapping for qualifying gift', () => {
    const g = normalizeGift({
      msgId: 't3',
      user: { userId: 'u4', uniqueId: 'dan', nickname: 'Dan' },
      giftDetails: { giftName: 'Universe', diamondCount: 50 },
      repeatCount: 1,
      repeatEnd: true,
    });
    const m = matchRule(g, DEFAULT_MAPPINGS);
    assert.ok(m);
    assert.equal(m!.action, 'money_gun');
  });
});

describe('chat routes viewers to the bar or the pool', () => {
  const chat = (comment: string) =>
    normalizeInbound({ type: 'chat', nickname: 'Ann', userId: 'u9', uniqueId: 'ann', comment })[0];

  it('sends bar keywords to join_bar, not diving', () => {
    assert.equal(matchRule(chat('nhảy sàn nào'), DEFAULT_MAPPINGS)?.action, 'join_bar');
    assert.equal(matchRule(chat('hey'), DEFAULT_MAPPINGS)?.action, 'join_bar');
  });

  it('sends pool keywords to join_pool', () => {
    assert.equal(matchRule(chat('!boi'), DEFAULT_MAPPINGS)?.action, 'join_pool');
    assert.equal(matchRule(chat('bơi'), DEFAULT_MAPPINGS)?.action, 'join_pool');
    assert.equal(matchRule(chat('boi'), DEFAULT_MAPPINGS)?.action, 'join_pool');
    assert.equal(matchRule(chat('đi bơi thôi'), DEFAULT_MAPPINGS)?.action, 'join_pool');
    assert.equal(matchRule(chat('xuống hồ'), DEFAULT_MAPPINGS)?.action, 'join_pool');
  });

  it('sends rest keywords to a lounger', () => {
    assert.equal(matchRule(chat('nằm nghỉ'), DEFAULT_MAPPINGS)?.action, 'join_rest');
    assert.equal(matchRule(chat('!nam'), DEFAULT_MAPPINGS)?.action, 'join_rest');
    assert.equal(matchRule(chat('tắm nắng thôi'), DEFAULT_MAPPINGS)?.action, 'join_rest');
  });

  it('keeps slide and dive', () => {
    assert.equal(matchRule(chat('slide'), DEFAULT_MAPPINGS)?.action, 'water_slide');
    assert.equal(matchRule(chat('nhảy cầu'), DEFAULT_MAPPINGS)?.action, 'diving');
  });

  it('hides bubbles for action chat, not ordinary talk', () => {
    assert.equal(isCommandChat('hey', DEFAULT_MAPPINGS), true);
    assert.equal(isCommandChat('bơi', DEFAULT_MAPPINGS), true);
    assert.equal(isCommandChat('nằm nghỉ', DEFAULT_MAPPINGS), true);
    assert.equal(isCommandChat('slide', DEFAULT_MAPPINGS), true);
    assert.equal(isCommandChat('dive', DEFAULT_MAPPINGS), true);
    assert.equal(isCommandChat('dj', DEFAULT_MAPPINGS), true);
    assert.equal(isCommandChat('nghỉ dj', DEFAULT_MAPPINGS), true);
    assert.equal(isCommandChat('xinh quá', DEFAULT_MAPPINGS), false);
    assert.equal(isCommandChat('dj hay quá', DEFAULT_MAPPINGS), false);
    assert.equal(isCommandChat('đổi nv', DEFAULT_MAPPINGS), true);
    assert.equal(isCommandChat('!nv', DEFAULT_MAPPINGS), true);
  });
});

describe('gift tier config', () => {
  it('keeps the four wing looks and clamps mins', () => {
    const next = normalizeGiftTiers([
      { min: 0, wings: 'nope', title: 'ICE', color: '#fff', scale: 1 },
      { min: 7.9, wings: 'wings-neon', title: 'PINK', color: '#f0f', scale: 1.1 },
    ]);
    assert.equal(next.length, 4);
    assert.equal(next[0].wings, DEFAULT_GIFT_TIERS[0].wings);
    assert.equal(next[0].min, 1);
    assert.equal(next[1].min, 7);
    assert.equal(next[1].title, 'PINK');
    assert.equal(next[3].wings, 'energy-wings-v2');
  });
});

describe('hidden character swap chat', () => {
  it('reads đổi nv and aliases, not ordinary talk', () => {
    assert.equal(parseSwapSkin('đổi nv'), true);
    assert.equal(parseSwapSkin('doi nv'), true);
    assert.equal(parseSwapSkin('đổi nhân vật'), true);
    assert.equal(parseSwapSkin('doi nhan vat'), true);
    assert.equal(parseSwapSkin('!nv'), true);
    assert.equal(parseSwapSkin('!skin'), true);
    assert.equal(parseSwapSkin('đổi hình'), true);
    assert.equal(parseSwapSkin('hey'), false);
    assert.equal(parseSwapSkin('đổi'), false);
    assert.equal(parseSwapSkin('xinh quá'), false);
  });
});

describe('gift progress and DJ takeover', () => {
  it('banks diamonds until the threshold, then spends it once', () => {
    const first = applyGiftProgress(0, 4, 10);
    assert.equal(first.action, 'gift_cheer');
    assert.equal(first.total, 4);
    const second = applyGiftProgress(first.total, 7, 10);
    assert.equal(second.action, 'money_gun');
    assert.equal(second.shown, 11);
    assert.equal(second.total, 1);
  });

  it('only lets a viewer ask for the booth once they gifted enough', () => {
    assert.equal(canTakeDj(90, 100), false);
    assert.equal(canTakeDj(100, 100), true);
    assert.equal(canTakeDj(5000, 0), false);
  });

  it('reads dj take / leave chat', () => {
    assert.equal(parseDjChat('dj'), 'take');
    assert.equal(parseDjChat('!DJ'), 'take');
    assert.equal(parseDjChat('cho mình lên dj'), 'take');
    assert.equal(parseDjChat('nghỉ dj'), 'leave');
    assert.equal(parseDjChat('xuống dj nhé'), 'leave');
    assert.equal(parseDjChat('!nghi'), 'leave');
    assert.equal(parseDjChat('dj hay quá'), null);
    assert.equal(parseDjChat('hey'), null);
  });
});

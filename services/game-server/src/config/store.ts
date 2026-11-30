import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_SERVER_CONFIG,
  normalizeGiftTiers,
  type ServerConfig,
  type MoneyGunConfig,
  type MappingRule,
} from '@neon/contracts';

/** Saved configs may carry earlier default triggers; swap them for the current defaults. */
const LEGACY_TRIGGERS: Record<string, string[]> = {
  // Bare "nhay" made "nhay san" (bar) trigger a dive.
  'chat-dive': ['dive, nhảy, nhay'],
  // Only "!boi" worked; plain "bơi" / "boi" should too.
  'chat-pool': ['!boi, !ho, !swim, xuong ho, di boi, tam ho'],
};

/** Add default rules a saved config predates (bar / pool), ahead of the action rules. */
function upgradeMappings(saved: MappingRule[]): MappingRule[] {
  const ids = new Set(saved.map((m) => m.id));
  const missing = DEFAULT_SERVER_CONFIG.mappings.filter((m) => !ids.has(m.id) && m.action.startsWith('join_'));
  const fixed = saved.map((m) => {
    const current = DEFAULT_SERVER_CONFIG.mappings.find((d) => d.id === m.id);
    if (current && LEGACY_TRIGGERS[m.id]?.includes(m.trigger)) {
      return { ...m, trigger: current.trigger };
    }
    return m;
  });
  return [...structuredClone(missing), ...fixed];
}

export class ConfigStore {
  private config: ServerConfig;
  private readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.config = structuredClone(DEFAULT_SERVER_CONFIG);
  }

  async load(): Promise<ServerConfig> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ServerConfig>;
      this.config = {
        ...structuredClone(DEFAULT_SERVER_CONFIG),
        ...parsed,
        moneyGun: { ...DEFAULT_SERVER_CONFIG.moneyGun, ...(parsed.moneyGun || {}) },
        mappings: parsed.mappings?.length ? upgradeMappings(parsed.mappings) : DEFAULT_SERVER_CONFIG.mappings,
        giftTiers: normalizeGiftTiers(parsed.giftTiers),
        showWings: parsed.showWings !== false,
      };
      await this.save();
    } catch {
      await this.save();
    }
    return this.get();
  }

  get(): ServerConfig {
    return structuredClone(this.config);
  }

  async save(): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify(this.config, null, 2), 'utf8');
  }

  async updateMoneyGun(partial: Partial<MoneyGunConfig>): Promise<ServerConfig> {
    this.config.moneyGun = { ...this.config.moneyGun, ...partial };
    await this.save();
    return this.get();
  }

  async updateMappings(mappings: MappingRule[]): Promise<ServerConfig> {
    this.config.mappings = mappings;
    await this.save();
    return this.get();
  }

  async replace(config: ServerConfig): Promise<ServerConfig> {
    this.config = {
      ...structuredClone(DEFAULT_SERVER_CONFIG),
      ...structuredClone(config),
      moneyGun: { ...DEFAULT_SERVER_CONFIG.moneyGun, ...(config.moneyGun || {}) },
      giftTiers: normalizeGiftTiers(config.giftTiers),
      showWings: config.showWings !== false,
    };
    await this.save();
    return this.get();
  }
}

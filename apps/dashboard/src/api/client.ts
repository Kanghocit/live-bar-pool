import type { MappingRule, MoneyGunConfig, ServerConfig, EventLogEntry } from '@neon/contracts';

const BASE = import.meta.env.PROD ? '' : (import.meta.env.VITE_GAME_SERVER_URL as string) || '';

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers || {}) },
  });
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.json() as Promise<T>;
}

export const api = {
  getConfig: () => json<ServerConfig>('/api/config'),
  putConfig: (partial: Partial<ServerConfig>) =>
    json<ServerConfig>('/api/config', { method: 'PUT', body: JSON.stringify(partial) }),
  getStatus: () => json<{ ok: boolean; clients: number; queue: number; config: MoneyGunConfig }>('/api/status'),
  getLogs: (limit = 100) => json<EventLogEntry[]>(`/api/logs?limit=${limit}`),
  patchMoneyGun: (partial: Partial<MoneyGunConfig>) =>
    json<MoneyGunConfig>('/api/config/money-gun', { method: 'PATCH', body: JSON.stringify(partial) }),
  putMappings: (mappings: MappingRule[]) =>
    json<MappingRule[]>('/api/config/mappings', { method: 'PUT', body: JSON.stringify(mappings) }),
  mock: (body: Record<string, unknown>) =>
    json<{ event: unknown; result: EventLogEntry }>('/api/mock', { method: 'POST', body: JSON.stringify(body) }),
  adapterStatus: async () => {
    try {
      const res = await fetch('/adapter/');
      if (!res.ok) return null;
      return res.json();
    } catch {
      try {
        const res = await fetch('http://127.0.0.1:3101/');
        if (!res.ok) return null;
        return res.json();
      } catch {
        return null;
      }
    }
  },
};

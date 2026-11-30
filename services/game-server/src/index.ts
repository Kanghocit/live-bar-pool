import express from 'express';
import cors from 'cors';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigStore } from './config/store.js';
import { createLogStore } from './db/store.js';
import { WsHub } from './websocket/hub.js';
import { EventProcessor } from './engine/processor.js';
import { normalizeInbound } from './event/normalize.js';
import type { MappingRule, MoneyGunConfig } from '@neon/contracts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../..');

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 3300);
const WS_PATH = process.env.WS_PATH || '/ws';
const CONFIG_PATH = process.env.CONFIG_PATH || path.join(ROOT, 'data/config.json');
const LOG_PATH = process.env.LOG_PATH || path.join(ROOT, 'data/event-logs.json');
/** One-process mode: serve the built game + dashboard and run the TikFinity bridge in here. */
const LIVE = process.argv.includes('--live') || process.env.LIVE === 'true';
const GAME_DIST = path.join(ROOT, 'apps/game/dist');
const DASHBOARD_DIST = path.join(ROOT, 'apps/dashboard/dist');

async function main() {
  const configStore = new ConfigStore(CONFIG_PATH);
  await configStore.load();

  const logs = await createLogStore(LOG_PATH);

  const hub = new WsHub();
  hub.setConfigSource(() => configStore.get());
  const processor = new EventProcessor(configStore, logs, hub);

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      clients: hub.clientCount(),
      queue: processor.getQueueSize(),
    });
  });

  app.get('/api/config', (_req, res) => {
    res.json(configStore.get());
  });

  app.put('/api/config', async (req, res) => {
    const next = await configStore.replace({ ...configStore.get(), ...req.body });
    hub.broadcastConfig(next);
    res.json(next);
  });

  app.patch('/api/config/money-gun', async (req, res) => {
    const next = await configStore.updateMoneyGun(req.body as Partial<MoneyGunConfig>);
    hub.broadcastConfig(next);
    res.json(next.moneyGun);
  });

  app.put('/api/config/mappings', async (req, res) => {
    const mappings = req.body as MappingRule[];
    const next = await configStore.updateMappings(mappings);
    hub.broadcastConfig(next);
    res.json(next.mappings);
  });

  app.get('/api/logs', async (req, res) => {
    const limit = Math.min(500, Number(req.query.limit) || 100);
    res.json(await logs.list(limit));
  });

  app.post('/api/events', async (req, res) => {
    const events = normalizeInbound(req.body);
    if (!events.length && req.body?.type) {
      events.push(...normalizeInbound({ ...req.body, event: req.body.type }));
    }
    if (!events.length) {
      res.status(400).json({ error: 'could not normalize event' });
      return;
    }
    const results = [];
    for (const ev of events) {
      results.push(await processor.process(ev));
    }
    res.json({ results });
  });

  /** Convenience mock inject used by dashboard / game Test Lab */
  app.post('/api/mock', async (req, res) => {
    const {
      type = 'gift',
      nickname = 'MockDonor',
      userId = `mock-${Date.now()}`,
      uniqueId = 'mock_user',
      diamondCount = 50,
      giftName = 'Universe',
      giftId = '',
      comment = 'slide',
      giftType = 0,
      repeatEnd = true,
      eventId,
    } = req.body || {};

    const payload =
      type === 'chat'
        ? { type: 'chat', eventId, nickname, userId, uniqueId, comment }
        : type === 'like'
          ? { type: 'like', eventId, nickname, userId, uniqueId, likeCount: 1 }
          : {
              type: 'gift',
              eventId: eventId || `mock-gift-${Date.now()}`,
              nickname,
              userId,
              uniqueId,
              giftId,
              giftName,
              diamondCount,
              giftType,
              repeatEnd,
              repeatCount: 1,
            };

    const [event] = normalizeInbound(payload);
    const result = await processor.process(event);
    res.json({ event, result });
  });

  app.get('/api/status', (_req, res) => {
    res.json({
      ok: true,
      clients: hub.clientCount(),
      queue: processor.getQueueSize(),
      config: configStore.get().moneyGun,
    });
  });

  if (LIVE) {
    const { startTikFinityBridge } = await import('@neon/tiktok-adapter/bridge');
    const bridgeStatus = startTikFinityBridge({
      url: process.env.TIKFINITY_WS_URL || 'ws://127.0.0.1:21213/',
      reconnectMs: Number(process.env.ADAPTER_RECONNECT_MS || 3000),
      async onEvent(event) {
        await processor.process(event);
      },
    });
    app.get('/adapter/', (_req, res) => {
      res.json({ ...bridgeStatus(), gameServer: 'embedded' });
    });

    app.use('/dashboard', express.static(DASHBOARD_DIST));
    app.get('/dashboard/*', (_req, res) => {
      res.sendFile(path.join(DASHBOARD_DIST, 'index.html'));
    });
    app.use(express.static(GAME_DIST));
  }

  const server = http.createServer(app);
  hub.attach(server, WS_PATH);

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `[game-server] Port ${PORT} is already used by another program. ` +
          `Close it (lsof -nP -iTCP:${PORT} -sTCP:LISTEN) or start with PORT=<other> npm run dev.`,
      );
      process.exit(1);
    }
    throw err;
  });

  server.listen(PORT, HOST, () => {
    console.log(`[game-server] http://${HOST}:${PORT}`);
    console.log(`[game-server] ws://${HOST}:${PORT}${WS_PATH}`);
    console.log(`[game-server] config=${CONFIG_PATH}`);
    if (LIVE) {
      console.log(`[live] game      http://${HOST}:${PORT}/`);
      console.log(`[live] dashboard http://${HOST}:${PORT}/dashboard/`);
    }
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import http from 'node:http';
import { startTikFinityBridge } from './bridge.js';

const TIKFINITY_WS_URL = process.env.TIKFINITY_WS_URL || 'ws://127.0.0.1:21213/';
const GAME_SERVER_URL = process.env.GAME_SERVER_URL || 'http://127.0.0.1:3300';
const RECONNECT_MS = Number(process.env.ADAPTER_RECONNECT_MS || 3000);
const STATUS_PORT = Number(process.env.ADAPTER_STATUS_PORT || 3101);

const status = startTikFinityBridge({
  url: TIKFINITY_WS_URL,
  reconnectMs: RECONNECT_MS,
  async onEvent(event) {
    const res = await fetch(`${GAME_SERVER_URL}/api/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(event),
    });
    if (!res.ok) throw new Error(`game-server ${res.status}`);
  },
});

// Lightweight status HTTP for dashboard
http
  .createServer((_req, res) => {
    res.setHeader('content-type', 'application/json');
    res.setHeader('access-control-allow-origin', '*');
    res.end(JSON.stringify({ ...status(), gameServer: GAME_SERVER_URL }));
  })
  .listen(STATUS_PORT, '127.0.0.1', () => {
    console.log(`[adapter] status http://127.0.0.1:${STATUS_PORT}`);
  });

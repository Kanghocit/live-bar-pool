import WebSocket from 'ws';
import type { InboundEvent } from '@neon/contracts';
import { normalizeTikFinityMessage } from './normalize-tikfinity.js';

export interface BridgeStatus {
  status: 'disconnected' | 'connecting' | 'connected';
  tikfinity: string;
  forwarded: number;
  lastError: string;
}

export interface BridgeOptions {
  url: string;
  reconnectMs: number;
  onEvent: (event: InboundEvent) => Promise<void>;
  log?: (line: string) => void;
}

/** Keep a TikFinity socket open and hand every normalized event to `onEvent`. */
export function startTikFinityBridge(opts: BridgeOptions): () => BridgeStatus {
  const log = opts.log ?? ((line: string) => console.log(line));
  const state: BridgeStatus = {
    status: 'disconnected',
    tikfinity: opts.url,
    forwarded: 0,
    lastError: '',
  };
  let quietRetries = 0;

  const connect = () => {
    state.status = 'connecting';
    if (quietRetries === 0) log(`[adapter] connecting ${opts.url}`);
    const socket = new WebSocket(opts.url);

    socket.on('open', () => {
      state.status = 'connected';
      state.lastError = '';
      quietRetries = 0;
      log('[adapter] TikFinity connected');
    });

    socket.on('message', (data) => {
      for (const ev of normalizeTikFinityMessage(data)) {
        opts
          .onEvent(ev)
          .then(() => {
            state.forwarded += 1;
          })
          .catch((err) => {
            state.lastError = String(err);
            log(`[adapter] forward failed ${String(err)}`);
          });
      }
    });

    socket.on('close', () => {
      const wasConnected = state.status === 'connected';
      state.status = 'disconnected';
      if (wasConnected || quietRetries === 0) {
        log(`[adapter] TikFinity not reachable, retrying every ${opts.reconnectMs}ms`);
      }
      quietRetries += 1;
      setTimeout(connect, opts.reconnectMs);
    });

    socket.on('error', (err) => {
      state.lastError = err.message;
    });
  };

  connect();
  return () => ({ ...state });
}

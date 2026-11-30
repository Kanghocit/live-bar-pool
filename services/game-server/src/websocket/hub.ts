import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'node:http';
import type { ChatLine, GameCommand, ServerConfig, WsClientMessage, WsServerMessage, EventLogEntry } from '@neon/contracts';
import { DEFAULT_SERVER_CONFIG } from '@neon/contracts';
import { randomUUID } from 'node:crypto';

interface Client {
  id: string;
  role: 'game' | 'dashboard' | 'unknown';
  ws: WebSocket;
}

export class WsHub {
  private wss: WebSocketServer | null = null;
  private clients = new Map<string, Client>();
  private config: () => ServerConfig = () => DEFAULT_SERVER_CONFIG;

  setConfigSource(fn: () => ServerConfig): void {
    this.config = fn;
  }

  attach(server: Server, path = '/ws'): void {
    this.wss = new WebSocketServer({ server, path });
    this.wss.on('connection', (ws) => {
      const id = randomUUID();
      const client: Client = { id, role: 'unknown', ws };
      this.clients.set(id, client);
      this.send(ws, { type: 'welcome', payload: { clientId: id }, ts: Date.now() });

      ws.on('message', (buf) => {
        try {
          const msg = JSON.parse(buf.toString()) as WsClientMessage;
          if (msg.type === 'hello' || msg.type === 'subscribe') {
            client.role = msg.role || 'unknown';
            this.send(ws, { type: 'config', payload: this.config(), ts: Date.now() });
          }
          if (msg.type === 'ping') {
            this.send(ws, { type: 'pong', ts: Date.now() });
          }
        } catch {
          /* ignore bad frames */
        }
      });

      ws.on('close', () => this.clients.delete(id));
    });

    setInterval(() => {
      for (const c of this.clients.values()) {
        if (c.ws.readyState === WebSocket.OPEN) {
          this.send(c.ws, { type: 'pong', ts: Date.now() });
        }
      }
    }, 25000);
  }

  broadcastCommand(command: GameCommand): void {
    this.broadcast({ type: 'command', payload: command, ts: Date.now() });
  }

  broadcastChat(line: ChatLine): void {
    this.broadcast({ type: 'chat', payload: line, ts: Date.now() }, 'game');
  }

  broadcastConfig(config: ServerConfig): void {
    this.broadcast({ type: 'config', payload: config, ts: Date.now() });
  }

  broadcastLog(entry: EventLogEntry): void {
    this.broadcast({ type: 'log', payload: entry, ts: Date.now() }, 'dashboard');
  }

  broadcastStatus(status: unknown): void {
    this.broadcast({ type: 'status', payload: status, ts: Date.now() });
  }

  clientCount(): number {
    return this.clients.size;
  }

  private broadcast(msg: WsServerMessage, role?: Client['role']): void {
    const data = JSON.stringify(msg);
    for (const c of this.clients.values()) {
      if (role && c.role !== role && c.role !== 'unknown') continue;
      if (c.ws.readyState === WebSocket.OPEN) c.ws.send(data);
    }
  }

  private send(ws: WebSocket, msg: WsServerMessage): void {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }
}

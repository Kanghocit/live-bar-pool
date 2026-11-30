import type { ChatLine, GameCommand, ServerConfig, WsServerMessage } from '@neon/contracts';

export type CommandHandler = (cmd: GameCommand) => void;

export class GameWsClient {
  private ws: WebSocket | null = null;
  private url: string;
  private onCommand: CommandHandler;
  private onStatus: (s: string) => void;
  private onConfig?: (cfg: ServerConfig) => void;
  onChat?: (line: ChatLine) => void;
  private reconnectMs = 2000;

  constructor(
    url: string,
    onCommand: CommandHandler,
    onStatus: (s: string) => void,
    onConfig?: (cfg: ServerConfig) => void,
  ) {
    this.url = url;
    this.onCommand = onCommand;
    this.onStatus = onStatus;
    this.onConfig = onConfig;
  }

  connect(): void {
    this.onStatus('connecting');
    this.ws = new WebSocket(this.url);
    this.ws.addEventListener('open', () => {
      this.onStatus('connected');
      this.ws?.send(JSON.stringify({ type: 'hello', role: 'game' }));
    });
    this.ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as WsServerMessage;
        if (msg.type === 'command' && msg.payload) {
          this.onCommand(msg.payload as GameCommand);
        }
        if (msg.type === 'chat' && msg.payload && this.onChat) {
          this.onChat(msg.payload as ChatLine);
        }
        if (msg.type === 'config' && msg.payload && this.onConfig) {
          this.onConfig(msg.payload as ServerConfig);
        }
      } catch {
        /* ignore */
      }
    });
    this.ws.addEventListener('close', () => {
      this.onStatus('disconnected');
      setTimeout(() => this.connect(), this.reconnectMs);
    });
    this.ws.addEventListener('error', () => {
      this.onStatus('error');
    });
  }
}

export function resolveWsUrl(): string {
  const env = import.meta.env.VITE_GAME_WS_URL as string | undefined;
  if (env) return env;
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  if (location.port === '5173' || location.port === '4173') {
    return `${proto}//${location.hostname}:3300/ws`;
  }
  return `${proto}//${location.host}/ws`;
}
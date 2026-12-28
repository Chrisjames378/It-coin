import {
  buildStoatChannelServerIndex,
  flattenStoatGatewayEvents,
  stoatMessagePrincipal,
  type StoatGatewayEvent,
} from './stoat-gateway-identity.js';

interface StoatSocket {
  readyState: number;
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export interface StoatGatewayConfig {
  url: string;
  token: string;
  botUserId: string;
  serverId: string;
  onMessage: (principal: { userId: string; serverId: string; channelId: string }, event: StoatGatewayEvent) => void | Promise<void>;
  onState?: (state: 'connecting' | 'authenticated' | 'ready' | 'disconnected' | 'stopped') => void;
  createSocket?: (url: string) => StoatSocket;
}

const idPattern = /^[A-Za-z0-9_-]{1,64}$/;
const MIN_RECONNECT_MS = 1_000;
const MAX_RECONNECT_MS = 60_000;
const PING_INTERVAL_MS = 20_000;
const AUTH_TIMEOUT_MS = 15_000;

/**
 * Persistent Stoat Events gateway worker. It uses the documented Authenticate
 * event rather than putting the bot token in a URL. Callbacks run only after
 * Authenticated and Ready have been received on the same socket.
 */
export class StoatGatewayWorker {
  private socket: StoatSocket | null = null;
  private authenticated = false;
  private ready = false;
  private stopped = true;
  private channelServerIndex: ReadonlyMap<string, string> = new Map();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private authTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelay = MIN_RECONNECT_MS;

  constructor(private readonly config: StoatGatewayConfig) {
    const parsed = new URL(config.url);
    // The gateway receives the bot credential during Authenticate. Restrict
    // the destination to the canonical Stoat host to prevent a misconfigured
    // environment variable from sending that credential to an arbitrary WSS host.
    const queryKeys = [...parsed.searchParams.keys()];
    const allowedQuery = queryKeys.every((key) => key === 'version' || key === 'format')
      && parsed.searchParams.getAll('version').length <= 1
      && parsed.searchParams.getAll('format').length <= 1
      && (!parsed.searchParams.has('version') || parsed.searchParams.get('version') === '1')
      && (!parsed.searchParams.has('format') || parsed.searchParams.get('format') === 'json');
    if (parsed.protocol !== 'wss:' || parsed.hostname !== 'stoat.chat'
      || parsed.port || parsed.username || parsed.password || parsed.pathname !== '/events'
      || parsed.hash || !allowedQuery || !idPattern.test(config.botUserId)
      || !idPattern.test(config.serverId) || !config.token.trim()) {
      throw new Error('Stoat gateway requires the canonical WSS endpoint, bot identity, server identity, and token.');
    }
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    this.clearTimers();
    const socket = this.socket;
    this.socket = null;
    this.authenticated = false;
    this.ready = false;
    this.channelServerIndex = new Map();
    socket?.close(1000, 'Worker stopped');
    this.config.onState?.('stopped');
  }

  private connect(): void {
    if (this.stopped) return;
    this.config.onState?.('connecting');
    const factory = this.config.createSocket ?? ((url: string) => new WebSocket(url) as unknown as StoatSocket);
    const socket = factory(this.config.url);
    this.socket = socket;
    this.authenticated = false;
    this.ready = false;
    this.channelServerIndex = new Map();

    socket.onopen = () => {
      if (this.socket !== socket || this.stopped) return;
      socket.send(JSON.stringify({ type: 'Authenticate', token: this.config.token }));
      this.authTimer = setTimeout(() => {
        if (this.socket === socket && !this.ready) socket.close(4000, 'Stoat gateway handshake timed out');
      }, AUTH_TIMEOUT_MS);
    };
    socket.onmessage = ({ data }) => {
      if (this.socket !== socket || this.stopped) return;
      let parsed: unknown;
      try {
        parsed = typeof data === 'string' ? JSON.parse(data) : data;
      } catch {
        return;
      }
      for (const event of flattenStoatGatewayEvents(parsed)) this.handleEvent(socket, event);
    };
    socket.onerror = () => {
      if (this.socket === socket) socket.close();
    };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.authenticated = false;
      this.ready = false;
      this.channelServerIndex = new Map();
      this.clearTimers();
      if (this.stopped) return;
      this.config.onState?.('disconnected');
      const delay = this.reconnectDelay;
      this.reconnectDelay = Math.min(this.reconnectDelay * 2, MAX_RECONNECT_MS);
      this.reconnectTimer = setTimeout(() => this.connect(), delay);
    };
  }

  private handleEvent(socket: StoatSocket, event: StoatGatewayEvent): void {
    if (event.type === 'Error' || event.type === 'Logout') {
      socket.close(4001, 'Stoat gateway authentication invalidated');
      return;
    }
    if (event.type === 'Authenticated') {
      this.authenticated = true;
      this.config.onState?.('authenticated');
      return;
    }
    if (event.type === 'Ready') {
      if (!this.authenticated) {
        socket.close(4002, 'Ready received before authentication');
        return;
      }
      try {
        const index = buildStoatChannelServerIndex(true, event as unknown as { type: 'Ready'; channels?: Array<{ _id?: string; id?: string; server?: string }> });
        if (![...index.values()].includes(this.config.serverId)) {
          socket.close(4003, 'Configured Stoat server is not present in Ready data');
          return;
        }
        this.channelServerIndex = index;
        this.ready = true;
        this.reconnectDelay = MIN_RECONNECT_MS;
        this.clearAuthAndReconnectTimers();
        this.config.onState?.('ready');
        this.pingTimer = setInterval(() => {
          if (this.socket === socket && this.ready && socket.readyState === 1) {
            socket.send(JSON.stringify({ type: 'Ping', data: Date.now() }));
          }
        }, PING_INTERVAL_MS);
      } catch {
        socket.close(4004, 'Invalid Stoat Ready payload');
      }
      return;
    }
    if (event.type === 'Message' && this.authenticated && this.ready) {
      const principal = stoatMessagePrincipal(true, event, this.channelServerIndex, this.config.botUserId);
      if (!principal || principal.serverId !== this.config.serverId) return;
      void Promise.resolve(this.config.onMessage(principal, event)).catch(() => {
        // Application callback failures must not crash or authenticate the gateway.
      });
    }
  }

  private clearAuthAndReconnectTimers(): void {
    if (this.authTimer) clearTimeout(this.authTimer);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.authTimer = null;
    this.reconnectTimer = null;
  }

  private clearTimers(): void {
    this.clearAuthAndReconnectTimers();
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }
}

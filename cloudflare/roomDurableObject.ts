import { MAX_WS_PAYLOAD_BYTES, RealtimeEngine } from '../src/server/realtimeEngine.ts';
import type { RealtimeSocket } from '../src/server/realtimeEngine.ts';

/**
 * Cloudflare Workers + Durable Objects adapter (1 Room Code = 1 Durable Object).
 *
 * Notice how RealtimeEngine is decoupled from Express/Vite/filesystem APIs, so a
 * single Durable Object instance can host one isolated room with in-memory state
 * and WebSocket sessions while routing /api/rooms/:roomId and /ws?room=CODE to
 * env.ROOM_DO.idFromName(roomCode).
 */

interface CloudflareWebSocket {
  readyState: number;
  accept(): void;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(event: string, listener: (evt: { data?: unknown }) => void): void;
}

interface CloudflareDurableObjectNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(request: Request): Promise<Response> };
}

export interface CloudflareWorkerEnv {
  ROOM_DO: CloudflareDurableObjectNamespace;
}

declare const WebSocketPair: {
  new (): { 0: CloudflareWebSocket; 1: CloudflareWebSocket };
};

export class RoomDurableObject {
  private readonly engine: RealtimeEngine;

  constructor() {
    this.engine = new RealtimeEngine({
      maxPayloadBytes: MAX_WS_PAYLOAD_BYTES,
      pingIntervalMs: 0, // Managed by client ping/pong and CF runtime
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, rooms: this.engine.getRoomCount() });
    }

    if (url.pathname.startsWith('/api/rooms/')) {
      const code = decodeURIComponent(url.pathname.slice('/api/rooms/'.length)).toUpperCase().trim();
      const preview = this.engine.getRoomPreview(code);
      if (!preview) {
        return Response.json({ ok: false, error: '존재하지 않는 방 코드입니다.' }, { status: 404 });
      }
      return Response.json({ ok: true, ...preview });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();

    const socketAdapter: RealtimeSocket = {
      readyState: 1,
      send: (data: string) => server.send(data),
      close: (code?: number, reason?: string) => server.close(code, reason),
    };

    const handle = this.engine.acceptSocket(socketAdapter);
    server.addEventListener('message', (evt) => {
      if (typeof evt.data === 'string') {
        handle.onMessage(evt.data);
      } else if (evt.data instanceof ArrayBuffer) {
        handle.onMessage(evt.data);
      }
    });
    server.addEventListener('close', () => {
      socketAdapter.readyState = 3;
      handle.onClose();
    });
    server.addEventListener('error', () => {
      socketAdapter.readyState = 3;
      handle.onClose();
    });

    return new Response(null, {
      status: 101,
      webSocket: client,
    } as ResponseInit & { webSocket: unknown });
  }
}

export default {
  async fetch(request: Request, env: CloudflareWorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const roomCode = (url.searchParams.get('room') || url.pathname.split('/').pop() || 'LOBBY')
      .toUpperCase()
      .trim();
    const id = env.ROOM_DO.idFromName(roomCode || 'LOBBY');
    return env.ROOM_DO.get(id).fetch(request);
  },
};

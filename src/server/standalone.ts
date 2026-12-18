import 'dotenv/config';
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { createApiApp } from './httpApp.ts';
import { MAX_WS_PAYLOAD_BYTES, RealtimeEngine } from './realtimeEngine.ts';

function startStandaloneServer() {
  const engine = new RealtimeEngine();
  const app = createApiApp(engine, {
    corsOrigin: process.env.CORS_ORIGIN || '*',
  });

  app.get('/', (_req, res) => {
    res.json({
      ok: true,
      service: 'royalclub-realtime-ws',
      rooms: engine.getRoomCount(),
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });
  wss.on('error', (err) => {
    console.error('[wss] error:', err instanceof Error ? err.message : err);
  });
  wss.on('connection', (ws) => {
    ws.on('error', (err) => {
      console.warn('[ws] socket error:', err instanceof Error ? err.message : err);
      try {
        if (ws.readyState === ws.OPEN || ws.readyState === ws.CONNECTING) {
          ws.close(1009, 'WebSocket protocol/payload error');
        } else {
          ws.terminate();
        }
      } catch {
        // ignore close/terminate errors
      }
    });
  });
  engine.attachToWebSocketServer(wss);

  const port = Number(process.env.PORT) || 3001;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Royal Club standalone WS/API server listening on http://0.0.0.0:${port}`);
  });

  const shutdown = () => {
    engine.dispose();
    wss.close(() => {
      server.close(() => process.exit(0));
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startStandaloneServer();

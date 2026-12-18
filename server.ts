import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer } from 'ws';
import { createApiApp } from './src/server/httpApp.ts';
import { MAX_WS_PAYLOAD_BYTES, RealtimeEngine } from './src/server/realtimeEngine.ts';

async function bootstrap() {
  const engine = new RealtimeEngine();
  const app = createApiApp(engine);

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

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Royal Vegas Card Club server listening on http://0.0.0.0:${port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

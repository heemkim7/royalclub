import express from 'express';
import type { Express } from 'express';
import type { RealtimeEngine } from './realtimeEngine.ts';

export interface CreateApiAppOptions {
  corsOrigin?: string;
}

export function createApiApp(engine: RealtimeEngine, options: CreateApiAppOptions = {}): Express {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  const allowedOrigins = (options.corsOrigin || process.env.CORS_ORIGIN || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

  if (allowedOrigins.length > 0) {
    app.use('/api', (req, res, next) => {
      const origin = req.headers.origin;
      if (origin && (allowedOrigins.includes('*') || allowedOrigins.includes(origin))) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      }
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
    });
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: engine.getRoomCount() });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ ok: true, rooms: engine.getRoomsSummary() });
  });

  app.get('/api/rooms/:roomId', (req, res) => {
    const preview = engine.getRoomPreview(String(req.params.roomId || ''));
    if (!preview) {
      res.status(404).json({ ok: false, error: '존재하지 않는 방 코드입니다.' });
      return;
    }
    res.json({ ok: true, ...preview });
  });

  return app;
}

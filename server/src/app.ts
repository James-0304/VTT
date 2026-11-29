import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { apiLimiter } from './middleware/rateLimit';
import { errorHandler } from './middleware/errorHandler';
import { authRouter } from './modules/auth/auth.routes';
import { usersRouter } from './modules/users/users.routes';
import { campaignsRouter } from './modules/campaigns/campaigns.routes';
import { applicationsRouter } from './modules/applications/applications.routes';
import { charactersRouter } from './modules/characters/characters.routes';
import { questsRouter } from './modules/quests/quests.routes';
import { storyRouter } from './modules/story/story.routes';
import { sessionsRouter } from './modules/sessions/sessions.routes';
import { notificationsRouter } from './modules/notifications/notifications.routes';
import { reportsRouter } from './modules/reports/reports.routes';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  const allowedOrigins = new Set(
    [env.corsOrigin, 'http://localhost:4200', 'http://127.0.0.1:4200', 'http://localhost:8100'].filter(Boolean)
  );
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || env.nodeEnv !== 'production' && allowedOrigins.has(origin) || origin === env.corsOrigin) {
          cb(null, true);
          return;
        }
        cb(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

  app.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'questboard-api', timestamp: new Date().toISOString() });
  });

  app.use('/api/v1', apiLimiter);
  app.use('/api/v1', authRouter);
  app.use('/api/v1', usersRouter);
  app.use('/api/v1', campaignsRouter);
  app.use('/api/v1', applicationsRouter);
  app.use('/api/v1', charactersRouter);
  app.use('/api/v1', questsRouter);
  app.use('/api/v1', storyRouter);
  app.use('/api/v1', sessionsRouter);
  app.use('/api/v1', notificationsRouter);
  app.use('/api/v1', reportsRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Endpoint not found.',
      },
    });
  });

  app.use(errorHandler);

  return app;
}

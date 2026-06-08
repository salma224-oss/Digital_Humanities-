import './config/env.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';

import { optionalAuth, authenticate } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import sessionRoutes from './routes/sessions.js';
import exportRoutes from './routes/export.js';
import analysisRoutes from './routes/analysis.js';

import { setupClassroomSocket } from './socket/classroom.js';
import { errorHandler } from './middleware/errorHandler.js';
import { rateLimiter, authRateLimiter } from './middleware/rateLimiter.js';
import { getDbStatus } from './db/index.js';

const defaultOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];
const allowedOrigins = (process.env.FRONTEND_URLS || process.env.FRONTEND_URL || defaultOrigins.join(','))
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const app = express();
const httpServer = createServer(app);

const io = new SocketIOServer(httpServer, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
  },
});

app.use(helmet());
app.use(cors({
  origin: allowedOrigins,
  credentials: true,
}));
app.use(compression());
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use(rateLimiter);

// Optional auth: attaches user if valid token, doesn't block
app.use(optionalAuth);

// Public routes (no auth required, with auth-specific rate limiting)
app.use('/api/auth', authRateLimiter, authRoutes);

// Protected routes (require authentication)
app.use('/api/sessions', authenticate, sessionRoutes);
// Export est une opération stateless (conversion données → PDF/PNG)
// optionalAuth suffit : l'utilisateur peut exporter sans être connecté
app.use('/api/export', optionalAuth, exportRoutes);
app.use('/api/analysis', analysisRoutes);

app.get('/', (req, res) => {
  res.json({
    name: 'The Temporal Atlas API',
    status: 'running',
    routes: ['/auth', '/api/sessions', '/api/export', '/health'],
  });
});

app.get('/health', (req, res) => {
  const database = getDbStatus();
  const appStatus = !database.initialized
    ? 'starting'
    : database.connected
      ? 'healthy'
      : 'degraded';
  const statusCode = database.connected ? 200 : 503;

  res.status(statusCode).json({
    status: appStatus,
    service: 'temporal-atlas-api',
    database,
  });
});

setupClassroomSocket(io);

app.use(errorHandler);
app.set('io', io);

const PORT = process.env.PORT || 3000;

httpServer.listen(PORT, () => {
  console.log(`The Temporal Atlas API running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});

export { app, io };

import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express from 'express';
import { pinoHttp } from 'pino-http';
import { config } from './config/index.js';
import { errorHandler, notFoundHandler } from './errors/index.js';
import { logger } from './lib/logger.js';
import { authRouter } from './routes/auth.route.js';
import { clientsRouter } from './routes/clients.route.js';
import { companiesRouter } from './routes/companies.route.js';
import { expertsRouter } from './routes/experts.route.js';
import { healthRouter } from './routes/health.route.js';
import { projectsRouter } from './routes/projects.route.js';
import { sectorsRouter } from './routes/sectors.route.js';

export const app = express();

app.use(
  pinoHttp({
    logger,
    genReqId: (req, res) => {
      const sent = req.headers['x-request-id'];
      const id = typeof sent === 'string' && sent.length > 0 ? sent : randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : 'info'),
    customSuccessObject: (req, _res, val) => ({ ...val, body: req.body }),
    customErrorObject: (req, _res, _err, val) => ({ ...val, body: req.body }),
  }),
);
// Lets the frontend call the API. Preflight OPTIONS requests are answered here,
// before any route, so they never need a token.
app.use(
  cors({
    origin: config.FRONTEND_ORIGIN,
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);
app.use(express.json());

app.use(healthRouter);
app.use(authRouter);
app.use(sectorsRouter);
app.use(companiesRouter);
app.use(expertsRouter);
app.use(clientsRouter);
app.use(projectsRouter);

app.use(notFoundHandler);
app.use(errorHandler);

import { randomUUID } from 'node:crypto';
import express from 'express';
import { pinoHttp } from 'pino-http';
import { errorHandler, notFoundHandler } from './errors/index.js';
import { logger } from './lib/logger.js';
import { authRouter } from './routes/auth.route.js';
import { healthRouter } from './routes/health.route.js';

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
app.use(express.json());

app.use(healthRouter);
app.use(authRouter);

app.use(notFoundHandler);
app.use(errorHandler);

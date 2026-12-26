import { Redis } from 'ioredis';
import { config } from '../config/index.js';

// Connects only when connect() is called, so start-up can fail cleanly if Redis
// is down. BullMQ workers need maxRetriesPerRequest to be null.
export const redis = new Redis(config.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: null });

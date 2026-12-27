const Redis = require('ioredis');
const crypto = require('crypto');
const config = require('./config');

const redis = new Redis(config.redisUrl, { maxRetriesPerRequest: 2 });
const subscriber = redis.duplicate({ maxRetriesPerRequest: null });
redis.on('error', (e) => console.error('[redis]', e.message));
subscriber.on('error', (e) => console.error('[redis:sub]', e.message));

const CHANNEL = `kb:events:${new URL(config.redisUrl).pathname.slice(1) || 0}`;
const publish = (event) => redis.publish(CHANNEL, JSON.stringify(event));
async function onEvent(handler) {
  await subscriber.subscribe(CHANNEL);
  subscriber.on('message', (_c, raw) => handler(JSON.parse(raw)));
}

// Distributed lock so two instances never write the same match at once.
async function withLock(name, fn, ttl = 10000) {
  const key = `kb:lock:${name}`;
  const token = crypto.randomUUID();
  const deadline = Date.now() + ttl;
  while (!(await redis.set(key, token, 'PX', ttl, 'NX'))) {
    if (Date.now() > deadline) throw new Error('Server busy, try again');
    await new Promise((r) => setTimeout(r, 25));
  }
  try {
    return await fn();
  } finally {
    await redis.eval("if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('del',KEYS[1]) end return 0", 1, key, token);
  }
}

// Sliding window limiter, atomic in Redis so it holds across instances.
const LIMIT_SCRIPT = `
local now, window, max = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])
redis.call('zremrangebyscore', KEYS[1], 0, now - window)
if redis.call('zcard', KEYS[1]) >= max then
  local oldest = redis.call('zrange', KEYS[1], 0, 0, 'WITHSCORES')
  return math.max(1, window - (now - tonumber(oldest[2])))
end
redis.call('zadd', KEYS[1], now, ARGV[4])
redis.call('pexpire', KEYS[1], window)
return 0`;
const rateLimit = (key, max, windowMs) =>
  redis.eval(LIMIT_SCRIPT, 1, `kb:rl:${key}`, Date.now(), windowMs, max, crypto.randomUUID());

module.exports = { redis, subscriber, publish, onEvent, withLock, rateLimit };

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const env = process.env;
const isProd = env.NODE_ENV === 'production';
if (isProd && (!env.JWT_SECRET || env.JWT_SECRET.length < 32)) {
  throw new Error('JWT_SECRET (32+ characters) is required in production');
}

module.exports = {
  isProd,
  isTest: env.NODE_ENV === 'test',
  port: Number(env.PORT) || 4000,
  mongoUri: env.MONGO_URI || 'mongodb://127.0.0.1:27017/krikbuzz',
  redisUrl: env.REDIS_URL || 'redis://127.0.0.1:6379',
  jwtSecret: env.JWT_SECRET || 'dev-only-secret-change-me-dev-only-secret',
  clientOrigin: env.CLIENT_ORIGIN || 'http://localhost:5173',
  googleClientId: env.GOOGLE_CLIENT_ID || '',
  geminiKey: env.GEMINI_API_KEY || '',
  geminiModel: env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
};

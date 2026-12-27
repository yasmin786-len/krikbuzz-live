process.env.NODE_ENV = 'test';
process.env.MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/krikbuzz_test';
process.env.REDIS_URL = process.env.TEST_REDIS_URL || 'redis://127.0.0.1:6379/15';
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';

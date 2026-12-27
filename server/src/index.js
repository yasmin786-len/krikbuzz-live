const http = require('http');
const mongoose = require('mongoose');
const config = require('./config');
const { app } = require('./app');
const { attachWebSockets } = require('./ws');
const { sendReminders } = require('./services/notify');

(async () => {
  await mongoose.connect(config.mongoUri);
  await mongoose.syncIndexes();
  const server = http.createServer(app);
  await attachWebSockets(server);
  setInterval(() => sendReminders().catch((e) => console.error('[reminders]', e.message)), 60000);
  server.listen(config.port, () => console.log(`Krikbuzz API on http://localhost:${config.port} | Gemini: ${config.geminiKey ? 'on' : 'off'} | Google login: ${config.googleClientId ? 'on' : 'off'}`));
})().catch((e) => { console.error(e); process.exit(1); });

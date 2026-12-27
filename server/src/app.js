const express = require('express');
const path = require('path');
const fs = require('fs');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const config = require('./config');

const app = express();
app.disable('x-powered-by');
// Google Sign-In needs its script and popup; CSP is left to the hosting proxy.
app.use(helmet({ contentSecurityPolicy: false, crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' } }));
app.use(express.json({ limit: '400kb' }));
app.use(cookieParser());

// CSRF guard: browsers send Origin on cross-site writes.
app.use((req, res, next) => {
  const { origin } = req.headers;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origin && !originAllowed(origin, req.headers.host)) {
    return res.status(403).json({ error: 'Cross-origin request blocked' });
  }
  next();
});
function originAllowed(origin, host) {
  try { return origin === config.clientOrigin || new URL(origin).host === host; } catch { return false; }
}

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', require('./routes/auth').router);
app.use('/api/matches', require('./routes/matches'));
app.use('/api/admin', require('./routes/admin').router);
app.use('/api', require('./routes/account'));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

const dist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('/{*page}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, _req, res, _next) => {
  const status = err.status || (err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500);
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Something went wrong' : err.message });
});

module.exports = { app, originAllowed };

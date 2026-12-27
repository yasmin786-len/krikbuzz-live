const router = require('express').Router();
const bcrypt = require('bcrypt');
const { OAuth2Client } = require('google-auth-library');
const config = require('../config');
const { User, Notification } = require('../models');
const { signIn, signOut, requireAuth, publicUser } = require('../auth');
const { rateLimit } = require('../redis');
const { RuleError } = require('../services/engine');

const google = new OAuth2Client();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

async function verifyGoogle(credential) {
  if (!config.googleClientId) throw new RuleError('Google sign-in is not configured on this server', 503);
  try {
    const ticket = await google.verifyIdToken({ idToken: str(credential), audience: config.googleClientId });
    const p = ticket.getPayload();
    if (!p.email_verified) throw new Error('unverified');
    return p;
  } catch {
    throw new RuleError('Google sign-in could not be verified', 401);
  }
}

async function freeUsername(seed) {
  const base = seed.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 18) || 'fan';
  let name = base;
  while (await User.exists({ username: name })) name = `${base}_${Math.floor(Math.random() * 10000)}`;
  return name;
}

const welcome = (user) => Notification.create({ user: user._id, type: 'system', title: 'Welcome to Krikbuzz Live', body: 'Open a live match and predict the next over to earn points.' });

async function throttle(req) {
  if (config.isTest) return;
  if (await rateLimit(`auth:${req.ip}`, 20, 60000)) throw new RuleError('Too many attempts, wait a minute', 429);
}

router.get('/config', (_req, res) => res.json({ googleClientId: config.googleClientId, aiEnabled: Boolean(config.geminiKey) }));

router.post('/signup', async (req, res) => {
  await throttle(req);
  const name = str(req.body.name);
  const email = str(req.body.email).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (name.length < 2 || name.length > 60) throw new RuleError('Enter your name (2 to 60 characters)');
  if (!EMAIL.test(email)) throw new RuleError('Enter a valid email address');
  if (password.length < 8 || password.length > 72) throw new RuleError('Password must be 8 to 72 characters');
  if (await User.exists({ email })) throw new RuleError('An account with this email already exists', 409);
  const user = await User.create({ name, email, username: await freeUsername(name.replace(/\s+/g, '_')), passwordHash: await bcrypt.hash(password, 12) });
  await welcome(user);
  const token = signIn(res, user);
  res.status(201).json({ user: publicUser(user, true), token });
});

router.post('/login', async (req, res) => {
  await throttle(req);
  const user = await User.findOne({ email: str(req.body.email).toLowerCase() }).select('+passwordHash');
  const ok = user?.passwordHash && await bcrypt.compare(String(req.body.password || ''), user.passwordHash);
  if (!ok) throw new RuleError('Email or password is incorrect', 401);
  const token = signIn(res, user, req.body.remember !== false);
  res.json({ user: publicUser(user, true), token });
});

router.post('/google', async (req, res) => {
  await throttle(req);
  const p = await verifyGoogle(req.body.credential);
  let user = await User.findOne({ googleId: p.sub });
  if (!user) {
    // Never link silently: signup emails are not verified, so linking needs a password login first.
    if (await User.exists({ email: p.email.toLowerCase() })) {
      throw new RuleError('This email already has a password account. Log in with it, then connect Google in Settings.', 409);
    }
    const name = (p.name || p.email.split('@')[0]).slice(0, 60);
    user = await User.create({ name, email: p.email, googleId: p.sub, username: await freeUsername(name.replace(/\s+/g, '_')) });
    await welcome(user);
  }
  const token = signIn(res, user);
  res.json({ user: publicUser(user), token });
});

router.post('/logout', (req, res) => { signOut(res); res.json({ ok: true }); });

router.get('/me', requireAuth, async (req, res) => {
  const full = await User.findById(req.user._id).select('+passwordHash');
  res.json({ user: publicUser(full, Boolean(full.passwordHash)) });
});

module.exports = { router, verifyGoogle };

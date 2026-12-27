const router = require('express').Router();
const bcrypt = require('bcrypt');
const { User, Prediction, Message, Notification, Match } = require('../models');
const { requireAuth, publicUser, signIn, signOut } = require('../auth');
const { standings, publicRow } = require('../services/leaderboard');
const { RuleError } = require('../services/engine');
const { verifyGoogle } = require('./auth');

router.use(requireAuth);
const full = (id) => User.findById(id).select('+passwordHash');
const send = async (res, id) => {
  const u = await full(id);
  res.json({ user: publicUser(u, Boolean(u.passwordHash)) });
};

router.get('/leaderboard', async (req, res) => {
  const scope = ['overall', 'match', 'series', 'tournament'].includes(req.query.scope) ? req.query.scope : 'overall';
  const matches = await Match.find({}, 'series tournament title teams.short status startTime').sort({ startTime: -1 }).lean();
  const options = {
    series: [...new Set(matches.map((m) => m.series))],
    tournament: [...new Set(matches.map((m) => m.tournament))],
    match: matches.map((m) => ({ id: String(m._id), label: `${m.teams[0].short} vs ${m.teams[1].short} · ${m.title}`, status: m.status })),
  };
  let value = typeof req.query.value === 'string' ? req.query.value : '';
  if (scope === 'match' && !options.match.some((m) => m.id === value)) value = (options.match.find((m) => m.status === 'live') || options.match[0])?.id;
  if ((scope === 'series' || scope === 'tournament') && !value) value = options[scope][0];
  const rows = scope !== 'overall' && !value ? [] : await standings({ scope, matchId: value, name: value });
  const page = Math.max(1, Number(req.query.page) || 1);
  const mine = rows.find((r) => r.userId === req.user.id);
  res.json({
    scope, value, options, total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / 10)),
    rows: rows.slice((page - 1) * 10, page * 10).map((r) => publicRow(r, req.user.id)),
    me: mine ? publicRow(mine, req.user.id) : null,
    averageAccuracy: rows.length ? Math.round(rows.slice(0, 10).reduce((a, r) => a + r.accuracy, 0) / Math.min(10, rows.length)) : 0,
  });
});

router.get('/predictions', async (req, res) => {
  const predictions = await Prediction.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(200)
    .populate('match', 'title series teams.short').lean();
  res.json({ predictions });
});

router.get('/profile', async (req, res) => {
  const [rows, predictions, messages] = await Promise.all([
    standings(),
    Prediction.find({ user: req.user._id }).sort({ createdAt: 1 }).populate('match', 'title teams.short').lean(),
    Message.countDocuments({ user: req.user._id, removed: false }),
  ]);
  const me = rows.find((r) => r.userId === req.user.id);
  const settled = predictions.filter((p) => p.status === 'settled');
  const correct = settled.filter((p) => p.points === 10).length;
  let streak = 0;
  let bestStreak = 0;
  let total = 0;
  const timeline = settled.map((p, i) => {
    streak = p.points === 10 ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
    total += p.points;
    return { n: i + 1, points: p.points, total, accuracy: Math.round((settled.slice(0, i + 1).filter((x) => x.points === 10).length * 100) / (i + 1)) };
  });
  const accuracy = settled.length ? Math.round((correct * 100) / settled.length) : 0;
  const badges = [
    { id: 'first', name: 'First Prediction', hint: 'Make one prediction', earned: predictions.length >= 1 },
    { id: 'top', name: 'Top Predictor', hint: 'Reach the top 3', earned: Boolean(me && me.rank <= 3) },
    { id: 'accuracy', name: 'High Accuracy', hint: '60%+ over 10 overs', earned: settled.length >= 10 && accuracy >= 60 },
    { id: 'streak', name: 'Winning Streak', hint: '3 exact in a row', earned: bestStreak >= 3 },
    { id: 'expert', name: 'Series Expert', hint: 'Score 100 points', earned: total >= 100 },
  ];
  res.json({
    stats: { points: total, rank: me?.rank || null, predictions: predictions.length, settled: settled.length, correct,
      incorrect: settled.length - correct, accuracy, matches: new Set(predictions.map((p) => String(p.match?._id))).size, bestStreak, messages },
    timeline, badges, recent: predictions.slice(-8).reverse(),
  });
});

router.patch('/account', async (req, res) => {
  const b = req.body;
  const set = {};
  const text = (key, min, max) => {
    if (b[key] === undefined) return;
    const v = String(b[key]).trim();
    if (v.length < min || v.length > max) throw new RuleError(`${key} must be ${min} to ${max} characters`);
    set[key] = v;
  };
  text('name', 2, 60);
  text('username', 3, 24);
  text('college', 0, 80);
  if (set.username && !/^\w+$/.test(set.username)) throw new RuleError('Username can use letters, numbers and _ only');
  if (set.username && await User.exists({ username: set.username, _id: { $ne: req.user._id } })) throw new RuleError('Username is taken', 409);
  if (b.email !== undefined && String(b.email).toLowerCase() !== req.user.email) {
    const email = String(b.email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new RuleError('Enter a valid email address');
    const u = await full(req.user._id);
    if (!u.passwordHash || !await bcrypt.compare(String(b.currentPassword || ''), u.passwordHash)) throw new RuleError('Enter your current password to change email', 403);
    if (await User.exists({ email })) throw new RuleError('That email is already in use', 409);
    set.email = email;
  }
  if (b.avatar !== undefined) {
    if (b.avatar !== '' && !(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(b.avatar) && b.avatar.length < 300000)) {
      throw new RuleError('Picture must be a PNG, JPEG or WebP under 200 KB');
    }
    set.avatar = b.avatar;
  }
  if (Array.isArray(b.favoriteTeams)) set.favoriteTeams = [...new Set(b.favoriteTeams.map((t) => String(t).slice(0, 30)))].slice(0, 10);
  for (const [k, v] of Object.entries(b.prefs || {})) {
    if (['liveMatch', 'wickets', 'predictions', 'leaderboard', 'reminders', 'ai'].includes(k)) set[`prefs.${k}`] = Boolean(v);
  }
  const s = b.settings || {};
  if (['dark', 'light', 'system'].includes(s.theme)) set['settings.theme'] = s.theme;
  if (['public', 'private'].includes(s.visibility)) set['settings.visibility'] = s.visibility;
  if ([5, 15, 30, 60].includes(s.refreshInterval)) set['settings.refreshInterval'] = s.refreshInterval;
  if (s.timeZone !== undefined) {
    try { new Intl.DateTimeFormat('en', { timeZone: s.timeZone }); } catch { throw new RuleError('Unknown time zone'); }
    set['settings.timeZone'] = s.timeZone;
  }
  await User.updateOne({ _id: req.user._id }, { $set: set });
  await send(res, req.user._id);
});

router.post('/account/password', async (req, res) => {
  const u = await full(req.user._id);
  const next = String(req.body.newPassword || '');
  if (next.length < 8 || next.length > 72) throw new RuleError('New password must be 8 to 72 characters');
  if (u.passwordHash && !await bcrypt.compare(String(req.body.currentPassword || ''), u.passwordHash)) throw new RuleError('Current password is incorrect', 403);
  u.passwordHash = await bcrypt.hash(next, 12);
  u.tokenVersion += 1; // signs out every other device
  await u.save();
  const token = signIn(res, u);
  res.json({ ok: true, token });
});

router.post('/account/google', async (req, res) => {
  const p = await verifyGoogle(req.body.credential);
  if (await User.exists({ googleId: p.sub, _id: { $ne: req.user._id } })) throw new RuleError('That Google account is linked to another user', 409);
  await User.updateOne({ _id: req.user._id }, { googleId: p.sub });
  await send(res, req.user._id);
});
router.delete('/account/google', async (req, res) => {
  const u = await full(req.user._id);
  if (!u.passwordHash) throw new RuleError('Set a password before disconnecting Google', 409);
  await User.updateOne({ _id: u._id }, { $unset: { googleId: 1 } });
  await send(res, u._id);
});

router.get('/account/export', async (req, res) => {
  const [predictions, messages, notifications] = await Promise.all([
    Prediction.find({ user: req.user._id }).lean(),
    Message.find({ user: req.user._id }, 'text channel createdAt').lean(),
    Notification.find({ user: req.user._id }, 'title body createdAt read').lean(),
  ]);
  res.attachment('krikbuzz-data.json').json({ account: publicUser(req.user), predictions, messages, notifications });
});

router.delete('/account', async (req, res) => {
  const u = await full(req.user._id);
  if (u.passwordHash) {
    if (!await bcrypt.compare(String(req.body.password || ''), u.passwordHash)) throw new RuleError('Password is incorrect', 403);
  } else if (req.body.confirm !== 'DELETE') throw new RuleError('Type DELETE to confirm');
  await Promise.all([
    Prediction.deleteMany({ user: u._id }), Message.deleteMany({ user: u._id }), Notification.deleteMany({ user: u._id }),
    Match.updateMany({}, { $pull: { followers: u._id } }), User.deleteOne({ _id: u._id }),
  ]);
  signOut(res);
  res.json({ ok: true });
});

router.get('/notifications', async (req, res) => {
  const day = new Date(Date.now() - 864e5);
  const week = new Date(Date.now() - 7 * 864e5);
  const mine = { user: req.user._id };
  const [items, unread, today, thisWeek] = await Promise.all([
    Notification.find(mine).sort({ createdAt: -1 }).limit(100).lean(),
    Notification.countDocuments({ ...mine, read: false }),
    Notification.countDocuments({ ...mine, createdAt: { $gte: day } }),
    Notification.countDocuments({ ...mine, createdAt: { $gte: week } }),
  ]);
  res.json({ notifications: items, summary: { unread, today, week: thisWeek } });
});
router.post('/notifications/read', async (req, res) => {
  const filter = { user: req.user._id };
  if (req.body.id) filter._id = String(req.body.id).match(/^[a-f0-9]{24}$/)?.[0] || null;
  await Notification.updateMany(filter, { read: true });
  res.json({ ok: true });
});
router.delete('/notifications', async (req, res) => {
  await Notification.deleteMany({ user: req.user._id });
  res.json({ ok: true });
});

module.exports = router;

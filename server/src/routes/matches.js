const router = require('express').Router();
const mongoose = require('mongoose');
const { Match, Delivery, Prediction, Message } = require('../models');
const { requireAuth } = require('../auth');
const cricket = require('../services/cricket');
const engine = require('../services/engine');
const { askMatch } = require('../services/ai');
const { isAbusive } = require('../services/moderation');
const { publish, rateLimit, redis } = require('../redis');

const { RuleError } = engine;
const CHANNELS = ['match', 'team1', 'team2', 'predictions', 'analysis', 'general'];

router.use(requireAuth);
router.param('id', async (req, _res, next, id) => {
  if (!mongoose.isValidObjectId(id)) throw new RuleError('Match not found', 404);
  req.match = await Match.findById(id).lean();
  if (!req.match) throw new RuleError('Match not found', 404);
  next();
});

const view = (m, userId) => {
  const { followers = [], __v, _id, ...rest } = m;
  return { ...rest, id: String(_id), following: followers.some((f) => String(f) === userId), openOver: cricket.openOver(m) };
};

router.get('/', async (req, res) => {
  const { status, q } = req.query;
  const filter = ['live', 'upcoming', 'completed'].includes(status) ? { status } : {};
  if (typeof q === 'string' && q.trim()) {
    const rx = new RegExp(q.trim().slice(0, 40).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ series: rx }, { title: rx }, { tournament: rx }, { venue: rx }, { 'teams.name': rx }, { 'teams.short': rx }];
  }
  const matches = await Match.find(filter).sort({ startTime: 1 }).limit(100).lean();
  res.json({ matches: matches.map((m) => view(m, req.user.id)) });
});

router.get('/:id', (req, res) => res.json({ match: view(req.match, req.user.id) }));

router.get('/:id/deliveries', async (req, res) => {
  const after = Math.max(0, Number(req.query.after) || 0);
  const rows = await Delivery.find({ match: req.match._id, seq: { $gt: after } }).sort({ seq: 1 }).lean();
  res.json({ deliveries: rows.map(engine.cleanDelivery) });
});

router.post('/:id/follow', async (req, res) => {
  const following = req.match.followers.some((f) => String(f) === req.user.id);
  await Match.updateOne({ _id: req.match._id }, following ? { $pull: { followers: req.user._id } } : { $addToSet: { followers: req.user._id } });
  res.json({ following: !following });
});

router.post('/:id/predictions', async (req, res) => {
  const prediction = await engine.placePrediction(req.user._id, req.match._id, req.body);
  res.status(201).json({ prediction });
});
router.get('/:id/predictions', async (req, res) => {
  const predictions = await Prediction.find({ match: req.match._id, user: req.user._id }).sort({ innings: -1, over: -1 }).lean();
  res.json({ predictions, openOver: cricket.openOver(req.match) });
});

const channelOf = (v) => (CHANNELS.includes(v) ? v : 'match');
const chatView = (m) => ({
  id: String(m._id), match: String(m.match), channel: m.channel, text: m.text, createdAt: m.createdAt,
  user: { id: String(m.user._id), username: m.user.username, avatar: m.user.avatar, role: m.user.role },
  reactions: (m.reactions || []).reduce((a, r) => ({ ...a, [r.emoji]: (a[r.emoji] || 0) + 1 }), {}),
});
const populated = (query) => query.populate('user', 'username avatar role').lean();

router.get('/:id/chat', async (req, res) => {
  const rows = await populated(Message.find({ match: req.match._id, channel: channelOf(req.query.channel), removed: false }).sort({ createdAt: -1 }).limit(60));
  res.json({ messages: rows.filter((m) => m.user).reverse().map(chatView) });
});

router.post('/:id/chat', async (req, res) => {
  const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 300) throw new RuleError('Message must be 1 to 300 characters');
  const wait = await rateLimit(`chat:${req.user.id}`, 5, 10000);
  if (wait) {
    res.set('Retry-After', String(Math.ceil(wait / 1000)));
    throw new RuleError(`Slow down: 5 messages per 10 seconds. Try again in ${Math.ceil(wait / 1000)}s.`, 429);
  }
  if (await isAbusive(text)) throw new RuleError('Message blocked by moderation. Keep it respectful.', 422);
  const created = await Message.create({ match: req.match._id, channel: channelOf(req.body.channel), user: req.user._id, text });
  const message = chatView(await populated(Message.findById(created._id)));
  await publish({ kind: 'chat', matchId: message.match, message });
  res.status(201).json({ message });
});

router.post('/:id/chat/:messageId/react', async (req, res) => {
  const emoji = String(req.body.emoji);
  if (!['❤️', '🔥', '👏', '👍'].includes(emoji) || !mongoose.isValidObjectId(req.params.messageId)) throw new RuleError('Invalid reaction');
  const filter = { _id: req.params.messageId, match: req.match._id };
  const had = await Message.exists({ ...filter, reactions: { $elemMatch: { user: req.user._id, emoji } } });
  await Message.updateOne(filter, had ? { $pull: { reactions: { user: req.user._id, emoji } } } : { $push: { reactions: { user: req.user._id, emoji } } });
  const row = await populated(Message.findOne(filter));
  if (!row) throw new RuleError('Message not found', 404);
  const message = chatView(row);
  await publish({ kind: 'chat-update', matchId: message.match, message });
  res.json({ message });
});

router.delete('/:id/chat/:messageId', async (req, res) => {
  if (req.user.role !== 'admin') throw new RuleError('Admin access required', 403);
  if (!mongoose.isValidObjectId(req.params.messageId)) throw new RuleError('Message not found', 404);
  await Message.updateOne({ _id: req.params.messageId, match: req.match._id }, { removed: true });
  await publish({ kind: 'chat-remove', matchId: String(req.match._id), id: req.params.messageId });
  res.json({ ok: true });
});

router.get('/:id/online', async (req, res) => {
  const key = `kb:presence:${req.match._id}`;
  await redis.zremrangebyscore(key, 0, Date.now() - 45000);
  const members = await redis.zrange(key, 0, -1);
  const { User } = require('../models');
  const users = await User.find({ _id: { $in: members.slice(0, 50) }, 'settings.visibility': { $ne: 'private' } }, 'username avatar').lean();
  res.json({ count: members.length, users: users.map((u) => ({ id: String(u._id), username: u.username, avatar: u.avatar })) });
});

router.post('/:id/ask', async (req, res) => {
  const question = typeof req.body.question === 'string' ? req.body.question.trim() : '';
  if (!question || question.length > 300) throw new RuleError('Ask a question of up to 300 characters');
  if (await rateLimit(`ask:${req.user.id}`, 10, 60000)) throw new RuleError('Too many questions, wait a minute', 429);
  res.json(await askMatch(req.match, question));
});

module.exports = router;

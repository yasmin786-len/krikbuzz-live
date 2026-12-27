const router = require('express').Router();
const mongoose = require('mongoose');
const { Match, Delivery } = require('../models');
const { requireAuth, requireAdmin } = require('../auth');
const engine = require('../services/engine');
const { redis } = require('../redis');

const { RuleError } = engine;
router.use(requireAuth, requireAdmin);
router.param('id', (_req, _res, next, id) => (mongoose.isValidObjectId(id) ? next() : next(new RuleError('Match not found', 404))));

const autoKey = (id) => `kb:auto:${id}`;
const timers = new Map();

router.post('/matches', async (req, res) => {
  const b = req.body;
  const teams = (b.teams || []).map((t) => ({
    name: String(t.name || '').trim(), short: String(t.short || '').trim().toUpperCase().slice(0, 4), flag: String(t.flag || '').slice(0, 8),
    players: (t.players || []).map((p) => String(p).trim()).filter(Boolean),
  }));
  if (teams.length !== 2 || teams.some((t) => !t.name || !t.short || t.players.length !== 11 || new Set(t.players).size !== 11)) {
    throw new RuleError('Provide two teams, each with a name, short code and 11 different players');
  }
  if (!b.series || Number.isNaN(Date.parse(b.startTime))) throw new RuleError('Series and start time are required');
  const match = await Match.create({
    series: b.series, tournament: b.tournament || b.series, title: b.title || 'Match', venue: b.venue, umpires: b.umpires,
    startTime: b.startTime, maxOvers: Math.min(50, Math.max(1, Number(b.maxOvers) || 20)), teams,
  });
  res.status(201).json({ match });
});

router.post('/matches/:id/start', async (req, res) => res.json({ match: await engine.startMatch(req.params.id, req.body) }));

router.post('/matches/:id/ball', async (req, res) => {
  const input = req.body.random ? engine.randomBall() : req.body;
  const { delivery, state } = await engine.recordDelivery(req.params.id, input);
  res.status(201).json({ delivery: engine.cleanDelivery(delivery), state });
});

router.post('/matches/:id/auto', async (req, res) => {
  const { id } = req.params;
  const stop = async () => { clearInterval(timers.get(id)); timers.delete(id); await redis.del(autoKey(id)); };
  if (!req.body.running) { await stop(); return res.json({ running: false }); }
  const match = await Match.findById(id);
  if (!match) throw new RuleError('Match not found', 404);
  if (match.status !== 'live') throw new RuleError('Start the match first', 409);
  const interval = Math.min(30000, Math.max(1000, Number(req.body.intervalMs) || 4000));
  // One simulator per match across all instances; stopping from any instance removes the key.
  if (!await redis.set(autoKey(id), '1', 'PX', interval * 5, 'NX')) return res.json({ running: true });
  let busy = false;
  timers.set(id, setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      if (!await redis.pexpire(autoKey(id), interval * 5)) return await stop();
      const { state } = await engine.recordDelivery(id, engine.randomBall());
      if (state.result) await stop();
    } catch (e) {
      console.error('[auto]', e.message);
      await stop();
    } finally { busy = false; }
  }, interval));
  res.json({ running: true });
});

router.get('/matches/:id/auto', async (req, res) => res.json({ running: Boolean(await redis.exists(autoKey(req.params.id))) }));

router.delete('/matches/:id', async (req, res) => {
  const match = await Match.findById(req.params.id);
  if (!match) throw new RuleError('Match not found', 404);
  if (match.status !== 'upcoming') throw new RuleError('Only upcoming matches can be deleted', 409);
  await Promise.all([match.deleteOne(), Delivery.deleteMany({ match: match._id })]);
  res.json({ ok: true });
});

const stopAll = () => { timers.forEach(clearInterval); timers.clear(); };
module.exports = { router, stopAll };

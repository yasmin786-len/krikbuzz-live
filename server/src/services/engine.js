const { Match, Delivery, Prediction } = require('../models');
const cricket = require('./cricket');
const ai = require('./ai');
const { notify } = require('./notify');
const { standings } = require('./leaderboard');
const { publish, withLock } = require('../redis');

class RuleError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const snapshot = (m) => ({ id: String(m._id), status: m.status, lastSeq: m.lastSeq, state: m.state });
const cleanDelivery = (d) => {
  const o = d.toObject ? d.toObject() : d;
  const { _id, __v, updatedAt, ...rest } = o;
  return { ...rest, match: String(o.match), wicket: o.wicket?.type ? o.wicket : null };
};

async function startMatch(matchId, { battingFirst = 0, toss } = {}) {
  return withLock(`match:${matchId}`, async () => {
    const match = await Match.findById(matchId);
    if (!match) throw new RuleError('Match not found', 404);
    if (match.status !== 'upcoming') throw new RuleError('Match has already started', 409);
    match.status = 'live';
    match.battingFirst = battingFirst === 1 ? 1 : 0;
    match.toss = toss || `${match.teams[match.battingFirst].name} are batting first`;
    match.state = cricket.computeState(match.toObject(), []);
    await match.save();
    await notify({}, { type: 'live', title: 'Live Match Update', match: match._id, key: `start:${match._id}`,
      body: `${match.teams[0].short} vs ${match.teams[1].short} is now live.` });
    await publish({ kind: 'match', matchId: String(match._id), match: snapshot(match) });
    return match;
  });
}

function validate(input) {
  const runsBat = Number(input.runsBat || 0);
  const extraType = input.extraType || null;
  let extraRuns = Number(input.extraRuns || 0);
  if (!Number.isInteger(runsBat) || runsBat < 0 || runsBat > 6) throw new RuleError('runsBat must be 0 to 6');
  if (![null, 'wide', 'noball', 'bye', 'legbye'].includes(extraType)) throw new RuleError('Unknown extra type');
  if (extraType === 'wide' || extraType === 'noball') extraRuns = extraRuns || 1;
  if (!Number.isInteger(extraRuns) || extraRuns < 0 || extraRuns > 7) throw new RuleError('extraRuns must be 0 to 7');
  if (!extraType && extraRuns) throw new RuleError('extraRuns needs an extraType');
  if (['wide', 'bye', 'legbye'].includes(extraType) && runsBat) throw new RuleError('No bat runs on this extra');
  if (extraType === 'noball' && extraRuns !== 1) throw new RuleError('A no ball carries exactly 1 extra run');
  if ((extraType === 'bye' || extraType === 'legbye') && !extraRuns) throw new RuleError('Byes need extraRuns');
  const type = input.wicket?.type || null;
  if (type && !['bowled', 'caught', 'lbw', 'run out', 'stumped', 'hit wicket'].includes(type)) throw new RuleError('Unknown wicket type');
  if (type && extraType === 'wide' && !['run out', 'stumped', 'hit wicket'].includes(type)) throw new RuleError('Not possible on a wide');
  if (type && extraType === 'noball' && type !== 'run out') throw new RuleError('Only a run out is possible on a no ball');
  return { runsBat, extraType, extraRuns, wicketType: type };
}

async function recordDelivery(matchId, input, { quiet = false } = {}) {
  const v = validate(input);
  const result = await withLock(`match:${matchId}`, async () => {
    const match = await Match.findById(matchId);
    if (!match) throw new RuleError('Match not found', 404);
    if (match.status !== 'live') throw new RuleError('Match is not live', 409);
    const plain = match.toObject();
    const history = await Delivery.find({ match: matchId }).sort({ seq: 1 }).lean();
    const state = cricket.computeState(plain, history);
    const number = cricket.currentInnings(plain, state);
    if (!number) throw new RuleError('Match is complete', 409);
    const inn = state.innings[number - 1] || cricket.newInnings(plain, number);

    const fielding = match.teams[1 - inn.battingTeam].players;
    const startingOver = inn.balls % 6 === 0 && (!inn.overs[inn.balls / 6]);
    let bowler = inn.bowler;
    if (startingOver) {
      const attack = fielding.slice(-5);
      bowler = input.bowler || attack[Math.floor(inn.balls / 6) % attack.length];
      if (bowler === inn.bowler) throw new RuleError('A bowler cannot bowl consecutive overs');
    }
    if (!fielding.includes(bowler)) throw new RuleError('Bowler is not in the fielding side');

    const d = {
      match: match._id, seq: (history.at(-1)?.seq || 0) + 1, innings: number, over: Math.floor(inn.balls / 6),
      striker: inn.striker, nonStriker: inn.nonStriker, bowler,
      runsBat: v.runsBat, extraType: v.extraType, extraRuns: v.extraRuns,
    };
    if (v.wicketType) {
      const playerOut = v.wicketType === 'run out' && input.wicket.playerOut === inn.nonStriker ? inn.nonStriker : inn.striker;
      const fielder = ['caught', 'run out', 'stumped'].includes(v.wicketType)
        ? (fielding.includes(input.wicket.fielder) ? input.wicket.fielder : fielding[d.seq % fielding.length]) : undefined;
      d.wicket = { type: v.wicketType, playerOut, fielder };
    }
    d.ball = (inn.balls % 6) + (cricket.isLegal(d) ? 1 : 0);
    d.commentary = ai.templateCommentary(d);

    const saved = await Delivery.create(d);
    const next = cricket.computeState(plain, [...history, saved.toObject()]);
    match.state = next;
    match.lastSeq = d.seq;
    if (next.result) match.status = 'completed';
    match.markModified('state');
    await match.save();
    // Publish inside the lock so every instance sees deliveries in sequence order.
    await publish({ kind: 'delivery', matchId: String(match._id), seq: d.seq, delivery: cleanDelivery(saved), match: snapshot(match) });
    return { match, delivery: saved, state: next, number };
  });

  await afterDelivery(result, { quiet });
  return result;
}

// Settlement and notifications happen after the broadcast so they never delay it.
async function afterDelivery({ match, delivery, state, number }, { quiet }) {
  const inn = state.innings[number - 1];
  const over = inn.overs.at(-1);
  if (over.legal === 6 || inn.closed) await settleOver(match, number, over);

  const [a, b] = match.teams.map((t) => t.short);
  const score = `${match.teams[inn.battingTeam].short} ${inn.runs}/${inn.wickets} (${inn.oversText})`;
  if (delivery.wicket?.type) {
    await notify({}, { type: 'wicket', title: 'Wicket', match: match._id, key: `wicket:${match._id}:${delivery.seq}`,
      body: `${a} vs ${b}: ${delivery.wicket.playerOut} ${delivery.wicket.type}, bowler ${delivery.bowler}. ${score}.` });
  }
  if (inn.closed) {
    const summary = await ai.inningsSummary(match.toObject(), inn);
    await Match.updateOne({ _id: match._id, 'summaries.innings': { $ne: number } }, { $push: { summaries: summary } });
    await notify({}, { type: 'ai', title: 'AI Insight Available', match: match._id, key: `summary:${match._id}:${number}`, body: summary.headline });
    await publish({ kind: 'summary', matchId: String(match._id), summary });
  }
  if (state.result) {
    await notify({}, { type: 'live', title: 'Match Completed', match: match._id, key: `result:${match._id}`, body: `${a} vs ${b}: ${state.result}.` });
    // Overs that never started are void.
    await Prediction.deleteMany({ match: match._id, status: 'pending' });
  }
  if (!quiet) {
    ai.commentary(delivery.toObject(), state.situation).then(async (text) => {
      if (!text) return;
      await Delivery.updateOne({ _id: delivery._id }, { commentary: text, aiCommentary: true });
      await publish({ kind: 'commentary', matchId: String(match._id), seq: delivery.seq, commentary: text });
    }).catch((e) => console.error('[commentary]', e.message));
  }
}

async function settleOver(match, innings, over) {
  const pending = await Prediction.find({ match: match._id, innings, over: over.over, status: 'pending' }).lean();
  if (!pending.length) return;
  const before = new Map((await standings()).map((r) => [r.userId, r.rank]));
  for (const p of pending) {
    const points = cricket.scorePrediction(p.bucket, over.runs);
    const done = await Prediction.findOneAndUpdate({ _id: p._id, status: 'pending' },
      { status: 'settled', points, actualRuns: over.runs, actualBucket: cricket.bucketFor(over.runs), settledAt: new Date() });
    if (!done) continue;
    await notify({ _id: p.user }, { type: 'prediction', title: 'Prediction Result', match: match._id, key: `pred:${p._id}`,
      body: `Over ${over.over + 1} went for ${over.runs} runs. You earned ${points} points.` });
  }
  const after = await standings();
  const settled = new Set(pending.map((p) => String(p.user)));
  for (const row of after) {
    const old = before.get(row.userId);
    if (settled.has(row.userId) && old !== row.rank) {
      await notify({ _id: row.userId }, { type: 'leaderboard', title: 'Leaderboard Update', match: match._id,
        key: `rank:${match._id}:${innings}:${over.over}`, body: `You are now #${row.rank} on the leaderboard.` });
    }
  }
  await publish({ kind: 'leaderboard', matchId: String(match._id) });
}

async function placePrediction(userId, matchId, { bucket, innings, over }) {
  if (!cricket.BUCKETS.includes(bucket)) throw new RuleError('Choose 0-5, 6-10 or 11+');
  return withLock(`match:${matchId}`, async () => {
    const match = await Match.findById(matchId).lean();
    if (!match) throw new RuleError('Match not found', 404);
    const open = cricket.openOver(match);
    if (!open) throw new RuleError('No over is open for predictions', 409);
    if ((innings !== undefined && innings !== open.innings) || (over !== undefined && over !== open.over)) {
      throw new RuleError('That over has already started, predictions are locked', 409);
    }
    try {
      return await Prediction.create({ user: userId, match: matchId, ...open, bucket });
    } catch (e) {
      if (e.code === 11000) throw new RuleError('You already predicted this over', 409);
      throw e;
    }
  });
}

function randomBall() {
  const r = Math.random() * 100;
  if (r < 5) return { wicket: { type: ['bowled', 'caught', 'caught', 'lbw'][Math.floor(Math.random() * 4)] } };
  if (r < 8) return { extraType: 'wide' };
  if (r < 9) return { extraType: 'noball', runsBat: 1 };
  if (r < 11) return { extraType: 'legbye', extraRuns: 1 };
  return { runsBat: r < 40 ? 0 : r < 68 ? 1 : r < 76 ? 2 : r < 77 ? 3 : r < 90 ? 4 : 6 };
}

module.exports = { RuleError, startMatch, recordDelivery, placePrediction, randomBall, cleanDelivery, snapshot };

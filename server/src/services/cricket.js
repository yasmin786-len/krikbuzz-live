// Pure cricket rules: no database, no network. Everything on screen is derived from deliveries.
const BUCKETS = ['low', 'mid', 'high'];
const bucketFor = (runs) => (runs <= 5 ? 'low' : runs <= 10 ? 'mid' : 'high');
const scorePrediction = (picked, runs) => {
  const gap = Math.abs(BUCKETS.indexOf(picked) - BUCKETS.indexOf(bucketFor(runs)));
  return gap === 0 ? 10 : gap === 1 ? 3 : 0;
};

const isLegal = (d) => d.extraType !== 'wide' && d.extraType !== 'noball';
const totalRuns = (d) => (d.runsBat || 0) + (d.extraRuns || 0);
const oversText = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;
const rate = (runs, balls) => (balls ? Number(((runs * 6) / balls).toFixed(2)) : 0);

function newInnings(match, number) {
  const battingTeam = number === 1 ? match.battingFirst : 1 - match.battingFirst;
  const order = match.teams[battingTeam].players;
  return {
    number, battingTeam, runs: 0, wickets: 0, balls: 0,
    extras: { wide: 0, noball: 0, bye: 0, legbye: 0 },
    batting: [], bowling: [], overs: [],
    striker: order[0], nonStriker: order[1], nextBatter: 2, bowler: null, closed: false,
  };
}

const batter = (inn, name) => {
  let row = inn.batting.find((b) => b.name === name);
  if (!row) inn.batting.push((row = { name, runs: 0, balls: 0, fours: 0, sixes: 0, out: null }));
  return row;
};
const bowlerRow = (inn, name) => {
  let row = inn.bowling.find((b) => b.name === name);
  if (!row) inn.bowling.push((row = { name, balls: 0, runs: 0, wickets: 0, maidens: 0 }));
  return row;
};

// Apply one delivery to an innings (mutates it).
function applyDelivery(match, inn, d) {
  const overIndex = Math.floor(inn.balls / 6);
  const s = batter(inn, d.striker);
  batter(inn, d.nonStriker);
  const b = bowlerRow(inn, d.bowler);
  let over = inn.overs[overIndex];
  if (!over) inn.overs.push((over = { over: overIndex, bowler: d.bowler, runs: 0, wickets: 0, legal: 0, conceded: 0, balls: [] }));

  const total = totalRuns(d);
  inn.runs += total;
  over.runs += total;
  if (d.extraType) inn.extras[d.extraType] += d.extraRuns;
  if (d.extraType !== 'wide') s.balls += 1;
  s.runs += d.runsBat || 0;
  if (d.runsBat === 4) s.fours += 1;
  if (d.runsBat === 6) s.sixes += 1;

  const conceded = d.extraType === 'bye' || d.extraType === 'legbye' ? d.runsBat || 0 : total;
  b.runs += conceded;
  over.conceded += conceded;

  if (isLegal(d)) { inn.balls += 1; b.balls += 1; over.legal += 1; }

  let striker = d.striker;
  let nonStriker = d.nonStriker;
  const ran = d.extraType === 'wide' ? d.extraRuns - 1
    : d.extraType === 'noball' ? d.runsBat || 0
    : (d.runsBat || 0) + (d.extraRuns || 0);
  if (ran % 2 === 1) [striker, nonStriker] = [nonStriker, striker];

  let label = d.extraType === 'wide' ? `${total}wd` : d.extraType === 'noball' ? `${total}nb` : String(total);
  if (d.wicket?.type) {
    const out = d.wicket.playerOut || d.striker;
    batter(inn, out).out = { type: d.wicket.type, bowler: d.bowler, fielder: d.wicket.fielder || null };
    inn.wickets += 1;
    over.wickets += 1;
    if (d.wicket.type !== 'run out') b.wickets += 1;
    const incoming = match.teams[inn.battingTeam].players[inn.nextBatter] || null;
    inn.nextBatter += 1;
    if (out === striker) striker = incoming; else nonStriker = incoming;
    if (incoming) batter(inn, incoming);
    label = 'W';
  }
  over.balls.push({ seq: d.seq, label });

  if (over.legal === 6) {
    if (over.conceded === 0) b.maidens += 1;
    [striker, nonStriker] = [nonStriker, striker];
  }
  inn.striker = striker;
  inn.nonStriker = nonStriker;
  inn.bowler = d.bowler;
}

// Rough, explainable model. Shown in the UI as an estimate, not a forecast from real form data.
function winProbability(match, innings) {
  const [first, second] = innings;
  if (!first) return null;
  const maxBalls = match.maxOvers * 6;
  const logistic = (x) => 1 / (1 + Math.exp(-x));
  const projected = (inn) => {
    const left = maxBalls - inn.balls;
    const current = inn.balls ? (inn.runs * 6) / inn.balls : 8;
    const blended = (current * inn.balls + 8 * 36) / (inn.balls + 36);
    return inn.closed ? inn.runs : inn.runs + (blended * left * (1 - inn.wickets * 0.05)) / 6;
  };
  let chasing;
  if (!second) {
    const par = 8 * match.maxOvers;
    chasing = 1 - logistic((projected(first) - par) / 18);
  } else {
    const need = first.runs + 1 - second.runs;
    const left = maxBalls - second.balls;
    if (need <= 0) chasing = 1;
    else if (left <= 0 || second.wickets >= 10) chasing = need === 1 ? 0.5 : 0;
    else {
      const expected = (left * 8.2 * (1 - second.wickets * 0.07)) / 6;
      chasing = logistic((expected - need) / Math.max(1.5, Math.sqrt(left) * 2));
      chasing = Math.min(0.99, Math.max(0.01, chasing));
    }
  }
  const chasingTeam = 1 - match.battingFirst;
  const pct = [0, 0];
  pct[chasingTeam] = Math.round(chasing * 100);
  pct[1 - chasingTeam] = 100 - pct[chasingTeam];
  const projections = innings.map((i) => Math.round(projected(i)));
  return { pct, projected: projections };
}

function computeState(match, deliveries) {
  const innings = [];
  const maxBalls = match.maxOvers * 6;
  for (const d of deliveries) {
    let inn = innings[d.innings - 1];
    if (!inn) innings.push((inn = newInnings(match, d.innings)));
    applyDelivery(match, inn, d);
    const target = d.innings === 2 ? innings[0].runs + 1 : Infinity;
    inn.closed = inn.wickets >= Math.min(10, match.teams[inn.battingTeam].players.length - 1)
      || inn.balls >= maxBalls || inn.runs >= target;
  }
  const names = match.teams.map((t) => t.name);
  let result = null;
  let situation = '';
  const [first, second] = innings;
  if (second?.closed) {
    const chaser = names[second.battingTeam];
    const defender = names[first.battingTeam];
    if (second.runs > first.runs) result = `${chaser} won by ${match.teams[second.battingTeam].players.length - 1 - second.wickets} wickets`;
    else if (second.runs < first.runs) result = `${defender} won by ${first.runs - second.runs} runs`;
    else result = 'Match tied';
    situation = result;
  } else if (second) {
    const need = first.runs + 1 - second.runs;
    situation = `${names[second.battingTeam]} need ${need} run${need === 1 ? '' : 's'} in ${maxBalls - second.balls} balls`;
  } else if (first?.closed) {
    situation = `Innings break: target ${first.runs + 1}`;
  } else if (first) {
    situation = `${names[first.battingTeam]} batting first, ${first.runs}/${first.wickets}`;
  }
  for (const inn of innings) {
    inn.oversText = oversText(inn.balls);
    inn.runRate = rate(inn.runs, inn.balls);
  }
  const requiredRate = second && !second.closed ? rate(first.runs + 1 - second.runs, maxBalls - second.balls) : null;
  return { innings, result, situation, requiredRate, probability: winProbability(match, innings) };
}

// Which innings the next ball belongs to (null when the match is over).
function currentInnings(match, state) {
  const inns = state?.innings || [];
  if (!inns.length) return 1;
  const last = inns[inns.length - 1];
  if (!last.closed) return last.number;
  return last.number === 1 ? 2 : null;
}

// The only over a fan can predict: the first one that has not started.
function openOver(match) {
  if (match.status === 'completed') return null;
  const innings = currentInnings(match, match.state);
  if (!innings) return null;
  const inn = match.state?.innings?.[innings - 1];
  const over = inn ? inn.overs.length : 0;
  return over < match.maxOvers ? { innings, over } : null;
}

module.exports = { BUCKETS, bucketFor, scorePrediction, isLegal, totalRuns, oversText, computeState, currentInnings, openOver, newInnings };

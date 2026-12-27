const c = require('../src/services/cricket');
const ai = require('../src/services/ai');
const { localCheck } = require('../src/services/moderation');

const players = (p) => Array.from({ length: 11 }, (_, i) => `${p}${i}`);
const match = { maxOvers: 2, battingFirst: 0, status: 'live', teams: [{ name: 'A', players: players('a') }, { name: 'B', players: players('b') }] };
const ball = (seq, extra = {}) => ({ seq, innings: 1, striker: 'a0', nonStriker: 'a1', bowler: 'b10', runsBat: 0, extraRuns: 0, ...extra });

test('buckets and points: exact 10, adjacent 3, else 0', () => {
  expect([0, 5, 6, 10, 11].map(c.bucketFor)).toEqual(['low', 'low', 'mid', 'mid', 'high']);
  expect(c.scorePrediction('low', 4)).toBe(10);
  expect(c.scorePrediction('mid', 4)).toBe(3);
  expect(c.scorePrediction('high', 4)).toBe(0);
  expect(c.scorePrediction('mid', 12)).toBe(3);
});

test('wides and no balls add runs but not legal balls; byes are not charged to the bowler', () => {
  const s = c.computeState(match, [
    ball(1, { extraType: 'wide', extraRuns: 1 }),
    ball(2, { extraType: 'noball', extraRuns: 1, runsBat: 4 }),
    ball(3, { extraType: 'legbye', extraRuns: 1 }),
    ball(4, { striker: 'a1', nonStriker: 'a0', runsBat: 6 }),
  ]);
  const inn = s.innings[0];
  expect([inn.runs, inn.balls, inn.oversText]).toEqual([13, 2, '0.2']);
  expect(inn.bowling[0].runs).toBe(12);
  expect(inn.runRate).toBe(39);
});

test('wicket brings in the next batter and chase result is detected', () => {
  const first = [ball(1, { runsBat: 4 }), ball(2, { wicket: { type: 'bowled', playerOut: 'a0' } })];
  for (let i = 3; i <= 12; i += 1) first.push(ball(i));
  let s = c.computeState(match, first);
  expect(s.innings[0].wickets).toBe(1);
  expect(s.innings[0].closed).toBe(true);
  expect(s.innings[0].batting.map((b) => b.name)).toContain('a2');
  s = c.computeState(match, [...first, ball(13, { innings: 2, striker: 'b0', nonStriker: 'b1', bowler: 'a10', runsBat: 6 })]);
  expect(s.result).toBe('B won by 10 wickets');
  expect(s.probability.pct).toEqual([0, 100]);
});

test('open over is the first one not yet started', () => {
  expect(c.openOver({ ...match, state: c.computeState(match, []) })).toEqual({ innings: 1, over: 0 });
  expect(c.openOver({ ...match, state: c.computeState(match, [ball(1)]) })).toEqual({ innings: 1, over: 1 });
});

test('AI answers come from match data and refuse what it cannot know', async () => {
  const m = { ...match, series: 's', venue: 'Oval', state: c.computeState(match, [ball(1, { runsBat: 4 })]) };
  expect((await ai.askMatch(m, 'What is the score?')).answer).toContain('A 4/0');
  expect((await ai.askMatch(m, 'What is the pitch report?')).answerable).toBe(false);
  expect(ai.numbersSupported('He made 99', 'runs 4')).toBe(false);
});

test('moderation catches disguised abuse without blocking normal chat', () => {
  expect(localCheck('you are an 1d10t')).toBe(true);
  expect(localCheck('f u c k this')).toBe(true);
  expect(localCheck('What a brilliant six, classic Scunthorpe shot')).toBe(false);
});

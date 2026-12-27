// DEVELOPMENT DEMO DATA ONLY. All player and fan names are fictional.
// Matches are generated ball by ball through the real engine, so every number is computed.
const mongoose = require('mongoose');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const config = require('../src/config');
const models = require('../src/models');
const engine = require('../src/services/engine');
const { openOver } = require('../src/services/cricket');
const { redis, subscriber } = require('../src/redis');

const { User, Match, Message } = models;
if (config.isProd) { console.error('Refusing to seed in production'); process.exit(1); }

const squads = {
  IND: ['R. Sharan', 'S. Gill-Rao', 'V. Kumar', 'S. Iyengar', 'R. Pillai', 'H. Pandit', 'S. Dubey', 'A. Patil', 'K. Yadu', 'J. Bose', 'M. Siraj-Ali'],
  PAK: ['M. Rizwi', 'B. Azeem', 'F. Zaman-Khan', 'S. Ayub-Shah', 'I. Ahmed-Butt', 'S. Khanzada', 'M. Nawab', 'S. Afridah', 'H. Raufi', 'N. Shahid', 'A. Abrar'],
  AUS: ['T. Harlow', 'D. Warrin', 'M. Marlow', 'G. Maxfield', 'J. Inglewood', 'T. Davidson', 'C. Greene', 'P. Cummings', 'M. Starling', 'A. Zampton', 'J. Hazelton'],
  ENG: ['J. Butterfield', 'P. Salter', 'B. Duckworth', 'H. Brooks', 'L. Livingston', 'M. Alison', 'S. Curran-Hill', 'C. Jordan-Ray', 'J. Archwell', 'A. Rashford', 'M. Woodley'],
};
const COUNTRY = {
  IND: ['India', 'in'], PAK: ['Pakistan', 'pk'], AUS: ['Australia', 'au'], ENG: ['England', 'gb-eng'], SA: ['South Africa', 'za'],
  NZ: ['New Zealand', 'nz'], SL: ['Sri Lanka', 'lk'], BAN: ['Bangladesh', 'bd'], AFG: ['Afghanistan', 'af'],
};
const team = (short) => ({
  short, name: COUNTRY[short][0], flag: COUNTRY[short][1],
  players: squads[short] || Array.from({ length: 11 }, (_, i) => `${COUNTRY[short][0]} Player ${i + 1}`),
});
const SERIES = 'Demo T20 Series 2026';
const hours = (h) => new Date(Date.now() + h * 36e5);

async function play(match, fans, { innings1 = 120, innings2 = 0, stopWhenNeed = 0 } = {}) {
  const buckets = ['low', 'mid', 'mid', 'high'];
  for (let i = 0; i < 400; i += 1) {
    const m = await Match.findById(match._id).lean();
    if (m.status !== 'live') break;
    const inns = m.state?.innings || [];
    const second = inns[1] || inns[0]?.closed;
    if (!second && (inns[0]?.balls || 0) >= innings1) break;
    if (second && (inns[1]?.balls || 0) >= innings2) break;
    if (inns[1] && stopWhenNeed && inns[0].runs + 1 - inns[1].runs <= stopWhenNeed) break;
    const open = openOver(m);
    const inn = m.state?.innings?.[open?.innings - 1];
    if (open && (!inn || inn.balls % 6 === 0)) {
      for (const [index, fan] of fans.entries()) {
        if (Math.random() < 0.8 - index * 0.04) {
          await engine.placePrediction(fan._id, match._id, { bucket: buckets[Math.floor(Math.random() * 4)] }).catch(() => {});
        }
      }
    }
    await engine.recordDelivery(match._id, engine.randomBall(), { quiet: true });
  }
}

(async () => {
  await mongoose.connect(config.mongoUri);
  await Promise.all(Object.values(models).filter((m) => m.modelName && m.modelName !== 'User').map((m) => m.deleteMany({})));
  await User.deleteMany({ email: /@demo\.krikbuzz\.local$/ });
  await mongoose.syncIndexes();

  // Demo fans get random passwords nobody knows: they exist only to fill the leaderboard.
  const passwordHash = await bcrypt.hash(crypto.randomUUID(), 10);
  const fans = await User.insertMany(['ArjunK', 'CricketQueen', 'RohitFan', 'IndCricket', 'CricketHub', 'StarPredictor', 'BoundaryBaba', 'SixMachine', 'MatchMind', 'YorkerKing', 'CoverDrive', 'PitchSide']
    .map((u) => ({ name: u, username: u, email: `${u.toLowerCase()}@demo.krikbuzz.local`, passwordHash })));

  const make = (a, b, title, extra) => Match.create({
    series: SERIES, tournament: 'Demo World Cup 2026', title, teams: [team(a), team(b)],
    venue: 'Eden Gardens, Kolkata', umpires: 'Demo Umpire A, Demo Umpire B', startTime: hours(-2), ...extra,
  });

  const done = await make('IND', 'AFG', 'Match 7', { startTime: hours(-48) });
  await engine.startMatch(done._id, { battingFirst: 0 });
  await play(done, fans, { innings2: 120 });

  const main = await make('IND', 'PAK', 'Match 8');
  await engine.startMatch(main._id, { battingFirst: 1, toss: 'India won the toss and elected to bowl' });
  await play(main, fans, { innings2: 108, stopWhenNeed: 14 });

  const other = await make('AUS', 'ENG', 'Match 9', { venue: 'MCG, Melbourne', startTime: hours(-1) });
  await engine.startMatch(other._id, { battingFirst: 1 });
  await play(other, fans.slice(0, 5), { innings1: 78 });

  await make('SA', 'NZ', 'Match 10', { startTime: hours(27), venue: 'Newlands, Cape Town' });
  await make('SL', 'BAN', 'Match 11', { startTime: hours(51), venue: 'Colombo' });

  const lines = ['What a game this is!', 'That bowling spell changed everything.', 'Can they finish it from here?', 'Predicted a big over, fingers crossed!', 'Superb running between the wickets.'];
  for (const [i, text] of lines.entries()) await Message.create({ match: main._id, channel: 'match', user: fans[i]._id, text });

  console.log('Demo data ready. Sign up in the app, then run: npm run make-admin -- <your email>');
  await mongoose.disconnect();
  redis.disconnect();
  subscriber.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });

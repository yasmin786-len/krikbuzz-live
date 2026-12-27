const http = require('http');
const request = require('supertest');
const mongoose = require('mongoose');
const WebSocket = require('ws');
const config = require('../src/config');
const { app } = require('../src/app');
const { attachWebSockets } = require('../src/ws');
const { redis, subscriber } = require('../src/redis');
const { User, Match, Delivery, Notification } = require('../src/models');

let server; let wss; let port; let fan; let rival; let admin; let matchId;
const players = (p) => Array.from({ length: 11 }, (_, i) => `${p} ${i + 1}`);
const auth = (u) => ({ Authorization: `Bearer ${u.token}` });
const signup = async (name, email) => (await request(app).post('/api/auth/signup').send({ name, email, password: 'password123' })).body;
const ball = (body = {}) => request(app).post(`/api/admin/matches/${matchId}/ball`).set(auth(admin)).send(body);
const predict = (u, body) => request(app).post(`/api/matches/${matchId}/predictions`).set(auth(u)).send(body);

beforeAll(async () => {
  await mongoose.connect(config.mongoUri);
  await mongoose.connection.db.dropDatabase();
  await mongoose.syncIndexes();
  await redis.flushdb();
  server = http.createServer(app);
  wss = await attachWebSockets(server);
  await new Promise((r) => server.listen(0, r));
  port = server.address().port;
  fan = await signup('Fan One', 'fan@test.dev');
  rival = await signup('Fan Two', 'two@test.dev');
  admin = await signup('Admin', 'admin@test.dev');
  await User.updateOne({ email: 'admin@test.dev' }, { role: 'admin' });
});

afterAll(async () => {
  wss.close();
  wss.clients.forEach((c) => c.terminate());
  await new Promise((r) => server.close(r));
  await mongoose.disconnect();
  redis.disconnect();
  subscriber.disconnect();
});

describe('auth and roles', () => {
  test('passwords are hashed and never returned', async () => {
    const stored = await User.findOne({ email: 'fan@test.dev' }).select('+passwordHash');
    expect(stored.passwordHash).toMatch(/^\$2/);
    expect(JSON.stringify(fan)).not.toContain('passwordHash');
  });
  test('cookie session persists, logout clears it, protected routes reject', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: 'fan@test.dev', password: 'password123' }).expect(200);
    await agent.get('/api/auth/me').expect(200);
    await agent.post('/api/auth/logout').expect(200);
    await agent.get('/api/auth/me').expect(401);
    await request(app).get('/api/matches').expect(401);
    await request(app).post('/api/auth/login').send({ email: 'fan@test.dev', password: 'wrong' }).expect(401);
  });
  test('bad signup input and cross-origin writes are rejected', async () => {
    await request(app).post('/api/auth/signup').send({ name: 'x', email: 'bad', password: '1' }).expect(400);
    await request(app).post('/api/auth/login').set('Origin', 'https://evil.example').send({}).expect(403);
  });
  test('an invalid Google credential is refused', async () => {
    await request(app).post('/api/auth/google').send({ credential: 'nope' }).expect(401);
  });
  test('fans cannot use admin routes, even by claiming a role', async () => {
    await request(app).post('/api/admin/matches').set(auth(fan)).send({ role: 'admin' }).expect(403);
  });
});

describe('match, predictions and leaderboard', () => {
  test('admin creates and starts a match', async () => {
    const res = await request(app).post('/api/admin/matches').set(auth(admin)).send({
      series: 'Test Series', startTime: new Date().toISOString(), maxOvers: 5,
      teams: [{ name: 'Alpha', short: 'ALP', players: players('A') }, { name: 'Beta', short: 'BET', players: players('B') }],
    }).expect(201);
    matchId = res.body.match._id;
    await request(app).post(`/api/admin/matches/${matchId}/start`).set(auth(admin)).send({}).expect(200);
  });

  test('one prediction per over, locked once the over starts', async () => {
    await predict(fan, { bucket: 'low', innings: 1, over: 0 }).expect(201);
    await predict(fan, { bucket: 'high' }).expect(409);
    await predict(rival, { bucket: 'mid' }).expect(201);
    await ball({ extraType: 'wide' }).expect(201); // even a wide starts the over
    const res = await predict(admin, { bucket: 'low', innings: 1, over: 0 }).expect(409);
    expect(res.body.error).toMatch(/locked/);
  });

  test('over completion scores exact 10, adjacent 3 and updates the board', async () => {
    for (const runsBat of [1, 0, 1, 0, 0, 0]) await ball({ runsBat }).expect(201); // 3 runs
    const res = await request(app).get('/api/leaderboard').set(auth(fan)).expect(200);
    expect(res.body.rows.map((r) => [r.username, r.points, r.accuracy])).toEqual([['Fan_One', 10, 100], ['Fan_Two', 3, 0]]);
    expect(res.body.me.rank).toBe(1);
    expect(await Notification.countDocuments({ type: 'prediction' })).toBe(2);
    for (const scope of ['match', 'series', 'tournament']) {
      const r = await request(app).get(`/api/leaderboard?scope=${scope}&value=${scope === 'match' ? matchId : 'Test%20Series'}`).set(auth(fan));
      expect(r.body.total).toBe(2);
    }
  });

  test('sequence numbers rise without gaps under concurrent writes', async () => {
    const results = await Promise.all([ball(), ball(), ball()]);
    results.forEach((r) => expect(r.status).toBe(201));
    const seqs = (await Delivery.find({ match: matchId }).sort({ seq: 1 })).map((d) => d.seq);
    expect(seqs).toEqual(seqs.map((_, i) => i + 1));
    const match = await Match.findById(matchId);
    expect(match.state.innings[0].balls).toBe(9);
  });

  test('a wicket notifies fans; invalid balls are rejected', async () => {
    await ball({ wicket: { type: 'bowled' } }).expect(201);
    expect(await Notification.countDocuments({ type: 'wicket' })).toBe(3);
    await ball({ runsBat: 9 }).expect(400);
    await ball({ extraType: 'wide', wicket: { type: 'bowled' } }).expect(400);
  });
});

function connect(user, lastSeq) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: auth(user) });
  const seqs = [];
  const synced = new Promise((resolve, reject) => {
    ws.on('error', reject);
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.type === 'ready') ws.send(JSON.stringify({ type: 'subscribe', matchId, lastSeq }));
      if (m.type === 'delivery') seqs.push(m.seq);
      if (m.type === 'synced') resolve();
    });
  });
  return { ws, seqs, synced };
}
const until = async (fn) => { for (let i = 0; i < 100 && !fn(); i += 1) await new Promise((r) => setTimeout(r, 10)); };

describe('websockets', () => {
  test('unauthenticated sockets are refused', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    await new Promise((resolve) => { ws.on('error', resolve); ws.on('open', () => { throw new Error('should not open'); }); });
  });

  test('live ball arrives within a second; reconnect replays only what was missed, in order', async () => {
    const first = connect(fan, 0);
    await first.synced;
    const start = first.seqs.length;
    const t0 = Date.now();
    await ball({ runsBat: 1 });
    await until(() => first.seqs.length > start);
    expect(Date.now() - t0).toBeLessThan(1000);
    const last = first.seqs.at(-1);
    first.ws.close();

    await ball(); await ball({ runsBat: 2 });
    const second = connect(fan, last);
    await ball({ runsBat: 4 }); // recorded while the client is resyncing
    await second.synced;
    await until(() => second.seqs.length >= 3);
    await ball();
    await until(() => second.seqs.length >= 4);
    expect(second.seqs).toEqual([last + 1, last + 2, last + 3, last + 4]);
    second.ws.close();
  });
});

describe('chat, ask, account', () => {
  const say = (text) => request(app).post(`/api/matches/${matchId}/chat`).set(auth(rival)).send({ text });

  test('abuse gets 422 and the sixth message in 10 seconds gets 429', async () => {
    await say('you idiot').expect(422);
    for (let i = 0; i < 4; i += 1) await say(`great shot ${i}`).expect(201);
    await say('one too many').expect(429);
    const res = await request(app).get(`/api/matches/${matchId}/chat`).set(auth(fan));
    expect(res.body.messages).toHaveLength(4);
  });

  test('ask the match answers from stored data and refuses otherwise', async () => {
    const ask = (question) => request(app).post(`/api/matches/${matchId}/ask`).set(auth(fan)).send({ question }).expect(200);
    expect((await ask('current score?')).body.answer).toContain('Alpha');
    expect((await ask('what will the weather be?')).body.answerable).toBe(false);
  });

  test('innings end produces a summary with three highlights', async () => {
    for (let i = 0; i < 30; i += 1) {
      const m = await Match.findById(matchId);
      if (m.state.innings[0].closed) break;
      await ball();
    }
    const m = await Match.findById(matchId);
    expect(m.summaries[0].highlights).toHaveLength(3);
  });

  test('profile reflects the signed-in user; preferences silence notifications', async () => {
    const p = await request(app).get('/api/profile').set(auth(fan)).expect(200);
    expect(p.body.stats).toMatchObject({ points: 10, correct: 1, accuracy: 100 });
    await request(app).patch('/api/account').set(auth(fan)).send({ prefs: { wickets: false }, role: 'admin' }).expect(200);
    expect((await User.findOne({ email: 'fan@test.dev' })).role).toBe('fan');
    const before = await Notification.countDocuments({ type: 'wicket' });
    await ball({ wicket: { type: 'bowled' } });
    expect(await Notification.countDocuments({ type: 'wicket' })).toBe(before + 2);
  });

  test('password change revokes old tokens; delete removes the account', async () => {
    const res = await request(app).post('/api/account/password').set(auth(rival)).send({ currentPassword: 'password123', newPassword: 'newpassword456' }).expect(200);
    await request(app).get('/api/auth/me').set(auth(rival)).expect(401);
    rival.token = res.body.token;
    await request(app).delete('/api/account').set(auth(rival)).send({ password: 'wrong' }).expect(403);
    await request(app).delete('/api/account').set(auth(rival)).send({ password: 'newpassword456' }).expect(200);
    expect(await User.exists({ email: 'two@test.dev' })).toBeNull();
  });
});

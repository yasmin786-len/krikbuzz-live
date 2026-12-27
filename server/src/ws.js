const { WebSocketServer } = require('ws');
const mongoose = require('mongoose');
const { Delivery, Match } = require('./models');
const { COOKIE, userFromToken } = require('./auth');
const { onEvent, redis } = require('./redis');
const { cleanDelivery, snapshot } = require('./services/engine');
const { originAllowed } = require('./app');

async function attachWebSockets(server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  const send = (ws, data) => ws.readyState === 1 && ws.send(JSON.stringify(data));

  server.on('upgrade', async (req, socket, head) => {
    try {
      if (new URL(req.url, 'http://x').pathname !== '/ws') return socket.destroy();
      const { origin, host, cookie = '' } = req.headers;
      if (origin && !originAllowed(origin, host)) return socket.destroy();
      const token = cookie.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
        || req.headers.authorization?.replace('Bearer ', '');
      const user = await userFromToken(token);
      if (!user) return socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n');
      wss.handleUpgrade(req, socket, head, (ws) => { ws.userId = user.id; wss.emit('connection', ws); });
    } catch {
      socket.destroy();
    }
  });

  const presence = (ws) => ws.matchId && redis.zadd(`kb:presence:${ws.matchId}`, Date.now(), ws.userId).catch(() => {});

  // Deliver strictly in sequence; if anything is missing, fill it from the database.
  async function replay(ws) {
    if (ws.syncing) { ws.again = true; return; }
    ws.syncing = true;
    try {
      do {
        ws.again = false;
        const id = ws.matchId;
        const rows = await Delivery.find({ match: id, seq: { $gt: ws.lastSeq } }).sort({ seq: 1 }).lean();
        const match = await Match.findById(id);
        if (ws.matchId !== id || !match) break;
        for (const row of rows) {
          if (row.seq <= ws.lastSeq) continue;
          ws.lastSeq = row.seq;
          send(ws, { type: 'delivery', matchId: id, seq: row.seq, delivery: cleanDelivery(row), replay: true });
        }
        send(ws, { type: 'synced', matchId: id, lastSeq: ws.lastSeq, match: snapshot(match) });
      } while (ws.again);
    } finally {
      ws.syncing = false;
    }
  }

  wss.on('connection', (ws) => {
    ws.alive = true;
    ws.lastSeq = 0;
    ws.on('pong', () => { ws.alive = true; presence(ws); });
    ws.on('message', async (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (msg.type === 'subscribe' && mongoose.isValidObjectId(msg.matchId)) {
        ws.matchId = String(msg.matchId);
        ws.lastSeq = Math.max(0, Number(msg.lastSeq) || 0);
        presence(ws);
        replay(ws).catch((e) => console.error('[replay]', e.message));
      } else if (msg.type === 'unsubscribe') {
        ws.matchId = null;
      }
    });
    send(ws, { type: 'ready' });
  });

  await onEvent((event) => {
    for (const ws of wss.clients) {
      if (event.kind === 'notification') {
        if (ws.userId === event.userId) send(ws, { type: 'notification', notification: event.notification });
      } else if (event.kind === 'leaderboard') {
        send(ws, { type: 'leaderboard', matchId: event.matchId });
      } else if (ws.matchId === event.matchId) {
        if (event.kind === 'delivery') {
          if (ws.syncing || event.seq > ws.lastSeq + 1) { replay(ws).catch(() => {}); continue; }
          if (event.seq <= ws.lastSeq) continue;
          ws.lastSeq = event.seq;
        }
        const { kind, ...data } = event;
        send(ws, { type: kind, ...data });
      }
    }
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, 20000);
  wss.on('close', () => clearInterval(heartbeat));
  return wss;
}
module.exports = { attachWebSockets };

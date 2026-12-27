// One WebSocket for the app. Remembers the last sequence number so a reconnect replays only what was missed.
const listeners = new Set();
let ws = null;
let wanted = false;
let retry = 0;
let timer = null;
let sub = null; // { matchId, lastSeq }

const emit = (msg) => listeners.forEach((fn) => fn(msg));
const sendSub = () => {
  if (ws?.readyState === 1 && sub) ws.send(JSON.stringify({ type: 'subscribe', matchId: sub.matchId, lastSeq: sub.lastSeq }));
};

function open() {
  if (!wanted) return;
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.type === 'ready') { retry = 0; emit({ type: 'status', online: true }); sendSub(); return; }
    if (msg.type === 'delivery' && sub?.matchId === msg.matchId) {
      if (msg.seq <= sub.lastSeq) return;           // duplicate
      if (msg.seq > sub.lastSeq + 1) return sendSub(); // gap: ask for a replay
      sub.lastSeq = msg.seq;
    }
    emit(msg);
  };
  ws.onclose = () => {
    emit({ type: 'status', online: false });
    if (wanted) timer = setTimeout(open, Math.min(8000, 500 * 2 ** retry++));
  };
}

export const socket = {
  connect() { if (!wanted) { wanted = true; open(); } },
  close() { wanted = false; clearTimeout(timer); sub = null; ws?.close(); },
  subscribe(matchId, lastSeq) { sub = { matchId, lastSeq }; sendSub(); },
  unsubscribe(matchId) {
    if (sub?.matchId !== matchId) return;
    sub = null;
    if (ws?.readyState === 1) ws.send(JSON.stringify({ type: 'unsubscribe' }));
  },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};

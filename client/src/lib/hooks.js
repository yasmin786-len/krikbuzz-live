import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { socket } from './socket.js';
import { useApp } from './app.jsx';

// GET a resource with loading/error state and optional polling.
export function useApi(path, { poll = 0 } = {}) {
  const [state, setState] = useState({ data: null, error: '', loading: true, path });
  const load = useCallback(async () => {
    if (!path) return setState({ data: null, error: '', loading: false, path });
    try {
      const data = await api(path);
      setState({ data, error: '', loading: false, path });
    } catch (e) {
      setState((s) => ({ ...s, error: e.message, loading: false, path }));
    }
  }, [path]);
  useEffect(() => {
    load();
    if (!poll) return undefined;
    const id = setInterval(load, poll);
    return () => clearInterval(id);
  }, [load, poll]);
  return { ...state, loading: state.loading || (state.path !== path && !state.data), reload: load };
}

export function useMatches(query = '') {
  const { user } = useApp();
  return useApi(`/matches${query}`, { poll: (user.settings.refreshInterval || 15) * 1000 });
}

// The match to show when the page was not given one: first live, else latest result, else next fixture.
export const pickMatch = (matches, wanted) => matches?.find((m) => m.id === wanted)
  || matches?.find((m) => m.status === 'live')
  || [...(matches || [])].reverse().find((m) => m.status === 'completed')
  || matches?.[0] || null;

// Match plus its deliveries, kept current over the WebSocket.
export function useLiveMatch(id) {
  const [data, setData] = useState({ id: null, match: null, deliveries: [], error: '' });
  const [online, setOnline] = useState(true);

  const merge = (match, snap) => (match && snap ? { ...match, status: snap.status, state: snap.state, lastSeq: snap.lastSeq, openOver: openOver(match, snap) } : match);

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    const off = socket.on((msg) => {
      if (msg.type === 'status') return setOnline(msg.online);
      if (msg.matchId !== id) return;
      setData((d) => {
        if (d.id !== id) return d;
        if (msg.type === 'delivery') {
          if (d.deliveries.some((x) => x.seq === msg.seq)) return d;
          return { ...d, deliveries: [...d.deliveries, msg.delivery], match: merge(d.match, msg.match) };
        }
        if (msg.type === 'synced' || msg.type === 'match') return { ...d, match: merge(d.match, msg.match) };
        if (msg.type === 'commentary') return { ...d, deliveries: d.deliveries.map((x) => (x.seq === msg.seq ? { ...x, commentary: msg.commentary } : x)) };
        if (msg.type === 'summary') return { ...d, match: { ...d.match, summaries: [...(d.match.summaries || []).filter((s) => s.innings !== msg.summary.innings), msg.summary] } };
        return d;
      });
    });
    (async () => {
      try {
        const [{ match }, { deliveries }] = await Promise.all([api(`/matches/${id}`), api(`/matches/${id}/deliveries`)]);
        if (cancelled) return;
        setData({ id, match, deliveries, error: '' });
        socket.subscribe(id, deliveries.at(-1)?.seq || 0);
      } catch (e) {
        if (!cancelled) setData({ id, match: null, deliveries: [], error: e.message });
      }
    })();
    return () => { cancelled = true; off(); socket.unsubscribe(id); };
  }, [id]);

  const current = data.id === id ? data : { match: null, deliveries: [], error: '' };
  return { ...current, online, loading: Boolean(id) && data.id !== id };
}

function openOver(match, snap) {
  if (snap.status === 'completed') return null;
  const inns = snap.state?.innings || [];
  if (!inns.length) return { innings: 1, over: 0 };
  const last = inns[inns.length - 1];
  if (last.closed) return last.number === 1 ? { innings: 2, over: 0 } : null;
  return last.overs.length < match.maxOvers ? { innings: last.number, over: last.overs.length } : null;
}

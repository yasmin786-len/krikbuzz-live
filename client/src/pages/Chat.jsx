import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessageCircle, Hash, Users, Shield, Send, Smile, Image, Bot, Trash2, CheckCircle2, Crown } from 'lucide-react';
import { Avatar, Card, Empty, ErrorBox, Hero, Loading } from '../components/ui.jsx';
import { MatchPicker, ScoreLine } from '../components/match.jsx';
import { pickMatch, useApi, useLiveMatch, useMatches } from '../lib/hooks.js';
import { socket } from '../lib/socket.js';
import { api } from '../lib/api.js';
import { clock, insights } from '../lib/cricket.js';
import { useApp } from '../lib/app.jsx';

const EMOJI = ['🔥', '👏', '❤️', '🏏', '😮', '😂', '💚', '✅'];
const REACTIONS = ['❤️', '🔥', '👏', '👍'];

export default function Chat() {
  const { user } = useApp();
  const [params, setParams] = useSearchParams();
  const list = useMatches();
  const chosen = pickMatch(list.data?.matches, params.get('match'));
  const id = chosen?.id;
  const { match, online: connected } = useLiveMatch(id);
  const [channel, setChannel] = useState('match');
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const presence = useApi(id ? `/matches/${id}/online` : null, { poll: 10000 });
  const history = useApi(id ? `/matches/${id}/chat?channel=${channel}` : null, { poll: connected ? 0 : 5000 });
  const box = useRef(null);

  useEffect(() => { if (history.data) setMessages(history.data.messages); }, [history.data]);
  useEffect(() => socket.on((m) => {
    if (m.type === 'status' && m.online) history.reload(); // catch up after a reconnect
    if (m.matchId !== id) return;
    if (m.type === 'chat' && m.message.channel === channel) setMessages((all) => (all.some((x) => x.id === m.message.id) ? all : [...all, m.message]));
    if (m.type === 'chat-update') setMessages((all) => all.map((x) => (x.id === m.message.id ? m.message : x)));
    if (m.type === 'chat-remove') setMessages((all) => all.filter((x) => x.id !== m.id));
  }), [id, channel, history.reload]);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [messages]);

  const channels = match ? [['match', 'Match Chat'], ['team1', `Team ${match.teams[0].name}`], ['team2', `Team ${match.teams[1].name}`], ['predictions', 'Predictions'], ['analysis', 'Match Analysis'], ['general', 'General Cricket']] : [];

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true); setError('');
    try {
      const { message } = await api(`/matches/${id}/chat`, { method: 'POST', body: { text, channel } });
      setText(''); setPicker(false);
      setMessages((all) => (all.some((x) => x.id === message.id) ? all : [...all, message]));
    } catch (err) { setError(err.message); }
    setBusy(false);
  };
  const react = (m, emoji) => api(`/matches/${id}/chat/${m.id}/react`, { method: 'POST', body: { emoji } }).catch((e) => setError(e.message));
  const remove = (m) => api(`/matches/${id}/chat/${m.id}`, { method: 'DELETE' }).catch((e) => setError(e.message));
  const tip = match && insights(match)[0];

  return (
    <>
      <Hero icon={MessageCircle} title="Fan Chat" subtitle="Join the live cricket conversation, share your views and feel the match together! 💚" />
      {list.error ? <ErrorBox message={list.error} retry={list.reload} /> : !match ? (list.loading ? <Loading /> : <Empty>No matches yet.</Empty>) : (
        <>
          <Card className="mb-4"><div className="grid items-center gap-4 lg:grid-cols-[auto_1fr]"><MatchPicker matches={list.data.matches} value={id} onChange={(v) => setParams({ match: v })} /><ScoreLine match={match} header={false} /></div></Card>
          <div className="grid items-start gap-4 lg:grid-cols-[15rem_1fr] xl:grid-cols-[15rem_1fr_18rem]">
            <Card title="Chat Channels" icon={MessageCircle} className="!p-3">
              <ul className="flex gap-2 overflow-x-auto lg:block lg:space-y-1">
                {channels.map(([k, name]) => <li key={k}><button onClick={() => { setMessages([]); setError(''); setChannel(k); }} className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 font-bold whitespace-nowrap ${channel === k ? 'bg-neon text-onneon' : 'hover:bg-neon/10'}`}><Hash size={17} />{name}</button></li>)}
              </ul>
              <div className="row mt-4 hidden p-4 lg:block"><Crown className="text-amber-400" /><b>Be a Respectful Fan</b><p className="text-mute">Discuss, predict and celebrate cricket together! 🏏💚</p></div>
            </Card>

            <section className="card flex h-[36rem] min-w-0 flex-col p-4">
              <header className="flex items-center justify-between border-b border-line pb-3"><h2 className="flex items-center gap-2 text-xl"><Hash className="neon" />{channels.find(([k]) => k === channel)?.[1]}</h2><span className={`chip !py-1 ${connected ? 'neon' : 'text-amber-400'}`}>{connected ? `● ${presence.data?.count ?? 0} online` : 'Reconnecting…'}</span></header>
              <div ref={box} className="flex-1 space-y-1 overflow-y-auto py-2" aria-live="polite">
                {history.loading ? <Loading /> : !messages.length && <Empty>No messages here yet. Say hello!</Empty>}
                {messages.map((m) => (
                  <article key={m.id} className="flex flex-wrap items-start gap-3 border-b border-line/40 py-2.5">
                    <Avatar user={m.user} />
                    <div className="min-w-0 flex-1 basis-48"><b>{m.user.username}</b>{m.user.role === 'admin' && <span className="neon"> · admin</span>} <span className="text-sm text-mute">{clock(m.createdAt, user.settings.timeZone)}</span><p className="break-words">{m.text}</p></div>
                    <div className="ml-auto flex gap-1">
                      {REACTIONS.map((r) => <button key={r} aria-label={`React ${r}`} onClick={() => react(m, r)} className={`cursor-pointer rounded-full border px-2 py-0.5 text-sm ${m.reactions[r] ? 'border-neon/60' : 'border-line opacity-60'}`}>{r}{m.reactions[r] ? ` ${m.reactions[r]}` : ''}</button>)}
                      {user.role === 'admin' && <button aria-label="Remove message" onClick={() => remove(m)} className="cursor-pointer p-1 text-red-400"><Trash2 size={16} /></button>}
                    </div>
                  </article>
                ))}
              </div>
              {tip && <div className="mb-2 flex gap-3 rounded-xl border border-neon/60 bg-neon/10 p-3"><Bot className="neon shrink-0" /><div><b>AI Insight ✨</b><p>{tip}</p></div></div>}
              {error && <p role="alert" className="mb-2 rounded-lg border border-red-500/50 bg-red-500/10 p-2 text-red-300">{error}</p>}
              {picker && <div className="mb-2 flex flex-wrap gap-2">{EMOJI.map((e) => <button key={e} className="cursor-pointer text-2xl" onClick={() => setText(text + e)}>{e}</button>)}</div>}
              <form onSubmit={send} className="flex items-center gap-2">
                <button type="button" aria-label="Emoji" onClick={() => setPicker(!picker)} className="cursor-pointer p-1"><Smile /></button>
                <input className="input" aria-label="Message" maxLength={300} placeholder="Type your message..." value={text} onChange={(e) => setText(e.target.value)} />
                <button type="button" disabled aria-label="Images and GIFs coming soon" title="Images and GIFs: coming soon" className="hidden p-1 opacity-40 sm:block"><Image /></button>
                <button className="btn btn-neon !px-4" aria-label="Send" disabled={busy || !text.trim()}><Send size={20} /></button>
              </form>
            </section>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2 xl:col-span-1 xl:grid-cols-1">
              <Card title={`Online Users (${presence.data?.count ?? 0})`} icon={Users}>
                <ul className="space-y-2">{presence.data?.users.slice(0, 6).map((u) => <li key={u.id} className="flex items-center gap-3"><Avatar user={u} size={32} /><b className="truncate">{u.username}</b><span className="neon ml-auto text-sm">● In Chat</span></li>)}</ul>
              </Card>
              <Card title="Chat Rules" icon={Shield}>
                <ul className="space-y-2">{['Keep it respectful and friendly.', 'No hate, abuse or spam.', 'Discuss cricket and the match only.', 'Up to 5 messages every 10 seconds.'].map((r) => <li key={r} className="flex gap-2"><CheckCircle2 size={19} className="neon shrink-0" />{r}</li>)}</ul>
              </Card>
            </div>
          </div>
        </>
      )}
    </>
  );
}

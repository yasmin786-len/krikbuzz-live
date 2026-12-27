import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Settings, Trash2, Radio, Target, Trophy, Calendar, Bot, Info } from 'lucide-react';
import { Card, Empty, ErrorBox, Hero, Loading, Toggle } from '../components/ui.jsx';
import { useApi } from '../lib/hooks.js';
import { socket } from '../lib/socket.js';
import { api } from '../lib/api.js';
import { ago } from '../lib/cricket.js';
import { useApp } from '../lib/app.jsx';

const ICON = { live: Radio, wicket: Radio, prediction: Target, leaderboard: Trophy, reminder: Calendar, ai: Bot, system: Info };
const FILTERS = [['all', 'All'], ['live', 'Live Matches', ['live', 'wicket', 'reminder', 'ai']], ['prediction', 'Predictions', ['prediction']], ['leaderboard', 'Leaderboard', ['leaderboard']], ['system', 'System', ['system']]];
export const PREFS = [['liveMatch', 'Live Match Updates', Radio], ['wickets', 'Wicket Alerts', Radio], ['predictions', 'Prediction Updates', Target], ['leaderboard', 'Leaderboard Updates', Trophy], ['reminders', 'Match Reminders', Calendar], ['ai', 'AI Insights', Bot]];

export default function Notifications() {
  const { user, setUser, setUnread, toast } = useApp();
  const { data, loading, error, reload } = useApi('/notifications');
  const [filter, setFilter] = useState('all');
  const [prefs, setPrefs] = useState(user.prefs);
  useEffect(() => socket.on((m) => { if (m.type === 'notification') reload(); }), [reload]);
  useEffect(() => { if (data) setUnread(data.summary.unread); }, [data, setUnread]);

  const act = async (path, options) => { try { await api(path, options); await reload(); } catch (e) { toast(e.message, true); } };
  const save = async () => {
    try { const d = await api('/account', { method: 'PATCH', body: { prefs } }); setUser(d.user); toast('Preferences saved'); } catch (e) { toast(e.message, true); }
  };
  const types = FILTERS.find(([k]) => k === filter)[2];
  const rows = data?.notifications.filter((n) => !types || types.includes(n.type)) || [];
  const day = (d) => {
    const diff = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
    return diff <= 0 ? 'Today' : diff === 1 ? 'Yesterday' : 'Earlier';
  };
  const groups = rows.reduce((g, n) => ({ ...g, [day(n.createdAt)]: [...(g[day(n.createdAt)] || []), n] }), {});

  return (
    <>
      <Hero icon={Bell} badge={data?.summary.unread} title="Noti" accent="fications" glue subtitle="Stay updated with live matches, predictions, and important updates." figure="ball" />
      {error ? <ErrorBox message={error} retry={reload} /> : loading ? <Loading /> : (
        <div className="grid items-start gap-4 lg:grid-cols-[1fr_22rem]">
          <Card>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {FILTERS.map(([k, label]) => <button key={k} className={`chip ${filter === k ? 'chip-on' : ''}`} onClick={() => setFilter(k)}>{label}</button>)}
              <button className="neon ml-auto flex cursor-pointer items-center gap-2 font-bold" onClick={() => act('/notifications/read', { method: 'POST', body: {} })}><CheckCheck size={19} />Mark all as read</button>
            </div>
            {!rows.length && <Empty>Nothing here yet.</Empty>}
            {Object.entries(groups).map(([name, items]) => (
              <section key={name}>
                <h3 className="mt-3 mb-2 flex items-center gap-3 text-mute">{name}<span className="h-px flex-1 bg-line" /></h3>
                <ul className="space-y-2">
                  {items.map((n) => {
                    const Icon = ICON[n.type] || Info;
                    return (
                      <li key={n._id}>
                        <button onClick={() => !n.read && act('/notifications/read', { method: 'POST', body: { id: n._id } })} className={`row flex w-full cursor-pointer items-center gap-4 p-3.5 text-left ${n.read ? 'opacity-75' : '!border-l-4 !border-l-neon'}`}>
                          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-neon/15"><Icon className="neon" /></span>
                          <span className="min-w-0 flex-1"><b className="block">{n.type === 'wicket' && <span className="live mr-2">● LIVE</span>}{n.title}</b><span>{n.body}</span></span>
                          <span className="shrink-0 text-right text-sm text-mute">{ago(n.createdAt)}{!n.read && <span className="mt-2 ml-auto block h-3 w-3 rounded-full bg-neon" aria-label="Unread" />}</span>
                        </button>
                        {n.match && <Link className="neon ml-20 text-sm font-bold" to={`/matches/${n.match}`}>Open match →</Link>}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </Card>
          <div className="space-y-4">
            <Card title="Notification Preferences" icon={Settings}>
              <ul className="space-y-3">{PREFS.map(([k, label, Icon]) => <li key={k} className="flex items-center gap-3"><Icon className="neon" size={20} /><span className="flex-1 font-semibold">{label}</span><Toggle label={label} checked={prefs[k] !== false} onChange={(v) => setPrefs({ ...prefs, [k]: v })} /></li>)}</ul>
              <button className="btn mt-4 w-full" onClick={save}>Save Preferences</button>
            </Card>
            <Card title="Notification Summary" icon={Bell}>
              <div className="grid grid-cols-3 text-center">{[['Unread', data.summary.unread], ['Last 24h', data.summary.today], ['This Week', data.summary.week]].map(([k, v]) => <div key={k}><div className="num neon text-3xl">{v}</div><div className="text-mute">{k}</div></div>)}</div>
              <button className="btn btn-danger mt-4 w-full" onClick={() => window.confirm('Delete all notifications?') && act('/notifications', { method: 'DELETE' })}><Trash2 size={18} />Clear All Notifications</button>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

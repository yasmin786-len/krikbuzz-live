import { useEffect, useState } from 'react';
import { Trophy, BarChart3, Flame, Layers, Target, Gift, Star, Crown, ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react';
import { Avatar, Card, Empty, ErrorBox, Hero, Loading } from '../components/ui.jsx';
import { useApi } from '../lib/hooks.js';
import { socket } from '../lib/socket.js';
import { useApp } from '../lib/app.jsx';

const TABS = [['overall', 'Overall', BarChart3], ['match', 'This Match', Flame], ['series', 'This Series', Layers], ['tournament', 'This Tournament', Trophy]];
const PODIUM = ['border-amber-400 bg-amber-400/10', 'border-slate-300/70 bg-slate-300/10', 'border-orange-500/70 bg-orange-500/10'];

export default function Leaderboard() {
  const { user } = useApp();
  const [scope, setScope] = useState('overall');
  const [value, setValue] = useState('');
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useApi(`/leaderboard?scope=${scope}&value=${encodeURIComponent(value)}&page=${page}`, { poll: 20000 });
  const profile = useApi('/profile');
  useEffect(() => socket.on((m) => { if (m.type === 'leaderboard') reload(); }), [reload]);
  const options = scope === 'overall' ? [] : (data?.options?.[scope] || []).map((o) => (typeof o === 'string' ? [o, o] : [o.id, o.label]));
  const me = data?.me;

  return (
    <>
      <Hero icon={Trophy} title="Leader" accent="board" glue subtitle="Top cricket fans, top predictions and bigger rewards!" figure="trophy" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {TABS.map(([k, label, Icon]) => <button key={k} className={`chip flex items-center gap-2 ${scope === k ? 'chip-on' : ''}`} onClick={() => { setScope(k); setValue(''); setPage(1); }}><Icon size={17} />{label}</button>)}
        {options.length > 0 && <select aria-label="Filter" className="input !w-auto max-w-full" value={data.value} onChange={(e) => { setValue(e.target.value); setPage(1); }}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
      </div>
      {error ? <ErrorBox message={error} retry={reload} /> : loading ? <Loading /> : (
        <div className="grid items-start gap-4 xl:grid-cols-[1.9fr_1fr]">
          <Card>
            {!data.rows.length ? <Empty>No scored predictions here yet.</Empty> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] border-separate border-spacing-y-1.5">
                  <thead><tr className="text-mute">{['#', 'User', 'Matches', 'Predictions', 'Correct', 'Accuracy', 'Points'].map((h) => <th key={h} className="px-3 py-1 text-left">{h}</th>)}</tr></thead>
                  <tbody>
                    {data.rows.map((r) => {
                      const tone = r.rank <= 3 ? `border-y ${PODIUM[r.rank - 1]}` : r.userId === user.id ? 'bg-neon/10' : 'bg-white/[.02]';
                      const td = `px-3 py-2.5 ${tone}`;
                      return (
                        <tr key={r.rank}>
                          <td className={`${td} num rounded-l-xl`}>{r.rank <= 3 ? <span className="flex items-center gap-1"><Crown size={18} className="text-amber-400" />{r.rank}</span> : r.rank}</td>
                          <td className={td}><span className="flex items-center gap-3"><Avatar user={r} size={34} /><b>{r.username}{r.userId === user.id && <span className="neon"> (you)</span>}</b></span></td>
                          <td className={`${td} num`}>{r.matches}</td><td className={`${td} num`}>{r.predictions}</td><td className={`${td} num`}>{r.correct}</td><td className={`${td} num neon`}>{r.accuracy}%</td>
                          <td className={`${td} num rounded-r-xl text-lg`}>{r.points.toLocaleString()}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-mute">
              <span>Showing {data.rows.length ? (data.page - 1) * 10 + 1 : 0} – {(data.page - 1) * 10 + data.rows.length} of {data.total} fans</span>
              <span className="flex items-center gap-2">
                <button className="chip" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={16} /></button>
                <b className="num">{data.page} / {data.pages}</b>
                <button className="chip" aria-label="Next page" disabled={page >= data.pages} onClick={() => setPage(page + 1)}><ChevronRight size={16} /></button>
              </span>
            </div>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-1">
            <Card title="Your Rank" icon={Target}>
              <div className="flex items-center gap-4"><Avatar user={user} size={64} /><div><b className="text-lg">{user.username}</b><div className="rounded-full border border-neon/50 px-3 text-sm font-bold">{me ? `#${me.rank} in this view` : 'Not ranked yet'}</div></div>
                <div className="ml-auto text-right"><div className="num flex items-center gap-2 text-3xl"><Star className="neon" />{me?.points ?? 0}</div><div className="text-mute">Total Points</div></div></div>
            </Card>
            <Card title="Your Performance" icon={BarChart3}>
              <div className="grid grid-cols-4 gap-2 text-center">{[['Matches', me?.matches ?? 0], ['Picks', me?.predictions ?? 0], ['Correct', me?.correct ?? 0], ['Accuracy', `${me?.accuracy ?? 0}%`]].map(([k, v]) => <div key={k} className="row p-2"><div className="num text-xl">{v}</div><div className="text-sm text-mute">{k}</div></div>)}</div>
            </Card>
            <Card title="Rewards & Badges" icon={Gift}>
              <div className="grid grid-cols-3 gap-3 text-center sm:grid-cols-5 xl:grid-cols-3">
                {profile.data?.badges.map((b) => <div key={b.id} title={b.hint} className={b.earned ? '' : 'opacity-40 grayscale'}><span className="mx-auto mb-1 grid h-14 w-14 rotate-45 place-items-center rounded-xl bg-linear-to-br from-amber-400 to-fuchsia-600"><Trophy className="-rotate-45 text-white" /></span><span className="text-sm">{b.name}</span></div>)}
              </div>
            </Card>
            <Card title="Leaderboard Highlights" icon={Star}>
              {!data.rows.length ? <Empty>Highlights appear after the first scored over.</Empty> : (
                <ul className="space-y-2">{[data.page === 1 && `${data.rows[0].username} leads with ${data.rows[0].points} points and ${data.rows[0].accuracy}% accuracy.`, `Top fans average ${data.averageAccuracy}% accuracy.`, `${data.total} fan${data.total === 1 ? ' is' : 's are'} competing here.`].filter(Boolean).map((t) => <li key={t} className="row flex gap-3 p-3"><CheckCircle2 className="neon shrink-0" />{t}</li>)}</ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

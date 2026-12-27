import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Target, Sparkles, BarChart3, Trophy, Brain, Send, Lock, Star, Medal, Check } from 'lucide-react';
import { Avatar, Card, Empty, ErrorBox, Hero, Loading, Soon } from '../components/ui.jsx';
import { Insights, MatchPicker, ScoreLine, WinProbability } from '../components/match.jsx';
import { pickMatch, useApi, useLiveMatch, useMatches } from '../lib/hooks.js';
import { socket } from '../lib/socket.js';
import { api } from '../lib/api.js';
import { useApp } from '../lib/app.jsx';

const BUCKETS = [['low', '0 – 5'], ['mid', '6 – 10'], ['high', '11+']];
const label = (b) => BUCKETS.find(([k]) => k === b)?.[1];

export default function Predictions() {
  const { toast } = useApp();
  const [params, setParams] = useSearchParams();
  const list = useMatches();
  const chosen = pickMatch(list.data?.matches, params.get('match'));
  const id = chosen?.id;
  const { match, error, loading } = useLiveMatch(id);
  const mine = useApi(id ? `/matches/${id}/predictions` : null);
  const stats = useApi('/profile');
  const board = useApi(id ? `/leaderboard?scope=match&value=${id}` : null);
  const [bucket, setBucket] = useState('');
  const [busy, setBusy] = useState(false);
  const open = match?.openOver;

  useEffect(() => socket.on((m) => { if (m.type === 'leaderboard') { mine.reload(); stats.reload(); board.reload(); } }), [mine.reload, stats.reload, board.reload]);
  useEffect(() => setBucket(''), [id, open?.over, open?.innings]);

  const rows = mine.data?.predictions || [];
  const existing = open && rows.find((p) => p.innings === open.innings && p.over === open.over);

  const submit = async () => {
    setBusy(true);
    try {
      await api(`/matches/${id}/predictions`, { method: 'POST', body: { bucket, innings: open.innings, over: open.over } });
      toast(`Prediction locked in for over ${open.over + 1}`);
    } catch (e) { toast(e.message, true); }
    await Promise.all([mine.reload(), stats.reload()]);
    setBusy(false);
  };

  return (
    <>
      <Hero icon={Target} title="Match" accent="Predictions" subtitle="Use AI-powered insights, make your predictions and earn points!" />
      {list.error || error ? <ErrorBox message={list.error || error} retry={list.reload} /> : list.loading || loading ? <Loading /> : !match ? <Empty>No matches yet.</Empty> : (
        <div className="space-y-4">
          <MatchPicker matches={list.data.matches} value={id} onChange={(v) => setParams({ match: v })} />
          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-[1.35fr_.8fr_1fr]">
            <Card><ScoreLine match={match} /></Card>
            <Card title="AI Win Probability" icon={Sparkles}><WinProbability match={match} size={110} /></Card>
            <Card title="My Prediction Stats" icon={BarChart3} className="lg:col-span-2 xl:col-span-1" action={<Link to="/my-predictions" className="neon font-bold">View History →</Link>}>
              {stats.data ? (
                <>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[['Predictions', stats.data.stats.predictions], ['Correct', stats.data.stats.correct], ['Accuracy', `${stats.data.stats.accuracy}%`]].map(([k, v]) => <div key={k}><div className="num text-2xl">{v}</div><div className="text-sm text-mute">{k}</div></div>)}
                  </div>
                  <div className="row mt-3 flex justify-around p-2.5 font-extrabold"><span className="flex items-center gap-2"><Star className="neon" size={18} />{stats.data.stats.points.toLocaleString()} Points</span><span className="flex items-center gap-2"><Medal className="text-amber-400" size={18} />{stats.data.stats.rank ? `#${stats.data.stats.rank} Rank` : 'Unranked'}</span></div>
                </>
              ) : <Loading />}
            </Card>
          </div>

          <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-[1.45fr_1fr_1fr]">
            <Card title="Make Your Predictions" icon={Brain} className="lg:col-span-2 xl:col-span-1">
              {!open ? <Empty>This match is over. No overs are open.</Empty> : (
                <>
                  <p className="mb-3 text-mute">One pick per over. It locks when the over's first ball is bowled.</p>
                  <div className="row p-4">
                    <p className="mb-3 text-lg font-extrabold">Total runs in over {open.over + 1}{open.innings === 2 ? ' (2nd innings)' : ''}?</p>
                    <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Run range">
                      {BUCKETS.map(([k, text]) => {
                        const on = (existing?.bucket || bucket) === k;
                        return <button key={k} role="radio" aria-checked={on} disabled={Boolean(existing)} onClick={() => setBucket(k)} className={`chip !rounded-xl !py-4 text-xl ${on ? 'chip-on' : ''} disabled:cursor-default`}>{on && <Check size={18} className="mr-1 inline" />}{text}</button>;
                      })}
                    </div>
                  </div>
                  <button className="btn btn-neon mt-4 w-full !py-3.5 text-lg" disabled={!bucket || busy || Boolean(existing)} onClick={submit}>
                    {existing ? <><Lock size={19} />Submitted: {label(existing.bucket)} runs</> : <><Send size={19} />Submit Prediction (10 Points)</>}
                  </button>
                  <p className="mt-2 text-center text-mute">Exact range: 10 points · Adjacent range: 3 points</p>
                </>
              )}
              <div className="mt-4 space-y-2">
                {['Will this team win the match?', 'Will a wicket fall in this over?', 'Who will be Player of the Match?'].map((q) => <div key={q} className="row flex items-center justify-between gap-3 p-3 opacity-70"><span>{q}</span><Soon /></div>)}
              </div>
              {rows.length > 0 && (
                <ul className="mt-4 space-y-2">
                  <li className="font-bold">Your picks in this match</li>
                  {rows.slice(0, 5).map((p) => <li key={p._id} className="row flex justify-between p-3"><span>Over {p.over + 1} (inn {p.innings}): {label(p.bucket)}</span><b className={p.points ? 'neon' : 'text-mute'}>{p.status === 'pending' ? 'Pending' : `${p.actualRuns} runs · +${p.points}`}</b></li>)}
                </ul>
              )}
            </Card>
            <div className="space-y-4">
              <Card title="AI Prediction Insights" icon={Sparkles}><Insights match={match} /></Card>
              <Card title="Projected Score" icon={Target}>
                {match.state?.probability ? (
                  <div className="grid grid-cols-2 gap-3 text-center">{match.state.innings.map((inn, i) => <div key={inn.number}><div className="text-mute">{match.teams[inn.battingTeam].short} {inn.closed ? '(final)' : '(projected)'}</div><div className="num neon text-3xl">{match.state.probability.projected[i]}</div></div>)}</div>
                ) : <Empty>Not available yet.</Empty>}
              </Card>
            </div>
            <Card title="Match Prediction Leaderboard" icon={Trophy}>
              {!board.data?.rows.length ? <Empty>No scored predictions for this match yet.</Empty> : (
                <ol className="space-y-2">{board.data.rows.slice(0, 5).map((r) => <li key={r.rank} className="row flex items-center gap-3 p-3"><span className="num w-6">{r.rank}</span><Avatar user={r} size={32} /><b className="truncate">{r.username}</b><span className="num neon ml-auto">{r.points}</span></li>)}</ol>
              )}
              <Link to="/leaderboard" className="btn mt-3 w-full">View Full Leaderboard →</Link>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

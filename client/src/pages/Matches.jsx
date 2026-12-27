import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Radio, Calendar, CheckCircle2, Grid3x3, Search, Flame, Trophy, Sparkles, Bell, Share2, Play, ArrowRight } from 'lucide-react';
import { Card, Empty, ErrorBox, Flag, Hero, Loading } from '../components/ui.jsx';
import { ScoreLine, WinProbability } from '../components/match.jsx';
import { pickMatch, useLiveMatch, useMatches } from '../lib/hooks.js';
import { performers, sr, econ, overs, when, teamScore } from '../lib/cricket.js';
import { useApp } from '../lib/app.jsx';
import { api } from '../lib/api.js';

const TABS = [['all', 'All Matches', Grid3x3], ['live', 'Live', Radio], ['upcoming', 'Upcoming', Calendar], ['completed', 'Completed', CheckCircle2]];

export default function Matches() {
  const { user, toast } = useApp();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'all';
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState(null);
  const { data, loading, error, reload } = useMatches(q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '');
  const all = data?.matches || [];
  const by = (s) => all.filter((m) => m.status === s);
  const featured = pickMatch(all, picked);
  const { match } = useLiveMatch(featured?.id);
  const shown = match || featured;
  const top = shown && performers(shown);
  const show = (s) => tab === 'all' || tab === s;

  const follow = async () => {
    const { following } = await api(`/matches/${featured.id}/follow`, { method: 'POST' });
    toast(following ? 'Match alerts on' : 'Match alerts off');
    reload();
  };
  const share = async () => {
    const url = `${location.origin}/matches/${featured.id}`;
    try { await navigator.clipboard.writeText(url); toast('Match link copied'); } catch { toast(url); }
  };

  return (
    <>
      <Hero icon={Radio} title="Live Matches" subtitle="Follow all live, upcoming and completed cricket matches with real-time scores, stats and AI insights." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {TABS.map(([id, label, Icon]) => (
          <button key={id} className={`chip flex items-center gap-2 ${tab === id ? 'chip-on' : ''}`} onClick={() => setParams(id === 'all' ? {} : { tab: id })}>
            <Icon size={17} />{label}{id !== 'all' && ` (${by(id).length})`}
          </button>
        ))}
        <label className="relative ml-auto w-full sm:w-96"><Search size={18} className="absolute top-1/2 left-3 -translate-y-1/2 text-mute" />
          <input className="input !pl-10" aria-label="Search matches" placeholder="Search matches, teams or series..." value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      {error && <ErrorBox message={error} retry={reload} />}
      {loading ? <Loading /> : (
        <div className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
          <div className="space-y-4">
            {show('live') && (
              <Card title={`Live Matches (${by('live').length})`} icon={Radio}>
                {!by('live').length && <Empty>No match is live right now.</Empty>}
                <div className="space-y-3">
                  {by('live').map((m) => (
                    <div key={m.id} className={`row p-4 ${featured?.id === m.id ? '!border-neon shadow-[0_0_18px_-6px_var(--neon)]' : ''}`}>
                      <button className="block w-full cursor-pointer text-left" onClick={() => setPicked(m.id)}><ScoreLine match={featured?.id === m.id ? shown : m} /></button>
                      <Link to={`/matches/${m.id}`} className="neon mt-2 flex items-center justify-end gap-1 font-bold">Open match<ArrowRight size={18} /></Link>
                    </div>
                  ))}
                </div>
              </Card>
            )}
            {show('upcoming') && (
              <Card title={`Upcoming Matches (${by('upcoming').length})`} icon={Calendar}>
                {!by('upcoming').length && <Empty>No upcoming matches.</Empty>}
                <div className="space-y-2">
                  {by('upcoming').map((m) => (
                    <Link key={m.id} to={`/matches/${m.id}`} className="row flex flex-wrap items-center gap-3 p-3 hover:!border-neon">
                      <Flag code={m.teams[0].flag} size={36} /><b>{m.teams[0].short} <span className="text-mute">vs</span> {m.teams[1].short}</b><Flag code={m.teams[1].flag} size={36} />
                      <span className="text-mute">{m.series} • {m.title}</span><span className="ml-auto flex items-center gap-2"><Calendar size={17} className="neon" />{when(m.startTime, user.settings.timeZone)}</span>
                    </Link>
                  ))}
                </div>
              </Card>
            )}
            {show('completed') && (
              <Card title="Completed Matches" icon={CheckCircle2}>
                {!by('completed').length && <Empty>No results yet.</Empty>}
                <div className="space-y-2">
                  {by('completed').reverse().map((m) => (
                    <Link key={m.id} to={`/matches/${m.id}`} className="row flex flex-wrap items-center gap-3 p-3 hover:!border-neon">
                      <Flag code={m.teams[0].flag} size={36} /><b>{m.teams[0].short} {teamScore(m, 0)?.text}</b><span className="text-mute">vs</span><b>{m.teams[1].short} {teamScore(m, 1)?.text}</b><Flag code={m.teams[1].flag} size={36} />
                      <span className="neon ml-auto font-bold">{m.state?.result}</span>
                    </Link>
                  ))}
                </div>
              </Card>
            )}
          </div>
          {shown && (
            <Card title={shown.status === 'live' ? 'Live Match' : 'Match Spotlight'} icon={Flame} className="h-fit">
              <div className="row p-4"><ScoreLine match={shown} /></div>
              <div className="my-3 flex flex-wrap gap-2">
                <Link className="chip chip-on" to={`/matches/${shown.id}`}>Scorecard</Link><Link className="chip" to={`/ball-by-ball?match=${shown.id}`}>Ball-by-Ball</Link>
                <Link className="chip" to={`/matches/${shown.id}?tab=stats`}>Stats</Link><Link className="chip" to={`/matches/${shown.id}?tab=ai`}>AI Insights ✨</Link>
              </div>
              <h3 className="mb-2 flex items-center gap-2 text-lg"><Trophy className="neon" size={19} />Top Performers</h3>
              {top?.batter ? (
                <div className="grid grid-cols-2 gap-3">
                  <div className="row p-3"><b>{top.batter.name}</b><div className="num text-xl"><span className="neon">{top.batter.runs}</span> ({top.batter.balls})</div><div className="text-sm text-mute">SR {sr(top.batter)}</div></div>
                  <div className="row p-3"><b>{top.bowler?.name}</b><div className="num text-xl"><span className="neon">{top.bowler?.wickets}/{top.bowler?.runs}</span> ({overs(top.bowler?.balls || 0)})</div><div className="text-sm text-mute">Econ {econ(top.bowler || {})}</div></div>
                </div>
              ) : <Empty>Play has not started.</Empty>}
              <h3 className="mt-4 mb-2 flex items-center gap-2 text-lg"><Sparkles className="neon" size={19} />AI Win Prediction</h3>
              <WinProbability match={shown} />
              <div className="mt-4 flex flex-wrap gap-2">
                <button className="btn btn-neon flex-1" disabled title="Live streaming needs a licensed video provider"><Play size={18} />Live Stream · soon</button>
                <button className="btn flex-1" aria-pressed={shown.following} onClick={follow}><Bell size={18} fill={featured?.following ? 'currentColor' : 'none'} />Match Alerts</button>
                <button className="btn !px-3" aria-label="Copy match link" onClick={share}><Share2 size={18} /></button>
              </div>
            </Card>
          )}
        </div>
      )}
    </>
  );
}

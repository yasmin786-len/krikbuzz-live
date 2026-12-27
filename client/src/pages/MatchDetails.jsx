import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileText, Flame, Sparkles, Info, Target } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Card, Empty, ErrorBox, Flag, Loading } from '../components/ui.jsx';
import { Stadium } from '../components/Art.jsx';
import { Commentary, Insights, LiveDot, WinProbability } from '../components/match.jsx';
import { useLiveMatch } from '../lib/hooks.js';
import { sr, econ, overs, teamScore, when } from '../lib/cricket.js';
import { useApp } from '../lib/app.jsx';

const TABS = [['details', 'Match Details'], ['scorecard', 'Scorecard'], ['commentary', 'Commentary'], ['stats', 'Stats'], ['ai', 'AI Insights ✨']];

function Scorecard({ match }) {
  const inns = match.state?.innings || [];
  const [chosen, setChosen] = useState(null);
  const inn = inns[chosen ?? inns.length - 1];
  if (!inn) return <Empty>The scorecard appears after the first ball.</Empty>;
  const extras = Object.values(inn.extras).reduce((a, b) => a + b, 0);
  const head = 'px-2 py-2 text-right font-bold text-mute';
  const cell = 'num px-2 py-2.5 text-right !font-medium';
  return (
    <>
      <div className="mb-3 flex gap-2">{inns.map((i, k) => <button key={i.number} className={`chip ${i === inn ? 'chip-on' : ''}`} onClick={() => setChosen(k)}>{match.teams[i.battingTeam].short} Innings</button>)}</div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[26rem]">
          <thead><tr className="border-b border-line"><th className="py-2 text-left text-mute">Batter</th>{['R', 'B', '4s', '6s', 'SR'].map((h) => <th key={h} className={head}>{h}</th>)}</tr></thead>
          <tbody>
            {inn.batting.map((b) => (
              <tr key={b.name} className="border-b border-line/50">
                <td className="py-2"><b className={b.out ? '' : 'neon'}>{b.name}</b><div className="text-sm text-mute">{b.out ? `${b.out.type}${b.out.fielder ? ` (${b.out.fielder})` : ''}${b.out.type === 'run out' ? '' : ` b ${b.out.bowler}`}` : 'not out'}</div></td>
                {[b.runs, b.balls, b.fours, b.sixes, sr(b)].map((v, i) => <td key={i} className={cell}>{v}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="py-2 text-mute">Extras (b {inn.extras.bye}, lb {inn.extras.legbye}, w {inn.extras.wide}, nb {inn.extras.noball}) <b className="float-right text-ink">{extras}</b></p>
      <p className="flex flex-wrap justify-between gap-2 rounded-xl bg-neon px-4 py-2.5 font-extrabold text-onneon"><span>Total</span><span className="num">{inn.runs}/{inn.wickets} ({inn.oversText} Overs)</span><span className="num">RR {inn.runRate}</span></p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[26rem]">
          <thead><tr className="border-b border-line"><th className="py-2 text-left text-mute">Bowling</th>{['O', 'M', 'R', 'W', 'Econ'].map((h) => <th key={h} className={head}>{h}</th>)}</tr></thead>
          <tbody>{inn.bowling.map((b) => <tr key={b.name} className="border-b border-line/50"><td className="py-2 font-bold">{b.name}</td>{[overs(b.balls), b.maidens, b.runs, b.wickets, econ(b)].map((v, i) => <td key={i} className={cell}>{v}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

function Stats({ match }) {
  const inns = match.state?.innings || [];
  if (!inns.length) return <Empty>Statistics appear after the first ball.</Empty>;
  const length = Math.max(...inns.map((i) => i.overs.length));
  const names = inns.map((i) => match.teams[i.battingTeam].short);
  const totals = [0, 0];
  const data = Array.from({ length }, (_, k) => {
    const row = { over: k + 1 };
    inns.forEach((inn, i) => {
      const o = inn.overs[k];
      if (!o) return;
      totals[i] += o.runs;
      row[names[i]] = o.runs;
      row[`${names[i]} total`] = totals[i];
    });
    return row;
  });
  const colors = ['#45ff3f', '#38bdf8'];
  const tip = { contentStyle: { background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 10 } };
  const chart = (title, Chart, Series, suffix, extra) => (
    <Card title={title}>
      <ResponsiveContainer width="100%" height={300}>
        <Chart data={data}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="over" stroke="var(--mute)" /><YAxis stroke="var(--mute)" width={36} /><Tooltip {...tip} /><Legend />
          {names.map((n, i) => <Series key={n} dataKey={`${n}${suffix}`} fill={colors[i]} stroke={colors[i]} {...extra} />)}
        </Chart>
      </ResponsiveContainer>
    </Card>
  );
  return <div className="grid gap-4 xl:grid-cols-2">{chart('Runs per over', BarChart, Bar, '', { strokeWidth: 0 })}{chart('Run progression', LineChart, Line, ' total', { strokeWidth: 3, dot: false, type: 'monotone' })}</div>;
}

function Banner({ match }) {
  const { user } = useApp();
  const side = (i) => {
    const s = teamScore(match, i);
    return <div className="flex items-center gap-3"><Flag code={match.teams[i].flag} size={56} /><div><div className="font-head text-2xl">{match.teams[i].short}</div>{s ? <div className="num text-3xl whitespace-nowrap"><span className="text-[#45ff3f]">{s.text}</span> <span className="text-base text-slate-300">({s.overs})</span></div> : <div className="text-slate-300">Yet to bat</div>}</div></div>;
  };
  return (
    <header className="relative mb-4 overflow-hidden rounded-2xl border border-line text-white">
      <Stadium figure="none" className="absolute inset-0 h-full w-full" /><div className="absolute inset-0 bg-[#020a11]/60" />
      <div className="relative flex flex-wrap items-center justify-around gap-4 p-6">
        {side(0)}
        <div className="order-last w-full text-center lg:order-none lg:w-auto">
          <p className="mb-2 flex items-center justify-center gap-3">{match.series} • {match.title}{match.status === 'live' && <span className="live">LIVE ●</span>}</p>
          <p className="rounded-full border border-[#45ff3f]/60 bg-[#45ff3f]/15 px-6 py-1.5 font-extrabold">{match.status === 'upcoming' ? `Starts ${when(match.startTime, user.settings.timeZone)}` : match.state?.situation}</p>
        </div>
        {side(1)}
      </div>
    </header>
  );
}

export default function MatchDetails() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'details';
  const [filter, setFilter] = useState('All');
  const { match, deliveries, error, online, loading } = useLiveMatch(id);
  if (loading) return <Loading />;
  if (!match) return <ErrorBox message={error || 'Match not found'} />;

  const commentary = (limit) => (
    <Card title="Ball-by-Ball Commentary" icon={Flame} action={<LiveDot online={online} />}>
      <Commentary match={match} deliveries={deliveries} filter={filter} setFilter={setFilter} limit={limit} />
      {limit && <Link to={`/ball-by-ball?match=${id}`} className="btn mt-3 w-full">Full Commentary →</Link>}
    </Card>
  );
  const insights = <Card title="AI Match Insights" icon={Sparkles}><Insights match={match} /></Card>;
  const scorecard = <Card title="Scorecard" icon={FileText}><Scorecard match={match} /></Card>;

  return (
    <>
      <nav className="mb-3 flex items-center gap-2 text-mute" aria-label="Breadcrumb"><Link to="/matches" className="flex items-center gap-1 hover:text-neon"><ArrowLeft size={17} />Live Matches</Link> › <b className="text-ink">{match.teams[0].short} vs {match.teams[1].short}</b></nav>
      <Banner match={match} />
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {TABS.map(([k, label]) => <button key={k} className={`chip ${tab === k ? 'chip-on' : ''}`} onClick={() => setParams(k === 'details' ? {} : { tab: k })}>{label}</button>)}
        <Link className="chip" to={`/predictions?match=${id}`}>Predict</Link><Link className="chip" to={`/chat?match=${id}`}>Fan Chat</Link><Link className="chip" to={`/ask?match=${id}`}>Ask AI</Link>
      </div>
      {tab === 'details' && (
        <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-[1fr_1.25fr_.85fr]">
          {commentary(6)}{scorecard}
          <div className="space-y-4 lg:col-span-2 xl:col-span-1">
            {insights}
            <Card title="Win Prediction" icon={Target}><WinProbability match={match} /></Card>
            <Card title="Match Info" icon={Info}>
              <dl className="grid grid-cols-[6rem_1fr] gap-y-2">
                {[['Series', match.series], ['Match', match.title], ['Venue', match.venue], ['Toss', match.toss], ['Umpires', match.umpires]].map(([k, v]) => <div key={k} className="contents"><dt className="text-mute">{k}</dt><dd>{v || '—'}</dd></div>)}
              </dl>
            </Card>
          </div>
        </div>
      )}
      {tab === 'scorecard' && scorecard}
      {tab === 'commentary' && commentary()}
      {tab === 'stats' && <Stats match={match} />}
      {tab === 'ai' && <div className="grid gap-4 lg:grid-cols-2">{insights}<Card title="Win Prediction" icon={Target}><WinProbability match={match} size={170} /></Card></div>}
    </>
  );
}

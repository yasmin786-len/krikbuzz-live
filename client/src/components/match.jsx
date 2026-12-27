import { Link } from 'react-router-dom';
import { Radio, TrendingUp, BarChart3, Flame, Target } from 'lucide-react';
import { Flag, Ring, Empty } from './ui.jsx';
import { teamScore, insights, when } from '../lib/cricket.js';
import { useApp } from '../lib/app.jsx';

function Side({ match, index, flip }) {
  const team = match.teams[index];
  const score = teamScore(match, index);
  return (
    <div className={`flex min-w-0 flex-col items-center gap-2 text-center @md:flex-row @md:gap-3 ${flip ? '@md:flex-row-reverse @md:text-right' : '@md:text-left'}`}>
      <Flag code={team.flag} />
      <div className="min-w-0">
        <div className="text-lg font-extrabold">{team.short}</div>
        {score ? <div className="num text-xl whitespace-nowrap @md:text-2xl"><span className="neon">{score.text}</span> <span className="text-sm text-mute">({score.overs})</span></div>
          : <div className="text-sm whitespace-nowrap text-mute">Yet to bat</div>}
      </div>
    </div>
  );
}

export function ScoreLine({ match, header = true }) {
  const { user } = useApp();
  const status = match.status === 'upcoming' ? `Starts ${when(match.startTime, user.settings.timeZone)}` : match.state?.situation || 'Match under way';
  return (
    <div className="@container w-full">
      {header && (
        <div className="mb-3 flex items-center justify-between gap-2 text-sm text-mute">
          <span>{match.series} • {match.title}</span>
          {match.status === 'live' && <span className="live">● LIVE</span>}
        </div>
      )}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 @md:flex @md:flex-wrap @md:justify-between">
        <Side match={match} index={0} /><span className="rounded-full border border-line px-2 py-1 text-sm font-bold text-mute">VS</span><Side match={match} index={1} flip />
      </div>
      <p className="mx-auto mt-3 w-fit rounded-full border border-neon/50 bg-neon/10 px-5 py-1 text-center font-bold">{status}</p>
    </div>
  );
}

export function WinProbability({ match, size }) {
  const p = match?.state?.probability;
  if (!p) return <Empty>The estimate appears once the first ball is bowled.</Empty>;
  return (
    <div>
      <div className="flex items-center justify-around gap-4">
        <Ring value={p.pct[0]} label={`${match.teams[0].short} Win`} size={size} />
        <div className="h-16 w-px bg-line" />
        <div className="text-center"><div className="num text-3xl">{p.pct[1]}%</div><div className="text-mute">{match.teams[1].short} Win</div></div>
      </div>
      <p className="mt-3 text-center text-sm text-mute">Model estimate from score, balls and wickets left.</p>
    </div>
  );
}

const ICONS = [TrendingUp, BarChart3, Flame, Target];
export function Insights({ match }) {
  const lines = insights(match);
  if (!lines.length) return <Empty>Insights appear once play starts.</Empty>;
  return (
    <ul className="space-y-2">
      {lines.map((line, i) => { const Icon = ICONS[i % 4]; return <li key={line} className="row flex items-center gap-3 p-3"><Icon className="neon shrink-0" size={22} />{line}</li>; })}
      {match.summaries?.map((s) => (
        <li key={s.innings} className="row p-3"><b className="neon">{s.headline}</b><ul className="mt-1 list-disc pl-5">{s.highlights.map((h) => <li key={h}>{h}</li>)}</ul></li>
      ))}
    </ul>
  );
}

export const Ball = ({ label }) => {
  const tone = label === 'W' ? 'bg-red-600 text-white' : label.startsWith('6') ? 'bg-fuchsia-600 text-white' : label.startsWith('4') ? 'bg-neon text-onneon' : 'bg-slate-500/30';
  return <span className={`num grid h-10 min-w-10 shrink-0 place-items-center rounded-full px-1 ${tone}`}>{label}</span>;
};

export const ballLabel = (d) => (d.wicket ? 'W' : d.extraType === 'wide' ? `${d.extraRuns}wd` : d.extraType === 'noball' ? `${d.runsBat + d.extraRuns}nb` : String(d.runsBat + d.extraRuns));
const FILTERS = { All: () => true, '4s': (d) => d.runsBat === 4, '6s': (d) => d.runsBat === 6, W: (d) => d.wicket, Dots: (d) => !d.wicket && !d.runsBat && !d.extraRuns };

export function Commentary({ match, deliveries, filter, setFilter, limit }) {
  const rows = deliveries.filter(FILTERS[filter]).slice().reverse().slice(0, limit);
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">{Object.keys(FILTERS).map((f) => <button key={f} className={`chip ${filter === f ? 'chip-on' : ''}`} onClick={() => setFilter(f)}>{f}</button>)}</div>
      {!rows.length && <Empty>No deliveries to show yet.</Empty>}
      <ol className="divide-y divide-line" aria-live="polite">
        {rows.map((d) => (
          <li key={d.seq} className="flex items-center gap-3 py-3">
            <span className="num w-12 shrink-0 text-sm">{d.over}.{d.ball}</span>
            <Ball label={ballLabel(d)} />
            <div><div>{d.commentary}</div><div className="text-sm text-mute">{match.teams[d.innings === 1 ? match.battingFirst : 1 - match.battingFirst].short}</div></div>
          </li>
        ))}
      </ol>
    </>
  );
}

export const LiveDot = ({ online }) => (
  <span className={`flex items-center gap-1 text-sm font-bold ${online ? 'neon' : 'text-amber-400'}`}><Radio size={16} />{online ? 'Live' : 'Reconnecting…'}</span>
);

export const MatchPicker = ({ matches, value, onChange }) => (
  <select aria-label="Choose match" className="input !w-auto max-w-full" value={value || ''} onChange={(e) => onChange(e.target.value)}>
    {matches?.map((m) => <option key={m.id} value={m.id}>{m.teams[0].short} vs {m.teams[1].short} · {m.title} ({m.status})</option>)}
  </select>
);

export const MatchLink = ({ match, children, className }) => <Link to={`/matches/${match.id}`} className={className}>{children}</Link>;

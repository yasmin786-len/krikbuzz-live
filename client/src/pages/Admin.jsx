import { useState } from 'react';
import { Shield, Play, Pause, Plus, CircleDot } from 'lucide-react';
import { Card, Empty, Hero } from '../components/ui.jsx';
import { MatchPicker, ScoreLine } from '../components/match.jsx';
import { pickMatch, useApi, useLiveMatch, useMatches } from '../lib/hooks.js';
import { api } from '../lib/api.js';
import { useApp } from '../lib/app.jsx';

const BALLS = [['0', { runsBat: 0 }], ['1', { runsBat: 1 }], ['2', { runsBat: 2 }], ['3', { runsBat: 3 }], ['4', { runsBat: 4 }], ['6', { runsBat: 6 }],
  ['Wide', { extraType: 'wide' }], ['No ball', { extraType: 'noball' }], ['Leg bye', { extraType: 'legbye', extraRuns: 1 }], ['Bye', { extraType: 'bye', extraRuns: 1 }],
  ['Bowled', { wicket: { type: 'bowled' } }], ['Caught', { wicket: { type: 'caught' } }], ['LBW', { wicket: { type: 'lbw' } }], ['Run out', { wicket: { type: 'run out' } }]];
const squad = (name) => Array.from({ length: 11 }, (_, i) => `${name} Player ${i + 1}`).join('\n');

export default function Admin() {
  const { toast } = useApp();
  const list = useMatches();
  const [id, setId] = useState(null);
  const chosen = pickMatch(list.data?.matches, id);
  const { match } = useLiveMatch(chosen?.id);
  const auto = useApi(chosen ? `/admin/matches/${chosen.id}/auto` : null, { poll: 4000 });
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ series: '', title: 'Match 1', venue: '', startTime: '', maxOvers: 20, a: 'India', as: 'IND', af: 'in', ap: '', b: 'Australia', bs: 'AUS', bf: 'au', bp: '' });

  const call = async (path, body, message) => {
    setBusy(true);
    try { const d = await api(path, { method: 'POST', body }); if (message) toast(message); await Promise.all([list.reload(), auto.reload()]); return d; }
    catch (e) { toast(e.message, true); return null; }
    finally { setBusy(false); }
  };
  const create = async (e) => {
    e.preventDefault();
    const team = (k) => ({ name: form[k], short: form[`${k}s`], flag: form[`${k}f`], players: (form[`${k}p`] || squad(form[k])).split('\n') });
    const d = await call('/admin/matches', { ...form, tournament: form.series, startTime: new Date(form.startTime).toISOString(), teams: [team('a'), team('b')] }, 'Match created');
    if (d) setId(d.match._id);
  };
  const input = (k, label, props = {}) => <label className="block"><span className="font-semibold">{label}</span><input className="input" required value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...props} /></label>;

  return (
    <>
      <Hero icon={Shield} title="Match" accent="Control" subtitle="Administrator tools: create fixtures and score or simulate matches." figure="ball" />
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Card title="Score a match" icon={CircleDot}>
          {!match ? <Empty>Create a match first.</Empty> : (
            <div className="space-y-4">
              <MatchPicker matches={list.data.matches} value={match.id} onChange={setId} />
              <ScoreLine match={match} />
              {match.status === 'upcoming' && <div className="flex flex-wrap gap-2">{[0, 1].map((i) => <button key={i} className="btn btn-neon" disabled={busy} onClick={() => call(`/admin/matches/${match.id}/start`, { battingFirst: i }, 'Match started')}>Start: {match.teams[i].short} bats first</button>)}</div>}
              {match.status === 'live' && (
                <>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{BALLS.map(([label, body]) => <button key={label} className="btn !rounded-xl" disabled={busy} onClick={() => call(`/admin/matches/${match.id}/ball`, body)}>{label}</button>)}<button className="btn btn-neon !rounded-xl" disabled={busy} onClick={() => call(`/admin/matches/${match.id}/ball`, { random: true })}>Random</button></div>
                  <button className={`btn w-full ${auto.data?.running ? 'btn-danger' : 'btn-neon'}`} onClick={() => call(`/admin/matches/${match.id}/auto`, { running: !auto.data?.running, intervalMs: 4000 })}>{auto.data?.running ? <><Pause size={18} />Stop auto simulation</> : <><Play size={18} />Auto simulate (a ball every 4s)</>}</button>
                </>
              )}
              {match.status === 'completed' && <Empty>{match.state?.result}</Empty>}
            </div>
          )}
        </Card>
        <Card title="Create a match" icon={Plus}>
          <form onSubmit={create} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">{input('series', 'Series')}{input('title', 'Match title')}{input('venue', 'Venue', { required: false })}{input('startTime', 'Start time', { type: 'datetime-local' })}{input('maxOvers', 'Overs', { type: 'number', min: 1, max: 50 })}</div>
            {['a', 'b'].map((k, i) => (
              <fieldset key={k} className="row space-y-2 p-3">
                <legend className="px-2 font-bold">Team {i + 1}</legend>
                <div className="grid gap-2 sm:grid-cols-3">{input(k, 'Name')}{input(`${k}s`, 'Short code', { maxLength: 4 })}{input(`${k}f`, 'Flag code', { maxLength: 6 })}</div>
                <textarea className="input" rows={3} aria-label="Players" placeholder="11 players, one per line (leave empty for placeholders)" value={form[`${k}p`]} onChange={(e) => setForm({ ...form, [`${k}p`]: e.target.value })} />
              </fieldset>
            ))}
            <button className="btn btn-neon w-full" disabled={busy}>Create match</button>
          </form>
        </Card>
      </div>
    </>
  );
}

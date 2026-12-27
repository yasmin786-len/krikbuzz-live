import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { List, Flame, Layers } from 'lucide-react';
import { Card, Empty, ErrorBox, Hero, Loading } from '../components/ui.jsx';
import { Ball, Commentary, LiveDot, MatchPicker, ScoreLine } from '../components/match.jsx';
import { pickMatch, useLiveMatch, useMatches } from '../lib/hooks.js';

export default function BallByBall() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('All');
  const list = useMatches();
  const chosen = pickMatch(list.data?.matches, params.get('match'));
  const { match, deliveries, online, error, loading } = useLiveMatch(chosen?.id);
  return (
    <>
      <Hero icon={List} title="Ball-by-" accent="Ball" glue subtitle="Every delivery as it happens, saved in order and replayed if your connection drops." figure="ball" />
      {list.error || error ? <ErrorBox message={list.error || error} retry={list.reload} /> : list.loading || loading ? <Loading /> : !match ? <Empty>No matches yet.</Empty> : (
        <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-4">
            <Card><div className="mb-4"><MatchPicker matches={list.data.matches} value={match.id} onChange={(id) => setParams({ match: id })} /></div><ScoreLine match={match} /></Card>
            <Card title="Over by over" icon={Layers}>
              {!match.state?.innings?.length && <Empty>No overs yet.</Empty>}
              <div className="max-h-[32rem] space-y-2 overflow-y-auto">
                {[...(match.state?.innings || [])].reverse().flatMap((inn) => [...inn.overs].reverse().map((o) => (
                  <div key={`${inn.number}-${o.over}`} className="row p-3">
                    <p className="mb-2 flex justify-between"><b>{match.teams[inn.battingTeam].short} · Over {o.over + 1}</b><span className="text-mute">{o.bowler} · <b className="neon">{o.runs} runs</b></span></p>
                    <div className="flex flex-wrap gap-2">{o.balls.map((b) => <Ball key={b.seq} label={b.label} />)}</div>
                  </div>
                )))}
              </div>
            </Card>
          </div>
          <Card title="Commentary" icon={Flame} action={<LiveDot online={online} />}><Commentary match={match} deliveries={deliveries} filter={filter} setFilter={setFilter} /></Card>
        </div>
      )}
    </>
  );
}

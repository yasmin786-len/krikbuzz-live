import { Link } from 'react-router-dom';
import { Target } from 'lucide-react';
import { Card, Empty, ErrorBox, Hero, Loading } from '../components/ui.jsx';
import { useApi } from '../lib/hooks.js';

const LABEL = { low: '0–5', mid: '6–10', high: '11+' };
export default function MyPredictions() {
  const { data, loading, error, reload } = useApi('/predictions', { poll: 15000 });
  return (
    <>
      <Hero icon={Target} title="My" accent="Predictions" subtitle="Every over you have called and what it earned." />
      {error ? <ErrorBox message={error} retry={reload} /> : loading ? <Loading /> : (
        <Card>
          {!data.predictions.length ? <Empty>No predictions yet. <Link className="neon font-bold" to="/predictions">Make your first one</Link>.</Empty> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-left">
                <thead><tr className="border-b border-line text-mute">{['Match', 'Over', 'Your pick', 'Actual runs', 'Points'].map((h) => <th key={h} className="p-3">{h}</th>)}</tr></thead>
                <tbody>
                  {data.predictions.map((p) => (
                    <tr key={p._id} className="border-b border-line/50">
                      <td className="p-3 font-bold">{p.match ? `${p.match.teams[0].short} vs ${p.match.teams[1].short} · ${p.match.title}` : '—'}</td>
                      <td className="num p-3">{p.over + 1} <span className="text-mute">(inn {p.innings})</span></td><td className="num p-3">{LABEL[p.bucket]}</td>
                      <td className="num p-3">{p.actualRuns ?? '—'}</td><td className={`num p-3 ${p.points ? 'neon' : ''}`}>{p.status === 'pending' ? 'Pending' : `+${p.points}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  );
}

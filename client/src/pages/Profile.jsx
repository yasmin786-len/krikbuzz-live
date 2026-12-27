import { Link } from 'react-router-dom';
import { User, Star, BarChart3, Award, Activity, Heart, Settings, Trophy } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell, Legend } from 'recharts';
import { Avatar, Card, Empty, ErrorBox, Hero, Loading } from '../components/ui.jsx';
import { useApi } from '../lib/hooks.js';
import { api } from '../lib/api.js';
import { useApp } from '../lib/app.jsx';

const TEAMS = ['India', 'Pakistan', 'Australia', 'England', 'South Africa', 'New Zealand', 'Sri Lanka', 'Bangladesh', 'Afghanistan', 'West Indies'];
const tip = { contentStyle: { background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 10 } };

export default function Profile() {
  const { user, setUser, toast } = useApp();
  const { data, loading, error, reload } = useApi('/profile');
  const patch = async (body) => { try { const d = await api('/account', { method: 'PATCH', body }); setUser(d.user); } catch (e) { toast(e.message, true); } };
  const upload = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    // Resize in the browser so any photo fits the server's size limit.
    const img = new Image();
    img.onload = () => {
      const size = 256;
      const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
      const side = Math.min(img.width, img.height);
      canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(img.src);
      patch({ avatar: canvas.toDataURL('image/jpeg', 0.85) });
    };
    img.onerror = () => toast('That file is not an image', true);
    img.src = URL.createObjectURL(file);
  };
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (loading) return <Loading />;
  const s = data.stats;
  return (
    <>
      <Hero icon={User} title="My" accent="Profile" subtitle="Your points, accuracy and prediction history." figure="trophy" />
      <div className="grid items-start gap-4 lg:grid-cols-[20rem_1fr]">
        <div className="space-y-4">
          <Card className="text-center">
            <div className="mx-auto w-fit"><Avatar user={user} size={120} /></div>
            <h2 className="mt-3 text-2xl">{user.name}</h2><p className="text-mute">@{user.username} · {user.email}</p>{user.college && <p className="text-mute">{user.college}</p>}
            <p className="mx-auto mt-2 w-fit rounded-full border border-neon/60 px-4 py-1 font-bold"><Trophy size={16} className="mr-1 inline text-amber-400" />{s.rank ? `#${s.rank} Global Rank` : 'Unranked'}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <label className="btn">Change picture<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={upload} /></label>
              {user.avatar && <button className="btn" onClick={() => patch({ avatar: '' })}>Remove</button>}
              <Link to="/settings" className="btn"><Settings size={17} />Edit</Link>
            </div>
          </Card>
          <Card title="Favorite Teams" icon={Heart}>
            <div className="flex flex-wrap gap-2">{TEAMS.map((t) => { const on = user.favoriteTeams.includes(t); return <button key={t} aria-pressed={on} className={`chip ${on ? 'chip-on' : ''}`} onClick={() => patch({ favoriteTeams: on ? user.favoriteTeams.filter((x) => x !== t) : [...user.favoriteTeams, t] })}>{t}</button>; })}</div>
          </Card>
        </div>
        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[['Total Points', s.points, Star], ['Accuracy', `${s.accuracy}%`, BarChart3], ['Correct', s.correct, Award], ['Incorrect', s.incorrect, Activity]].map(([k, v, Icon]) => <Card key={k}><Icon className="neon" /><div className="num mt-2 text-4xl">{v}</div><div className="text-mute">{k}</div></Card>)}
          </div>
          <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
            <Card title="Points progression" icon={BarChart3}>
              {!data.timeline.length ? <Empty>Charts appear after your first scored over.</Empty> : (
                <ResponsiveContainer width="100%" height={260}><AreaChart data={data.timeline}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="n" stroke="var(--mute)" /><YAxis stroke="var(--mute)" width={36} /><Tooltip {...tip} /><Area dataKey="total" name="Total points" stroke="#45ff3f" fill="#45ff3f33" strokeWidth={3} type="monotone" /></AreaChart></ResponsiveContainer>
              )}
            </Card>
            <Card title="Results" icon={Activity}>
              {!s.settled ? <Empty>No results yet.</Empty> : (
                <ResponsiveContainer width="100%" height={260}><PieChart><Pie data={[{ name: 'Exact', value: s.correct }, { name: 'Missed', value: s.incorrect }]} dataKey="value" innerRadius={60} outerRadius={90} stroke="none"><Cell fill="#45ff3f" /><Cell fill="#475569" /></Pie><Tooltip {...tip} /><Legend /></PieChart></ResponsiveContainer>
              )}
            </Card>
          </div>
          <Card title="Achievement Badges" icon={Award}>
            <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">{data.badges.map((b) => <div key={b.id} className={`row p-4 text-center ${b.earned ? '!border-neon' : 'opacity-50'}`}><Award className="neon mx-auto" size={32} /><b className="block">{b.name}</b><span className="text-sm text-mute">{b.earned ? 'Earned' : b.hint}</span></div>)}</div>
          </Card>
          <Card title="Recent Activity" icon={Activity}>
            {!data.recent.length ? <Empty>No activity yet.</Empty> : (
              <ul className="space-y-2">{data.recent.map((p) => <li key={p._id} className="row flex flex-wrap justify-between gap-2 p-3"><span>Predicted over {p.over + 1}{p.match && `, ${p.match.teams[0].short} vs ${p.match.teams[1].short}`}</span><b className={p.points ? 'neon' : 'text-mute'}>{p.status === 'pending' ? 'Pending' : `+${p.points} points`}</b></li>)}</ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

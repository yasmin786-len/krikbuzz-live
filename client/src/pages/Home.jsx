import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Radio, List, BarChart3, Bot, MessageCircle, Trophy, Sparkles, Calendar, Bell, ArrowRight, Play, Crown } from 'lucide-react';
import { Stadium } from '../components/Art.jsx';
import { Avatar, Card, Empty, ErrorBox, Flag, Loading } from '../components/ui.jsx';
import { Insights, ScoreLine, WinProbability } from '../components/match.jsx';
import { pickMatch, useApi, useLiveMatch, useMatches } from '../lib/hooks.js';
import { useApp } from '../lib/app.jsx';
import { api } from '../lib/api.js';
import { ago, when } from '../lib/cricket.js';

const TILES = [
  ['/matches', 'Live Matches', 'Real-time scores & updates', Radio], ['/ball-by-ball', 'Ball-by-Ball', 'Every ball, detailed commentary', List],
  ['/predictions', 'Predictions', 'Predict every over', BarChart3], ['/ask', 'Ask the Match ✨', 'Ask about the match with AI', Bot],
  ['/chat', 'Fan Chat', 'Live discussion with fans', MessageCircle], ['/leaderboard', 'Leaderboard', 'Compete and rank up', Trophy],
];
const All = ({ to, children = 'View All' }) => <Link to={to} className="neon flex items-center gap-1 font-bold">{children}<ArrowRight size={16} /></Link>;

export default function Home() {
  const { user, toast } = useApp();
  const list = useMatches();
  const featured = pickMatch(list.data?.matches);
  const { match } = useLiveMatch(featured?.id);
  const board = useApi('/leaderboard', { poll: 20000 });
  const chat = useApi(featured ? `/matches/${featured.id}/chat` : null, { poll: 10000 });
  const upcoming = list.data?.matches.filter((m) => m.status === 'upcoming').slice(0, 3) || [];

  const follow = async (id) => {
    const { following } = await api(`/matches/${id}/follow`, { method: 'POST' });
    toast(following ? 'You are following this match' : 'Unfollowed');
    list.reload();
  };

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-2xl border border-line">
        <Stadium className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-0 bg-linear-to-r from-[#020a11] via-[#020a11]/70 to-transparent" />
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="relative p-6 text-white sm:p-10">
          <p className="flex w-fit items-center gap-2 rounded-full border border-[#45ff3f]/40 bg-[#45ff3f]/10 px-4 py-1.5 font-bold"><Sparkles size={16} className="text-[#45ff3f]" />AI-Powered Cricket Experience</p>
          <h1 className="mt-4 text-4xl leading-tight font-bold sm:text-6xl">Live Cricket.<br />Real-time Scores.<br /><span className="text-[#45ff3f]">AI Insights</span> &amp; <span className="text-[#45ff3f]">Predictions.</span></h1>
          <p className="mt-2 text-lg text-slate-200">Scores • Ball-by-Ball • Predictions • Leaderboard • Fan Chat</p>
          <Link to="/matches" className="btn btn-neon mt-5 text-lg">Watch Live Matches <Play size={18} fill="currentColor" /></Link>
        </motion.div>
      </section>

      {list.error && <ErrorBox message={list.error} retry={list.reload} />}
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-[1.45fr_1fr_1fr]">
        <Card title="Live Match" icon={Radio} action={<All to="/matches" />}>
          {list.loading ? <Loading /> : !featured ? <Empty>No matches yet. An admin can create one, or run the demo seed.</Empty> : (
            <>
              <ScoreLine match={match || featured} />
              <div className="mt-4 flex flex-wrap justify-around gap-3 font-bold">
                <Link to={`/matches/${featured.id}`} className="hover:text-neon">Scorecard</Link>
                <Link to={`/ball-by-ball?match=${featured.id}`} className="hover:text-neon">Commentary</Link>
                <Link to={`/predictions?match=${featured.id}`} className="hover:text-neon">Predict</Link>
                <Link to={`/chat?match=${featured.id}`} className="hover:text-neon">Fan Chat</Link>
              </div>
            </>
          )}
        </Card>
        <Card title="AI Match Prediction" icon={Sparkles}><WinProbability match={match || featured} /></Card>
        <Card title="Leaderboard" icon={Trophy} action={<All to="/leaderboard" />} className="lg:col-span-2 xl:col-span-1">
          {board.loading ? <Loading /> : !board.data?.rows.length ? <Empty>No scored predictions yet. Be the first.</Empty> : (
            <ul className="space-y-2">
              {board.data.rows.slice(0, 3).map((r) => (
                <li key={r.rank} className="row flex items-center gap-3 p-3">
                  <span className="num grid h-8 w-8 place-items-center rounded-lg bg-amber-400 text-black">{r.rank}</span><Avatar user={r} size={36} />
                  <b className="truncate">{r.username}</b>{r.rank === 1 && <Crown size={18} className="text-amber-400" />}<span className="num neon ml-auto">{r.points.toLocaleString()} pts</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <nav className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6" aria-label="Features">
        {TILES.map(([to, title, text, Icon]) => (
          <motion.div key={to} whileHover={{ y: -4 }}>
            <Link to={to} className="card flex h-full items-center gap-3 p-4 hover:!border-neon">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-neon/15"><Icon className="neon" /></span>
              <span><b className="block text-lg">{title}</b><span className="text-sm text-mute">{text}</span></span>
            </Link>
          </motion.div>
        ))}
      </nav>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Upcoming Matches" icon={Calendar} action={<All to="/matches?tab=upcoming">View Schedule</All>}>
          {!upcoming.length ? <Empty>No fixtures scheduled.</Empty> : (
            <ul className="space-y-2">
              {upcoming.map((m) => (
                <li key={m.id} className="row flex items-center gap-3 p-3">
                  <Flag code={m.teams[0].flag} size={34} /><span className="text-sm text-mute">vs</span><Flag code={m.teams[1].flag} size={34} />
                  <Link to={`/matches/${m.id}`} className="min-w-0 flex-1"><b className="block">{m.teams[0].short} vs {m.teams[1].short}</b><span className="text-sm text-mute">{when(m.startTime, user.settings.timeZone)}</span></Link>
                  <button aria-label="Toggle match alert" aria-pressed={m.following} onClick={() => follow(m.id)} className="neon cursor-pointer p-1"><Bell size={20} fill={m.following ? 'currentColor' : 'none'} /></button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Top AI Insights" icon={Sparkles} action={featured && <All to={`/matches/${featured.id}`} />}><Insights match={match || featured} /></Card>
        <Card title="Fan Activity" icon={MessageCircle} action={<All to="/chat">Join chat</All>}>
          {!chat.data?.messages.length ? <Empty>No messages yet. Start the conversation.</Empty> : (
            <ul className="space-y-3">
              {chat.data.messages.slice(-4).reverse().map((m) => (
                <li key={m.id} className="flex gap-3"><Avatar user={m.user} size={36} /><div className="min-w-0"><b>{m.user.username}</b> <span className="text-sm text-mute">{ago(m.createdAt)}</span><p className="break-words">{m.text}</p></div></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

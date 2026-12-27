import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bot, HelpCircle, Send, Sparkles, BarChart3, Mic } from 'lucide-react';
import { Avatar, Card, Empty, ErrorBox, Hero, Loading } from '../components/ui.jsx';
import { Insights, MatchPicker, ScoreLine } from '../components/match.jsx';
import { pickMatch, useLiveMatch, useMatches } from '../lib/hooks.js';
import { api } from '../lib/api.js';
import { useApp } from '../lib/app.jsx';

const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;

export default function Ask() {
  const { user, config } = useApp();
  const [params, setParams] = useSearchParams();
  const list = useMatches();
  const chosen = pickMatch(list.data?.matches, params.get('match'));
  const id = chosen?.id;
  const { match } = useLiveMatch(id);
  const [log, setLog] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const box = useRef(null);
  useEffect(() => setLog([]), [id]);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [log]);

  const suggestions = match ? ['What is the win probability now?', 'What is the current score?', 'What is needed to win?', 'Who is the top scorer?', 'Who has the best bowling?', 'What happened in the recent overs?', 'Which wickets have fallen?'] : [];
  const ask = async (question) => {
    if (!question.trim() || busy) return;
    setText(''); setBusy(true);
    setLog((l) => [...l, { me: true, text: question }]);
    try {
      const d = await api(`/matches/${id}/ask`, { method: 'POST', body: { question } });
      setLog((l) => [...l, { text: d.answer, source: d.source, refused: !d.answerable }]);
    } catch (e) { setLog((l) => [...l, { text: e.message, refused: true }]); }
    setBusy(false);
  };
  const listen = () => {
    const r = new Speech();
    r.lang = 'en-IN';
    r.onresult = (e) => setText(e.results[0][0].transcript);
    r.start();
  };

  return (
    <>
      <Hero icon={Bot} title="Ask the" accent="Match ✨" subtitle="Your AI cricket assistant: instant answers and insights from this match's stored data." />
      {list.error ? <ErrorBox message={list.error} retry={list.reload} /> : !match ? (list.loading ? <Loading /> : <Empty>No matches yet.</Empty>) : (
        <div className="grid items-start gap-4 lg:grid-cols-[16rem_1fr] xl:grid-cols-[17rem_1fr_21rem]">
          <Card title="Try Asking" icon={HelpCircle}>
            <div className="flex flex-col gap-2">{suggestions.map((s) => <button key={s} onClick={() => ask(s)} disabled={busy} className="row flex cursor-pointer items-center gap-3 p-3 text-left font-semibold hover:!border-neon"><Sparkles size={18} className="neon shrink-0" />{s}</button>)}</div>
          </Card>
          <section className="card flex h-[36rem] min-w-0 flex-col p-4">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3"><h2 className="flex items-center gap-2 text-xl"><Bot className="neon" />Match AI Assistant</h2><MatchPicker matches={list.data.matches} value={id} onChange={(v) => setParams({ match: v })} /></header>
            <div ref={box} className="flex-1 space-y-4 overflow-y-auto py-4" aria-live="polite">
              {!log.length && <Empty>Ask about the score, batters, bowlers, win estimate, venue or toss. I only use this match's stored data.{!config.aiEnabled && ' Gemini is off, so answers come straight from the match figures.'}</Empty>}
              {log.map((m, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`flex items-start gap-3 ${m.me ? 'flex-row-reverse' : ''}`}>
                  {m.me ? <Avatar user={user} /> : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-neon/15"><Bot className="neon" /></span>}
                  <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${m.me ? 'bg-neon font-semibold text-onneon' : `row ${m.refused ? '!border-amber-400/60' : ''}`}`}>{m.text}{m.source && <div className="mt-1 text-sm text-mute">Source: {m.source === 'gemini' ? 'Gemini, checked against match data' : 'stored match data'}</div>}</div>
                </motion.div>
              ))}
              {busy && <Loading label="Checking the match data" />}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="flex items-center gap-2">
              <input className="input" aria-label="Your question" maxLength={300} placeholder="Ask a question about the match..." value={text} onChange={(e) => setText(e.target.value)} />
              {Speech && <button type="button" aria-label="Speak your question" onClick={listen} className="cursor-pointer p-1"><Mic /></button>}
              <button className="btn btn-neon !px-4" aria-label="Ask" disabled={busy || !text.trim()}><Send size={20} /></button>
            </form>
          </section>
          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2 xl:col-span-1 xl:grid-cols-1">
            <Card><ScoreLine match={match} /></Card>
            <Card title="Quick Insights" icon={BarChart3}><Insights match={match} /></Card>
          </div>
        </div>
      )}
    </>
  );
}

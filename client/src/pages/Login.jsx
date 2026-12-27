import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Zap, BarChart3, Trophy, MessageCircle, Mail, Lock, User, Eye, EyeOff, ArrowRight, Sparkles } from 'lucide-react';
import { Logo, Stadium } from '../components/Art.jsx';
import GoogleButton from '../components/Google.jsx';
import { api } from '../lib/api.js';
import { useApp } from '../lib/app.jsx';

const Field = ({ icon: Icon, label, children, ...props }) => (
  <label className="relative block">
    <span className="sr-only">{label}</span>
    <Icon size={20} className="absolute top-1/2 left-4 -translate-y-1/2 text-slate-400" />
    <input className="input !py-3.5 !pl-12" placeholder={label} required {...props} />
    {children}
  </label>
);

export default function Login() {
  const { setUser } = useApp();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', remember: true });
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const swap = (m) => { setMode(m); setError(''); setNote(''); };

  const finish = async (path, body) => {
    setBusy(true); setError('');
    try {
      const d = await api(path, { method: 'POST', body });
      setUser(d.user);
      navigate('/', { replace: true });
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#030a1c] text-white">
      <Stadium figure="none" className="absolute inset-x-0 bottom-0 h-2/3 w-full opacity-70" />
      <div className="absolute inset-0 bg-linear-to-b from-[#030a1c] via-[#030a1c]/60 to-transparent" />
      <div className="relative mx-auto grid min-h-screen max-w-7xl items-center gap-10 p-5 lg:grid-cols-[1.2fr_1fr] lg:p-10">
        <motion.div initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }}>
          <Logo className="!text-3xl" />
          <p className="mt-8 flex w-fit items-center gap-2 rounded-full border border-[#00ff85]/40 bg-[#00ff85]/10 px-4 py-2 font-bold"><Sparkles size={18} className="text-[#00ff85]" />AI-Powered Cricket Experience</p>
          <h1 className="mt-5 text-5xl leading-tight font-bold sm:text-6xl xl:text-7xl">Your Live Cricket<br /><span className="text-[#00ff85]">Companion</span></h1>
          <p className="mt-4 max-w-lg text-lg text-slate-200">Live scores, ball-by-ball updates, AI predictions, insights, and more – all in one place!</p>
          <ul className="mt-8 flex flex-wrap gap-7">
            {[[Zap, 'Live Scores'], [BarChart3, 'AI Predictions'], [Trophy, 'Leaderboards'], [MessageCircle, 'Fan Chat']].map(([Icon, label]) => (
              <li key={label} className="w-24 text-center font-semibold"><span className="mx-auto mb-2 grid h-14 w-14 place-items-center rounded-full border border-[#00ff85]/40 bg-[#00ff85]/10"><Icon className="text-[#00ff85]" /></span>{label}</li>
            ))}
          </ul>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="mx-auto w-full max-w-md rounded-3xl border border-teal-400/25 bg-linear-to-br from-[#0b1a3a]/95 to-[#04221f]/95 p-6 shadow-[0_0_60px_-15px_#00ff85] sm:p-8" data-theme="dark">
          <div className="mb-6 grid grid-cols-2 rounded-2xl bg-black/35 p-1" role="tablist">
            {[['login', 'Login'], ['signup', 'Sign Up']].map(([m, label]) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => swap(m)} className={`cursor-pointer rounded-xl py-3 font-extrabold ${mode === m ? 'bg-[#00ff85] text-[#022012]' : ''}`}>{label}</button>
            ))}
          </div>
          <h2 className="text-3xl font-bold">{signup ? 'Create Account 🏏' : 'Welcome Back 👋'}</h2>
          <p className="mb-5 text-slate-300">{signup ? 'Join Krikbuzz Live' : 'Login to continue to Krikbuzz Live'}</p>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); finish(signup ? '/auth/signup' : '/auth/login', form); }}>
            {signup && <Field icon={User} label="Enter your name" value={form.name} onChange={set('name')} autoComplete="name" minLength={2} />}
            <Field icon={Mail} label="Enter your email" type="email" value={form.email} onChange={set('email')} autoComplete="email" />
            <Field icon={Lock} label="Enter your password" type={show ? 'text' : 'password'} value={form.password} onChange={set('password')} autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 8 : undefined}>
              <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)} className="absolute top-1/2 right-4 -translate-y-1/2 cursor-pointer text-slate-400">{show ? <EyeOff size={20} /> : <Eye size={20} />}</button>
            </Field>
            {!signup && (
              <div className="flex justify-between text-[15px]">
                <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[#00ff85]" checked={form.remember} onChange={set('remember')} />Remember me</label>
                <button type="button" className="cursor-pointer font-bold text-[#00ff85]" onClick={() => setNote('Email reset is not set up yet. The site owner can reset it with: npm run reset-password -- you@example.com NewPassword')}>Forgot password?</button>
              </div>
            )}
            {note && <p className="text-sm text-slate-300">{note}</p>}
            {error && <p role="alert" className="rounded-lg border border-red-500/50 bg-red-500/10 p-3 text-red-300">{error}</p>}
            <button disabled={busy} className="btn w-full !border-[#00ff85] !bg-[#00ff85] !py-3.5 text-lg !text-[#022012]">{busy ? 'Please wait…' : signup ? 'Create account' : 'Login'}<ArrowRight size={20} /></button>
          </form>
          <p className="my-4 flex items-center gap-3 text-slate-400"><span className="h-px flex-1 bg-white/15" />or continue with<span className="h-px flex-1 bg-white/15" /></p>
          <GoogleButton onCredential={(credential) => finish('/auth/google', { credential })} />
          <p className="mt-5 text-center text-slate-300">{signup ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button className="cursor-pointer font-extrabold text-[#00ff85]" onClick={() => swap(signup ? 'login' : 'signup')}>{signup ? 'Login' : 'Sign Up'}</button></p>
        </motion.div>
      </div>
    </div>
  );
}

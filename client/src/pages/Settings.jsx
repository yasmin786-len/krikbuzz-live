import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Settings as Cog, User, Target, Trophy, Activity, LogOut, ShieldCheck, Lock, Link2, Bell, SlidersHorizontal, Trash2, Moon, Sun, Monitor, Eye, Database } from 'lucide-react';
import { Avatar, Card, Hero, Soon, Toggle } from '../components/ui.jsx';
import GoogleButton from '../components/Google.jsx';
import { PREFS } from './Notifications.jsx';
import { api } from '../lib/api.js';
import { useApi } from '../lib/hooks.js';
import { useApp } from '../lib/app.jsx';

const ZONES = ['Asia/Kolkata', 'Asia/Karachi', 'Asia/Dhaka', 'Asia/Dubai', 'Europe/London', 'America/New_York', 'Australia/Sydney', 'Pacific/Auckland', 'UTC'];
const Line = ({ label, children }) => <label className="grid items-center gap-2 sm:grid-cols-[10rem_1fr]"><span className="font-semibold">{label}</span>{children}</label>;

export default function Settings() {
  const { user, setUser, toast, logout } = useApp();
  const rank = useApi('/leaderboard');
  const [account, setAccount] = useState({ name: user.name, username: user.username, email: user.email, college: user.college, currentPassword: '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [showPw, setShowPw] = useState(false);
  const [del, setDel] = useState({ open: false, value: '' });

  const run = async (path, options, message) => {
    try {
      const d = await api(path, options);
      if (d.user) setUser(d.user);
      if (message) toast(message);
      return true;
    } catch (e) { toast(e.message, true); return false; }
  };
  const patch = (body, message) => run('/account', { method: 'PATCH', body }, message);
  const field = (k) => ({ className: 'input', value: account[k], onChange: (e) => setAccount({ ...account, [k]: e.target.value }) });
  const s = user.settings;

  const savePassword = async (e) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) return toast('New passwords do not match', true);
    if (await run('/account/password', { method: 'POST', body: pw }, 'Password updated. Other devices are signed out.')) {
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      setShowPw(false);
      setUser({ ...user, hasPassword: true });
    }
  };
  const remove = async (e) => {
    e.preventDefault();
    if (await run('/account', { method: 'DELETE', body: user.hasPassword ? { password: del.value } : { confirm: del.value } }, 'Account deleted')) setUser(null);
  };

  return (
    <>
      <Hero icon={Cog} title="Settings" subtitle="Manage your account, notifications, privacy and preferences." figure="ball" />
      <div className="grid items-start gap-4 lg:grid-cols-[16rem_1fr] xl:grid-cols-[16rem_1fr_1fr]">
        <Card className="text-center">
          <div className="mx-auto w-fit"><Avatar user={user} size={104} /></div>
          <h2 className="mt-2 text-2xl">{user.username}</h2>
          <p className="mx-auto w-fit rounded-full border border-neon/60 px-3 font-bold">🏆 {rank.data?.me ? `#${rank.data.me.rank} Global Rank` : 'Unranked'}</p>
          <nav className="mt-4 space-y-1 text-left">
            {[['/profile', 'Profile', User], ['/my-predictions', 'My Predictions', Target], ['/leaderboard', 'Leaderboard', Trophy], ['/notifications', 'Activity', Activity]].map(([to, label, Icon]) => <Link key={to} to={to} className="flex items-center gap-3 border-b border-line/50 px-3 py-3 font-semibold hover:text-neon"><Icon size={19} />{label}</Link>)}
            <span className="flex items-center gap-3 rounded-xl bg-neon px-3 py-3 font-extrabold text-onneon"><Cog size={19} />Settings</span>
            <button onClick={logout} className="flex w-full cursor-pointer items-center gap-3 px-3 py-3 font-semibold hover:text-red-400"><LogOut size={19} />Logout</button>
          </nav>
        </Card>

        <div className="space-y-4">
          <Card title="Account Settings" icon={User}>
            <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await patch(account, 'Account saved')) setAccount((a) => ({ ...a, currentPassword: '' })); }}>
              <Line label="Full Name"><input {...field('name')} required /></Line>
              <Line label="Username"><input {...field('username')} required /></Line>
              <Line label="Email"><input {...field('email')} type="email" required /></Line>
              {account.email !== user.email && <Line label="Current password"><input {...field('currentPassword')} type="password" required placeholder="Needed to change email" /></Line>}
              <Line label="College/Org (Optional)"><input {...field('college')} /></Line>
              <button className="btn btn-neon w-full">Save changes</button>
            </form>
          </Card>
          <Card title="Security" icon={ShieldCheck}>
            <button className="row flex w-full cursor-pointer items-center gap-3 p-3 text-left" aria-expanded={showPw} onClick={() => setShowPw(!showPw)}><Lock className="neon" /><span className="flex-1"><b className="block">{user.hasPassword ? 'Change Password' : 'Set a Password'}</b><span className="text-sm text-mute">Update your account password</span></span>›</button>
            {showPw && (
              <form onSubmit={savePassword} className="mt-3 space-y-2">
                {[['currentPassword', 'Current password', 'current-password'], ['newPassword', 'New password (8+ characters)', 'new-password'], ['confirm', 'Confirm new password', 'new-password']].filter(([k]) => user.hasPassword || k !== 'currentPassword').map(([k, label, auto]) => <input key={k} className="input" type="password" autoComplete={auto} aria-label={label} placeholder={label} required minLength={k === 'currentPassword' ? undefined : 8} value={pw[k]} onChange={(e) => setPw({ ...pw, [k]: e.target.value })} />)}
                <button className="btn w-full">Update password</button>
              </form>
            )}
            <div className="row mt-3 flex items-center gap-3 p-3"><ShieldCheck className="neon" /><span className="flex-1"><b className="block">Two-Factor Authentication (2FA)</b><Soon /></span><Toggle label="Two-factor authentication" checked={false} disabled /></div>
          </Card>
          <Card title="Connected Accounts" icon={Link2}>
            <div className="row p-3">
              <p className="mb-2 flex items-center justify-between"><b>Google</b><span className={user.googleConnected ? 'neon font-bold' : 'text-mute'}>{user.googleConnected ? '✓ Connected' : 'Not connected'}</span></p>
              {user.googleConnected ? <button className="btn w-full" onClick={() => run('/account/google', { method: 'DELETE' }, 'Google disconnected')}>Disconnect</button>
                : <GoogleButton onCredential={(credential) => run('/account/google', { method: 'POST', body: { credential } }, 'Google connected')} />}
            </div>
            <div className="row mt-2 flex items-center justify-between p-3"><b>GitHub</b><Soon /></div>
          </Card>
          <Card title="Privacy & Data" icon={Lock}>
            <div className="row flex flex-wrap items-center gap-3 p-3"><Eye className="neon" /><span className="flex-1"><b className="block">Profile Visibility</b><span className="text-sm text-mute">Private hides your name on leaderboards</span></span>
              <select aria-label="Profile visibility" className="input !w-auto" value={s.visibility} onChange={(e) => patch({ settings: { visibility: e.target.value } }, 'Privacy updated')}><option value="public">Public</option><option value="private">Private</option></select></div>
            <a href="/api/account/export" className="row mt-2 flex items-center gap-3 p-3"><Database className="neon" /><span className="flex-1"><b className="block">Download my data</b><span className="text-sm text-mute">Account, predictions and messages (JSON)</span></span>›</a>
          </Card>
        </div>

        <div className="space-y-4 lg:col-start-2 xl:col-start-auto">
          <Card title="Notification Preferences" icon={Bell}>
            <ul className="space-y-3">{PREFS.map(([k, label, Icon]) => <li key={k} className="flex items-center gap-3"><Icon className="neon" size={20} /><span className="flex-1 font-semibold">{label}</span><Toggle label={label} checked={user.prefs[k] !== false} onChange={(v) => patch({ prefs: { [k]: v } })} /></li>)}</ul>
          </Card>
          <Card title="Preference Settings" icon={SlidersHorizontal}>
            <div className="space-y-3">
              <div className="grid items-center gap-2 sm:grid-cols-[10rem_1fr]"><span className="font-semibold">Theme</span>
                <div className="flex flex-wrap gap-2">{[['dark', 'Dark', Moon], ['light', 'Light', Sun], ['system', 'System', Monitor]].map(([k, label, Icon]) => <button key={k} aria-pressed={s.theme === k} className={`chip flex items-center gap-1 ${s.theme === k ? 'chip-on' : ''}`} onClick={() => patch({ settings: { theme: k } })}><Icon size={16} />{label}</button>)}</div></div>
              <Line label="Language"><select className="input" value="en" onChange={() => {}}><option value="en">English</option></select></Line>
              <Line label="Time Zone"><select className="input" value={s.timeZone} onChange={(e) => patch({ settings: { timeZone: e.target.value } })}>{[...new Set([s.timeZone, ...ZONES])].map((z) => <option key={z}>{z}</option>)}</select></Line>
              <Line label="Score Refresh"><select className="input" value={s.refreshInterval} onChange={(e) => patch({ settings: { refreshInterval: Number(e.target.value) } })}>{[5, 15, 30, 60].map((n) => <option key={n} value={n}>{n} seconds (match lists)</option>)}</select></Line>
            </div>
          </Card>
          <section className="card !border-red-500/60 p-5">
            <div className="flex flex-wrap items-center gap-3"><Trash2 className="text-red-400" size={30} /><div className="flex-1"><b className="block text-lg">Delete Account</b><span className="text-mute">Permanently delete your account and all related data</span></div><button className="btn btn-danger" onClick={() => setDel({ open: !del.open, value: '' })}>Delete Account</button></div>
            {del.open && (
              <form onSubmit={remove} className="mt-3 flex flex-wrap gap-2">
                <input className="input flex-1" type={user.hasPassword ? 'password' : 'text'} required aria-label="Confirm deletion" placeholder={user.hasPassword ? 'Enter your password' : 'Type DELETE'} value={del.value} onChange={(e) => setDel({ ...del, value: e.target.value })} />
                <button className="btn btn-danger">Confirm delete</button>
              </form>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

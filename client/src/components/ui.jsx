import { motion } from 'framer-motion';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Stadium } from './Art.jsx';

export const Card = ({ title, icon: Icon, action, className = '', children }) => (
  <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .3 }} className={`card min-w-0 p-4 sm:p-5 ${className}`}>
    {title && (
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-xl font-semibold">{Icon && <Icon className="neon" size={22} />}{title}</h2>
        {action}
      </header>
    )}
    {children}
  </motion.section>
);

export const Hero = ({ icon: Icon, title, accent, subtitle, figure = 'batter', badge, glue = false }) => (
  <header className="relative mb-4 overflow-hidden rounded-2xl border border-line">
    <Stadium figure={figure} className="absolute inset-0 h-full w-full" />
    <div className="absolute inset-0 bg-linear-to-r from-[#020a11] via-[#020a11]/75 to-transparent" />
    <div className="relative flex min-h-36 items-center gap-4 p-5 text-white sm:p-7">
      {Icon && <span className="relative"><Icon size={52} className="text-[#45ff3f] drop-shadow-[0_0_14px_#45ff3f]" />{badge > 0 && <b className="absolute -top-1 -right-2 rounded-full bg-red-600 px-2 text-sm">{badge}</b>}</span>}
      <div>
        <h1 className="text-4xl font-bold sm:text-5xl">{title}{glue ? '' : ' '}<span className="text-[#45ff3f]">{accent}</span></h1>
        <p className="mt-1 max-w-xl text-base text-slate-200">{subtitle}</p>
      </div>
    </div>
  </header>
);

export const Loading = ({ label = 'Loading' }) => (
  <div className="flex items-center justify-center gap-3 p-10 text-mute" role="status"><Loader2 className="neon animate-spin" />{label}…</div>
);
export const Empty = ({ children }) => <p className="row p-6 text-center text-mute">{children}</p>;
export const ErrorBox = ({ message, retry }) => (
  <div className="card flex flex-wrap items-center gap-3 !border-red-500/60 p-5" role="alert">
    <AlertTriangle className="text-red-400" />{message}
    {retry && <button className="btn ml-auto" onClick={retry}>Try again</button>}
  </div>
);

export const Flag = ({ code, size = 44 }) => (
  <span className={`fi fis fi-${code || 'un'} shrink-0 rounded-full ring-2 ring-white/20`} style={{ width: size, height: size }} role="img" aria-label={`${code} flag`} />
);

export const Avatar = ({ user, size = 40 }) => (user?.avatar
  ? <img src={user.avatar} alt="" className="shrink-0 rounded-full object-cover ring-2 ring-[#45ff3f]/60" style={{ width: size, height: size }} />
  : <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-full bg-linear-to-br from-emerald-500 to-sky-700 font-head font-semibold text-white uppercase ring-2 ring-white/20" style={{ width: size, height: size, fontSize: size * .42 }}>{(user?.username || user?.name || '?')[0]}</span>);

export const Ring = ({ value, label, size = 128 }) => (
  <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
    <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
      <circle cx="50" cy="50" r="43" fill="none" stroke="rgba(120,160,160,.25)" strokeWidth="9" />
      <motion.circle cx="50" cy="50" r="43" fill="none" stroke="var(--neon)" strokeWidth="9" strokeLinecap="round" pathLength="100" strokeDasharray="100"
        initial={{ strokeDashoffset: 100 }} animate={{ strokeDashoffset: 100 - value }} style={{ filter: 'drop-shadow(0 0 4px var(--neon))' }} />
    </svg>
    <div className="text-center"><div className="num text-2xl">{value}%</div><div className="text-sm text-mute">{label}</div></div>
  </div>
);

export const Toggle = ({ checked, onChange, label, disabled }) => (
  <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange?.(!checked)}
    className={`relative h-7 w-12 shrink-0 cursor-pointer rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 ${checked ? 'bg-neon' : 'bg-slate-600'}`}>
    <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${checked ? 'left-6' : 'left-1'}`} />
  </button>
);

export const Soon = () => <span className="rounded-full border border-line px-2 py-0.5 text-sm text-mute">Coming soon</span>;

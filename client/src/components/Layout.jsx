import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Home, Radio, List, BarChart3, Trophy, MessageSquare, Sparkles, Bell, ChevronDown, Menu, X, User, Target, Settings, LogOut, Shield } from 'lucide-react';
import { Logo } from './Art.jsx';
import { Avatar } from './ui.jsx';
import { useApp } from '../lib/app.jsx';

const NAV = [
  ['/', 'Home', Home], ['/matches', 'Live Matches', Radio], ['/ball-by-ball', 'Ball-by-Ball', List], ['/predictions', 'Predictions', BarChart3],
  ['/leaderboard', 'Leaderboard', Trophy], ['/chat', 'Fan Chat', MessageSquare], ['/ask', 'Ask the Match', Sparkles],
];
const navClass = ({ isActive }) => `flex items-center gap-2 rounded-full border px-3 py-2 text-[15px] font-bold whitespace-nowrap transition ${isActive ? 'border-neon bg-neon/15 text-neon shadow-[0_0_18px_-4px_var(--neon)]' : 'border-transparent hover:border-line hover:text-neon'}`;

export default function Layout() {
  const { user, unread, logout } = useApp();
  const [menu, setMenu] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const { pathname } = useLocation();
  const box = useRef(null);

  useEffect(() => { setMenu(false); setDrawer(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !box.current?.contains(e.target)) setMenu(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, []);

  const items = [['/profile', 'My Profile', User], ['/my-predictions', 'My Predictions', Target], ['/settings', 'Settings', Settings], ...(user.role === 'admin' ? [['/admin', 'Admin', Shield]] : [])];
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line backdrop-blur-xl" style={{ background: 'var(--nav)' }}>
        <div className="mx-auto flex max-w-[1600px] items-center gap-3 px-3 py-2.5 sm:px-5">
          <button className="btn !p-2 min-[1400px]:!hidden" aria-label="Menu" aria-expanded={drawer} onClick={() => setDrawer(!drawer)}>{drawer ? <X /> : <Menu />}</button>
          <Link to="/"><Logo className="!text-xl sm:!text-2xl" /></Link>
          <nav className="mx-auto hidden gap-1 min-[1400px]:flex" aria-label="Main">
            {NAV.map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === '/'} className={navClass}><Icon size={18} />{label}</NavLink>)}
          </nav>
          <NavLink to="/notifications" aria-label={`Notifications, ${unread} unread`} className="relative ml-auto rounded-full p-2 hover:text-neon min-[1400px]:ml-0">
            <Bell />{unread > 0 && <b className="absolute -top-0.5 -right-0.5 rounded-full bg-red-600 px-1.5 text-xs text-white">{unread > 99 ? '99+' : unread}</b>}
          </NavLink>
          <div className="relative" ref={box}>
            <button className="flex cursor-pointer items-center gap-1" aria-label="Profile menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Avatar user={user} /><ChevronDown size={18} /></button>
            <AnimatePresence>
              {menu && (
                <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="card absolute right-0 mt-3 w-64 !bg-bg p-2">
                  <div className="border-b border-line px-3 py-2"><div className="font-extrabold">{user.name}</div><div className="truncate text-sm text-mute">{user.email}</div></div>
                  {items.map(([to, label, Icon]) => <Link key={to} to={to} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-neon/10"><Icon size={18} />{label}</Link>)}
                  <button onClick={logout} className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-red-400 hover:bg-red-500/10"><LogOut size={18} />Logout</button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
        <AnimatePresence>
          {drawer && (
            <motion.nav initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden min-[1400px]:hidden" aria-label="Main">
              <div className="grid gap-1 p-3 sm:grid-cols-3">
                {[...NAV, ['/notifications', 'Notifications', Bell], ...items].map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === '/'} className={navClass}><Icon size={18} />{label}</NavLink>)}
                <button onClick={logout} className="flex items-center gap-2 px-3 py-2 font-bold text-red-400"><LogOut size={18} />Logout</button>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>
      <motion.main key={pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto max-w-[1600px] px-3 py-4 sm:px-5">
        <Outlet />
      </motion.main>
    </>
  );
}

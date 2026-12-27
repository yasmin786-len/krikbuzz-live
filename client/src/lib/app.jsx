import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api } from './api.js';
import { socket } from './socket.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = still checking
  const [config, setConfig] = useState({ googleClientId: '' });
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [bootError, setBootError] = useState('');
  const nextToast = useRef(0);

  const toast = useCallback((text, error = false) => {
    const id = ++nextToast.current;
    setToasts((t) => [...t.slice(-2), { id, text, error }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const refreshUnread = useCallback(() => api('/notifications').then((d) => setUnread(d.summary.unread)).catch(() => {}), []);

  useEffect(() => {
    api('/auth/config').then(setConfig).catch((e) => setBootError(e.message));
    api('/auth/me').then((d) => setUser(d.user)).catch(() => setUser(null));
    const out = () => setUser(null);
    window.addEventListener('kb:logout', out);
    return () => window.removeEventListener('kb:logout', out);
  }, []);

  useEffect(() => {
    if (!user?.id) return undefined;
    socket.connect();
    refreshUnread();
    const off = socket.on((m) => {
      if (m.type === 'notification') {
        setUnread((n) => n + 1);
        toast(`${m.notification.title}: ${m.notification.body}`);
      }
    });
    return () => { off(); socket.close(); };
  }, [user?.id, refreshUnread, toast]);

  useEffect(() => {
    const theme = user?.settings?.theme || 'dark';
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const apply = () => { document.documentElement.dataset.theme = theme === 'system' ? (media.matches ? 'light' : 'dark') : theme; };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [user?.settings?.theme]);

  const logout = async () => { await api('/auth/logout', { method: 'POST' }).catch(() => {}); setUser(null); };

  return (
    <Ctx.Provider value={{ user, setUser, config, unread, setUnread, refreshUnread, toast, logout, bootError }}>
      {children}
      <div className="fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2" role="status" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 60 }}
              className={`card px-4 py-3 font-semibold ${t.error ? '!border-red-500/70' : ''}`}>{t.text}</motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/app.jsx';

// Renders Google's official button; the ID token it returns is verified by our server.
export default function GoogleButton({ onCredential, text = 'continue_with' }) {
  const { config } = useApp();
  const ref = useRef(null);
  const handler = useRef(onCredential);
  handler.current = onCredential;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!config.googleClientId) return;
    const render = () => {
      if (!ref.current) return;
      window.google.accounts.id.initialize({ client_id: config.googleClientId, callback: (r) => handler.current(r.credential) });
      window.google.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', shape: 'pill', text, width: Math.min(400, ref.current.offsetWidth || 320) });
    };
    if (window.google?.accounts) return render();
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = render;
    script.onerror = () => setFailed(true);
    document.head.appendChild(script);
  }, [config.googleClientId, text]);

  if (!config.googleClientId || failed) {
    return (
      <>
        <button type="button" disabled className="btn w-full !bg-white !text-slate-900">Continue with Google</button>
        <p className="mt-1 text-center text-sm text-slate-400">{failed ? 'Google could not be loaded.' : 'Add GOOGLE_CLIENT_ID to the server .env to enable.'}</p>
      </>
    );
  }
  return <div ref={ref} className="flex min-h-11 w-full justify-center" />;
}

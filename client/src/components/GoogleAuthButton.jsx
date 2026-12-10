import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import api from '../api/axios';

const isSafeInternalPath = (raw) => {
  const val = String(raw || '').trim();
  return Boolean(val && val.startsWith('/') && !val.startsWith('//') && !val.includes('://'));
};

export default function GoogleAuthButton({ redirectTo = '/dashboard', onError, disabled = false }) {
  const [configured, setConfigured] = useState(null);
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    let ignore = false;
    api
      .get('/auth/google/status')
      .then(({ data }) => {
        if (!ignore) setConfigured(Boolean(data?.configured));
      })
      .catch(() => {
        if (!ignore) setConfigured(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  const handleClick = () => {
    if (redirecting || disabled) return;
    if (configured === false) {
      onError?.(
        'Google Sign-In is not configured yet on this server. Use email/password or configure GOOGLE_CLIENT_ID in server/.env.'
      );
      return;
    }

    setRedirecting(true);
    const safeRedirect = isSafeInternalPath(redirectTo) ? redirectTo : '/dashboard';
    const baseUrl = String(api.defaults.baseURL || 'http://localhost:5000/api').replace(/\/+$/, '');
    window.location.assign(
      `${baseUrl}/auth/google/start?redirect=${encodeURIComponent(safeRedirect)}`
    );
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={redirecting || disabled}
      className="flex w-full items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {redirecting ? (
        <Loader2 className="h-4 w-4 animate-spin text-slate-600" />
      ) : (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
      )}
      <span>{redirecting ? 'Redirecting to Google...' : 'Continue with Google'}</span>
    </button>
  );
}

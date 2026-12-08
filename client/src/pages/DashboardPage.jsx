import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layers, Loader2, LogOut, Mail, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/authContextValue';

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Layers className="h-5 w-5" />
            </div>
            <span className="text-lg font-semibold tracking-tight text-slate-900">
              Qentra
            </span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {isLoggingOut ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="h-4 w-4" />
            )}
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Welcome, {user?.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Your session is active and verified via HTTP-only authentication cookie.
          </p>

          <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-6 sm:grid-cols-3">
            <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-4">
              <UserIcon className="mt-0.5 h-5 w-5 text-indigo-600" />
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Name
                </dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900">
                  {user?.name}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-4">
              <Mail className="mt-0.5 h-5 w-5 text-indigo-600" />
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Email
                </dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900">
                  {user?.email}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-4">
              <ShieldCheck className="mt-0.5 h-5 w-5 text-indigo-600" />
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Role
                </dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900">
                  {user?.role}
                </dd>
              </div>
            </div>
          </dl>
        </div>
      </main>
    </div>
  );
}

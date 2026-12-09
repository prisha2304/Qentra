import { Link } from 'react-router-dom';
import { Building2, Mail, PlusCircle, ShieldCheck, User as UserIcon } from 'lucide-react';
import AppHeader from '../components/AppHeader';
import { useAuth } from '../context/authContextValue';

export default function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-6xl px-6 py-12">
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

          {user?.role === 'BUSINESS_OWNER' && (
            <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-100 pt-6">
              <Link
                to="/businesses"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Building2 className="h-4 w-4 text-indigo-600" />
                View My Businesses
              </Link>
              <Link
                to="/businesses/new"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <PlusCircle className="h-4 w-4" />
                Register a Business
              </Link>
            </div>
          )}

          {user?.role === 'PLATFORM_ADMIN' && (
            <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-100 pt-6">
              <Link
                to="/admin/businesses"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <ShieldCheck className="h-4 w-4" />
                Review Business Applications
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

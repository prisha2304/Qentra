import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  Clock,
  FlaskConical,
  Landmark,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Scissors,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { useAuth } from '../context/authContextValue';

const BENEFITS = [
  {
    title: 'Multi-Branch Control',
    description:
      'Onboard your organization, configure branches, and organize service offerings from one centralized workspace.',
    Icon: Building2,
  },
  {
    title: 'Predictable Customer Flow',
    description:
      'Eliminate crowded waiting rooms with structured appointment slots and streamlined check-in experiences.',
    Icon: Clock,
  },
  {
    title: 'Role-Based Security',
    description:
      'Strict tenant isolation and role-scoped access for platform admins, business owners, staff, and customers.',
    Icon: ShieldCheck,
  },
];

const VERTICALS = [
  {
    name: 'Clinics',
    description: 'Patient check-in, doctor consultation slots, and calm waiting areas.',
    Icon: Stethoscope,
  },
  {
    name: 'Salons',
    description: 'Stylist scheduling, service duration tracking, and walk-in coordination.',
    Icon: Scissors,
  },
  {
    name: 'Banks',
    description: 'Branch counter routing, advisory appointments, and high-volume service flow.',
    Icon: Landmark,
  },
  {
    name: 'Diagnostic Centres',
    description: 'Lab sample collection, imaging slots, and fast patient turnaround.',
    Icon: FlaskConical,
  },
];

export default function HomePage() {
  const { user, loading, logout } = useAuth();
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
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
              <Layers className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              Qentra
            </span>
          </Link>

          <nav className="flex items-center gap-3">
            {loading ? (
              <div className="h-9 w-36 animate-pulse rounded-lg bg-slate-100" />
            ) : user ? (
              <>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Dashboard
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  {isLoggingOut ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogOut className="h-4 w-4" />
                  )}
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/explore"
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  Explore
                </Link>
                <Link
                  to="/login"
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                <CalendarCheck className="h-3.5 w-3.5" />
                Multi-Tenant Queue &amp; Appointment Platform
              </div>
              <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
                Turn waiting rooms into effortless customer experiences.
              </h1>
              <p className="mt-5 text-lg leading-relaxed text-slate-600">
                Qentra helps service businesses manage appointments, branches, and
                customer queues from one secure, multi-tenant platform built for speed
                and clarity.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                {user ? (
                  <Link
                    to="/dashboard"
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    Open Dashboard
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/register"
                      className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                    >
                      Get Started Free
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      to="/login"
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      Sign In
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-16">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Built for modern service operations
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Everything teams need to onboard branches, standardize services, and keep
              customer flow moving.
            </p>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {BENEFITS.map(({ title, description, Icon }) => (
              <div
                key={title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Designed for high-trust industries
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Tailored workflows for organizations where punctuality and clear
                communication matter most.
              </p>
            </div>

            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {VERTICALS.map(({ name, description, Icon }) => (
                <div
                  key={name}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-indigo-600 shadow-xs">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-slate-900">{name}</h3>
                  <p className="mt-1.5 text-sm text-slate-600">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-slate-500">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-600" />
            <span className="font-semibold text-slate-700">Qentra</span>
            <span>&middot; Multi-tenant Queue &amp; Appointment Management</span>
          </div>
          <div className="flex items-center gap-5">
            {user ? (
              <Link to="/dashboard" className="hover:text-slate-800">
                Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="hover:text-slate-800">
                  Login
                </Link>
                <Link to="/register" className="hover:text-slate-800">
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}

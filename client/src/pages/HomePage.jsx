import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Compass,
  FlaskConical,
  Landmark,
  Layers,
  LayoutDashboard,
  ListOrdered,
  Loader2,
  LogOut,
  MapPin,
  Scissors,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/authContextValue';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Discover Approved Businesses',
    description:
      'Browse clinics, salons, banks, and diagnostic centres with real branch operating hours and transparent service menus.',
    Icon: Compass,
  },
  {
    step: '02',
    title: 'Request a Slot or Join a Queue',
    description:
      'Submit an appointment request for business confirmation or join a live virtual queue with an instant QR digital pass.',
    Icon: ListOrdered,
  },
  {
    step: '03',
    title: 'Track Live & Arrive On Time',
    description:
      'Follow real-time queue position updates, receive in-app notifications, and eliminate crowded waiting rooms.',
    Icon: CheckCircle2,
  },
];

const CUSTOMER_BENEFITS = [
  'Live virtual queue position and estimated wait times',
  'Scannable QR digital queue passes and calendar (.ics) downloads',
  'Transparent appointment request status (Pending, Confirmed, Declined)',
  'Verified ratings, reviews, and favorite businesses',
];

const BUSINESS_BENEFITS = [
  'Multi-branch operating hours, holidays, and daily booking limits',
  'Role-scoped staff permissions, working schedules, and leave tracking',
  'Incoming appointment request approvals with conflict prevention',
  'Live queue desk controls, analytics dashboards, and CSV exports',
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
  const [featured, setFeatured] = useState([]);
  const [loadingFeatured, setLoadingFeatured] = useState(true);

  useEffect(() => {
    let ignore = false;
    api
      .get('/public/businesses?limit=3')
      .then(({ data }) => {
        if (!ignore) setFeatured(data.businesses || []);
      })
      .catch(() => {
        if (!ignore) setFeatured([]);
      })
      .finally(() => {
        if (!ignore) setLoadingFeatured(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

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
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
              <Layers className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              Qentra
            </span>
          </Link>

          <nav aria-label="Primary" className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/explore"
              className="rounded-lg px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
            >
              Explore
            </Link>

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
                  to="/login"
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                >
                  Register
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="border-b border-slate-200 bg-gradient-to-b from-white to-slate-50/70">
          <div className="mx-auto max-w-6xl px-6 py-16 sm:py-22">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                <CalendarCheck className="h-3.5 w-3.5" />
                Multi-Tenant Queue &amp; Appointment Platform
              </div>
              <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
                Smart virtual queues and appointment booking for modern service businesses.
              </h1>
              <p className="mt-5 text-lg leading-relaxed text-slate-600">
                Qentra connects customers with clinics, salons, banks, and diagnostic centres
                through live virtual queues, QR digital passes, and business-confirmed
                appointments.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                {user ? (
                  <>
                    <Link
                      to="/dashboard"
                      className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                    >
                      <LayoutDashboard className="h-4 w-4" />
                      Open Dashboard
                    </Link>
                    {user.role === 'CUSTOMER' && (
                      <>
                        <Link
                          to="/queues"
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          <ListOrdered className="h-4 w-4 text-indigo-600" />
                          Join Queue
                        </Link>
                        <Link
                          to="/appointments/book"
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          <CalendarCheck className="h-4 w-4 text-indigo-600" />
                          Book Appointment
                        </Link>
                      </>
                    )}
                    {(user.role === 'BUSINESS_OWNER' || user.role === 'BUSINESS_STAFF') && (
                      <Link
                        to="/manage/queues"
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        <ListOrdered className="h-4 w-4 text-indigo-600" />
                        Open Queue Console
                      </Link>
                    )}
                    {user.role === 'PLATFORM_ADMIN' && (
                      <Link
                        to="/admin/businesses"
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        <ShieldCheck className="h-4 w-4 text-indigo-600" />
                        Review Applications
                      </Link>
                    )}
                  </>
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
                      to="/queues"
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/40"
                    >
                      <ListOrdered className="h-4 w-4 text-indigo-600" />
                      Join Queue
                    </Link>
                    <Link
                      to="/appointments/book"
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/40"
                    >
                      <CalendarCheck className="h-4 w-4 text-indigo-600" />
                      Book Appointment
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
              How Qentra works
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Three simple steps for customers and teams to coordinate every visit.
            </p>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {HOW_IT_WORKS.map(({ step, title, description, Icon }) => (
              <div
                key={step}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-indigo-200"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-bold tracking-widest text-indigo-500">
                    STEP {step}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-y border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                  Featured Approved Businesses
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  Live organizations currently accepting queue check-ins and appointment requests.
                </p>
              </div>
              <Link
                to="/explore"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-500"
              >
                Browse all businesses
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {loadingFeatured ? (
              <div className="mt-8 grid gap-5 md:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-slate-50"
                  />
                ))}
              </div>
            ) : featured.length === 0 ? (
              <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-sm text-slate-500">
                No approved businesses listed yet.{' '}
                <Link to="/register" className="font-semibold text-indigo-600 hover:underline">
                  Register your organization
                </Link>
                .
              </div>
            ) : (
              <div className="mt-8 grid gap-5 md:grid-cols-3">
                {featured.map((b) => {
                  const bid = b._id || b.id;
                  return (
                    <Link
                      key={bid}
                      to={`/explore/${b.slug || bid}`}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/50 p-6 transition hover:border-indigo-300 hover:bg-white hover:shadow-xs"
                    >
                      <div>
                        <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                          {b.category?.replace('_', ' ')}
                        </span>
                        <h3 className="mt-1 text-lg font-semibold text-slate-900">
                          {b.businessName}
                        </h3>
                        <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                          {b.description}
                        </p>
                      </div>
                      <div className="mt-5 flex items-center justify-between border-t border-slate-200/70 pt-3 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {b.city}, {b.state}
                        </span>
                        <span className="font-semibold text-indigo-600">
                          {b.activeBranchesCount} branches &middot; {b.activeServicesCount} services
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-16">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
              <div className="flex items-center gap-2.5 text-indigo-600">
                <Sparkles className="h-5 w-5" />
                <span className="text-xs font-bold uppercase tracking-wider">For Customers</span>
              </div>
              <h2 className="mt-2 text-xl font-bold text-slate-900">
                Arrive just in time, never wait in the dark
              </h2>
              <ul className="mt-5 space-y-3 text-sm text-slate-600">
                {CUSTOMER_BENEFITS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
              <div className="flex items-center gap-2.5 text-indigo-600">
                <Building2 className="h-5 w-5" />
                <span className="text-xs font-bold uppercase tracking-wider">For Businesses</span>
              </div>
              <h2 className="mt-2 text-xl font-bold text-slate-900">
                Run every branch and desk with full control
              </h2>
              <ul className="mt-5 space-y-3 text-sm text-slate-600">
                {BUSINESS_BENEFITS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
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
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/explore" className="hover:text-slate-800">
              Explore
            </Link>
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

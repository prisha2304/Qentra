import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Building2,
  Calendar,
  Compass,
  FileText,
  Layers,
  ListOrdered,
  Loader2,
  LogOut,
  PlusCircle,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/authContextValue';
import { disconnectSocket } from '../utils/socket';
import NotificationBell from './NotificationBell';

const navLinkClass = ({ isActive }) =>
  `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
    isActive
      ? 'bg-indigo-50 text-indigo-700'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;

export default function AppHeader() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      disconnectSocket();
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div className="flex flex-wrap items-center gap-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Layers className="h-5 w-5" />
            </div>
            <span className="text-lg font-semibold tracking-tight text-slate-900">
              Qentra
            </span>
          </Link>

          <nav className="flex flex-wrap items-center gap-1">
            <NavLink to="/dashboard" className={navLinkClass}>
              Dashboard
            </NavLink>

            {user?.role === 'CUSTOMER' && (
              <>
                <NavLink to="/explore" className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <Compass className="h-4 w-4" />
                    Explore
                  </span>
                </NavLink>
                <NavLink to="/queues" className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <ListOrdered className="h-4 w-4" />
                    Queues
                  </span>
                </NavLink>
                <NavLink to="/appointments/book" className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <PlusCircle className="h-4 w-4" />
                    Book Appointment
                  </span>
                </NavLink>
                <NavLink to="/appointments" end className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-4 w-4" />
                    My Appointments
                  </span>
                </NavLink>
              </>
            )}

            {user?.role === 'BUSINESS_OWNER' && (
              <>
                <NavLink to="/businesses" end className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="h-4 w-4" />
                    Businesses
                  </span>
                </NavLink>
                <NavLink to="/manage/queues" className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <ListOrdered className="h-4 w-4" />
                    Queues
                  </span>
                </NavLink>
                <NavLink to="/manage/appointments" className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-4 w-4" />
                    Appointments
                  </span>
                </NavLink>
                <NavLink to="/audit-logs" className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <FileText className="h-4 w-4" />
                    Audit Logs
                  </span>
                </NavLink>
              </>
            )}

            {user?.role === 'BUSINESS_STAFF' && (
              <>
                <NavLink to="/staff/schedule" className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-4 w-4" />
                    My Schedule
                  </span>
                </NavLink>
                <NavLink to="/manage/queues" className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <ListOrdered className="h-4 w-4" />
                    Queues
                  </span>
                </NavLink>
                <NavLink to="/manage/appointments" className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-4 w-4" />
                    Appointments
                  </span>
                </NavLink>
                <NavLink to="/audit-logs" className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <FileText className="h-4 w-4" />
                    Audit Logs
                  </span>
                </NavLink>
              </>
            )}

            {user?.role === 'PLATFORM_ADMIN' && (
              <>
                <NavLink to="/admin/businesses" className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4" />
                    Business Approvals
                  </span>
                </NavLink>
                <NavLink to="/audit-logs" className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <FileText className="h-4 w-4" />
                    Audit Logs
                  </span>
                </NavLink>
              </>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <NavLink to="/profile" className={navLinkClass}>
            <span className="inline-flex items-center gap-1.5">
              <UserIcon className="h-4 w-4" />
              Profile
            </span>
          </NavLink>
          <NotificationBell />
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
      </div>
    </header>
  );
}

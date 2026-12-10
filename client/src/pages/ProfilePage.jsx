import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Heart,
  Loader2,
  Save,
  User as UserIcon,
} from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';
import { useAuth } from '../context/authContextValue';

export default function ProfilePage() {
  const { user, fetchCurrentUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [prefs, setPrefs] = useState(
    user?.notificationPreferences || {
      queueUpdates: true,
      appointmentUpdates: true,
      staffInvitations: true,
    }
  );
  const [favorites, setFavorites] = useState([]);
  const [loadingFavs, setLoadingFavs] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [saveErr, setSaveErr] = useState('');

  useEffect(() => {
    let ignore = false;
    api
      .get('/auth/favorites', { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) setFavorites(data.favorites || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!ignore) setLoadingFavs(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveMsg('');
    setSaveErr('');
    setIsSaving(true);
    try {
      await api.patch(
        '/auth/profile',
        { name: name.trim(), phone: phone.trim(), notificationPreferences: prefs },
        { withCredentials: true }
      );
      await fetchCurrentUser();
      setSaveMsg('Profile and notification preferences saved.');
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Failed to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUnfavorite = async (bizId) => {
    try {
      await api.post(`/auth/favorites/${bizId}`, {}, { withCredentials: true });
      setFavorites((prev) => prev.filter((b) => (b._id || b.id) !== bizId));
      await fetchCurrentUser();
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-4xl px-6 py-10">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <UserIcon className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Account Profile</h1>
            <p className="text-sm text-slate-600">
              Manage your contact details, notification preferences, and favorite businesses.
            </p>
          </div>
        </div>

        <div className="space-y-8">
          <form
            onSubmit={handleSave}
            className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
          >
            {saveMsg && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{saveMsg}</span>
              </div>
            )}

            {saveErr && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{saveErr}</span>
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">Full name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 555 010 0000"
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Bell className="h-4 w-4 text-indigo-600" />
                Notification Preferences
              </h2>
              <div className="mt-3 space-y-2.5 text-sm text-slate-700">
                <label className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={prefs.queueUpdates}
                    onChange={(e) =>
                      setPrefs((p) => ({ ...p, queueUpdates: e.target.checked }))
                    }
                  />
                  Queue ticket &amp; position updates
                </label>
                <label className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={prefs.appointmentUpdates}
                    onChange={(e) =>
                      setPrefs((p) => ({ ...p, appointmentUpdates: e.target.checked }))
                    }
                  />
                  Appointment confirmations &amp; status updates
                </label>
                <label className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={prefs.staffInvitations}
                    onChange={(e) =>
                      setPrefs((p) => ({ ...p, staffInvitations: e.target.checked }))
                    }
                  />
                  Staff invitations
                </label>
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Profile
              </button>
            </div>
          </form>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Heart className="h-4 w-4 text-rose-500" />
              Favorite Businesses
            </h2>

            {loadingFavs ? (
              <p className="mt-4 text-xs text-slate-500">Loading favorites...</p>
            ) : favorites.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No favorite businesses yet.{' '}
                <Link to="/explore" className="font-semibold text-indigo-600 hover:underline">
                  Explore businesses
                </Link>
              </p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {favorites.map((biz) => {
                  const id = biz._id || biz.id;
                  return (
                    <div
                      key={id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 p-4"
                    >
                      <div>
                        <Link
                          to={`/explore/${biz.slug || id}`}
                          className="text-sm font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {biz.businessName}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {biz.city}, {biz.country}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUnfavorite(id)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Remove
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

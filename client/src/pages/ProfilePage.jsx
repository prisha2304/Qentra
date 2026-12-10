import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  Camera,
  CheckCircle2,
  Crosshair,
  Heart,
  Loader2,
  MapPin,
  Phone,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../context/authContextValue';

const API_ORIGIN = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(
  /\/api\/?$/,
  ''
);

const resolveAvatarSrc = (url) => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  return `${API_ORIGIN}${url}`;
};

export default function ProfilePage() {
  const { user, fetchCurrentUser } = useAuth();
  const fileInputRef = useRef(null);

  const [name, setName] = useState(user?.name || '');
  const [prefs, setPrefs] = useState(
    user?.notificationPreferences || {
      queueUpdates: true,
      appointmentUpdates: true,
      staffInvitations: true,
    }
  );

  // Phone verification state
  const [phoneInput, setPhoneInput] = useState(user?.phone || '');
  const [otpCode, setOtpCode] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [phoneBusy, setPhoneBusy] = useState(false);

  // Address state
  const [address, setAddress] = useState({
    line1: user?.address?.line1 || '',
    apartment: user?.address?.apartment || '',
    city: user?.address?.city || '',
    state: user?.address?.state || '',
    postalCode: user?.address?.postalCode || '',
    country: user?.address?.country || '',
    latitude: user?.address?.latitude ?? '',
    longitude: user?.address?.longitude ?? '',
  });
  const [geoQuery, setGeoQuery] = useState('');
  const [geoSuggestions, setGeoSuggestions] = useState([]);
  const [locationConfig, setLocationConfig] = useState(null);
  const [addressBusy, setAddressBusy] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);

  // Avatar & favorites state
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [confirmRemoveAvatar, setConfirmRemoveAvatar] = useState(false);
  const [confirmRemoveAddress, setConfirmRemoveAddress] = useState(false);
  const [favorites, setFavorites] = useState([]);
  const [loadingFavs, setLoadingFavs] = useState(true);

  const [isSaving, setIsSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [saveErr, setSaveErr] = useState('');

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setTimeout(() => setOtpCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [otpCooldown]);

  useEffect(() => {
    let ignore = false;
    Promise.all([
      api.get('/auth/favorites', { withCredentials: true }),
      api.get('/auth/location/config', { withCredentials: true }),
    ])
      .then(([favRes, locRes]) => {
        if (!ignore) {
          setFavorites(favRes.data.favorites || []);
          setLocationConfig(locRes.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!ignore) setLoadingFavs(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaveMsg('');
    setSaveErr('');
    setIsSaving(true);
    try {
      await api.patch(
        '/auth/profile',
        { name: name.trim(), notificationPreferences: prefs },
        { withCredentials: true }
      );
      await fetchCurrentUser();
      setSaveMsg('Account details and notification preferences saved.');
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Failed to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAvatarSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaveMsg('');
    setSaveErr('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setSaveErr('Please upload a PNG, JPEG, or WEBP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setSaveErr('Profile photo must be 2 MB or smaller.');
      return;
    }
    setAvatarBusy(true);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      await api.post('/auth/profile/avatar', { dataUrl }, { withCredentials: true });
      await fetchCurrentUser();
      setSaveMsg('Profile photo updated.');
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Failed to upload profile photo.');
    } finally {
      setAvatarBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteAvatar = async () => {
    setSaveMsg('');
    setSaveErr('');
    setAvatarBusy(true);
    try {
      await api.delete('/auth/profile/avatar', { withCredentials: true });
      await fetchCurrentUser();
      setSaveMsg('Profile photo removed.');
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Failed to remove profile photo.');
    } finally {
      setAvatarBusy(false);
      setConfirmRemoveAvatar(false);
    }
  };

  const handleRequestOtp = async () => {
    setSaveMsg('');
    setSaveErr('');
    setPhoneBusy(true);
    try {
      const { data } = await api.post(
        '/auth/phone/request-otp',
        { phone: phoneInput.trim() },
        { withCredentials: true }
      );
      setOtpRequested(true);
      setOtpCooldown(data.cooldownSeconds || 60);
      await fetchCurrentUser();
      setSaveMsg(data.message);
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Failed to request verification code.');
    } finally {
      setPhoneBusy(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setSaveMsg('');
    setSaveErr('');
    setPhoneBusy(true);
    try {
      const { data } = await api.post(
        '/auth/phone/verify-otp',
        { phone: phoneInput.trim(), otp: otpCode.trim() },
        { withCredentials: true }
      );
      setOtpRequested(false);
      setOtpCode('');
      await fetchCurrentUser();
      setSaveMsg(data.message);
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Verification failed.');
    } finally {
      setPhoneBusy(false);
    }
  };

  const handleGeocodeSearch = async () => {
    if (geoQuery.trim().length < 3) return;
    setGeoBusy(true);
    setSaveErr('');
    try {
      const { data } = await api.get(
        `/auth/location/geocode?query=${encodeURIComponent(geoQuery.trim())}`,
        { withCredentials: true }
      );
      setGeoSuggestions(data.suggestions || []);
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Address lookup failed.');
    } finally {
      setGeoBusy(false);
    }
  };

  const handleUseBrowserLocation = () => {
    if (!navigator.geolocation) {
      setSaveErr('Browser geolocation is not supported in this browser.');
      return;
    }
    setSaveErr('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setAddress((prev) => ({
          ...prev,
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        }));
        setSaveMsg('Current coordinates populated. Save your address to apply.');
      },
      () => {
        setSaveErr('Location permission was denied or unavailable.');
      }
    );
  };

  const handleSaveAddress = async (e) => {
    e.preventDefault();
    setSaveMsg('');
    setSaveErr('');
    setAddressBusy(true);
    try {
      await api.patch(
        '/auth/profile/address',
        {
          ...address,
          latitude: address.latitude === '' ? null : Number(address.latitude),
          longitude: address.longitude === '' ? null : Number(address.longitude),
        },
        { withCredentials: true }
      );
      await fetchCurrentUser();
      setSaveMsg('Saved address updated.');
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Failed to save address.');
    } finally {
      setAddressBusy(false);
    }
  };

  const handleDeleteAddress = async () => {
    setSaveMsg('');
    setSaveErr('');
    setAddressBusy(true);
    try {
      await api.delete('/auth/profile/address', { withCredentials: true });
      setAddress({
        line1: '',
        apartment: '',
        city: '',
        state: '',
        postalCode: '',
        country: '',
        latitude: '',
        longitude: '',
      });
      await fetchCurrentUser();
      setSaveMsg('Saved address removed.');
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Failed to delete address.');
    } finally {
      setAddressBusy(false);
      setConfirmRemoveAddress(false);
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

  const avatarSrc = resolveAvatarSrc(user?.avatarUrl);
  const initials = (user?.name || 'Q')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <UserIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Account Centre</h1>
              <p className="text-sm text-slate-600">
                Manage your identity, verified phone, saved location, and preferences.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            {user?.role}
          </span>
        </div>

        {saveMsg && (
          <div className="mb-6 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{saveMsg}</span>
          </div>
        )}

        {saveErr && (
          <div className="mb-6 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{saveErr}</span>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left Column: Avatar & Account Security */}
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-col items-center text-center">
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={`${user?.name || 'User'} avatar`}
                    className="h-24 w-24 rounded-full border border-slate-200 object-cover"
                  />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center rounded-full bg-indigo-100 text-2xl font-bold text-indigo-700">
                    {initials}
                  </div>
                )}

                <h2 className="mt-4 text-lg font-semibold text-slate-900">{user?.name}</h2>
                <p className="text-xs text-slate-500">{user?.email}</p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarSelected}
                  className="hidden"
                />

                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    disabled={avatarBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {avatarBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" />
                    )}
                    {avatarSrc ? 'Replace Photo' : 'Upload Photo'}
                  </button>
                  {avatarSrc && (
                    <button
                      type="button"
                      disabled={avatarBusy}
                      onClick={() => setConfirmRemoveAvatar(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  PNG, JPEG, or WEBP up to 2 MB.
                </p>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-indigo-600" />
                Account Security
              </h2>
              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Account Status</dt>
                  <dd className="font-semibold text-emerald-700">
                    {user?.isActive ? 'Active' : 'Inactive'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Phone Status</dt>
                  <dd
                    className={`font-semibold ${
                      user?.phoneVerified ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {user?.phoneVerified ? 'Verified' : 'Unverified'}
                  </dd>
                </div>
                {user?.createdAt && (
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Member Since</dt>
                    <dd className="text-slate-700">
                      {new Date(user.createdAt).toLocaleDateString()}
                    </dd>
                  </div>
                )}
              </dl>
            </section>
          </div>

          {/* Right Column: Personal Info, Phone OTP, Address, Preferences, Favorites */}
          <div className="space-y-6 lg:col-span-2">
            {/* Personal Info & Notification Preferences */}
            <form
              onSubmit={handleSaveProfile}
              className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <h2 className="text-base font-semibold text-slate-900">
                Personal Information &amp; Notifications
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Email Address</label>
                  <input
                    type="email"
                    disabled
                    value={user?.email || ''}
                    className="mt-1 block w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <Bell className="h-3.5 w-3.5 text-indigo-600" />
                  Notification Preferences
                </h3>
                <div className="space-y-2 text-sm">
                  <label className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={Boolean(prefs.queueUpdates)}
                      onChange={(e) =>
                        setPrefs((p) => ({ ...p, queueUpdates: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    <span>Queue updates &amp; called alerts</span>
                  </label>
                  <label className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={Boolean(prefs.appointmentUpdates)}
                      onChange={(e) =>
                        setPrefs((p) => ({ ...p, appointmentUpdates: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    <span>Appointment confirmations &amp; reminders</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save Details
                </button>
              </div>
            </form>

            {/* Verified Phone Number & OTP */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <Phone className="h-4 w-4 text-indigo-600" />
                  Phone Verification
                </h2>
                {user?.phoneVerified ? (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    Verified
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                    Not Verified
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Use international E.164 format (e.g., +14155550199). Changing a verified number
                invalidates previous verification.
              </p>
              {locationConfig?.sms && !locationConfig.sms.configured && (
                <p className="mt-1 text-[11px] text-slate-400">
                  SMS mode: {locationConfig.sms.mode}
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="+14155550199"
                  aria-label="Phone number in E.164 format"
                  className="min-w-52 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  disabled={phoneBusy || otpCooldown > 0 || !phoneInput.trim()}
                  onClick={handleRequestOtp}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {otpCooldown > 0
                    ? `Resend in ${otpCooldown}s`
                    : otpRequested
                      ? 'Resend OTP'
                      : 'Send OTP'}
                </button>
              </div>

              {otpRequested && (
                <form onSubmit={handleVerifyOtp} className="mt-3 flex flex-wrap gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Enter 6-digit OTP"
                    aria-label="6-digit OTP code"
                    className="w-44 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={phoneBusy || otpCode.trim().length !== 6}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    Verify OTP
                  </button>
                </form>
              )}
            </section>

            {/* Saved Location & Address */}
            <form
              onSubmit={handleSaveAddress}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                    <MapPin className="h-4 w-4 text-indigo-600" />
                    Saved Home / Location Address
                  </h2>
                  <p className="text-xs text-slate-500">
                    Optional. Used only to compute your personal travel estimates to branches.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleUseBrowserLocation}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Crosshair className="h-3.5 w-3.5 text-indigo-600" />
                  Use Current Location
                </button>
              </div>

              {locationConfig?.geocodingEnabled ? (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={geoQuery}
                      onChange={(e) => setGeoQuery(e.target.value)}
                      placeholder="Search address..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={geoBusy}
                      onClick={handleGeocodeSearch}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Search className="h-3.5 w-3.5" />
                      Lookup
                    </button>
                  </div>
                  {geoSuggestions.length > 0 && (
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                      {geoSuggestions.map((s, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setAddress((prev) => ({
                              ...prev,
                              line1: s.line1,
                              city: s.city,
                              state: s.state,
                              postalCode: s.postalCode,
                              country: s.country,
                              latitude: s.latitude ?? '',
                              longitude: s.longitude ?? '',
                            }));
                            setGeoSuggestions([]);
                          }}
                          className="block w-full px-3 py-2 text-left hover:bg-indigo-50"
                        >
                          {s.formattedAddress}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                  Address autocomplete and map picker are unavailable until Google Maps credentials
                  are configured. Manual address entry and browser geolocation remain available.
                </p>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">Address Line</label>
                  <input
                    type="text"
                    required
                    value={address.line1}
                    onChange={(e) => setAddress((a) => ({ ...a, line1: e.target.value }))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Apartment / Unit <span className="text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={address.apartment}
                    onChange={(e) => setAddress((a) => ({ ...a, apartment: e.target.value }))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">City</label>
                  <input
                    type="text"
                    required
                    value={address.city}
                    onChange={(e) => setAddress((a) => ({ ...a, city: e.target.value }))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">State / Region</label>
                  <input
                    type="text"
                    value={address.state}
                    onChange={(e) => setAddress((a) => ({ ...a, state: e.target.value }))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Postal Code</label>
                  <input
                    type="text"
                    value={address.postalCode}
                    onChange={(e) => setAddress((a) => ({ ...a, postalCode: e.target.value }))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Country</label>
                  <input
                    type="text"
                    required
                    value={address.country}
                    onChange={(e) => setAddress((a) => ({ ...a, country: e.target.value }))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Latitude</label>
                    <input
                      type="number"
                      step="any"
                      value={address.latitude}
                      onChange={(e) => setAddress((a) => ({ ...a, latitude: e.target.value }))}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Longitude</label>
                    <input
                      type="number"
                      step="any"
                      value={address.longitude}
                      onChange={(e) => setAddress((a) => ({ ...a, longitude: e.target.value }))}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                {user?.address?.line1 ? (
                  <button
                    type="button"
                    disabled={addressBusy}
                    onClick={() => setConfirmRemoveAddress(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Address
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={addressBusy}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {addressBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save Address
                </button>
              </div>
            </form>

            {/* Favorite Businesses */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900">
                <Heart className="h-4 w-4 text-rose-500" />
                Favorite Businesses
              </h2>

              {loadingFavs ? (
                <p className="text-xs text-slate-500">Loading favorites...</p>
              ) : favorites.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No favorite businesses saved yet.{' '}
                  <Link to="/explore" className="font-semibold text-indigo-600 hover:underline">
                    Explore businesses
                  </Link>
                </p>
              ) : (
                <div className="space-y-3">
                  {favorites.map((b) => {
                    const bid = b._id || b.id;
                    return (
                      <div
                        key={bid}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                      >
                        <div>
                          <Link
                            to={`/explore/${b.slug || bid}`}
                            className="font-semibold text-slate-900 hover:text-indigo-600"
                          >
                            {b.businessName}
                          </Link>
                          <p className="text-slate-500">
                            {b.category} &middot; {b.city}, {b.state}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleUnfavorite(bid)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-600 hover:bg-slate-100"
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
        </div>
      </main>

      <ConfirmDialog
        open={confirmRemoveAvatar}
        title="Remove Profile Photo"
        message="Are you sure you want to remove your profile photo?"
        confirmLabel="Remove Photo"
        busy={avatarBusy}
        onConfirm={handleDeleteAvatar}
        onCancel={() => setConfirmRemoveAvatar(false)}
      />

      <ConfirmDialog
        open={confirmRemoveAddress}
        title="Delete Saved Address"
        message="Are you sure you want to delete your saved home/location address?"
        confirmLabel="Delete Address"
        busy={addressBusy}
        onConfirm={handleDeleteAddress}
        onCancel={() => setConfirmRemoveAddress(false)}
      />
    </div>
  );
}

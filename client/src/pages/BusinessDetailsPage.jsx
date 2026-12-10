import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Briefcase, CheckCircle2, Clock, GitBranch, Loader2, Save, Users, XCircle } from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';
import ApprovalStatusBadge from '../components/ApprovalStatusBadge';

const CATEGORIES = [
  { value: 'CLINIC', label: 'Clinic' },
  { value: 'SALON', label: 'Salon' },
  { value: 'BANK', label: 'Bank' },
  { value: 'DIAGNOSTIC_CENTRE', label: 'Diagnostic Centre' },
  { value: 'OTHER', label: 'Other' },
];

export default function BusinessDetailsPage() {
  const { businessId } = useParams();
  const location = useLocation();
  const [business, setBusiness] = useState(null);
  const [formData, setFormData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(
    location.state?.created ? 'Business submitted and is pending platform approval.' : ''
  );
  const [saveError, setSaveError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let ignore = false;

    api
      .get(`/businesses/${businessId}`, { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) {
          const b = data.business;
          setBusiness(b);
          setFormData({
            businessName: b.businessName || '',
            category: b.category || 'CLINIC',
            description: b.description || '',
            email: b.email || '',
            phone: b.phone || '',
            website: b.website || '',
            address: b.address || '',
            city: b.city || '',
            state: b.state || '',
            country: b.country || '',
            postalCode: b.postalCode || '',
          });
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.response?.data?.message || 'Unable to load business details.');
        }
      })
      .finally(() => {
        if (!ignore) {
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [businessId]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (saveSuccess) setSaveSuccess('');
    if (saveError) setSaveError('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveError('');
    setSaveSuccess('');
    setIsSaving(true);

    try {
      const { data } = await api.patch(`/businesses/${businessId}`, formData, {
        withCredentials: true,
      });
      setBusiness(data.business);
      setSaveSuccess('Business profile updated.');
    } catch (err) {
      setSaveError(err.response?.data?.message || 'Failed to update business profile.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-4xl px-6 py-10">
        <Link
          to="/businesses"
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Businesses
        </Link>

        {loading && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading business details...
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!loading && !error && business && formData && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">
                    {business.businessName}
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Slug: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{business.slug}</code>
                  </p>
                </div>
                <ApprovalStatusBadge status={business.approvalStatus} />
              </div>

              {business.approvalStatus === 'PENDING' && (
                <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Your business application is currently under review by a platform administrator.
                  </span>
                </div>
              )}

              {business.approvalStatus === 'APPROVED' && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>Your business is approved and active on Qentra.</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      to={`/businesses/${business.id}/branches`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
                    >
                      <GitBranch className="h-3.5 w-3.5 text-indigo-600" />
                      Branches
                    </Link>
                    <Link
                      to={`/businesses/${business.id}/services`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
                    >
                      <Briefcase className="h-3.5 w-3.5 text-indigo-600" />
                      Services
                    </Link>
                    <Link
                      to={`/businesses/${business.id}/staff`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
                    >
                      <Users className="h-3.5 w-3.5 text-indigo-600" />
                      Staff
                    </Link>
                    <Link
                      to={`/businesses/${business.id}/settings`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
                    >
                      Settings
                    </Link>
                    <Link
                      to={`/businesses/${business.id}/analytics`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
                    >
                      Analytics
                    </Link>
                    <Link
                      to={`/businesses/${business.id}/reviews`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
                    >
                      Reviews
                    </Link>
                  </div>
                </div>
              )}

              {business.approvalStatus === 'REJECTED' && (
                <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">Application rejected</p>
                    <p className="mt-0.5">
                      Reason: {business.rejectionReason || 'No reason provided.'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
              <h2 className="text-lg font-semibold text-slate-900">
                Business Profile
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Update your business contact and location details.
              </p>

              {saveSuccess && (
                <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{saveSuccess}</span>
                </div>
              )}

              {saveError && (
                <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{saveError}</span>
                </div>
              )}

              <form onSubmit={handleSave} className="mt-6 space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="edit-businessName" className="block text-sm font-medium text-slate-700">
                      Business name
                    </label>
                    <input
                      id="edit-businessName"
                      name="businessName"
                      type="text"
                      required
                      value={formData.businessName}
                      onChange={handleChange}
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                    />
                  </div>

                  <div>
                    <label htmlFor="edit-category" className="block text-sm font-medium text-slate-700">
                      Category
                    </label>
                    <select
                      id="edit-category"
                      name="category"
                      value={formData.category}
                      onChange={handleChange}
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat.value} value={cat.value}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="edit-description" className="block text-sm font-medium text-slate-700">
                    Description
                  </label>
                  <textarea
                    id="edit-description"
                    name="description"
                    rows={3}
                    required
                    value={formData.description}
                    onChange={handleChange}
                    className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                  />
                </div>

                <div className="grid gap-5 sm:grid-cols-3">
                  <div>
                    <label htmlFor="edit-email" className="block text-sm font-medium text-slate-700">
                      Email
                    </label>
                    <input
                      id="edit-email"
                      name="email"
                      type="email"
                      required
                      value={formData.email}
                      onChange={handleChange}
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-phone" className="block text-sm font-medium text-slate-700">
                      Phone
                    </label>
                    <input
                      id="edit-phone"
                      name="phone"
                      type="text"
                      required
                      value={formData.phone}
                      onChange={handleChange}
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-website" className="block text-sm font-medium text-slate-700">
                      Website
                    </label>
                    <input
                      id="edit-website"
                      name="website"
                      type="url"
                      value={formData.website}
                      onChange={handleChange}
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="edit-address" className="block text-sm font-medium text-slate-700">
                    Address
                  </label>
                  <input
                    id="edit-address"
                    name="address"
                    type="text"
                    required
                    value={formData.address}
                    onChange={handleChange}
                    className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                  />
                </div>

                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {['city', 'state', 'country', 'postalCode'].map((field) => (
                    <div key={field}>
                      <label htmlFor={`edit-${field}`} className="block text-sm font-medium capitalize text-slate-700">
                        {field === 'postalCode' ? 'Postal code' : field}
                      </label>
                      <input
                        id={`edit-${field}`}
                        name={field}
                        type="text"
                        required
                        value={formData[field]}
                        onChange={handleChange}
                        className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex justify-end border-t border-slate-100 pt-5">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {isSaving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    {isSaving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

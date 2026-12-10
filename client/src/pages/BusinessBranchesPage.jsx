import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  GitBranch,
  Loader2,
  MapPin,
  Phone,
  PlusCircle,
  Power,
} from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';
import ApprovalStatusBadge from '../components/ApprovalStatusBadge';

const INITIAL_FORM = {
  branchName: '',
  address: '',
  city: '',
  state: '',
  country: '',
  contactNumber: '',
  latitude: '',
  longitude: '',
};

const REQUIRED_FIELDS = [
  'branchName',
  'address',
  'city',
  'state',
  'country',
  'contactNumber',
];

export default function BusinessBranchesPage() {
  const { businessId } = useParams();
  const [business, setBusiness] = useState(null);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const loadData = useCallback(async () => {
    const [bizRes, branchRes] = await Promise.all([
      api.get(`/businesses/${businessId}`, { withCredentials: true }),
      api.get(`/businesses/${businessId}/branches`, { withCredentials: true }),
    ]);
    return {
      business: bizRes.data.business,
      branches: branchRes.data.branches || [],
    };
  }, [businessId]);

  useEffect(() => {
    let ignore = false;

    loadData()
      .then((data) => {
        if (!ignore) {
          setBusiness(data.business);
          setBranches(data.branches);
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.response?.data?.message || 'Failed to load branches.');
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
  }, [loadData]);

  const isApproved = business?.approvalStatus === 'APPROVED';

  const openCreateForm = () => {
    setEditingId(null);
    setFormData(INITIAL_FORM);
    setFieldErrors({});
    setFormError('');
    setFormSuccess('');
    setShowForm(true);
  };

  const openEditForm = (branch) => {
    setEditingId(branch.id);
    setFormData({
      branchName: branch.branchName || '',
      address: branch.address || '',
      city: branch.city || '',
      state: branch.state || '',
      country: branch.country || '',
      contactNumber: branch.contactNumber || '',
      latitude: branch.location?.latitude ?? '',
      longitude: branch.location?.longitude ?? '',
    });
    setFieldErrors({});
    setFormError('');
    setFormSuccess('');
    setShowForm(true);
  };

  const validate = () => {
    const errors = {};
    for (const field of REQUIRED_FIELDS) {
      if (!formData[field]?.trim()) {
        errors[field] = 'This field is required';
      }
    }
    if (formData.branchName.trim() && formData.branchName.trim().length < 2) {
      errors.branchName = 'Branch name must be at least 2 characters';
    }
    if (formData.contactNumber.trim() && formData.contactNumber.trim().length < 7) {
      errors.contactNumber = 'Contact number must be at least 7 characters';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (formError) setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');
    if (!validate()) return;

    setIsSaving(true);
    const payload = {
      ...formData,
      location: {
        latitude: formData.latitude === '' ? null : Number(formData.latitude),
        longitude: formData.longitude === '' ? null : Number(formData.longitude),
      },
    };
    try {
      if (editingId) {
        await api.patch(`/businesses/${businessId}/branches/${editingId}`, payload, {
          withCredentials: true,
        });
        setFormSuccess('Branch updated.');
      } else {
        await api.post(`/businesses/${businessId}/branches`, payload, {
          withCredentials: true,
        });
        setFormSuccess('Branch created.');
      }

      const refreshed = await loadData();
      setBranches(refreshed.branches);
      setShowForm(false);
      setEditingId(null);
      setFormData(INITIAL_FORM);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save branch.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (branch) => {
    setFormError('');
    setFormSuccess('');
    setBusyId(branch.id);
    try {
      if (branch.isActive) {
        await api.patch(
          `/businesses/${businessId}/branches/${branch.id}/deactivate`,
          {},
          { withCredentials: true }
        );
        setFormSuccess(`Deactivated "${branch.branchName}".`);
      } else {
        await api.patch(
          `/businesses/${businessId}/branches/${branch.id}`,
          { isActive: true },
          { withCredentials: true }
        );
        setFormSuccess(`Reactivated "${branch.branchName}".`);
      }
      const refreshed = await loadData();
      setBranches(refreshed.branches);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to update branch status.');
    } finally {
      setBusyId(null);
    }
  };

  const inputClass = (field) =>
    `mt-1.5 block w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
      fieldErrors[field]
        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
        : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-200'
    }`;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <Link
            to={`/businesses/${businessId}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Business Details
          </Link>

          <Link
            to={`/businesses/${businessId}/services`}
            className="text-sm font-semibold text-indigo-600 hover:text-indigo-500"
          >
            Manage Services &rarr;
          </Link>
        </div>

        {loading && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading branches...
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

        {!loading && !error && business && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="text-2xl font-bold text-slate-900">
                    {business.businessName} &middot; Branches
                  </h1>
                  <ApprovalStatusBadge status={business.approvalStatus} />
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Manage physical locations and contact numbers for your business.
                </p>
              </div>

              {isApproved && (
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                >
                  <PlusCircle className="h-4 w-4" />
                  Add Branch
                </button>
              )}
            </div>

            {!isApproved && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Only approved businesses can create or edit branches. Current status:{' '}
                  <strong>{business.approvalStatus}</strong>.
                </span>
              </div>
            )}

            {formSuccess && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{formSuccess}</span>
              </div>
            )}

            {formError && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {showForm && isApproved && (
              <form
                onSubmit={handleSubmit}
                noValidate
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <h2 className="text-lg font-semibold text-slate-900">
                  {editingId ? 'Edit Branch' : 'Create Branch'}
                </h2>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="branchName" className="block text-sm font-medium text-slate-700">
                      Branch name
                    </label>
                    <input
                      id="branchName"
                      name="branchName"
                      type="text"
                      value={formData.branchName}
                      onChange={handleChange}
                      placeholder="Downtown Branch"
                      className={inputClass('branchName')}
                    />
                    {fieldErrors.branchName && (
                      <p className="mt-1 text-xs text-rose-600">{fieldErrors.branchName}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="contactNumber" className="block text-sm font-medium text-slate-700">
                      Contact number
                    </label>
                    <input
                      id="contactNumber"
                      name="contactNumber"
                      type="text"
                      value={formData.contactNumber}
                      onChange={handleChange}
                      placeholder="+1 555 010 3000"
                      className={inputClass('contactNumber')}
                    />
                    {fieldErrors.contactNumber && (
                      <p className="mt-1 text-xs text-rose-600">{fieldErrors.contactNumber}</p>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="latitude" className="block text-sm font-medium text-slate-700">
                      Latitude <span className="text-slate-400">(optional)</span>
                    </label>
                    <input
                      id="latitude"
                      name="latitude"
                      type="number"
                      step="any"
                      value={formData.latitude}
                      onChange={handleChange}
                      placeholder="40.7549"
                      className={inputClass('latitude')}
                    />
                  </div>
                  <div>
                    <label htmlFor="longitude" className="block text-sm font-medium text-slate-700">
                      Longitude <span className="text-slate-400">(optional)</span>
                    </label>
                    <input
                      id="longitude"
                      name="longitude"
                      type="number"
                      step="any"
                      value={formData.longitude}
                      onChange={handleChange}
                      placeholder="-73.9840"
                      className={inputClass('longitude')}
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <label htmlFor="branch-address" className="block text-sm font-medium text-slate-700">
                    Street address
                  </label>
                  <input
                    id="branch-address"
                    name="address"
                    type="text"
                    value={formData.address}
                    onChange={handleChange}
                    className={inputClass('address')}
                  />
                  {fieldErrors.address && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.address}</p>
                  )}
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  {['city', 'state', 'country'].map((field) => (
                    <div key={field}>
                      <label
                        htmlFor={`branch-${field}`}
                        className="block text-sm font-medium capitalize text-slate-700"
                      >
                        {field}
                      </label>
                      <input
                        id={`branch-${field}`}
                        name={field}
                        type="text"
                        value={formData[field]}
                        onChange={handleChange}
                        className={inputClass(field)}
                      />
                      {fieldErrors[field] && (
                        <p className="mt-1 text-xs text-rose-600">{fieldErrors[field]}</p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setEditingId(null);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {editingId ? 'Save Branch' : 'Create Branch'}
                  </button>
                </div>
              </form>
            )}

            {branches.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                  <GitBranch className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900">
                  No branches created yet
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Add your first branch location once your business is approved.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {branches.map((branch) => (
                  <div
                    key={branch.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-lg font-semibold text-slate-900">
                          {branch.branchName}
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            branch.isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {branch.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>

                      <p className="mt-3 flex items-start gap-2 text-sm text-slate-600">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        <span>
                          {branch.address}, {branch.city}, {branch.state}, {branch.country}
                        </span>
                      </p>

                      <p className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                        <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                        <span>{branch.contactNumber}</span>
                      </p>
                    </div>

                    {isApproved && (
                      <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">
                        <button
                          type="button"
                          onClick={() => openEditForm(branch)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <Link
                          to={`/businesses/${businessId}/branches/${branch.id}/settings`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Schedule
                        </Link>
                        <button
                          type="button"
                          disabled={busyId === branch.id}
                          onClick={() => handleToggleActive(branch)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <Power className="h-3.5 w-3.5" />
                          {branch.isActive ? 'Deactivate' : 'Reactivate'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

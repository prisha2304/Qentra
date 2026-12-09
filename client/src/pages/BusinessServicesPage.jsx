import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Clock,
  DollarSign,
  Edit3,
  Loader2,
  PlusCircle,
  Power,
} from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';
import ApprovalStatusBadge from '../components/ApprovalStatusBadge';

const INITIAL_FORM = {
  serviceName: '',
  description: '',
  durationMinutes: '30',
  price: '0',
  branch: '',
};

export default function BusinessServicesPage() {
  const { businessId } = useParams();
  const [business, setBusiness] = useState(null);
  const [branches, setBranches] = useState([]);
  const [services, setServices] = useState([]);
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
    const [bizRes, branchRes, serviceRes] = await Promise.all([
      api.get(`/businesses/${businessId}`, { withCredentials: true }),
      api.get(`/businesses/${businessId}/branches`, { withCredentials: true }),
      api.get(`/businesses/${businessId}/services`, { withCredentials: true }),
    ]);

    return {
      business: bizRes.data.business,
      branches: branchRes.data.branches || [],
      services: serviceRes.data.services || [],
    };
  }, [businessId]);

  useEffect(() => {
    let ignore = false;

    loadData()
      .then((data) => {
        if (!ignore) {
          setBusiness(data.business);
          setBranches(data.branches);
          setServices(data.services);
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.response?.data?.message || 'Failed to load services.');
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

  const openEditForm = (service) => {
    setEditingId(service.id);
    setFormData({
      serviceName: service.serviceName || '',
      description: service.description || '',
      durationMinutes: String(service.durationMinutes ?? 30),
      price: String(service.price ?? 0),
      branch: service.branch?._id || service.branch || '',
    });
    setFieldErrors({});
    setFormError('');
    setFormSuccess('');
    setShowForm(true);
  };

  const validate = () => {
    const errors = {};
    if (!formData.serviceName.trim() || formData.serviceName.trim().length < 2) {
      errors.serviceName = 'Service name must be at least 2 characters';
    }
    if (!formData.description.trim() || formData.description.trim().length < 5) {
      errors.description = 'Description must be at least 5 characters';
    }

    const duration = Number(formData.durationMinutes);
    if (!Number.isInteger(duration) || duration < 1 || duration > 1440) {
      errors.durationMinutes = 'Duration must be a whole number (1–1440 minutes)';
    }

    const price = Number(formData.price);
    if (formData.price === '' || !Number.isFinite(price) || price < 0) {
      errors.price = 'Price must be 0 or greater';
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

    const payload = {
      serviceName: formData.serviceName.trim(),
      description: formData.description.trim(),
      durationMinutes: Number(formData.durationMinutes),
      price: Number(formData.price),
      branch: formData.branch || null,
    };

    setIsSaving(true);
    try {
      if (editingId) {
        await api.patch(`/businesses/${businessId}/services/${editingId}`, payload, {
          withCredentials: true,
        });
        setFormSuccess('Service updated.');
      } else {
        await api.post(`/businesses/${businessId}/services`, payload, {
          withCredentials: true,
        });
        setFormSuccess('Service created.');
      }

      const refreshed = await loadData();
      setServices(refreshed.services);
      setShowForm(false);
      setEditingId(null);
      setFormData(INITIAL_FORM);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save service.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (service) => {
    setFormError('');
    setFormSuccess('');
    setBusyId(service.id);
    try {
      if (service.isActive) {
        await api.patch(
          `/businesses/${businessId}/services/${service.id}/deactivate`,
          {},
          { withCredentials: true }
        );
        setFormSuccess(`Deactivated "${service.serviceName}".`);
      } else {
        await api.patch(
          `/businesses/${businessId}/services/${service.id}`,
          { isActive: true },
          { withCredentials: true }
        );
        setFormSuccess(`Reactivated "${service.serviceName}".`);
      }
      const refreshed = await loadData();
      setServices(refreshed.services);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to update service status.');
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
            to={`/businesses/${businessId}/branches`}
            className="text-sm font-semibold text-indigo-600 hover:text-indigo-500"
          >
            Manage Branches &rarr;
          </Link>
        </div>

        {loading && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading services...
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
                    {business.businessName} &middot; Services
                  </h1>
                  <ApprovalStatusBadge status={business.approvalStatus} />
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Define services, durations, pricing, and optional branch assignments.
                </p>
              </div>

              {isApproved && (
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                >
                  <PlusCircle className="h-4 w-4" />
                  Add Service
                </button>
              )}
            </div>

            {!isApproved && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Only approved businesses can create or edit services. Current status:{' '}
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
                  {editingId ? 'Edit Service' : 'Create Service'}
                </h2>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="serviceName" className="block text-sm font-medium text-slate-700">
                      Service name
                    </label>
                    <input
                      id="serviceName"
                      name="serviceName"
                      type="text"
                      value={formData.serviceName}
                      onChange={handleChange}
                      placeholder="General Consultation"
                      className={inputClass('serviceName')}
                    />
                    {fieldErrors.serviceName && (
                      <p className="mt-1 text-xs text-rose-600">{fieldErrors.serviceName}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="service-branch" className="block text-sm font-medium text-slate-700">
                      Branch <span className="text-slate-400">(optional)</span>
                    </label>
                    <select
                      id="service-branch"
                      name="branch"
                      value={formData.branch}
                      onChange={handleChange}
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                    >
                      <option value="">All branches (Business-wide)</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.branchName} ({b.city})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-4">
                  <label htmlFor="service-description" className="block text-sm font-medium text-slate-700">
                    Description
                  </label>
                  <textarea
                    id="service-description"
                    name="description"
                    rows={3}
                    value={formData.description}
                    onChange={handleChange}
                    className={inputClass('description')}
                  />
                  {fieldErrors.description && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.description}</p>
                  )}
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="durationMinutes" className="block text-sm font-medium text-slate-700">
                      Duration (minutes)
                    </label>
                    <input
                      id="durationMinutes"
                      name="durationMinutes"
                      type="number"
                      min="1"
                      max="1440"
                      value={formData.durationMinutes}
                      onChange={handleChange}
                      className={inputClass('durationMinutes')}
                    />
                    {fieldErrors.durationMinutes && (
                      <p className="mt-1 text-xs text-rose-600">{fieldErrors.durationMinutes}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="price" className="block text-sm font-medium text-slate-700">
                      Price
                    </label>
                    <input
                      id="price"
                      name="price"
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.price}
                      onChange={handleChange}
                      className={inputClass('price')}
                    />
                    {fieldErrors.price && (
                      <p className="mt-1 text-xs text-rose-600">{fieldErrors.price}</p>
                    )}
                  </div>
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
                    {editingId ? 'Save Service' : 'Create Service'}
                  </button>
                </div>
              </form>
            )}

            {services.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                  <Briefcase className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900">
                  No services configured yet
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Add services with duration and pricing once your business is approved.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {services.map((service) => (
                  <div
                    key={service.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-semibold text-slate-900">
                            {service.serviceName}
                          </h3>
                          <p className="mt-0.5 text-xs font-medium text-indigo-600">
                            {service.branch?.branchName
                              ? `Branch: ${service.branch.branchName}`
                              : 'All branches'}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            service.isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {service.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>

                      <p className="mt-3 text-sm text-slate-600">{service.description}</p>

                      <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-700">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-4 w-4 text-slate-400" />
                          {service.durationMinutes} min
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <DollarSign className="h-4 w-4 text-slate-400" />
                          {Number(service.price).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {isApproved && (
                      <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">
                        <button
                          type="button"
                          onClick={() => openEditForm(service)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyId === service.id}
                          onClick={() => handleToggleActive(service)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <Power className="h-3.5 w-3.5" />
                          {service.isActive ? 'Deactivate' : 'Reactivate'}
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

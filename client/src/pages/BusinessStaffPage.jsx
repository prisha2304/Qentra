import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Edit3,
  Loader2,
  PlusCircle,
  Power,
  Trash2,
  Users,
} from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';
import ApprovalStatusBadge from '../components/ApprovalStatusBadge';

const STAFF_ROLES = ['MANAGER', 'RECEPTIONIST', 'SERVICE_PROVIDER'];

const INITIAL_INVITE = {
  email: '',
  name: '',
  staffRole: 'SERVICE_PROVIDER',
  assignedBranches: [],
  permissions: {
    canManageQueues: true,
    canManageAppointments: true,
    canViewAnalytics: false,
  },
};

export default function BusinessStaffPage() {
  const { businessId } = useParams();
  const [business, setBusiness] = useState(null);
  const [branches, setBranches] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showInvite, setShowInvite] = useState(false);
  const [inviteForm, setInviteForm] = useState(INITIAL_INVITE);
  const [editingMember, setEditingMember] = useState(null);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [lastInviteLink, setLastInviteLink] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const loadData = useCallback(async () => {
    const [bizRes, branchRes, staffRes] = await Promise.all([
      api.get(`/businesses/${businessId}`, { withCredentials: true }),
      api.get(`/businesses/${businessId}/branches`, { withCredentials: true }),
      api.get(`/businesses/${businessId}/staff`, { withCredentials: true }),
    ]);
    return {
      business: bizRes.data.business,
      branches: branchRes.data.branches || [],
      staff: staffRes.data.staff || [],
    };
  }, [businessId]);

  useEffect(() => {
    let ignore = false;

    loadData()
      .then((data) => {
        if (!ignore) {
          setBusiness(data.business);
          setBranches(data.branches);
          setStaffList(data.staff);
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.response?.data?.message || 'Failed to load staff.');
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

  const toggleBranchSelection = (branchId, setter) => {
    setter((prev) => {
      const exists = prev.assignedBranches.includes(branchId);
      return {
        ...prev,
        assignedBranches: exists
          ? prev.assignedBranches.filter((id) => id !== branchId)
          : [...prev.assignedBranches, branchId],
      };
    });
  };

  const handleInviteSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');
    setLastInviteLink('');

    if (!inviteForm.email.trim()) {
      setFormError('Staff email is required');
      return;
    }
    if (inviteForm.assignedBranches.length === 0) {
      setFormError('Select at least one assigned branch');
      return;
    }

    setIsSaving(true);
    try {
      const { data } = await api.post(
        `/businesses/${businessId}/staff/invite`,
        inviteForm,
        { withCredentials: true }
      );
      setFormSuccess(`Invitation created for ${data.staff.email}.`);
      setLastInviteLink(`${window.location.origin}${data.invitationPath}`);
      setInviteForm(INITIAL_INVITE);
      setShowInvite(false);
      const refreshed = await loadData();
      setStaffList(refreshed.staff);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to send invitation.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    if (!editingMember) return;
    setFormError('');
    setFormSuccess('');

    if (editingMember.assignedBranches.length === 0) {
      setFormError('Select at least one assigned branch');
      return;
    }

    setIsSaving(true);
    try {
      await api.patch(
        `/businesses/${businessId}/staff/${editingMember.id}`,
        {
          staffRole: editingMember.staffRole,
          assignedBranches: editingMember.assignedBranches,
          permissions: editingMember.permissions,
        },
        { withCredentials: true }
      );
      setFormSuccess('Staff permissions updated.');
      setEditingMember(null);
      const refreshed = await loadData();
      setStaffList(refreshed.staff);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to update staff member.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async (member) => {
    setFormError('');
    setFormSuccess('');
    setBusyId(member.id);
    const nextStatus = member.status === 'ACTIVE' ? 'DEACTIVATED' : 'ACTIVE';
    try {
      await api.patch(
        `/businesses/${businessId}/staff/${member.id}`,
        { status: nextStatus },
        { withCredentials: true }
      );
      setFormSuccess(`Staff member ${nextStatus.toLowerCase()}.`);
      const refreshed = await loadData();
      setStaffList(refreshed.staff);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to update status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (member) => {
    setFormError('');
    setFormSuccess('');
    setBusyId(member.id);
    try {
      await api.delete(`/businesses/${businessId}/staff/${member.id}`, {
        withCredentials: true,
      });
      setFormSuccess(`Removed ${member.email}.`);
      const refreshed = await loadData();
      setStaffList(refreshed.staff);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to remove staff member.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-5xl px-6 py-10">
        <Link
          to={`/businesses/${businessId}`}
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Business Details
        </Link>

        {loading && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading staff...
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
                    {business.businessName} &middot; Staff
                  </h1>
                  <ApprovalStatusBadge status={business.approvalStatus} />
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Invite staff members, assign branches, and configure permissions.
                </p>
              </div>

              {isApproved && (
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/businesses/${businessId}/staff/schedule`}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Schedules &amp; Workload
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setShowInvite((prev) => !prev);
                      setEditingMember(null);
                      setFormError('');
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                  >
                    <PlusCircle className="h-4 w-4" />
                    Invite Staff
                  </button>
                </div>
              )}
            </div>

            {formSuccess && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{formSuccess}</span>
                </div>
                {lastInviteLink && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs text-slate-700">
                    <span className="truncate font-mono">{lastInviteLink}</span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(lastInviteLink)}
                      className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-1 font-semibold hover:bg-slate-200"
                    >
                      <Copy className="h-3 w-3" />
                      Copy link
                    </button>
                  </div>
                )}
              </div>
            )}

            {formError && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {showInvite && isApproved && (
              <form
                onSubmit={handleInviteSubmit}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <h2 className="text-lg font-semibold text-slate-900">Invite Staff Member</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Email</label>
                    <input
                      type="email"
                      required
                      value={inviteForm.email}
                      onChange={(e) =>
                        setInviteForm((prev) => ({ ...prev, email: e.target.value }))
                      }
                      placeholder="staff@example.com"
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Name</label>
                    <input
                      type="text"
                      value={inviteForm.name}
                      onChange={(e) =>
                        setInviteForm((prev) => ({ ...prev, name: e.target.value }))
                      }
                      placeholder="Optional"
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Role</label>
                    <select
                      value={inviteForm.staffRole}
                      onChange={(e) =>
                        setInviteForm((prev) => ({ ...prev, staffRole: e.target.value }))
                      }
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {STAFF_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-4">
                  <p className="text-sm font-medium text-slate-700">Assigned Branches</p>
                  {branches.length === 0 ? (
                    <p className="mt-1 text-xs text-amber-700">
                      Create at least one branch before inviting staff.
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-3">
                      {branches.map((b) => (
                        <label
                          key={b.id}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium"
                        >
                          <input
                            type="checkbox"
                            checked={inviteForm.assignedBranches.includes(b.id)}
                            onChange={() => toggleBranchSelection(b.id, setInviteForm)}
                          />
                          {b.branchName} ({b.city})
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4">
                  <p className="text-sm font-medium text-slate-700">Permissions</p>
                  <div className="mt-2 flex flex-wrap gap-4 text-xs font-medium text-slate-700">
                    {['canManageQueues', 'canManageAppointments', 'canViewAnalytics'].map(
                      (perm) => (
                        <label key={perm} className="inline-flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={inviteForm.permissions[perm]}
                            onChange={(e) =>
                              setInviteForm((prev) => ({
                                ...prev,
                                permissions: {
                                  ...prev.permissions,
                                  [perm]: e.target.checked,
                                },
                              }))
                            }
                          />
                          {perm}
                        </label>
                      )
                    )}
                  </div>
                </div>

                <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowInvite(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                    Send Invitation
                  </button>
                </div>
              </form>
            )}

            {editingMember && (
              <form
                onSubmit={handleEditSave}
                className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-xs"
              >
                <h2 className="text-lg font-semibold text-slate-900">
                  Edit Staff: {editingMember.email}
                </h2>
                <div className="mt-4">
                  <label className="block text-sm font-medium text-slate-700">Role</label>
                  <select
                    value={editingMember.staffRole}
                    onChange={(e) =>
                      setEditingMember((prev) => ({ ...prev, staffRole: e.target.value }))
                    }
                    className="mt-1.5 block w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {STAFF_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-4">
                  <p className="text-sm font-medium text-slate-700">Assigned Branches</p>
                  <div className="mt-2 flex flex-wrap gap-3">
                    {branches.map((b) => (
                      <label
                        key={b.id}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium"
                      >
                        <input
                          type="checkbox"
                          checked={editingMember.assignedBranches.includes(b.id)}
                          onChange={() => toggleBranchSelection(b.id, setEditingMember)}
                        />
                        {b.branchName}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="mt-4">
                  <p className="text-sm font-medium text-slate-700">Permissions</p>
                  <div className="mt-2 flex flex-wrap gap-4 text-xs font-medium text-slate-700">
                    {['canManageQueues', 'canManageAppointments', 'canViewAnalytics'].map(
                      (perm) => (
                        <label key={perm} className="inline-flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={Boolean(editingMember.permissions?.[perm])}
                            onChange={(e) =>
                              setEditingMember((prev) => ({
                                ...prev,
                                permissions: {
                                  ...prev.permissions,
                                  [perm]: e.target.checked,
                                },
                              }))
                            }
                          />
                          {perm}
                        </label>
                      )
                    )}
                  </div>
                </div>

                <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setEditingMember(null)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                    Save Changes
                  </button>
                </div>
              </form>
            )}

            {staffList.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                  <Users className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900">
                  No staff members yet
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Invite staff by email to assign them to branches and queues.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {staffList.map((member) => (
                  <div
                    key={member.id}
                    className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="text-base font-semibold text-slate-900">
                            {member.user?.name || member.name || member.email}
                          </h3>
                          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                            {member.staffRole}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              member.status === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-700'
                                : member.status === 'PENDING'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {member.status}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">{member.email}</p>
                        <p className="mt-2 text-xs text-slate-600">
                          Branches:{' '}
                          {(member.assignedBranches || [])
                            .map((b) => b.branchName || b)
                            .join(', ') || 'None'}
                        </p>
                      </div>

                      {isApproved && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingMember({
                                ...member,
                                assignedBranches: (member.assignedBranches || []).map(
                                  (b) => b._id || b.id || b
                                ),
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          {member.status !== 'PENDING' && (
                            <button
                              type="button"
                              disabled={busyId === member.id}
                              onClick={() => handleToggleStatus(member)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Power className="h-3.5 w-3.5" />
                              {member.status === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === member.id}
                            onClick={() => handleRemove(member)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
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

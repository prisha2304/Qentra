import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, UserCheck } from 'lucide-react';
import api from '../api/axios';
import AuthLayout from '../components/AuthLayout';
import { useAuth } from '../context/authContextValue';

export default function AcceptInvitationPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const navigate = useNavigate();
  const { fetchCurrentUser } = useAuth();

  const [invitation, setInvitation] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState(token ? '' : 'Missing invitation token.');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let ignore = false;
    if (!token) return;

    api
      .get(`/staff/invitations/preview?token=${encodeURIComponent(token)}`)
      .then(({ data }) => {
        if (!ignore) {
          setInvitation(data.invitation);
          setName(data.invitation.name || '');
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.response?.data?.message || 'Invitation is invalid or expired.');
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
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      await api.post(
        '/staff/invitations/accept',
        { token, name: name.trim(), password },
        { withCredentials: true }
      );
      await fetchCurrentUser();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to accept invitation.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Staff Invitation"
      subtitle="Accept your invitation to join a Qentra business workspace"
    >
      {loading && (
        <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          Validating invitation...
        </div>
      )}

      {!loading && error && !invitation && (
        <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!loading && invitation && (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 text-sm text-slate-700">
            <p>
              <strong>Business:</strong> {invitation.business?.businessName}
            </p>
            <p className="mt-1">
              <strong>Role:</strong> {invitation.staffRole}
            </p>
            <p className="mt-1">
              <strong>Email:</strong> {invitation.email}
            </p>
            <p className="mt-1">
              <strong>Branches:</strong>{' '}
              {(invitation.assignedBranches || []).map((b) => b.branchName).join(', ')}
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!invitation.accountExists && (
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Full name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700">
              {invitation.accountExists ? 'Existing account password' : 'Create password'}
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                invitation.accountExists
                  ? 'Enter your current password'
                  : '8+ chars, uppercase, lowercase, number'
              }
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserCheck className="h-4 w-4" />
            )}
            Accept Invitation
          </button>

          <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Branch access is scoped strictly to your assigned locations.
          </p>
        </form>
      )}
    </AuthLayout>
  );
}

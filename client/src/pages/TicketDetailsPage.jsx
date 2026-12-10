import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Clock, Loader2, MapPin, QrCode } from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';
import TravelEstimateBadge from '../components/TravelEstimateBadge';
import { useAuth } from '../context/authContextValue';
import { getSocket } from '../utils/socket';

export default function TicketDetailsPage() {
  const { ticketId } = useParams();
  const { user } = useAuth();
  const [ticket, setTicket] = useState(null);
  const [travelMode, setTravelMode] = useState('DRIVE');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const backPath =
    user?.role === 'BUSINESS_OWNER' || user?.role === 'BUSINESS_STAFF'
      ? '/manage/queues'
      : '/queues';

  useEffect(() => {
    let ignore = false;
    api
      .get(`/queues/tickets/${ticketId}?travelMode=${travelMode}`, { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) setTicket(data.ticket);
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.message || 'Unable to load ticket.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    const socket = getSocket();
    if (!socket.connected) socket.connect();

    const handlePos = (payload) => {
      if (payload.ticketId === ticketId) {
        setTicket((prev) =>
          prev
            ? {
                ...prev,
                position: payload.position,
                estimatedWaitMinutes: payload.estimatedWaitMinutes,
              }
            : prev
        );
      }
    };
    socket.on('ticket:position', handlePos);

    return () => {
      ignore = true;
      socket.off('ticket:position', handlePos);
    };
  }, [ticketId, travelMode]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-xl px-6 py-10">
        <Link
          to={backPath}
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Queues
        </Link>

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading digital ticket...
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : ticket && (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              {ticket.status}
            </span>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-slate-900">
              {ticket.ticketNumber}
            </h1>
            <p className="mt-1 text-sm font-semibold text-slate-700">
              {ticket.business?.businessName} &middot; {ticket.queue?.name}
            </p>
            <p className="mt-1 flex items-center justify-center gap-1 text-xs text-slate-500">
              <MapPin className="h-3.5 w-3.5" />
              {ticket.branch?.branchName} ({ticket.branch?.city})
            </p>

            {ticket.qrCodeDataUrl && (
              <div className="mx-auto mt-6 w-fit rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <img
                  src={ticket.qrCodeDataUrl}
                  alt={`QR Code for ticket ${ticket.ticketNumber}`}
                  className="mx-auto h-48 w-48"
                />
                <p className="mt-2 flex items-center justify-center gap-1 text-xs text-slate-500">
                  <QrCode className="h-3.5 w-3.5" />
                  Scan at branch reception
                </p>
              </div>
            )}

            {ticket.status === 'WAITING' && (
              <div className="mt-6 border-t border-slate-100 pt-5">
                <div className="flex items-center justify-center gap-6 text-sm">
                  <div>
                    <span className="text-slate-500">Position</span>
                    <p className="text-xl font-bold text-indigo-600">#{ticket.position ?? '-'}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Est. Wait</span>
                    <p className="flex items-center gap-1 text-xl font-bold text-slate-900">
                      <Clock className="h-4 w-4 text-slate-400" />
                      {ticket.estimatedWaitMinutes ?? 0}m
                    </p>
                  </div>
                </div>

                {user?.role === 'CUSTOMER' && (
                  <div className="mt-4">
                    <div className="flex justify-center gap-1.5">
                      {['DRIVE', 'WALK'].map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setTravelMode(mode)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                            travelMode === mode
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {mode === 'DRIVE' ? 'Driving' : 'Walking'}
                        </button>
                      ))}
                    </div>
                    <TravelEstimateBadge
                      travelEstimate={ticket.travelEstimate}
                      queueWaitMinutes={ticket.estimatedWaitMinutes}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
} from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';

const TODAY_DATE_STR = new Date().toISOString().slice(0, 10);

const getTomorrowDateStr = () => {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
};

export default function BookAppointmentPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialBizParam = searchParams.get('businessId') || '';
  const initialBranchParam = searchParams.get('branchId') || '';
  const initialServiceParam = searchParams.get('serviceId') || '';
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedBizId, setSelectedBizId] = useState('');
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [date, setDate] = useState(getTomorrowDateStr());
  const [slots, setSlots] = useState([]);
  const [slotNotice, setSlotNotice] = useState('');
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [notes, setNotes] = useState('');
  const [bookingError, setBookingError] = useState('');
  const [isBooking, setIsBooking] = useState(false);

  useEffect(() => {
    let ignore = false;
    api
      .get('/appointments/browse', { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) {
          const list = data.businesses || [];
          setBusinesses(list);
          if (list.length > 0) {
            const matchedBiz =
              list.find((b) => (b._id || b.id) === initialBizParam) || list[0];
            const bizBranches = matchedBiz.branches || [];
            const matchedBranch =
              bizBranches.find((br) => br._id === initialBranchParam) || bizBranches[0];
            const branchId = matchedBranch?._id || '';
            const bizServices = (matchedBiz.services || []).filter(
              (sv) => !sv.branch || sv.branch === branchId
            );
            const matchedService =
              bizServices.find((sv) => sv._id === initialServiceParam) || bizServices[0];

            setSelectedBizId(matchedBiz._id || matchedBiz.id);
            setSelectedBranchId(branchId);
            setSelectedServiceId(matchedService?._id || '');
          }
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.message || 'Failed to load businesses.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [initialBizParam, initialBranchParam, initialServiceParam]);

  const currentBusiness = businesses.find(
    (b) => (b._id || b.id) === selectedBizId
  );
  const availableBranches = currentBusiness?.branches || [];
  const availableServices = (currentBusiness?.services || []).filter(
    (s) => !s.branch || s.branch === selectedBranchId
  );

  useEffect(() => {
    if (!selectedBranchId || !selectedServiceId || !date) {
      return;
    }

    let ignore = false;
    api
      .get(
        `/appointments/slots?branchId=${selectedBranchId}&serviceId=${selectedServiceId}&date=${date}`,
        { withCredentials: true }
      )
      .then(({ data }) => {
        if (!ignore) {
          setSlots(data.slots || []);
          setSelectedSlot('');
          if (data.dailyLimitReached) {
            setSlotNotice('Daily appointment limit reached for this branch. Please try another date.');
          } else if (data.isOpen === false) {
            setSlotNotice(data.closedReason || 'Branch is closed on this date.');
          } else {
            setSlotNotice('');
          }
        }
      })
      .catch(() => {
        if (!ignore) setSlots([]);
      })
      .finally(() => {
        if (!ignore) setLoadingSlots(false);
      });

    return () => {
      ignore = true;
    };
  }, [selectedBranchId, selectedServiceId, date]);

  const handleBook = async (e) => {
    e.preventDefault();
    setBookingError('');
    if (!selectedSlot) {
      setBookingError('Please select an available time slot.');
      return;
    }

    setIsBooking(true);
    try {
      await api.post(
        '/appointments',
        {
          businessId: selectedBizId,
          branchId: selectedBranchId,
          serviceId: selectedServiceId,
          startTime: selectedSlot,
          notes,
        },
        { withCredentials: true }
      );
      navigate('/appointments', {
        replace: true,
        state: { booked: true },
      });
    } catch (err) {
      setBookingError(err.response?.data?.message || 'Unable to book appointment.');
    } finally {
      setIsBooking(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-4xl px-6 py-10">
        <div className="mb-8">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Book an Appointment
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Choose an approved business, branch, service, and available time slot (UTC).
          </p>
        </div>

        {loading && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading bookable businesses...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        {!loading && !error && businesses.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-600">
            No approved businesses with active branches and services are available yet.
          </div>
        )}

        {!loading && !error && businesses.length > 0 && (
          <form
            onSubmit={handleBook}
            className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
          >
            {bookingError && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{bookingError}</span>
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-3">
              <div>
                <label className="block text-sm font-medium text-slate-700">Business</label>
                <select
                  value={selectedBizId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedBizId(nextId);
                    const biz = businesses.find((b) => (b._id || b.id) === nextId);
                    const nextBranchId = biz?.branches?.[0]?._id || '';
                    const validServices = (biz?.services || []).filter(
                      (s) => !s.branch || s.branch === nextBranchId
                    );
                    setSelectedBranchId(nextBranchId);
                    setSelectedServiceId(validServices[0]?._id || '');
                  }}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {businesses.map((b) => (
                    <option key={b._id || b.id} value={b._id || b.id}>
                      {b.businessName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Branch</label>
                <select
                  value={selectedBranchId}
                  onChange={(e) => {
                    const nextBranchId = e.target.value;
                    setSelectedBranchId(nextBranchId);
                    const validServices = (currentBusiness?.services || []).filter(
                      (s) => !s.branch || s.branch === nextBranchId
                    );
                    if (!validServices.some((s) => s._id === selectedServiceId)) {
                      setSelectedServiceId(validServices[0]?._id || '');
                    }
                  }}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {availableBranches.length === 0 ? (
                    <option value="">No active branches</option>
                  ) : (
                    availableBranches.map((br) => (
                      <option key={br._id} value={br._id}>
                        {br.branchName} ({br.city})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Service</label>
                <select
                  value={selectedServiceId}
                  onChange={(e) => setSelectedServiceId(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {availableServices.length === 0 ? (
                    <option value="">No active services</option>
                  ) : (
                    availableServices.map((svc) => (
                      <option key={svc._id} value={svc._id}>
                        {svc.serviceName} ({svc.durationMinutes}m · ${svc.price})
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Date (UTC)
              </label>
              <input
                type="date"
                value={date}
                min={TODAY_DATE_STR}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1.5 block w-full max-w-xs rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-slate-700">
                <Clock className="h-4 w-4 text-indigo-600" />
                Available Time Slots (UTC)
              </p>

              {loadingSlots ? (
                <p className="text-xs text-slate-500">Loading time slots...</p>
              ) : slots.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {slotNotice || 'Select a branch, service, and date to view slots.'}
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {slots.map((slot) => {
                    const label = new Date(slot.startTime).toISOString().slice(11, 16);
                    const isSelected = selectedSlot === slot.startTime;
                    return (
                      <button
                        key={slot.startTime}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setSelectedSlot(slot.startTime)}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                          !slot.available
                            ? 'cursor-not-allowed border-slate-100 bg-slate-100 text-slate-400 line-through'
                            : isSelected
                              ? 'border-indigo-600 bg-indigo-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Notes <span className="text-slate-400">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any helpful context for your visit..."
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-5">
              <button
                type="submit"
                disabled={isBooking || !selectedSlot}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
              >
                {isBooking ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Submit Appointment Request
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

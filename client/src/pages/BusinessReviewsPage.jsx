import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Send,
  Star,
} from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';

export default function BusinessReviewsPage() {
  const { businessId } = useParams();
  const [reviews, setReviews] = useState([]);
  const [averageRating, setAverageRating] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [replyingId, setReplyingId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [msg, setMsg] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadReviews = useCallback(async () => {
    const { data } = await api.get(`/reviews/business/${businessId}?limit=50`, {
      withCredentials: true,
    });
    setReviews(data.reviews || []);
    setAverageRating(data.averageRating || 0);
    setReviewCount(data.reviewCount || 0);
  }, [businessId]);

  useEffect(() => {
    let ignore = false;
    api
      .get(`/reviews/business/${businessId}?limit=50`, { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) {
          setReviews(data.reviews || []);
          setAverageRating(data.averageRating || 0);
          setReviewCount(data.reviewCount || 0);
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.message || 'Failed to load reviews.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [businessId]);

  const handleRespond = async (e, reviewId) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    setError('');
    setMsg('');
    setBusyId(reviewId);
    try {
      await api.patch(
        `/reviews/${reviewId}/respond`,
        { comment: replyText.trim() },
        { withCredentials: true }
      );
      setMsg('Response posted.');
      setReplyingId(null);
      setReplyText('');
      await loadReviews();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to post response.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-4xl px-6 py-10">
        <Link
          to={`/businesses/${businessId}`}
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Business Details
        </Link>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Customer Reviews</h1>
            <p className="mt-1 text-sm text-slate-600">
              View verified customer ratings and post official business responses.
            </p>
          </div>
          <div className="text-right">
            <p className="inline-flex items-center gap-1.5 text-2xl font-bold text-slate-900">
              <Star className="h-6 w-6 fill-amber-400 text-amber-500" />
              {averageRating}
            </p>
            <p className="text-xs text-slate-500">{reviewCount} reviews</p>
          </div>
        </div>

        {msg && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{msg}</span>
          </div>
        )}

        {error && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading reviews...
          </div>
        ) : reviews.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
            No customer reviews yet.
          </div>
        ) : (
          <div className="space-y-4">
            {reviews.map((rev) => (
              <div
                key={rev._id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-semibold text-slate-900">
                        {rev.customer?.name || 'Customer'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                        <Star className="h-3.5 w-3.5 fill-amber-400" />
                        {rev.rating}/5
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-indigo-600">
                      {rev.service?.serviceName}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setReplyingId(replyingId === rev._id ? null : rev._id);
                      setReplyText(rev.ownerResponse?.comment || '');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    {rev.ownerResponse?.comment ? 'Edit Response' : 'Respond'}
                  </button>
                </div>

                {rev.comment && <p className="mt-3 text-sm text-slate-600">{rev.comment}</p>}

                {rev.ownerResponse?.comment && replyingId !== rev._id && (
                  <div className="mt-4 rounded-xl bg-slate-50 p-4 text-xs text-slate-700">
                    <p className="font-semibold text-slate-900">Your Response</p>
                    <p className="mt-1">{rev.ownerResponse.comment}</p>
                  </div>
                )}

                {replyingId === rev._id && (
                  <form
                    onSubmit={(e) => handleRespond(e, rev._id)}
                    className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4"
                  >
                    <input
                      type="text"
                      required
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write a helpful response..."
                      className="min-w-60 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busyId === rev._id}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Post
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

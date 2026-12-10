import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Heart,
  Layers,
  ListOrdered,
  Loader2,
  MapPin,
  Phone,
  Star,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/authContextValue';

export default function PublicBusinessProfilePage() {
  const { slugOrId } = useParams();
  const { user, fetchCurrentUser } = useAuth();
  const [data, setData] = useState(null);
  const [reviewData, setReviewData] = useState({
    averageRating: 0,
    reviewCount: 0,
    reviews: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;
    api
      .get(`/public/businesses/${slugOrId}`)
      .then(async (res) => {
        if (!ignore) {
          setData(res.data);
          const bizId = res.data.business?._id;
          if (bizId) {
            try {
              const revRes = await api.get(`/reviews/business/${bizId}`);
              if (!ignore) setReviewData(revRes.data);
            } catch {
              // ignore
            }
          }
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.message || 'Business not found.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [slugOrId]);

  const bizId = data?.business?._id;
  const isFav = Boolean(bizId && (user?.favoriteBusinesses || []).includes(bizId));

  const handleToggleFavorite = async () => {
    if (!user || !bizId) return;
    try {
      await api.post(`/auth/favorites/${bizId}`, {}, { withCredentials: true });
      await fetchCurrentUser();
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Layers className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight">Qentra</span>
          </Link>
          <Link
            to="/explore"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            All Businesses
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading business profile...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
            {error}
          </div>
        ) : data?.business && (
          <div className="space-y-8">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    {data.business.category.replace('_', ' ')}
                  </span>
                  <h1 className="mt-1 text-3xl font-bold text-slate-900">
                    {data.business.businessName}
                  </h1>
                  {reviewData.reviewCount > 0 && (
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                      {reviewData.averageRating} ({reviewData.reviewCount} reviews)
                    </p>
                  )}
                </div>

                {user && (
                  <button
                    type="button"
                    onClick={handleToggleFavorite}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      isFav
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                    {isFav ? 'Saved' : 'Save Favorite'}
                  </button>
                )}
              </div>

              <p className="mt-3 text-sm text-slate-600">{data.business.description}</p>
              <div className="mt-4 flex flex-wrap gap-6 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4" />
                  {data.business.address}, {data.business.city}, {data.business.state}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-4 w-4" />
                  {data.business.phone}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4" />
                  Timezone: {data.business.timezone || 'UTC'}
                </span>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  to="/appointments/book"
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <Calendar className="h-4 w-4" />
                  Book Appointment
                </Link>
                <Link
                  to="/queues"
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ListOrdered className="h-4 w-4 text-indigo-600" />
                  Join Virtual Queue
                </Link>
              </div>
            </div>

            <section>
              <h2 className="mb-3 text-lg font-semibold text-slate-900">Branches</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {data.branches.map((br) => (
                  <div
                    key={br._id}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <h3 className="font-semibold text-slate-900">{br.branchName}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {br.address}, {br.city}, {br.state}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{br.contactNumber}</p>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h2 className="mb-3 text-lg font-semibold text-slate-900">Services</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {data.services.map((svc) => (
                  <div
                    key={svc._id}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-slate-900">{svc.serviceName}</h3>
                      <span className="text-sm font-bold text-indigo-600">
                        ${Number(svc.price).toFixed(2)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{svc.description}</p>
                    <p className="mt-2 text-xs text-slate-500">{svc.durationMinutes} min</p>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h2 className="mb-3 text-lg font-semibold text-slate-900">
                Customer Reviews ({reviewData.reviewCount})
              </h2>
              {reviewData.reviews.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                  No reviews yet.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {reviewData.reviews.map((rev) => (
                    <div
                      key={rev._id}
                      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900">
                          {rev.customer?.name || 'Customer'}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                          <Star className="h-3.5 w-3.5 fill-amber-400" />
                          {rev.rating}/5
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-indigo-600">{rev.service?.serviceName}</p>
                      {rev.comment && (
                        <p className="mt-2 text-xs text-slate-600">{rev.comment}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

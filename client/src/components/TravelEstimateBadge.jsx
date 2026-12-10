import { Car, Clock, Footprints, Info } from 'lucide-react';

export default function TravelEstimateBadge({ travelEstimate, queueWaitMinutes = 0, compact = false }) {
  const wait = travelEstimate?.queueWaitMinutes ?? queueWaitMinutes ?? 0;
  const available = Boolean(travelEstimate?.available);
  const ModeIcon = travelEstimate?.mode === 'WALK' ? Footprints : Car;

  if (compact) {
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium">
          <Clock className="h-3 w-3 text-indigo-600" />
          Queue wait: {wait}m
        </span>
        {available ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
            <ModeIcon className="h-3 w-3" />
            Travel: {travelEstimate.travelMinutes}m &middot; Total: ~{travelEstimate.totalEstimatedMinutes}m
          </span>
        ) : (
          <span className="text-slate-400">Travel estimate unavailable</span>
        )}
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-white p-2 shadow-2xs">
          <p className="text-[11px] text-slate-500">Travel ({travelEstimate?.mode === 'WALK' ? 'Walk' : 'Drive'})</p>
          <p className="mt-0.5 font-bold text-slate-900">
            {available ? `${travelEstimate.travelMinutes} min` : 'Unavailable'}
          </p>
          {available && travelEstimate.distanceMeters !== null && (
            <p className="text-[10px] text-slate-400">
              {(travelEstimate.distanceMeters / 1000).toFixed(1)} km
            </p>
          )}
        </div>
        <div className="rounded-lg bg-white p-2 shadow-2xs">
          <p className="text-[11px] text-slate-500">Queue Wait</p>
          <p className="mt-0.5 font-bold text-slate-900">{wait} min</p>
        </div>
        <div className="rounded-lg bg-white p-2 shadow-2xs">
          <p className="text-[11px] text-slate-500">Total Est.</p>
          <p className="mt-0.5 font-bold text-indigo-600">
            {available ? `~${travelEstimate.totalEstimatedMinutes} min` : `~${wait} min wait`}
          </p>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <Info className="h-3.5 w-3.5 text-slate-400" />
          {available
            ? 'Informational arrival estimate; actual travel and wait times may vary.'
            : travelEstimate?.reason || 'Travel estimate unavailable.'}
        </span>
        {travelEstimate?.updatedAt && (
          <span>Updated {new Date(travelEstimate.updatedAt).toLocaleTimeString()}</span>
        )}
      </div>
    </div>
  );
}

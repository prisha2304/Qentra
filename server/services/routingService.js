/**
 * Configurable routing provider (Google Routes API) with TTL caching.
 * Never uses straight-line distance as a driving or walking time estimate.
 */

const ROUTE_CACHE_TTL_MS = 15 * 60 * 1000;
const routeCache = new Map();

export const isRoutingConfigured = () => Boolean(process.env.GOOGLE_MAPS_API_KEY);

const hasValidCoords = (lat, lng) =>
  typeof lat === 'number' &&
  typeof lng === 'number' &&
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  lat >= -90 &&
  lat <= 90 &&
  lng >= -180 &&
  lng <= 180;

export const estimateTravel = async ({
  originLat,
  originLng,
  destLat,
  destLng,
  mode = 'DRIVE',
}) => {
  const normalizedMode = String(mode).toUpperCase() === 'WALK' ? 'WALK' : 'DRIVE';
  const nowIso = new Date().toISOString();

  if (!hasValidCoords(originLat, originLng) || !hasValidCoords(destLat, destLng)) {
    return {
      available: false,
      mode: normalizedMode,
      durationMinutes: null,
      distanceMeters: null,
      reason: 'Customer or branch coordinates not set',
      updatedAt: nowIso,
    };
  }

  if (!isRoutingConfigured()) {
    return {
      available: false,
      mode: normalizedMode,
      durationMinutes: null,
      distanceMeters: null,
      reason: 'Travel estimate unavailable',
      updatedAt: nowIso,
    };
  }

  const cacheKey = `${normalizedMode}:${originLat.toFixed(4)},${originLng.toFixed(4)}->${destLat.toFixed(4)},${destLng.toFixed(4)}`;
  const cached = routeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': process.env.GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters',
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: originLat, longitude: originLng } } },
        destination: { location: { latLng: { latitude: destLat, longitude: destLng } } },
        travelMode: normalizedMode,
      }),
    });

    if (!res.ok) {
      return {
        available: false,
        mode: normalizedMode,
        durationMinutes: null,
        distanceMeters: null,
        reason: 'Travel estimate unavailable',
        updatedAt: nowIso,
      };
    }

    const data = await res.json();
    const route = data.routes?.[0];
    if (!route || !route.duration) {
      return {
        available: false,
        mode: normalizedMode,
        durationMinutes: null,
        distanceMeters: null,
        reason: 'Travel estimate unavailable',
        updatedAt: nowIso,
      };
    }

    const seconds = Number(String(route.duration).replace(/s$/, ''));
    const durationMinutes = Number.isFinite(seconds) ? Math.max(1, Math.round(seconds / 60)) : null;
    const distanceMeters = typeof route.distanceMeters === 'number' ? route.distanceMeters : null;

    const value = {
      available: durationMinutes !== null,
      mode: normalizedMode,
      durationMinutes,
      distanceMeters,
      reason: durationMinutes !== null ? '' : 'Travel estimate unavailable',
      updatedAt: nowIso,
    };

    routeCache.set(cacheKey, {
      expiresAt: Date.now() + ROUTE_CACHE_TTL_MS,
      value,
    });

    return value;
  } catch {
    return {
      available: false,
      mode: normalizedMode,
      durationMinutes: null,
      distanceMeters: null,
      reason: 'Travel estimate unavailable',
      updatedAt: nowIso,
    };
  }
};

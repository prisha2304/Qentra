/**
 * Configurable geocoding provider (Google Maps Geocoding API).
 * Gracefully reports unavailability when credentials are not configured.
 */

export const isGeocodingConfigured = () => Boolean(process.env.GOOGLE_MAPS_API_KEY);

export const geocodeAddressQuery = async (query) => {
  if (!isGeocodingConfigured()) {
    return {
      geocodingEnabled: false,
      suggestions: [],
      message: 'Address autocomplete is unavailable until GOOGLE_MAPS_API_KEY is configured.',
    };
  }

  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
    String(query).trim()
  )}&key=${encodeURIComponent(process.env.GOOGLE_MAPS_API_KEY)}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Geocoding service request failed');
  }
  const data = await res.json();
  if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
    throw new Error('Unable to geocode address');
  }

  const pickComponent = (components, type) =>
    components.find((c) => c.types.includes(type))?.long_name || '';

  const suggestions = (data.results || []).slice(0, 5).map((r) => {
    const comps = r.address_components || [];
    const streetNum = pickComponent(comps, 'street_number');
    const route = pickComponent(comps, 'route');
    return {
      formattedAddress: r.formatted_address,
      line1: [streetNum, route].filter(Boolean).join(' ') || r.formatted_address,
      city:
        pickComponent(comps, 'locality') ||
        pickComponent(comps, 'administrative_area_level_2'),
      state: pickComponent(comps, 'administrative_area_level_1'),
      postalCode: pickComponent(comps, 'postal_code'),
      country: pickComponent(comps, 'country'),
      latitude: r.geometry?.location?.lat ?? null,
      longitude: r.geometry?.location?.lng ?? null,
    };
  });

  return {
    geocodingEnabled: true,
    suggestions,
  };
};

import Business from '../models/Business.js';

const toSlugBase = (name) =>
  String(name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'business';

/**
 * Generate a unique URL-safe slug for a business name.
 */
export const generateUniqueSlug = async (businessName) => {
  const base = toSlugBase(businessName);
  let candidate = base;
  let suffix = 1;

  while (await Business.exists({ slug: candidate })) {
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }

  return candidate;
};

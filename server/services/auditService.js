import AuditLog from '../models/AuditLog.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'token',
  'invitationtoken',
  'invitationtokenhash',
  'jwt_secret',
  'secret',
]);

const sanitizeMetadata = (obj) => {
  if (!obj || typeof obj !== 'object') return {};
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase())) continue;
    clean[k] = v;
  }
  return clean;
};

/**
 * Record a sanitized audit log entry without blocking primary operations on failure.
 */
export const recordAuditLog = async ({
  actor,
  actorRole,
  action,
  entityType,
  entityId = null,
  business = null,
  branch = null,
  metadata = {},
}) => {
  if (!actor) return null;

  try {
    return await AuditLog.create({
      actor,
      actorRole: actorRole || 'UNKNOWN',
      action,
      entityType,
      entityId,
      business,
      branch,
      metadata: sanitizeMetadata(metadata),
    });
  } catch (err) {
    console.error(`AuditLog write warning: ${err.message}`);
    return null;
  }
};

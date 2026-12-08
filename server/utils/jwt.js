import jwt from 'jsonwebtoken';

export const AUTH_COOKIE_NAME = 'token';

const DURATION_MS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

const parseExpiresInMs = (expiresIn) => {
  if (typeof expiresIn === 'number' && Number.isFinite(expiresIn)) {
    return expiresIn * 1000;
  }

  const match = String(expiresIn || '7d')
    .trim()
    .match(/^(\d+)([smhd])$/i);

  if (!match) {
    return 7 * DURATION_MS.d;
  }

  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  return value * DURATION_MS[unit];
};

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not configured');
  }
  return secret;
};

const getJwtExpiresIn = () => process.env.JWT_EXPIRES_IN || '7d';

/**
 * Sign a JWT for the given payload.
 */
export const generateToken = (payload) => {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: getJwtExpiresIn(),
  });
};

/**
 * Verify and decode a JWT.
 */
export const verifyToken = (token) => {
  return jwt.verify(token, getJwtSecret());
};

/**
 * Build environment-appropriate HTTP-only cookie options.
 */
export const getAuthCookieOptions = () => {
  const isProduction = process.env.NODE_ENV === 'production';

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    maxAge: parseExpiresInMs(getJwtExpiresIn()),
    path: '/',
  };
};

/**
 * Attach the signed JWT as an HTTP-only cookie on the response.
 */
export const setAuthCookie = (res, token) => {
  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
};

/**
 * Clear the HTTP-only authentication cookie using matching cookie options.
 */
export const clearAuthCookie = (res) => {
  const { maxAge: _maxAge, ...cookieOptions } = getAuthCookieOptions();
  res.clearCookie(AUTH_COOKIE_NAME, cookieOptions);
};

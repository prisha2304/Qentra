import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import {
  buildGoogleAuthUrl,
  exchangeGoogleCode,
  generatePkcePair,
  isGoogleOAuthConfigured,
  resolveGoogleUser,
  sanitizeRedirectPath,
  verifyGoogleIdToken,
} from '../services/googleOAuthService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { generateToken, setAuthCookie } from '../utils/jwt.js';

const OAUTH_COOKIE_NAME = 'qentra_oauth';

const getOAuthCookieOptions = () => {
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    maxAge: 10 * 60 * 1000,
    path: '/',
  };
};

const getClientBaseUrl = () =>
  String(process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');

const redirectWithOAuthError = (res, code) => {
  const target = `${getClientBaseUrl()}/login?oauthError=${encodeURIComponent(code)}`;
  return res.redirect(302, target);
};

/**
 * GET /api/auth/google/status
 */
export const getGoogleOAuthStatus = asyncHandler(async (_req, res) => {
  return res.status(200).json({
    status: 'success',
    configured: isGoogleOAuthConfigured(),
  });
});

/**
 * GET /api/auth/google/start?redirect=/dashboard
 */
export const startGoogleOAuth = asyncHandler(async (req, res) => {
  if (!isGoogleOAuthConfigured()) {
    return redirectWithOAuthError(res, 'oauth_not_configured');
  }

  const state = crypto.randomBytes(24).toString('hex');
  const nonce = crypto.randomBytes(24).toString('hex');
  const { codeVerifier, codeChallenge } = generatePkcePair();
  const redirectTo = sanitizeRedirectPath(req.query.redirect);

  const oauthStateToken = jwt.sign(
    { state, nonce, codeVerifier, redirectTo },
    process.env.JWT_SECRET,
    { expiresIn: '10m' }
  );

  res.cookie(OAUTH_COOKIE_NAME, oauthStateToken, getOAuthCookieOptions());
  const url = buildGoogleAuthUrl({ state, nonce, codeChallenge });
  return res.redirect(302, url);
});

/**
 * GET /api/auth/google/callback
 */
export const handleGoogleOAuthCallback = asyncHandler(async (req, res) => {
  const oauthToken = req.cookies?.[OAUTH_COOKIE_NAME];
  const { maxAge: _m, ...clearOpts } = getOAuthCookieOptions();
  res.clearCookie(OAUTH_COOKIE_NAME, clearOpts);

  if (!isGoogleOAuthConfigured()) {
    return redirectWithOAuthError(res, 'oauth_not_configured');
  }

  if (req.query.error) {
    return redirectWithOAuthError(
      res,
      req.query.error === 'access_denied' ? 'cancelled' : 'provider_error'
    );
  }

  const { code, state } = req.query;
  if (!code || !state || !oauthToken) {
    return redirectWithOAuthError(res, 'invalid_state');
  }

  let statePayload;
  try {
    statePayload = jwt.verify(oauthToken, process.env.JWT_SECRET);
  } catch {
    return redirectWithOAuthError(res, 'invalid_state');
  }

  const stateBufA = Buffer.from(String(state));
  const stateBufB = Buffer.from(String(statePayload.state || ''));
  if (stateBufA.length !== stateBufB.length || !crypto.timingSafeEqual(stateBufA, stateBufB)) {
    return redirectWithOAuthError(res, 'invalid_state');
  }

  try {
    const idToken = await exchangeGoogleCode({
      code: String(code),
      codeVerifier: statePayload.codeVerifier,
    });

    const profile = await verifyGoogleIdToken({
      idToken,
      expectedNonce: statePayload.nonce,
    });

    const { user } = await resolveGoogleUser(profile);

    const sessionToken = generateToken({
      sub: user._id.toString(),
      role: user.role,
    });
    setAuthCookie(res, sessionToken);

    const safeRedirect = sanitizeRedirectPath(statePayload.redirectTo);
    return res.redirect(302, `${getClientBaseUrl()}${safeRedirect}`);
  } catch (err) {
    const errCode = err.code ? String(err.code).toLowerCase() : 'oauth_failed';
    return redirectWithOAuthError(res, errCode);
  }
});

import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import User, { USER_ROLES } from '../models/User.js';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

let jwksCache = { keys: [], expiresAt: 0 };

export const isGoogleOAuthConfigured = () =>
  Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_CALLBACK_URL
  );

const toBase64Url = (buf) =>
  buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

export const generatePkcePair = () => {
  const codeVerifier = toBase64Url(crypto.randomBytes(32));
  const codeChallenge = toBase64Url(
    crypto.createHash('sha256').update(codeVerifier).digest()
  );
  return { codeVerifier, codeChallenge };
};

export const sanitizeRedirectPath = (rawPath) => {
  const value = String(rawPath || '').trim();
  if (
    !value ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('://') ||
    value.includes('\\')
  ) {
    return '/dashboard';
  }
  return value;
};

export const buildGoogleAuthUrl = ({ state, nonce, codeChallenge }) => {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: process.env.GOOGLE_CALLBACK_URL,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
};

export const exchangeGoogleCode = async ({ code, codeVerifier }) => {
  const body = new URLSearchParams({
    code,
    client_id: process.env.GOOGLE_CLIENT_ID,
    client_secret: process.env.GOOGLE_CLIENT_SECRET,
    redirect_uri: process.env.GOOGLE_CALLBACK_URL,
    grant_type: 'authorization_code',
    code_verifier: codeVerifier,
  });

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error('Google authorization code exchange failed');
  }

  const data = await res.json();
  if (!data.id_token) {
    throw new Error('Google did not return an ID token');
  }
  return data.id_token;
};

const fetchGoogleJwks = async () => {
  if (jwksCache.keys.length > 0 && jwksCache.expiresAt > Date.now()) {
    return jwksCache.keys;
  }

  const res = await fetch(GOOGLE_JWKS_URL);
  if (!res.ok) {
    throw new Error('Unable to fetch Google public signing keys');
  }
  const data = await res.json();
  const keys = Array.isArray(data.keys) ? data.keys : [];
  jwksCache = {
    keys,
    expiresAt: Date.now() + 60 * 60 * 1000, // 1 hour
  };
  return keys;
};

export const verifyGoogleIdToken = async ({ idToken, expectedNonce, jwksOverride = null }) => {
  const decodedHeader = jwt.decode(idToken, { complete: true });
  if (!decodedHeader || typeof decodedHeader !== 'object' || !decodedHeader.header?.kid) {
    throw new Error('Invalid Google ID token header');
  }

  const keys = jwksOverride || (await fetchGoogleJwks());
  const jwk = keys.find((k) => k.kid === decodedHeader.header.kid);
  if (!jwk) {
    throw new Error('Matching Google signing key not found');
  }

  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const payload = jwt.verify(idToken, publicKey, {
    algorithms: ['RS256'],
    audience: process.env.GOOGLE_CLIENT_ID,
    issuer: GOOGLE_ISSUERS,
  });

  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid Google ID token payload');
  }

  if (expectedNonce && payload.nonce !== expectedNonce) {
    throw new Error('Invalid OAuth nonce');
  }

  if (payload.email_verified !== true || !payload.email || !payload.sub) {
    const err = new Error('Google account email must be verified');
    err.code = 'UNVERIFIED_EMAIL';
    throw err;
  }

  return {
    sub: String(payload.sub),
    email: String(payload.email).trim().toLowerCase(),
    emailVerified: true,
    name: String(payload.name || payload.email.split('@')[0]).trim().slice(0, 100),
    picture: typeof payload.picture === 'string' ? payload.picture.slice(0, 2000) : '',
  };
};

/**
 * Resolve or safely link a verified Google identity to a Qentra User.
 * Never grants elevated roles (new accounts are always CUSTOMER).
 */
export const resolveGoogleUser = async ({ sub, email, emailVerified, name, picture = '' }) => {
  if (!emailVerified || !email || !sub) {
    const err = new Error('Google account email must be verified');
    err.statusCode = 400;
    err.code = 'UNVERIFIED_EMAIL';
    throw err;
  }

  const normalizedEmail = String(email).trim().toLowerCase();

  // 1. Check if this Google sub is already linked to a Qentra user
  let user = await User.findOne({ googleId: sub }).select('+googleId +password');
  if (user) {
    if (!user.isActive) {
      const err = new Error('Account is inactive. Please contact support.');
      err.statusCode = 403;
      err.code = 'ACCOUNT_INACTIVE';
      throw err;
    }
    return { user, created: false, linked: false };
  }

  // 2. Match existing Qentra account by verified email only
  user = await User.findOne({ email: normalizedEmail }).select('+googleId +password');
  if (user) {
    if (!user.isActive) {
      const err = new Error('Account is inactive. Please contact support.');
      err.statusCode = 403;
      err.code = 'ACCOUNT_INACTIVE';
      throw err;
    }

    if (user.googleId && user.googleId !== sub) {
      const err = new Error('This email is already linked to a different Google account');
      err.statusCode = 409;
      err.code = 'ACCOUNT_CONFLICT';
      throw err;
    }

    user.googleId = sub;
    user.authProvider = user.password ? 'both' : 'google';
    if (!user.avatarUrl && picture) {
      user.avatarUrl = picture;
    }
    await user.save();
    return { user, created: false, linked: true };
  }

  // 3. Create new CUSTOMER account (never elevated role)
  const safeName =
    name && String(name).trim().length >= 2
      ? String(name).trim().slice(0, 100)
      : normalizedEmail.split('@')[0].padEnd(2, 'x').slice(0, 100);

  user = await User.create({
    name: safeName,
    email: normalizedEmail,
    role: USER_ROLES.CUSTOMER,
    authProvider: 'google',
    googleId: sub,
    avatarUrl: picture || '',
    isActive: true,
  });

  return { user, created: true, linked: false };
};

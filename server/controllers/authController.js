import User, { PUBLIC_REGISTRATION_ROLES, USER_ROLES } from '../models/User.js';
import asyncHandler from '../utils/asyncHandler.js';
import { clearAuthCookie, generateToken, setAuthCookie } from '../utils/jwt.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

const formatSafeUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const issueAuthResponse = (res, statusCode, message, user) => {
  const token = generateToken({
    sub: user._id.toString(),
    role: user.role,
  });

  setAuthCookie(res, token);

  return res.status(statusCode).json({
    status: 'success',
    message,
    user: formatSafeUser(user),
  });
};

/**
 * POST /api/auth/register
 * Register a new CUSTOMER or BUSINESS_OWNER account.
 */
export const register = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;

  if (!name || !String(name).trim() || !email || !password) {
    res.status(400);
    throw new Error('Name, email, and password are required');
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    res.status(400);
    throw new Error('Please provide a valid email address');
  }

  if (!STRONG_PASSWORD_REGEX.test(String(password))) {
    res.status(400);
    throw new Error(
      'Password must be at least 8 characters and include uppercase, lowercase, and a number'
    );
  }

  const targetRole = role ? String(role).trim().toUpperCase() : USER_ROLES.CUSTOMER;
  if (!PUBLIC_REGISTRATION_ROLES.includes(targetRole)) {
    res.status(403);
    throw new Error('Public registration is only allowed for CUSTOMER and BUSINESS_OWNER roles');
  }

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    res.status(409);
    throw new Error('An account with this email already exists');
  }

  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    password: String(password),
    role: targetRole,
  });

  return issueAuthResponse(res, 201, 'Registration successful', user);
});

/**
 * POST /api/auth/login
 * Authenticate an active user by email and password and set HTTP-only JWT cookie.
 */
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400);
    throw new Error('Email and password are required');
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+password');

  if (!user) {
    res.status(401);
    throw new Error('Invalid email or password');
  }

  const isPasswordMatch = await user.comparePassword(String(password));
  if (!isPasswordMatch) {
    res.status(401);
    throw new Error('Invalid email or password');
  }

  if (!user.isActive) {
    res.status(403);
    throw new Error('Account is inactive. Please contact support.');
  }

  return issueAuthResponse(res, 200, 'Login successful', user);
});

/**
 * GET /api/auth/me
 * Return the currently authenticated user's safe profile.
 */
export const getMe = asyncHandler(async (req, res) => {
  return res.status(200).json({
    status: 'success',
    user: req.user,
  });
});

/**
 * POST /api/auth/logout
 * Clear the HTTP-only authentication cookie.
 */
export const logout = asyncHandler(async (req, res) => {
  clearAuthCookie(res);

  return res.status(200).json({
    status: 'success',
    message: 'Logged out successfully',
  });
});

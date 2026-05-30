/**
 * Authentication Middleware - JWT verification + role-based access
 * 
 * Provides:
 * - authenticate: Verifies JWT token and attaches user to request
 * - optionalAuth: Attaches user if valid token exists, doesn't block otherwise
 * - requireRole: Restricts access to specific role(s)
 * - requireProfessorOrAdmin: Shortcut for professor/admin only routes
 * - requireMode: Restricts access based on platform mode (explorer/classroom)
 */

import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config/jwtSecret.js';

const getSecret = getJwtSecret;

const VALID_ROLES = new Set(['explorer', 'student', 'professor', 'admin']);
const VALID_MODES = new Set(['explorer', 'classroom']);

/**
 * Extract Bearer token from Authorization header
 */
const extractBearerToken = (authHeader) => {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return null;
  return parts[1].trim() || null;
};

/**
 * Decode and validate JWT payload structure
 */
const decodeAndValidate = (token) => {
  const decoded = jwt.verify(token, getSecret());

  // Validate required fields
  if (!decoded.id || !decoded.email) {
    throw new jwt.JsonWebTokenError('Token missing required fields (id, email).');
  }

  // Validate role
  const role = decoded.role || 'explorer';
  if (!VALID_ROLES.has(role)) {
    throw new jwt.JsonWebTokenError(`Invalid role in token: ${role}`);
  }

  // Validate mode
  const mode = decoded.mode || 'explorer';
  if (!VALID_MODES.has(mode)) {
    throw new jwt.JsonWebTokenError(`Invalid mode in token: ${mode}`);
  }

  return {
    id: decoded.id,
    email: decoded.email,
    role,
    mode,
    username: decoded.username || null,
  };
};

/**
 * Middleware: Verify JWT token (required)
 * Blocks request if no valid token is provided.
 */
export const authenticate = (req, res, next) => {
  try {
    const token = extractBearerToken(req.headers.authorization);

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication token required.',
      });
    }

    req.user = decodeAndValidate(token);
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({
        success: false,
        message: 'Token expired. Please log in again.',
        code: 'TOKEN_EXPIRED',
      });
    }

    if (error instanceof jwt.JsonWebTokenError) {
      return res.status(401).json({
        success: false,
        message: 'Invalid token.',
        code: 'TOKEN_INVALID',
      });
    }

    console.error('[Auth Middleware Error]:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Authentication error.',
    });
  }
};

/**
 * Middleware: Optional auth
 * Attaches user if a valid token exists, but doesn't block if missing or invalid.
 * Useful for routes that work differently for authenticated vs anonymous users.
 */
export const optionalAuth = (req, res, next) => {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (token) {
      req.user = decodeAndValidate(token);
    }
  } catch {
    // Silently ignore — request proceeds without user context
    req.user = null;
  }

  next();
};

/**
 * Middleware Factory: Require specific role(s)
 * Usage: requireRole('professor', 'admin')
 */
export const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
        requiredRoles: allowedRoles,
        currentRole: req.user.role,
      });
    }

    next();
  };
};

/**
 * Middleware: Require professor or admin role
 */
export const requireProfessorOrAdmin = (req, res, next) => {
  return requireRole('professor', 'admin')(req, res, next);
};

/**
 * Middleware Factory: Require specific platform mode
 * Usage: requireMode('classroom')
 */
export const requireMode = (...allowedModes) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
    }

    if (!allowedModes.includes(req.user.mode)) {
      return res.status(403).json({
        success: false,
        message: `This resource requires mode: ${allowedModes.join(' or ')}.`,
        requiredModes: allowedModes,
        currentMode: req.user.mode,
      });
    }

    next();
  };
};

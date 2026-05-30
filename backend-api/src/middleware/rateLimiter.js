/**
 * Rate Limiter Middleware
 * 
 * Provides:
 * - General rate limiter for all routes
 * - Strict limiter for auth endpoints (login/register) to prevent brute force
 */

import rateLimit from 'express-rate-limit';

// General API rate limiter
export const rateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // 100 requests per window per IP
    message: {
        success: false,
        message: 'Too many requests from this IP, please try again later.',
        code: 'RATE_LIMITED',
    },
    standardHeaders: true,
    legacyHeaders: false,
});

// Strict rate limiter for authentication endpoints
// Prevents brute-force attacks on login/register
export const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 15, // 15 auth attempts per window per IP
    message: {
        success: false,
        message: 'Too many authentication attempts. Please wait 15 minutes before trying again.',
        code: 'AUTH_RATE_LIMITED',
    },
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true, // Don't count successful logins
});

// Explorer rate limiter: 5 analyses per hour
export const explorerRateLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 5,
    message: {
        success: false,
        message: 'Limite atteinte : 5 analyses par heure en mode gratuit. Connectez-vous pour lever cette limite.',
        code: 'EXPLORER_RATE_LIMITED',
    },
    standardHeaders: true,
    legacyHeaders: false,
    // We only apply this to unauthenticated requests
    skip: (req) => !!req.user,
});

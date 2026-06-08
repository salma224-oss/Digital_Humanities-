/**
 * Authentication Routes - Register, Login, Profile, Refresh, Logout
 * 
 * POST /api/auth/register  - Create a new account
 * POST /api/auth/login     - Sign in with credentials
 * GET  /api/auth/me         - Get current user profile (requires auth)
 * POST /api/auth/refresh    - Refresh access token (requires auth)
 * POST /api/auth/logout     - Logout (client-side token removal)
 * PATCH /api/auth/profile   - Update profile (requires auth)
 */

import '../config/env.js';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../db/index.js';
import { authenticate } from '../middleware/auth.js';
import { sendVerificationEmail } from '../services/email.js';
import { getJwtSecret } from '../config/jwtSecret.js';

const router = express.Router();

// ─── Configuration ───────────────────────────────────────────────
const getSecret = getJwtSecret;

const ACCESS_TOKEN_EXPIRES = '24h';
const REFRESH_TOKEN_EXPIRES = '7d';
const BCRYPT_ROUNDS = 12;

const ALLOWED_ROLES = new Set(['explorer', 'student', 'professor', 'admin']);
const ALLOWED_MODES = new Set(['explorer', 'classroom']);

const VERIFIED_ACADEMIC_DOMAINS = [
  // ── Universités marocaines (domaine principal *.ac.ma) ───────────────────
  'ac.ma',           // catch-all : tout domaine *.ac.ma est académique marocain
  // Universités publiques
  'um5.ac.ma',       // Université Mohammed V — Rabat
  'ump.ac.ma',       // Université Mohammed Premier — Oujda
  'usmba.ac.ma',     // Université Sidi Mohammed Ben Abdellah — Fès
  'uca.ac.ma',       // Université Cadi Ayyad — Marrakech
  'uh2c.ac.ma',      // Université Hassan II — Casablanca
  'univh2c.ac.ma',
  'usms.ac.ma',      // Université Sultan Moulay Slimane — Béni Mellal
  'uit.ac.ma',       // Université Ibn Tofail — Kénitra
  'umi.ac.ma',       // Université Moulay Ismail — Meknès
  'uae.ac.ma',       // Université Abdelmalek Essaâdi — Tétouan
  'ucd.ac.ma',       // Université Chouaib Doukkali — El Jadida
  'uiz.ac.ma',       // Université Ibn Zohr — Agadir
  'ucar.ac.ma',      // Université Charif Idrissi — Kénitra
  'ui.ac.ma',        // Université internationale — Agadir
  // Grandes écoles & instituts marocains
  'inpt.ac.ma',      // Institut National des Postes et Télécommunications
  'enim.ac.ma',      // École Nationale d'Industrie Minérale
  'enset.ac.ma',     // École Normale Supérieure de l'Enseignement Technique
  'ehtp.ac.ma',      // École Hassania des Travaux Publics
  'emines.ma',       // École des Mines et de l'Énergie
  'ensam.ma',        // École Nationale Supérieure d'Arts et Métiers
  'emi.ac.ma',       // École Mohammadia d'Ingénieurs
  'supmti.ac.ma',    // Sup'MTI
  'iscae.ac.ma',     // ISCAE
  'apesa.ac.ma',     // APESA
  // Sous-domaines étudiants marocains courants
  'etu.um5.ac.ma',
  'etu.usmba.ac.ma',
  'etu.uca.ac.ma',
  'etu.uh2c.ac.ma',
  'student.um5.ac.ma',
  'edu.umi.ac.ma',
  // ── Universités françaises ───────────────────────────────────────────────
  'univ-paris.fr', 'univ-lyon.fr', 'univ-strasbourg.fr', 'univ-bordeaux.fr',
  'univ-rennes.fr', 'univ-toulouse.fr', 'univ-montpellier.fr', 'univ-nantes.fr',
  'univ-lille.fr', 'univ-marseille.fr', 'univ-cotedazur.fr', 'sorbonne-universite.fr',
  'uvsq.fr', 'univ-evry.fr', 'univ-paris-saclay.fr', 'univ-amu.fr',
  'etu.univ-paris.fr', 'etu.univ-lyon.fr', 'etu.univ-strasbourg.fr',
  'etu.umontpellier.fr', 'etu.u-bordeaux.fr', 'etu.univ-rennes.fr',
  'ac-paris.fr', 'ac-lyon.fr', 'ac-strasbourg.fr', 'ac-bordeaux.fr',
  'cnrs.fr', 'inserm.fr', 'cea.fr', 'inrae.fr', 'ird.fr',
  // ── Domaines internationaux génériques ──────────────────────────────────
  'edu', 'ac.uk', 'ac.au', 'ac.nz', 'edu.au', 'edu.nz',
];

const isVerifiedAcademicDomain = (email) => {
  const domain = email.split('@')[1]?.toLowerCase();
  if (!domain) return false;
  return VERIFIED_ACADEMIC_DOMAINS.some(verified => 
    domain === verified || domain.endsWith('.' + verified)
  );
};

// ─── Helpers ─────────────────────────────────────────────────────
const normalizeEmail = (email) => String(email || '').trim().toLowerCase();
const normalizeText = (value) => String(value || '').trim();
const isDatabaseUnavailable = (error) => error?.code === 'DATABASE_UNAVAILABLE';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,50}$/;

const ACADEMIC_RULES = [
  // ── Maroc : sous-domaines étudiants (priorité haute) ─────────────────────
  { pattern: /@etu\./,     role: 'student' },   // etu.{univ}.ac.ma
  { pattern: /@etud\./,    role: 'student' },   // etud.{univ}.ac.ma
  { pattern: /@student\./, role: 'student' },
  { pattern: /@eleve\./,   role: 'student' },
  { pattern: /@edu\./,     role: 'student' },   // edu.umi.ac.ma
  // ── Maroc : domaines principaux → professeur par défaut ──────────────────
  { pattern: /\.ac\.ma$/,  role: 'professor' }, // tout *.ac.ma non étudiant
  { pattern: /@emines\.ma$/, role: 'professor' },
  { pattern: /@ensam\.ma$/, role: 'professor' },
  // ── France ───────────────────────────────────────────────────────────────
  { pattern: /@etu\.univ-.*\.fr$/, role: 'student' },
  { pattern: /@eleve\.ac-.*\.fr$/, role: 'student' },
  { pattern: /@univ-.*\.fr$/,     role: 'professor' },
  { pattern: /@ac-.*\.fr$/,       role: 'professor' },
  { pattern: /@.*\.gouv\.fr$/,    role: 'professor' },
  // ── International ────────────────────────────────────────────────────────
  { pattern: /\.edu$/,       role: 'professor' },
  { pattern: /\.ac\./,       role: 'professor' },
  { pattern: /\.edu\./,      role: 'professor' },
  { pattern: /student\./,    role: 'student' },
  { pattern: /university\./, role: 'professor' },
  { pattern: /college\./,    role: 'professor' },
  { pattern: /research\./,   role: 'professor' },
];

// ─── Exceptions individuelles ────────────────────────────────────────────────
// Emails spécifiques qui reçoivent un rôle particulier
// indépendamment de leur domaine (utile pour les démonstrations PFE)
const ROLE_EXCEPTIONS = {
  'salmaoulk18@gmail.com': 'professor',
};

const detectRoleFromEmail = (email) => {
  const normalized = email.toLowerCase().trim();

  // Vérifier les exceptions individuelles en priorité
  if (ROLE_EXCEPTIONS[normalized]) {
    return ROLE_EXCEPTIONS[normalized];
  }

  // Non-academic emails → explorer role.
  // Academic emails are still classified into student/professor below.
  if (!isVerifiedAcademicDomain(email)) {
    return 'explorer';
  }
  for (const rule of ACADEMIC_RULES) {
    if (rule.pattern.test(normalized)) {
      return rule.role;
    }
  }
  return 'professor';
};

const sanitizeUser = (user) => ({
  id: user.id,
  email: user.email,
  username: user.username,
  fullName: user.full_name || user.fullName,
  role: user.role,
  institution: user.institution,
  avatarUrl: user.avatar_url || user.avatarUrl || null,
  preferredMode: user.preferred_mode || user.preferredMode || 'explorer',
  createdAt: user.created_at || user.createdAt,
  updatedAt: user.updated_at || user.updatedAt,
});

const generateAccessToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      mode: user.preferred_mode || user.preferredMode || 'explorer',
    },
    getSecret(),
    { expiresIn: ACCESS_TOKEN_EXPIRES }
  );
};

const generateRefreshToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      type: 'refresh',
    },
    getSecret(),
    { expiresIn: REFRESH_TOKEN_EXPIRES }
  );
};

// ─── POST /register ──────────────────────────────────────────────
router.post('/register', async (req, res) => {
  try {
    const { email, password, username, fullName, role, institution, preferredMode } = req.body || {};

    // Normalize inputs
    const normalizedEmail = normalizeEmail(email);
    const normalizedUsername = normalizeText(username);
    const normalizedFullName = normalizeText(fullName);
    const normalizedInstitution = normalizeText(institution);
    const normalizedRole = normalizeText(role) || 'explorer';
    const normalizedPreferredMode = normalizeText(preferredMode) || 'explorer';

    // ── Validation ──
    const errors = [];

    if (!normalizedEmail) {
      errors.push('Email is required.');
    } else if (!EMAIL_REGEX.test(normalizedEmail)) {
      errors.push('Invalid email format.');
    }

    if (!normalizedUsername) {
      errors.push('Username is required.');
    } else if (!USERNAME_REGEX.test(normalizedUsername)) {
      errors.push('Username must be 3-50 characters (letters, numbers, _ . - only).');
    }

    if (!password) {
      errors.push('Password is required.');
    } else if (String(password).length < 6) {
      errors.push('Password must be at least 6 characters.');
    }

    // ── Automatic Role Detection ──
    // L'inscription avec mot de passe → toujours mode explorer
    // Le classroom n'est accessible que via magic-link (vérification stricte)
    let finalRole = detectRoleFromEmail(normalizedEmail);
    
    // Pour inscription normale (password), forcer mode explorer
    // Le role peut être detected pour info, mais le mode sera toujours explorer
    if (normalizedPreferredMode !== 'classroom') {
      // Mode explorer demandé explicitement - OK
    } else {
      // Classroom demandé via inscription password → refuser
      return res.status(403).json({
        success: false,
        message: 'Le mode Classroom nécessite une vérification par email académique. Utilisez le magic-link.',
        code: 'CLASSROOM_REQUIRES_VERIFICATION',
      });
    }

    const isVerifiedDomain = isVerifiedAcademicDomain(normalizedEmail);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: errors[0],
        errors,
      });
    }

    // ── Hash password ──
    const passwordHash = await bcrypt.hash(String(password), BCRYPT_ROUNDS);

    // ── Check uniqueness ──
    const existingUser = await query(
      'SELECT id, email, username FROM users WHERE email = $1 OR username = $2',
      [normalizedEmail, normalizedUsername]
    );

    if (existingUser.rows.length > 0) {
      const existing = existingUser.rows[0];
      if (existing.email === normalizedEmail) {
        return res.status(409).json({
          success: false,
          message: 'This email is already registered.',
        });
      }
      return res.status(409).json({
        success: false,
        message: 'This username is already taken.',
      });
    }

    // ── Create user ──
    const result = await query(
      `INSERT INTO users (email, username, full_name, password_hash, role, institution, preferred_mode)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        normalizedEmail,
        normalizedUsername,
        normalizedFullName || normalizedUsername,
        passwordHash,
        finalRole,
        normalizedInstitution || null,
        normalizedPreferredMode,
      ]
    );

    const user = result.rows[0];

    // ── Generate tokens ──
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    // ── Update last_login_at ──
    await query('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1', [user.id]).catch(() => {});

    const isAcademicEmail = isVerifiedAcademicDomain(normalizedEmail);
    const response = {
      success: true,
      user: sanitizeUser(user),
      token: accessToken,
      refreshToken,
      expiresIn: ACCESS_TOKEN_EXPIRES,
    };

    // Hint for academic email users
    if (isAcademicEmail) {
      response.hint = {
        message: 'Votre email académique vous donne accès au mode Classroom via magic-link.',
        action: 'POST /api/auth/magic-link',
      };
    }

    return res.status(201).json(response);
  } catch (error) {
    if (isDatabaseUnavailable(error)) {
      return res.status(503).json({
        success: false,
        message: 'Database unavailable. Please configure PostgreSQL.',
        code: 'DATABASE_UNAVAILABLE',
      });
    }

    // Handle unique constraint violation from DB (race condition)
    if (error?.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'This email or username is already taken.',
      });
    }

    // Handle missing column error
    if (error?.message?.includes('verification_code')) {
      console.error('[Auth Register Error]: Database needs migration. Run init.sql again.');
      return res.status(500).json({ 
        success: false, 
        message: 'Database schema missing columns. Please contact admin.',
        code: 'SCHEMA_MISMATCH'
      });
    }

    console.error('[Auth Register Error]:', error.message, error.stack);
    return res.status(500).json({ success: false, message: 'Erreur serveur: ' + error.message });
  }
});

// ─── POST /login ─────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const identifier = String(email || '').trim(); // Can be email or username
    const normalizedPassword = String(password || '');

    if (!identifier || !normalizedPassword) {
      return res.status(400).json({
        success: false,
        message: 'Email/username and password are required.',
      });
    }

    // Find user by email (case-insensitive) or username (exact or case-insensitive)
    const result = await query(
      'SELECT * FROM users WHERE email = $1 OR username = $2 OR LOWER(username) = LOWER($2)',
      [identifier.toLowerCase(), identifier]
    );
    const user = result.rows[0];

    // DEBUG (temporary) — see exactly why a login fails
    console.log(`[LOGIN ATTEMPT] identifier="${identifier}" → user_found=${!!user}`);
    if (user) {
      const hashPrefix = (user.password_hash || '').slice(0, 12);
      console.log(`               role=${user.role}  is_active=${user.is_active}  hash_prefix="${hashPrefix}…"`);
    }

    if (!user) {
      console.log(`[LOGIN FAIL] Aucun utilisateur trouvé pour "${identifier}"`);
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials.',
      });
    }

    // Check account status
    const isPendingVerification = user.password_hash?.startsWith('PENDING_VERIFICATION_');
    const isMagicLinkOnly = user.password_hash?.startsWith('EMAIL_VERIFIED_');
    const hasRealPassword = user.password_hash
      && !isPendingVerification
      && !isMagicLinkOnly
      && user.password_hash.startsWith('$2');  // bcrypt hashes start with $2a$/$2b$/$2y$

    if (user.is_active === false && !isPendingVerification) {
      return res.status(403).json({
        success: false,
        message: 'Account is deactivated. Please contact support.',
        code: 'ACCOUNT_INACTIVE',
      });
    }

    // Account waiting for email verification — needs to verify before logging in
    if (isPendingVerification) {
      return res.status(403).json({
        success: false,
        message: 'Veuillez vérifier votre email avec le code de vérification.',
        code: 'EMAIL_VERIFICATION_REQUIRED',
      });
    }

    // Account was created via magic-link and has no password set yet — direct user to the right tab
    if (isMagicLinkOnly) {
      return res.status(403).json({
        success: false,
        message: 'Ce compte a été créé avec le lien magique. Veuillez utiliser l\'onglet « Email académique » pour vous connecter, ou définir un mot de passe depuis vos paramètres.',
        code: 'MAGIC_LINK_ONLY',
      });
    }

    // Defensive — somehow no real password
    if (!hasRealPassword) {
      return res.status(403).json({
        success: false,
        message: 'Aucun mot de passe n\'est défini pour ce compte. Utilisez la connexion par email académique.',
        code: 'NO_PASSWORD_SET',
      });
    }

    // Verify password
    const isMatch = await bcrypt.compare(normalizedPassword, user.password_hash);
    console.log(`[LOGIN] bcrypt.compare("${normalizedPassword.replace(/./g, '*')}" len=${normalizedPassword.length}, "${user.password_hash.slice(0,15)}…") → ${isMatch}`);
    if (!isMatch) {
      console.log(`[LOGIN FAIL] Mot de passe incorrect pour ${user.email}`);
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials.',
      });
    }
    // Appliquer les exceptions de rôle individuelles
    // (surcharge le rôle stocké en DB pour les comptes de démonstration)
    if (ROLE_EXCEPTIONS[user.email?.toLowerCase()]) {
      user.role = ROLE_EXCEPTIONS[user.email.toLowerCase()];
      user.preferred_mode = 'classroom';
      console.log(`[LOGIN] Exception rôle appliquée : ${user.email} → ${user.role}`);
    }

    console.log(`[LOGIN OK] ${user.email} (${user.role})`);

    // Generate tokens
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    // Update last_login_at
    await query('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1', [user.id]).catch(() => {});

    // Check if user has academic email but is in explorer mode
    const isAcademicEmail = isVerifiedAcademicDomain(user.email);
    const response = {
      success: true,
      user: sanitizeUser(user),
      token: accessToken,
      refreshToken,
      expiresIn: ACCESS_TOKEN_EXPIRES,
    };

    // Add hint for academic users in explorer mode
    if (isAcademicEmail && user.preferred_mode === 'explorer') {
      response.hint = {
        message: 'Vous avez une adresse email académique. Utilisez le magic-link pour accéder au mode Classroom.',
        action: 'POST /api/auth/magic-link',
      };
    }

    return res.json(response);
  } catch (error) {
    if (isDatabaseUnavailable(error)) {
      return res.status(503).json({
        success: false,
        message: 'Database unavailable. Please connect backend to PostgreSQL.',
        code: 'DATABASE_UNAVAILABLE',
      });
    }

    console.error('[Auth Login Error]:', error.message, error.stack);
    return res.status(500).json({ success: false, message: 'Erreur serveur: ' + error.message });
  }
});

// ─── GET /me ─────────────────────────────────────────────────────
router.get('/me', authenticate, async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'User not found in token.',
      });
    }

    // Get fresh user data from database
    const result = await query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    const user = result.rows[0];

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User not found.',
        code: 'USER_NOT_FOUND',
      });
    }

    if (user.is_active === false) {
      return res.status(403).json({
        success: false,
        message: 'Account deactivated.',
        code: 'ACCOUNT_INACTIVE',
      });
    }

    // Refresh access token
    const accessToken = generateAccessToken(user);

    return res.json({
      success: true,
      user: sanitizeUser(user),
      token: accessToken,
      expiresIn: ACCESS_TOKEN_EXPIRES,
    });
  } catch (error) {
    if (isDatabaseUnavailable(error)) {
      return res.status(503).json({
        success: false,
        message: 'Database unavailable.',
        code: 'DATABASE_UNAVAILABLE',
      });
    }

    console.error('[Auth Me Error]:', error);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
});

// ─── POST /refresh ───────────────────────────────────────────────
router.post('/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body || {};

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: 'Refresh token is required.',
      });
    }

    // Verify refresh token
    let decoded;
    try {
      decoded = jwt.verify(refreshToken, getSecret());
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        return res.status(401).json({
          success: false,
          message: 'Refresh token expired. Please log in again.',
          code: 'REFRESH_TOKEN_EXPIRED',
        });
      }
      return res.status(401).json({
        success: false,
        message: 'Invalid refresh token.',
        code: 'REFRESH_TOKEN_INVALID',
      });
    }

    if (decoded.type !== 'refresh') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token type.',
      });
    }

    // Get user from DB
    const result = await query('SELECT * FROM users WHERE id = $1', [decoded.id]);
    const user = result.rows[0];

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User not found.',
      });
    }

    if (user.is_active === false) {
      return res.status(403).json({
        success: false,
        message: 'Account deactivated.',
        code: 'ACCOUNT_INACTIVE',
      });
    }

    // Generate new tokens
    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);

    return res.json({
      success: true,
      user: sanitizeUser(user),
      token: newAccessToken,
      refreshToken: newRefreshToken,
      expiresIn: ACCESS_TOKEN_EXPIRES,
    });
  } catch (error) {
    if (isDatabaseUnavailable(error)) {
      return res.status(503).json({
        success: false,
        message: 'Database unavailable.',
        code: 'DATABASE_UNAVAILABLE',
      });
    }

    console.error('[Auth Refresh Error]:', error);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
});

// ─── PATCH /profile ──────────────────────────────────────────────
router.patch('/profile', authenticate, async (req, res) => {
  try {
    const userId = req.user.id;
    const { fullName, institution, preferredMode, avatarUrl } = req.body || {};

    const updates = [];
    const values = [];
    let paramIdx = 1;

    if (fullName !== undefined) {
      updates.push(`full_name = $${paramIdx++}`);
      values.push(normalizeText(fullName));
    }

    if (institution !== undefined) {
      updates.push(`institution = $${paramIdx++}`);
      values.push(normalizeText(institution) || null);
    }

    if (preferredMode !== undefined) {
      if (!ALLOWED_MODES.has(preferredMode)) {
        return res.status(400).json({
          success: false,
          message: `Invalid mode. Allowed: ${Array.from(ALLOWED_MODES).join(', ')}`,
        });
      }
      updates.push(`preferred_mode = $${paramIdx++}`);
      values.push(preferredMode);
    }

    if (avatarUrl !== undefined) {
      updates.push(`avatar_url = $${paramIdx++}`);
      values.push(avatarUrl || null);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No fields to update.',
      });
    }

    values.push(userId);

    await query(
      `UPDATE users SET ${updates.join(', ')} WHERE id = $${paramIdx}`,
      values
    );

    const result = await query('SELECT * FROM users WHERE id = $1', [userId]);
    const user = result.rows[0];

    // Generate fresh token with updated data
    const accessToken = generateAccessToken(user);

    return res.json({
      success: true,
      user: sanitizeUser(user),
      token: accessToken,
    });
  } catch (error) {
    if (isDatabaseUnavailable(error)) {
      return res.status(503).json({
        success: false,
        message: 'Database unavailable.',
        code: 'DATABASE_UNAVAILABLE',
      });
    }

    console.error('[Auth Profile Error]:', error);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
});

// ─── POST /magic-link ────────────────────────────────────────────
// Send verification email to academic email address
router.post('/magic-link', async (req, res) => {
  try {
    const { email } = req.body || {};
    
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email requis.' });
    }

    const normalizedEmail = normalizeEmail(email);

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Format email invalide.' });
    }

    // Check domain — in dev mode allow any email for testing
    const isVerifiedDomain = isVerifiedAcademicDomain(normalizedEmail);
    const isDevMode = process.env.NODE_ENV !== 'production';
    if (!isVerifiedDomain && !isDevMode) {
      return res.status(403).json({
        success: false,
        message: 'Domaine académique non vérifié.',
        code: 'DOMAIN_NOT_VERIFIED',
        hint: 'Utilisez une adresse email institutionnelle (université, école, laboratoire de recherche).'
      });
    }
    if (!isVerifiedDomain && isDevMode) {
      console.warn(`[DEV] Email non-académique accepté pour test: ${normalizedEmail}`);
    }

    // Generate verification token (JWT)
    const verificationToken = jwt.sign(
      { email: normalizedEmail, type: 'email_verification' },
      getSecret(),
      { expiresIn: '24h' }
    );

    // Create verification link
    const verificationLink = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/verify-email?token=${verificationToken}`;
    const username = normalizedEmail.split('@')[0];

    // Send verification email
    const emailResult = await sendVerificationEmail(normalizedEmail, verificationLink, username);

    if (!emailResult.success) {
      console.error('[Email] Failed to send:', emailResult.error);
      return res.status(500).json({
        success: false,
        message: 'Erreur lors de l\'envoi de l\'email de vérification.'
      });
    }

    console.log(`[EMAIL VERIFICATION] Email sent to: ${normalizedEmail}`);

    // Check if user already exists
    let userExists = false;
    try {
      const result = await query('SELECT id, email_verified FROM users WHERE email = $1', [normalizedEmail]);
      userExists = result.rows.length > 0;
    } catch (e) {
      // Table may not exist
    }

    const message = userExists
      ? 'Un lien de vérification a été envoyé à votre adresse email académique.'
      : 'Un lien de vérification a été envoyé à votre adresse email académique. Cliquez-le pour créer votre compte.';

    const isDev = process.env.NODE_ENV !== 'production';

    return res.json({
      success: true,
      message,
      // In dev: expose link so it can be clicked directly from the UI without a real inbox
      ...(isDev && { mockLink: verificationLink }),
      // Also expose Ethereal preview URL if email was captured by test transport
      ...(isDev && emailResult.previewUrl && { previewUrl: emailResult.previewUrl }),
    });
  } catch (error) {
    console.error('[Magic Link Error]:', error.message, error.stack);
    return res.status(500).json({ success: false, message: 'Erreur: ' + error.message });
  }
});

// ─── GET /verify-email ───────────────────────────────────────────
// Verify email and create account
router.get('/verify-email', async (req, res) => {
  try {
    const { token } = req.query;

    if (!token) {
      return res.status(400).json({ success: false, message: 'Token manquant.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, getSecret());
    } catch (err) {
      return res.status(401).json({ success: false, message: 'Lien de vérification invalide ou expiré.' });
    }

    if (decoded.type !== 'email_verification') {
      return res.status(401).json({ success: false, message: 'Token invalide.' });
    }

    const normalizedEmail = decoded.email;
    const role = detectRoleFromEmail(normalizedEmail);
    const username = normalizedEmail.split('@')[0];

    // Check if user already exists
    let user = null;
    try {
      const result = await query('SELECT * FROM users WHERE email = $1', [normalizedEmail]);
      if (result.rows.length > 0) {
        user = result.rows[0];
      }
    } catch (e) {
      // Table may not exist
    }

    if (user) {
      // Update existing user
      try {
        await query(
          `UPDATE users SET email_verified = true, is_active = true, role = $1, preferred_mode = 'classroom' WHERE id = $2`,
          [role, user.id]
        );
      } catch (e) {
        // Columns may not exist
      }
      
      // Generate tokens
      const accessToken = generateAccessToken({...user, role, preferred_mode: 'classroom'});
      const refreshToken = generateRefreshToken({...user, id: user.id});

      return res.json({
        success: true,
        message: 'Email vérifié ! Vous pouvez maintenant accéder au Classroom.',
        user: sanitizeUser({...user, role, preferred_mode: 'classroom'}),
        token: accessToken,
        refreshToken,
        expiresIn: ACCESS_TOKEN_EXPIRES,
        redirectUrl: '/classroom'
      });
    } else {
      // Create new user
      const passwordHash = 'EMAIL_VERIFIED_' + Date.now();
      
      let newUser = null;
      try {
        const result = await query(
          `INSERT INTO users (email, username, full_name, password_hash, role, preferred_mode, is_active, email_verified)
           VALUES ($1, $2, $3, $4, $5, 'classroom', true, true) RETURNING *`,
          [normalizedEmail, username, username, passwordHash, role]
        );
        newUser = result.rows[0];
      } catch (insertError) {
        console.log('DB insert failed, using fallback');
      }

      const finalUser = newUser || {
        id: 'verified-' + Date.now(),
        email: normalizedEmail,
        username,
        role,
        preferred_mode: 'classroom',
        full_name: username,
        is_active: true,
        email_verified: true,
      };

      // Generate tokens
      const accessToken = generateAccessToken(finalUser);
      const refreshToken = generateRefreshToken(finalUser);

      return res.json({
        success: true,
        message: 'Compte créé et email vérifié ! Bienvenue sur Temporal Atlas.',
        user: sanitizeUser(finalUser),
        token: accessToken,
        refreshToken,
        expiresIn: ACCESS_TOKEN_EXPIRES,
        redirectUrl: '/classroom'
      });
    }
  } catch (error) {
    console.error('[Verify Email Error]:', error.message, error.stack);
    return res.status(500).json({ success: false, message: 'Erreur: ' + error.message });
  }
});

// ─── POST /verify-code ────────────────────────────────────────────
router.post('/verify-code', async (req, res) => {
  try {
    const { email, code } = req.body || {};

    if (!email || !code) {
      return res.status(400).json({ success: false, message: 'Email et code requis.' });
    }

    const normalizedEmail = normalizeEmail(email);
    const result = await query(
      `SELECT id, email, username, full_name, role, institution, preferred_mode, avatar_url, 
              verification_code, verification_code_expires, is_active, created_at, updated_at
       FROM users WHERE email = $1`,
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Aucun compte trouvé pour cet email.' });
    }

    const user = result.rows[0];

    // Check if already verified
    if (user.is_active && user.email_verified) {
      // Just login
      const accessToken = generateAccessToken(user);
      const refreshToken = generateRefreshToken(user);
      return res.json({
        success: true,
        user: sanitizeUser(user),
        token: accessToken,
        refreshToken,
        expiresIn: ACCESS_TOKEN_EXPIRES,
        message: 'Connexion réussie.',
      });
    }

    // Verify code
    if (!user.verification_code || user.verification_code !== code) {
      return res.status(401).json({ success: false, message: 'Code de vérification invalide.' });
    }

    if (new Date(user.verification_code_expires) < new Date()) {
      return res.status(401).json({ success: false, message: 'Code expiré. Demandez un nouveau code.', code: 'CODE_EXPIRED' });
    }

    // Activate user and clear verification code
    await query(
      `UPDATE users SET is_active = true, email_verified = true, verification_code = NULL, 
       verification_code_expires = NULL, last_login_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [user.id]
    );

    // Get updated user
    const updatedResult = await query('SELECT * FROM users WHERE id = $1', [user.id]);
    const updatedUser = updatedResult.rows[0];

    const accessToken = generateAccessToken(updatedUser);
    const refreshToken = generateRefreshToken(updatedUser);

    return res.json({
      success: true,
      user: sanitizeUser(updatedUser),
      token: accessToken,
      refreshToken,
      expiresIn: ACCESS_TOKEN_EXPIRES,
      message: 'Email vérifié avec succès. Bienvenue sur Temporal Atlas!',
    });
  } catch (error) {
    if (isDatabaseUnavailable(error)) {
      return res.status(503).json({ success: false, message: 'Database unavailable.', code: 'DATABASE_UNAVAILABLE' });
    }
    console.error('[Auth Verify Code Error]:', error);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
});

// ─── POST /resend-code ─────────────────────────────────────────────
router.post('/resend-code', async (req, res) => {
  try {
    const { email } = req.body || {};
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail) {
      return res.status(400).json({ success: false, message: 'Email requis.' });
    }

    const result = await query('SELECT id, verification_code_expires FROM users WHERE email = $1', [normalizedEmail]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Aucun compte en attente de vérification.' });
    }

    // Rate limiting: can only request new code after 60 seconds
    const expiresAt = new Date(result.rows[0].verification_code_expires);
    const now = new Date();
    const timeSinceExpiry = now - expiresAt;
    
    if (timeSinceExpiry < 60000 && expiresAt > now) {
      return res.status(429).json({ 
        success: false, 
        message: 'Veuillez attendre avant de demander un nouveau code.',
        retryAfter: 60 - Math.floor(timeSinceExpiry / 1000)
      });
    }

    // Generate new code
    const newCode = Math.floor(100000 + Math.random() * 900000).toString();
    const newExpiry = new Date(Date.now() + 10 * 60 * 1000);

    await query(
      'UPDATE users SET verification_code = $1, verification_code_expires = $2 WHERE id = $3',
      [newCode, newExpiry, result.rows[0].id]
    );

    console.log(`[NEW VERIFICATION CODE] Code for ${normalizedEmail}: ${newCode}`);

    return res.json({
      success: true,
      message: 'Nouveau code envoyé.',
      mockCode: process.env.NODE_ENV === 'production' ? undefined : newCode,
    });
  } catch (error) {
    console.error('[Auth Resend Code Error]:', error);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
});

// ─── GET /verify ─────────────────────────────────────────────────
router.get('/verify', async (req, res) => {
  try {
    const { token } = req.query;

    if (!token) {
      return res.status(400).json({ success: false, message: 'Token manquant.' });
    }

    const decoded = jwt.verify(token, getSecret());
    if (decoded.type !== 'magic_link') {
      return res.status(401).json({ success: false, message: 'Token invalide.' });
    }

    const email = decoded.email;

    // Check if user exists, if not, create them (auto-register)
    let result = await query('SELECT * FROM users WHERE email = $1', [email]);
    let user = result.rows[0];

    if (!user) {
      const username = email.split('@')[0];
      const role = detectRoleFromEmail(email);
      const insertResult = await query(
        `INSERT INTO users (email, username, full_name, password_hash, role, preferred_mode)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [email, username, username, 'PASSWORDLESS_' + Math.random(), role, 'classroom']
      );
      user = insertResult.rows[0];
    }

    // Generate real access/refresh tokens
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    return res.json({
      success: true,
      user: sanitizeUser(user),
      token: accessToken,
      refreshToken,
      expiresIn: ACCESS_TOKEN_EXPIRES,
    });
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({ success: false, message: 'Le lien a expiré.' });
    }
    console.error('[Auth Verify Error]:', error);
    return res.status(500).json({ success: false, message: 'Lien invalide ou expiré.' });
  }
});

// ─── POST /logout ────────────────────────────────────────────────
router.post('/logout', (_req, res) => {
  // Client should remove both access + refresh tokens from storage.
  // In production, we'd add the refresh token to a blacklist.
  return res.json({
    success: true,
    message: 'Logged out successfully.',
  });
});

export default router;

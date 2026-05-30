import '../config/env.js';
import express from 'express';
import { query } from '../db/index.js';
import { authenticate, requireRole, optionalAuth } from '../middleware/auth.js';

const router = express.Router();

// GET /api/sessions - List sessions accessible to user
router.get('/', authenticate, async (req, res) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.role;

    let sessions;

    if (userRole === 'admin') {
      // Admin sees all sessions with professor names
      sessions = await query(`
        SELECT
          s.*,
          u.username as professor_name
        FROM sessions s
        LEFT JOIN users u ON s.professor_id = u.id
        ORDER BY s.created_at DESC
      `);
    } else if (userRole === 'professor') {
      // Professor sees their own sessions
      sessions = await query(`
        SELECT
          s.*,
          u.username as professor_name
        FROM sessions s
        LEFT JOIN users u ON s.professor_id = u.id
        WHERE s.professor_id = $1
        ORDER BY s.created_at DESC
      `, [userId]);
    } else {
      // Students see sessions they're participating in
      sessions = await query(`
        SELECT DISTINCT
          s.*,
          u.username as professor_name
        FROM sessions s
        JOIN session_participants sp ON s.id = sp.session_id
        LEFT JOIN users u ON s.professor_id = u.id
        WHERE sp.user_id = $1
        ORDER BY s.created_at DESC
      `, [userId]);
    }

    res.json({
      success: true,
      sessions: sessions.rows
    });
  } catch (error) {
    // Handle demo mode or user not in database - return empty sessions
    const errorMsg = error.message || '';
    if (errorMsg.includes('invalid input syntax') || 
        errorMsg.includes('uuid') || 
        errorMsg.includes('relation') ||
        errorMsg.includes('does not exist')) {
      return res.json({
        success: true,
        sessions: [],
        isDemoMode: true
      });
    }
    console.error('[Sessions List Error]:', error.message, error.stack);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des sessions: ' + error.message
    });
  }
});

// POST /api/sessions - Create new session (professors and admins only)
router.post('/', authenticate, requireRole('professor', 'admin'), async (req, res) => {
  try {
    const { name, description, settings, niveau, matiere } = req.body || {};
    const professorId = req.user.id;
    const userRole = req.user.role;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Le nom de la session est requis.'
      });
    }

    const result = await query(
      `INSERT INTO sessions (name, description, professor_id, settings, niveau, matiere)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        name.trim(),
        description ? description.trim() : '',
        professorId,
        settings || {},
        niveau || null,
        matiere || null
      ]
    );

    const session = result.rows[0];

    res.status(201).json({
      success: true,
      session
    });
  } catch (error) {
    console.error('[Session Create Error]:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la création de la session.'
    });
  }
});

// GET /api/sessions/:id - Get session details
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const userRole = req.user.role;

    // Get session
    const sessionResult = await query(
      'SELECT * FROM sessions WHERE id = $1',
      [id]
    );

    if (sessionResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Session introuvable.'
      });
    }

    const session = sessionResult.rows[0];

    // Check access: owner professor, admin, or participant
    const isOwner = session.professor_id === userId;
    const isAdmin = userRole === 'admin';
    const isParticipant = await checkIfParticipant(id, userId);

    if (!isOwner && !isAdmin && !isParticipant) {
      return res.status(403).json({
        success: false,
        message: 'Accès refusé à cette session.'
      });
    }

    // Get participants (owner/admin only)
    let participants = null;
    if (isOwner || isAdmin) {
      const participantsResult = await query(`
        SELECT
          u.id, u.username, u.full_name, u.email, u.role,
          sp.joined_at, sp.role as participant_role
        FROM session_participants sp
        JOIN users u ON sp.user_id = u.id
        WHERE sp.session_id = $1
        ORDER BY sp.joined_at ASC
      `, [id]);
      participants = participantsResult.rows;
    }

    res.json({
      success: true,
      session: {
        ...session,
        participants
      }
    });
  } catch (error) {
    console.error('[Session Get Error]:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération de la session.'
    });
  }
});

// POST /api/sessions/:id/join - Join session
router.post('/:id/join', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Check session exists
    const sessionResult = await query('SELECT * FROM sessions WHERE id = $1', [id]);
    if (sessionResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Session introuvable.' });
    }

    // Check if already a participant
    const existingResult = await query(
      'SELECT 1 FROM session_participants WHERE session_id = $1 AND user_id = $2',
      [id, userId]
    );

    if (existingResult.rows.length > 0) {
      return res.status(400).json({ success: false, message: 'Déjà inscrit à cette session.' });
    }

    // Join session
    await query(
      'INSERT INTO session_participants (session_id, user_id, role) VALUES ($1, $2, $3)',
      [id, userId, 'student']
    );

    res.json({ success: true, message: 'Inscription réussie.' });
  } catch (error) {
    console.error('[Session Join Error]:', error);
    res.status(500).json({ success: false, message: 'Erreur lors de l\'inscription.' });
  }
});

// DELETE /api/sessions/:id/leave - Leave session
router.delete('/:id/leave', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    await query(
      'DELETE FROM session_participants WHERE session_id = $1 AND user_id = $2',
      [id, userId]
    );

    res.json({ success: true, message: 'Désinscription réussie.' });
  } catch (error) {
    console.error('[Session Leave Error]:', error);
    res.status(500).json({ success: false, message: 'Erreur lors de la désinscription.' });
  }
});

// PATCH /api/sessions/:id - Update session (only professor owner or admin)
router.patch('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, settings, shared_analysis } = req.body;

    const sessionResult = await query('SELECT * FROM sessions WHERE id = $1', [id]);
    if (sessionResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Session introuvable.' });
    }

    const session = sessionResult.rows[0];

    // Only owner or admin can update
    if (session.professor_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Seul le propriétaire ou un administrateur peut modifier cette session.'
      });
    }

    const updates = [];
    const values = [];
    let paramCount = 1;

    if (name !== undefined) {
      updates.push(`name = $${paramCount++}`);
      values.push(name);
    }
    if (description !== undefined) {
      updates.push(`description = $${paramCount++}`);
      values.push(description);
    }
    if (settings !== undefined) {
      updates.push(`settings = $${paramCount++}`);
      values.push(settings);
    }
    if (shared_analysis !== undefined) {
      // Keep latest for quick access
      updates.push(`shared_analysis = $${paramCount++}`);
      values.push(JSON.stringify(shared_analysis));
      // Append to history array (deduplicate by sharedAt on read)
      updates.push(`shared_analyses = COALESCE(shared_analyses, '[]'::jsonb) || $${paramCount++}::jsonb`);
      values.push(JSON.stringify([shared_analysis]));
    }

    if (updates.length === 0) {
      return res.status(400).json({ success: false, message: 'Aucune donnée à mettre à jour.' });
    }

    values.push(id);

    await query(
      `UPDATE sessions SET ${updates.join(', ')} WHERE id = $${paramCount}`,
      values
    );

    const updated = await query('SELECT * FROM sessions WHERE id = $1', [id]);

    res.json({
      success: true,
      session: updated.rows[0]
    });
  } catch (error) {
    console.error('[Session Update Error]:', error);
    res.status(500).json({ success: false, message: 'Erreur lors de la mise à jour.' });
  }
});

// DELETE /api/sessions/:id - Delete session (only owner or admin)
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const sessionResult = await query('SELECT * FROM sessions WHERE id = $1', [id]);
    if (sessionResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Session introuvable.' });
    }

    const session = sessionResult.rows[0];

    if (session.professor_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Seul le propriétaire ou un administrateur peut supprimer cette session.'
      });
    }

    await query('DELETE FROM session_participants WHERE session_id = $1', [id]);
    await query('DELETE FROM sessions WHERE id = $1', [id]);

    res.json({ success: true, message: 'Session supprimée.' });
  } catch (error) {
    console.error('[Session Delete Error]:', error);
    res.status(500).json({ success: false, message: 'Erreur lors de la suppression.' });
  }
});

// Helper: check if user is participant
const checkIfParticipant = async (sessionId, userId) => {
  try {
    const result = await query(
      'SELECT 1 FROM session_participants WHERE session_id = $1 AND user_id = $2',
      [sessionId, userId]
    );
    return result.rows.length > 0;
  } catch {
    return false;
  }
};

export default router;

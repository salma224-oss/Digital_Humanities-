import express from 'express';
import axios from 'axios';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { explorerRateLimiter } from '../middleware/rateLimiter.js';
import { query } from '../db/index.js';
import { optionalAuth } from '../middleware/auth.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
});

const router = express.Router();

const NLP_API_URL = process.env.NLP_API_URL || 'http://localhost:8000';

function nlpErrorResponse(error, res) {
  console.error('[Analysis Proxy Error]:', error.message);

  if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
    return res.status(503).json({
      success: false,
      message: 'Le service d\'analyse NLP est temporairement indisponible.',
      code: 'NLP_SERVICE_UNAVAILABLE',
    });
  }

  const status = error.response?.status || 500;
  const data = error.response?.data || { message: 'Une erreur est survenue lors du traitement NLP.' };
  return res.status(status).json(data);
}

const NLP_HEADERS = { 'Content-Type': 'application/json' };

// POST /api/analysis/process
router.post('/process', explorerRateLimiter, optionalAuth, async (req, res) => {
  try {
    console.log(`[Analysis Proxy] /process — ${req.user?.email ?? 'anonymous'}`);
    const response = await axios.post(`${NLP_API_URL}/api/v1/process`, req.body, {
      timeout: 300000,
      headers: NLP_HEADERS,
    });

    // Persist to history (best-effort — never block the response)
    if (response.data?.success) {
      const jobId = uuidv4();
      const inputText = (req.body?.text || '').slice(0, 50000);
      const userId = req.user?.id || null;
      const nlpSessionId = response.data.sessionId || response.data.session_id || '';
      const entityCount = response.data.entities?.length ?? 0;

      setImmediate(async () => {
        try {
          await query(
            `INSERT INTO processing_jobs
               (id, user_id, input_text, input_source, status, result, config, created_at, completed_at)
             VALUES ($1, $2, $3, 'text', 'completed', $4, $5, NOW(), NOW())`,
            [
              jobId,
              userId,
              inputText,
              JSON.stringify(response.data),
              JSON.stringify({ nlpSessionId, entityCount }),
            ]
          );
        } catch (dbErr) {
          console.warn('[History] Failed to save job:', dbErr.message);
        }
      });
    }

    return res.json(response.data);
  } catch (error) {
    return nlpErrorResponse(error, res);
  }
});

// POST /api/analysis/whatif
router.post('/whatif', async (req, res) => {
  try {
    console.log(`[Analysis Proxy] /whatif — ${req.user?.email ?? 'anonymous'}`);
    const response = await axios.post(`${NLP_API_URL}/api/v1/whatif`, req.body, {
      timeout: 120000,
      headers: NLP_HEADERS,
    });
    return res.json(response.data);
  } catch (error) {
    return nlpErrorResponse(error, res);
  }
});

// POST /api/analysis/propagate
router.post('/propagate', async (req, res) => {
  try {
    console.log(`[Analysis Proxy] /propagate — ${req.user?.email ?? 'anonymous'}`);
    const response = await axios.post(`${NLP_API_URL}/api/v1/propagate`, req.body, {
      timeout: 60000,
      headers: NLP_HEADERS,
    });
    return res.json(response.data);
  } catch (error) {
    return nlpErrorResponse(error, res);
  }
});

// GET /api/analysis/analytics/:sessionId
router.get('/analytics/:sessionId', async (req, res) => {
  try {
    console.log(`[Analysis Proxy] /analytics/${req.params.sessionId}`);
    const response = await axios.get(
      `${NLP_API_URL}/api/v1/analytics/${req.params.sessionId}`,
      { timeout: 30000, headers: NLP_HEADERS }
    );
    return res.json(response.data);
  } catch (error) {
    return nlpErrorResponse(error, res);
  }
});

// POST /api/analysis/extract — multipart file → FastAPI text extraction
router.post('/extract', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Aucun fichier reçu.' });
  }

  try {
    // Utiliser form-data (npm) au lieu du FormData natif de Node.js
    // Le FormData natif envoie un Blob sans Content-Type correct → FastAPI refuse
    const { default: FormDataNode } = await import('form-data');
    const formData = new FormDataNode();
    formData.append('file', req.file.buffer, {
      filename:    req.file.originalname,
      contentType: req.file.mimetype,
      knownLength: req.file.size,
    });

    const response = await axios.post(`${NLP_API_URL}/api/v1/extract`, formData, {
      headers: formData.getHeaders(),
      timeout: 60000,
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
    });

    return res.json(response.data);
  } catch (error) {
    console.error('[Analysis Proxy] /extract error:', error.message);
    if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
      return res.status(503).json({ success: false, message: 'Le service NLP est indisponible.' });
    }
    const status = error.response?.status || 500;
    const data   = error.response?.data   || { success: false, message: 'Erreur lors de l\'extraction.' };
    return res.status(status).json(data);
  }
});

// GET /api/analysis/history — list past analyses for the authenticated user
router.get('/history', optionalAuth, async (req, res) => {
  try {
    const userId = req.user?.id || null;
    if (!userId) {
      return res.json({ success: true, jobs: [], total: 0 });
    }

    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const offset = parseInt(req.query.offset) || 0;

    const result = await query(
      `SELECT id, input_text, status, config, created_at
       FROM processing_jobs
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );

    return res.json({
      success: true,
      jobs: result.rows.map(r => ({
        id: r.id,
        sessionId: r.config?.nlpSessionId || '',
        title: (r.input_text || '').slice(0, 80).replace(/\s+/g, ' ').trim() || 'Analyse sans titre',
        status: r.status,
        entityCount: r.config?.entityCount || 0,
        createdAt: r.created_at,
      })),
      total: result.rows.length,
    });
  } catch (error) {
    console.error('[History] list error:', error.message);
    return res.status(500).json({ success: false, message: 'Erreur lors de la récupération de l\'historique' });
  }
});

// GET /api/analysis/history/:id — get one job with full result
router.get('/history/:id', optionalAuth, async (req, res) => {
  try {
    const userId = req.user?.id || null;
    const result = await query(
      `SELECT id, user_id, input_text, status, result, config, created_at
       FROM processing_jobs WHERE id = $1`,
      [req.params.id]
    );
    const job = result.rows[0];
    if (!job) return res.status(404).json({ success: false, message: 'Analyse introuvable' });
    if (job.user_id && job.user_id !== userId) {
      return res.status(403).json({ success: false, message: 'Accès refusé' });
    }
    return res.json({
      success: true,
      id: job.id,
      sessionId: job.config?.nlpSessionId || '',
      title: (job.input_text || '').slice(0, 80).replace(/\s+/g, ' ').trim() || 'Analyse sans titre',
      inputText: job.input_text,
      status: job.status,
      entityCount: job.config?.entityCount || 0,
      createdAt: job.created_at,
      result: job.result,
    });
  } catch (error) {
    console.error('[History] get error:', error.message);
    return res.status(500).json({ success: false, message: 'Erreur lors de la récupération' });
  }
});

// DELETE /api/analysis/history/:id
router.delete('/history/:id', optionalAuth, async (req, res) => {
  try {
    const userId = req.user?.id || null;
    const result = await query(
      `DELETE FROM processing_jobs WHERE id = $1 AND (user_id = $2 OR user_id IS NULL) RETURNING id`,
      [req.params.id, userId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Introuvable ou accès refusé' });
    }
    return res.json({ success: true });
  } catch (error) {
    console.error('[History] delete error:', error.message);
    return res.status(500).json({ success: false, message: 'Erreur lors de la suppression' });
  }
});

export default router;

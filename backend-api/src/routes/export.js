// Export routes - PDF/PNG export
import express from 'express';

const router = express.Router();

// TODO: Implement export routes in Phase 4
// - POST /api/export/png
// - POST /api/export/pdf

router.get('/', (req, res) => {
    res.json({ message: 'Export routes placeholder - Phase 4' });
});

export default router;

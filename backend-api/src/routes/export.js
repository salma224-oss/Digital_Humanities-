import express from 'express'
import puppeteer from 'puppeteer'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const router = express.Router()

// Template HTML pour les exports
const getMapTemplate = (data) => `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Carte Temporelle - Temporal Atlas</title>
    <style>
        body {
            margin: 0;
            font-family: Arial, sans-serif;
            background: white;
        }
        .header {
            text-align: center;
            padding: 20px;
            background: #f8f9fa;
            border-bottom: 2px solid #007bff;
        }
        .title {
            font-size: 24px;
            font-weight: bold;
            color: #333;
            margin-bottom: 10px;
        }
        .subtitle {
            font-size: 14px;
            color: #666;
        }
        .map-container {
            width: 100%;
            height: 600px;
            position: relative;
        }
        .legend {
            position: absolute;
            bottom: 20px;
            right: 20px;
            background: white;
            padding: 10px;
            border-radius: 5px;
            box-shadow: 0 2px 5px rgba(0,0,0,0.2);
            max-width: 200px;
        }
        .entity-count {
            margin-top: 15px;
            padding-top: 15px;
            border-top: 1px solid #ddd;
            font-size: 12px;
            color: #666;
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="title">Carte Temporelle</div>
        <div class="subtitle">Généré par Temporal Atlas - ${new Date().toLocaleDateString('fr-FR')}</div>
    </div>
    <div id="map" class="map-container">
        <!-- La carte sera rendue ici par JavaScript -->
    </div>
    <div class="legend">
        <h4>Lieux identifiés</h4>
        <div id="places-list"></div>
        <div class="entity-count">
            <strong>${data?.entities?.length || 0}</strong> entités géolocalisées
        </div>
    </div>

    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />

    <script>
        // Initialiser la carte
        const map = L.map('map').setView([48.8566, 2.3522], 4);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors'
        }).addTo(map);

        // Ajouter les marqueurs
        const places = ${JSON.stringify(data?.entities || [])};
        const bounds = [];

        places.forEach(entity => {
            if (entity.latitude && entity.longitude) {
                const marker = L.marker([entity.latitude, entity.longitude])
                    .addTo(map)
                    .bindPopup(\`<b>\${entity.name}</b><br>Type: \${entity.type}\`);

                bounds.push([entity.latitude, entity.longitude]);
            }
        });

        // Ajuster la vue pour montrer tous les marqueurs
        if (bounds.length > 0) {
            map.fitBounds(bounds, { padding: [20, 20] });
        }

        // Remplir la légende
        const placesList = document.getElementById('places-list');
        const placesByType = places.reduce((acc, entity) => {
            if (!acc[entity.type]) acc[entity.type] = [];
            acc[entity.type].push(entity.name);
            return acc;
        }, {});

        Object.entries(placesByType).forEach(([type, names]) => {
            const div = document.createElement('div');
            div.innerHTML = \`<strong>\${type}:</strong> \${names.join(', ')}\`;
            placesList.appendChild(div);
        });
    </script>
</body>
</html>`

const getTimelineTemplate = (data) => `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Timeline Temporelle - Temporal Atlas</title>
    <style>
        body {
            margin: 0;
            font-family: Arial, sans-serif;
            background: white;
        }
        .header {
            text-align: center;
            padding: 20px;
            background: #f8f9fa;
            border-bottom: 2px solid #28a745;
        }
        .title {
            font-size: 24px;
            font-weight: bold;
            color: #333;
            margin-bottom: 10px;
        }
        .subtitle {
            font-size: 14px;
            color: #666;
        }
        .timeline-container {
            max-width: 1200px;
            margin: 0 auto;
            padding: 20px;
        }
        .timeline-item {
            display: flex;
            margin-bottom: 20px;
            padding: 15px;
            background: #f8f9fa;
            border-radius: 8px;
            border-left: 4px solid #28a745;
        }
        .timeline-date {
            font-weight: bold;
            color: #28a745;
            min-width: 100px;
            margin-right: 20px;
        }
        .timeline-content {
            flex: 1;
        }
        .timeline-title {
            font-weight: bold;
            margin-bottom: 5px;
        }
        .timeline-description {
            color: #666;
            font-size: 14px;
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="title">Timeline Temporelle</div>
        <div class="subtitle">Chronologie des événements - ${new Date().toLocaleDateString('fr-FR')}</div>
    </div>
    <div class="timeline-container">
        ${data?.timeline?.map(event => `
            <div class="timeline-item">
                <div class="timeline-date">${event.date || 'Date inconnue'}</div>
                <div class="timeline-content">
                    <div class="timeline-title">${event.title || 'Événement'}</div>
                    <div class="timeline-description">${event.description || ''}</div>
                </div>
            </div>
        `).join('') || '<p>Aucun événement trouvé dans la timeline.</p>'}
    </div>
</body>
</html>`

const getSummaryTemplate = (data) => `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Fiche Résumé - Temporal Atlas</title>
    <style>
        body {
            margin: 0;
            font-family: Arial, sans-serif;
            background: white;
            max-width: 800px;
            margin: 0 auto;
            padding: 20px;
        }
        .header {
            text-align: center;
            padding: 20px;
            background: #f8f9fa;
            border-bottom: 2px solid #6f42c1;
            margin-bottom: 30px;
        }
        .title {
            font-size: 28px;
            font-weight: bold;
            color: #333;
            margin-bottom: 10px;
        }
        .subtitle {
            font-size: 16px;
            color: #666;
        }
        .section {
            margin-bottom: 30px;
        }
        .section-title {
            font-size: 20px;
            font-weight: bold;
            color: #6f42c1;
            border-bottom: 2px solid #6f42c1;
            padding-bottom: 5px;
            margin-bottom: 15px;
        }
        .entity-list {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 10px;
        }
        .entity-item {
            background: #f8f9fa;
            padding: 10px;
            border-radius: 5px;
            font-size: 14px;
        }
        .stats-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 20px;
            margin-top: 20px;
        }
        .stat-card {
            background: #f8f9fa;
            padding: 15px;
            border-radius: 8px;
            text-align: center;
        }
        .stat-number {
            font-size: 24px;
            font-weight: bold;
            color: #6f42c1;
        }
        .stat-label {
            font-size: 12px;
            color: #666;
            margin-top: 5px;
        }
        .relationships {
            background: #f8f9fa;
            padding: 15px;
            border-radius: 8px;
        }
        .relationship-item {
            margin-bottom: 10px;
            padding: 8px;
            background: white;
            border-radius: 5px;
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="title">Fiche Résumé</div>
        <div class="subtitle">Analyse temporelle automatique - ${new Date().toLocaleDateString('fr-FR')}</div>
    </div>

    <div class="section">
        <div class="section-title">📊 Statistiques</div>
        <div class="stats-grid">
            <div class="stat-card">
                <div class="stat-number">${data?.entities?.length || 0}</div>
                <div class="stat-label">Entités identifiées</div>
            </div>
            <div class="stat-card">
                <div class="stat-number">${data?.relationships?.length || 0}</div>
                <div class="stat-label">Relations trouvées</div>
            </div>
            <div class="stat-card">
                <div class="stat-number">${data?.timeline?.length || 0}</div>
                <div class="stat-label">Événements datés</div>
            </div>
        </div>
    </div>

    <div class="section">
        <div class="section-title">🏛️ Entités principales</div>
        <div class="entity-list">
            ${data?.entities?.slice(0, 12).map(entity => `
                <div class="entity-item">
                    <strong>${entity.name}</strong><br>
                    <small>${entity.type} ${entity.confidence ? `(${Math.round(entity.confidence * 100)}%)` : ''}</small>
                </div>
            `).join('') || '<p>Aucune entité trouvée.</p>'}
        </div>
    </div>

    <div class="section">
        <div class="section-title">📅 Timeline des événements</div>
        ${data?.timeline?.slice(0, 10).map(event => `
            <div style="margin-bottom: 15px; padding: 10px; background: #f8f9fa; border-radius: 5px;">
                <strong>${event.date || 'Date inconnue'}</strong>: ${event.title || 'Événement'}
                ${event.description ? `<br><small>${event.description}</small>` : ''}
            </div>
        `).join('') || '<p>Aucun événement daté trouvé.</p>'}
    </div>

    <div class="section">
        <div class="section-title">🔗 Relations principales</div>
        <div class="relationships">
            ${data?.relationships?.slice(0, 8).map(rel => `
                <div class="relationship-item">
                    <strong>${rel.source}</strong> → <em>${rel.type}</em> → <strong>${rel.target}</strong>
                </div>
            `).join('') || '<p>Aucune relation trouvée.</p>'}
        </div>
    </div>
</body>
</html>`

// ─── Shared browser singleton ────────────────────────────────────
// One Chromium instance per process. Pages are opened/closed per request.
let _browser = null;

async function getBrowser() {
    if (_browser) {
        try {
            // Quick check: if the browser process is still alive
            await _browser.version();
            return _browser;
        } catch {
            _browser = null;
        }
    }

    _browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    });

    _browser.on('disconnected', () => { _browser = null; });
    return _browser;
}

async function generatePDF(htmlContent, options = {}) {
    const browser = await getBrowser();
    const page = await browser.newPage();
    try {
        await page.setContent(htmlContent, { waitUntil: 'networkidle0', timeout: 30000 });
        return await page.pdf({
            format: 'A4',
            printBackground: true,
            margin: { top: '20px', right: '20px', bottom: '20px', left: '20px' },
            ...options,
        });
    } finally {
        await page.close();
    }
}

async function generatePNG(htmlContent, options = {}) {
    const browser = await getBrowser();
    const page = await browser.newPage();
    try {
        await page.setContent(htmlContent, { waitUntil: 'networkidle0', timeout: 30000 });
        return await page.screenshot({ fullPage: true, type: 'png', ...options });
    } finally {
        await page.close();
    }
}

// POST /api/export/map
router.post('/map', async (req, res) => {
    try {
        const { data, format = 'pdf' } = req.body;

        if (!data) {
            return res.status(400).json({ success: false, error: 'Data is required' });
        }

        const htmlTemplate = getMapTemplate(data);

        if (format === 'pdf') {
            const pdfBuffer = await generatePDF(htmlTemplate);
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', 'attachment; filename="temporal-atlas-map.pdf"');
            res.send(pdfBuffer);
        } else if (format === 'png') {
            const pngBuffer = await generatePNG(htmlTemplate);
            res.setHeader('Content-Type', 'image/png');
            res.setHeader('Content-Disposition', 'attachment; filename="temporal-atlas-map.png"');
            res.send(pngBuffer);
        } else {
            return res.status(400).json({ success: false, error: 'Invalid format. Use pdf or png.' });
        }

    } catch (error) {
        console.error('Export map error:', error);
        res.status(500).json({ success: false, error: 'Failed to generate map export' });
    }
});

// POST /api/export/timeline
router.post('/timeline', async (req, res) => {
    try {
        const { data, format = 'html' } = req.body;

        if (!data) {
            return res.status(400).json({ success: false, error: 'Data is required' });
        }

        if (format === 'html') {
            const htmlContent = getTimelineTemplate(data);
            res.setHeader('Content-Type', 'text/html');
            res.setHeader('Content-Disposition', 'attachment; filename="temporal-atlas-timeline.html"');
            res.send(htmlContent);
        } else if (format === 'pdf') {
            const htmlContent = getTimelineTemplate(data);
            const pdfBuffer = await generatePDF(htmlContent);
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', 'attachment; filename="temporal-atlas-timeline.pdf"');
            res.send(pdfBuffer);
        } else if (format === 'png') {
            const htmlContent = getTimelineTemplate(data);
            const pngBuffer = await generatePNG(htmlContent);
            res.setHeader('Content-Type', 'image/png');
            res.setHeader('Content-Disposition', 'attachment; filename="temporal-atlas-timeline.png"');
            res.send(pngBuffer);
        } else {
            return res.status(400).json({ success: false, error: 'Invalid format. Use html, pdf, or png.' });
        }

    } catch (error) {
        console.error('Export timeline error:', error);
        res.status(500).json({ success: false, error: 'Failed to generate timeline export' });
    }
});

// POST /api/export/summary
router.post('/summary', async (req, res) => {
    try {
        const { data, format = 'pdf' } = req.body;

        if (!data) {
            return res.status(400).json({ success: false, error: 'Data is required' });
        }

        const htmlContent = getSummaryTemplate(data);

        if (format === 'pdf') {
            const pdfBuffer = await generatePDF(htmlContent);
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', 'attachment; filename="temporal-atlas-summary.pdf"');
            res.send(pdfBuffer);
        } else if (format === 'html') {
            res.setHeader('Content-Type', 'text/html');
            res.setHeader('Content-Disposition', 'attachment; filename="temporal-atlas-summary.html"');
            res.send(htmlContent);
        } else {
            return res.status(400).json({ success: false, error: 'Invalid format. Use pdf or html.' });
        }

    } catch (error) {
        console.error('Export summary error:', error);
        res.status(500).json({ success: false, error: 'Failed to generate summary export' });
    }
});

export default router

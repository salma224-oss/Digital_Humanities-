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
        .entities-grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
            gap: 12px;
            padding: 20px;
        }
        .entity-card {
            background: #f8f9fa;
            border-radius: 8px;
            padding: 12px;
            border-left: 4px solid #007bff;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .entity-type {
            font-size: 11px;
            font-weight: bold;
            color: #007bff;
            text-transform: uppercase;
        }
        .entity-name {
            font-size: 15px;
            font-weight: bold;
            color: #333;
        }
        .entity-coords {
            font-size: 11px;
            color: #888;
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="title">Carte Temporelle</div>
        <div class="subtitle">Généré par Temporal Atlas - ${new Date().toLocaleDateString('fr-FR')}</div>
    </div>
    <div class="entities-grid">
        ${(data?.entities || []).map(e => `
            <div class="entity-card">
                <span class="entity-type">${e.type || '?'}</span>
                <span class="entity-name">${e.name || ''}</span>
                ${e.latitude && e.longitude
                    ? `<span class="entity-coords">${Number(e.latitude).toFixed(2)}°, ${Number(e.longitude).toFixed(2)}°</span>`
                    : '<span class="entity-coords">Non géocodé</span>'}
            </div>
        `).join('') || '<p>Aucune entité géolocalisée.</p>'}
    </div>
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

const getSummaryTemplate = (data) => {
    // ── Données de base ───────────────────────────────────────────────────────
    const entities  = data?.entities  || [];
    const relations = data?.relations || [];
    const timeline  = data?.timeline  || [];

    const dateStr = new Date().toLocaleDateString('fr-FR', {
        year: 'numeric', month: 'long', day: 'numeric',
    });
    const timeStr = new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit', minute: '2-digit',
    });

    // ── Statistiques ──────────────────────────────────────────────────────────
    const byType   = {};
    entities.forEach(e => { byType[e.type] = (byType[e.type] || 0) + 1; });
    const geocoded = entities.filter(e => e.latitude != null && e.longitude != null).length;
    const avgConf  = entities.length
        ? Math.round(entities.reduce((s, e) => s + (e.confidence ?? 0.8), 0) / entities.length * 100)
        : 0;
    const datedCount = timeline.length;

    // ── Entités par type ──────────────────────────────────────────────────────
    const TYPE_LABELS = { PER: 'Personnages', LOC: 'Lieux', ORG: 'Organisations', EVT: 'Événements', DATE: 'Dates' };
    const TYPE_COLORS = { PER: '#3b82f6', LOC: '#16a34a', ORG: '#9333ea', EVT: '#dc2626', DATE: '#ca8a04' };

    const byTypeRows = Object.entries(TYPE_LABELS).map(([t, label]) => {
        const count = byType[t] || 0;
        const pct   = entities.length ? Math.round(count / entities.length * 100) : 0;
        const topN  = entities.filter(e => e.type === t)
            .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0))
            .slice(0, 3)
            .map(e => e.name)
            .join(', ') || '—';
        return { t, label, count, pct, topN, color: TYPE_COLORS[t] || '#6b7280' };
    }).filter(r => r.count > 0);

    // ── Résumé automatique ────────────────────────────────────────────────────
    const topPER = entities.filter(e => e.type === 'PER').slice(0, 3).map(e => e.name);
    const topLOC = entities.filter(e => e.type === 'LOC').slice(0, 2).map(e => e.name);
    const topEVT = entities.filter(e => e.type === 'EVT').slice(0, 2).map(e => e.name);
    const years  = entities
        .map(e => e.date ? parseInt(e.date.slice(0, 4), 10) : 0)
        .filter(y => y > 0 && y < 2200);
    const minYear = years.length ? Math.min(...years) : null;
    const maxYear = years.length ? Math.max(...years) : null;

    let summary = '';
    if (topEVT.length)  summary += `Ce document traite principalement de ${topEVT.join(' et ')}. `;
    if (topPER.length)  summary += `Les acteurs principaux identifiés sont ${topPER.join(', ')}. `;
    if (topLOC.length)  summary += `L'action se déroule notamment à ${topLOC.join(' et ')}. `;
    if (minYear && maxYear && minYear !== maxYear)
        summary += `La période couverte s'étend de ${minYear} à ${maxYear} (${maxYear - minYear} ans). `;
    else if (minYear)
        summary += `Le document se situe autour de l'année ${minYear}. `;
    if (!summary) summary = 'Ce document a été analysé automatiquement par le système NER de Temporal Atlas.';

    // ── Analyse historique ────────────────────────────────────────────────────
    let historique = '';
    if ((byType['PER'] ?? 0) >= 3)
        historique += `Le récit est centré sur des acteurs individuels (${byType['PER']} personnages identifiés), ce qui suggère une analyse biographique ou événementielle. `;
    if ((byType['LOC'] ?? 0) >= 5)
        historique += `La densité géographique est élevée (${byType['LOC']} lieux), indiquant un texte à forte dimension spatiale ou géopolitique. `;
    if ((byType['EVT'] ?? 0) >= 3)
        historique += `${byType['EVT']} événements structurants ont été détectés, permettant de construire une chronologie analytique. `;
    if (geocoded > 0)
        historique += `${geocoded} entité${geocoded > 1 ? 's' : ''} géolocalisée${geocoded > 1 ? 's' : ''}, permettant une cartographie des lieux mentionnés. `;
    if (relations.length > 0)
        historique += `${relations.length} relation${relations.length > 1 ? 's' : ''} entre entités ont été extraites automatiquement par le modèle de relation REBEL. `;
    if (!historique) historique = 'Analyse en cours — données insuffisantes pour générer une analyse historique détaillée.';

    // ── Conclusion ────────────────────────────────────────────────────────────
    let conclusion = `L'analyse automatique de ce document par Temporal Atlas a permis d'extraire ${entities.length} entité${entities.length > 1 ? 's' : ''} nommée${entities.length > 1 ? 's' : ''}`;
    if (relations.length) conclusion += ` et ${relations.length} relation${relations.length > 1 ? 's' : ''}`;
    conclusion += '. ';
    if (minYear && maxYear)
        conclusion += `Le document couvre la période ${minYear}–${maxYear}. `;
    conclusion += `La confiance moyenne du modèle NER est de ${avgConf} %, ce qui reflète la qualité de l'extraction automatique. `;
    conclusion += 'Ce rapport peut être complété par une correction manuelle des entités via l\'interface Temporal Atlas.';

    // ── Template HTML ─────────────────────────────────────────────────────────
    return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Rapport d'analyse — Temporal Atlas</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  @page { size: A4; margin: 20mm 18mm; }
  body {
    font-family: 'Georgia', 'Times New Roman', serif;
    font-size: 11pt;
    color: #1a1a2e;
    line-height: 1.6;
    background: white;
    margin: 0;
    padding: 0;
  }
  /* ── Page de garde ── */
  .cover {
    page-break-after: always;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 250mm;
    text-align: center;
    padding: 40px;
    border-bottom: 4px solid #1e40af;
  }
  .cover-logo {
    font-size: 10pt;
    color: #64748b;
    text-transform: uppercase;
    letter-spacing: .15em;
    margin-bottom: 48px;
    font-family: Arial, sans-serif;
  }
  .cover-title {
    font-size: 28pt;
    font-weight: bold;
    color: #1e40af;
    margin-bottom: 12px;
    line-height: 1.2;
  }
  .cover-subtitle {
    font-size: 14pt;
    color: #475569;
    margin-bottom: 48px;
  }
  .cover-meta {
    font-size: 10pt;
    color: #94a3b8;
    font-family: Arial, sans-serif;
    line-height: 2;
  }
  .cover-meta strong { color: #475569; }
  .cover-rule {
    width: 80px;
    height: 3px;
    background: #1e40af;
    margin: 32px auto;
  }

  /* ── Sections ── */
  .section {
    margin-bottom: 28px;
    page-break-inside: avoid;
  }
  .section-header {
    display: flex;
    align-items: baseline;
    gap: 10px;
    border-bottom: 2px solid #1e40af;
    padding-bottom: 5px;
    margin-bottom: 14px;
  }
  .section-num {
    font-family: Arial, sans-serif;
    font-size: 9pt;
    font-weight: bold;
    color: white;
    background: #1e40af;
    padding: 2px 7px;
    border-radius: 3px;
    flex-shrink: 0;
  }
  .section-title {
    font-size: 14pt;
    font-weight: bold;
    color: #1e40af;
  }

  /* ── Résumé ── */
  .summary-box {
    background: #f0f7ff;
    border-left: 4px solid #1e40af;
    padding: 14px 16px;
    border-radius: 0 6px 6px 0;
    font-size: 11pt;
    line-height: 1.7;
  }

  /* ── Stats ── */
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 10px;
    margin-bottom: 6px;
  }
  .stat-card {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 12px 8px;
    text-align: center;
  }
  .stat-num {
    font-size: 20pt;
    font-weight: bold;
    color: #1e40af;
    font-family: Arial, sans-serif;
    line-height: 1;
  }
  .stat-lbl {
    font-size: 8pt;
    color: #64748b;
    margin-top: 5px;
    font-family: Arial, sans-serif;
    text-transform: uppercase;
    letter-spacing: .04em;
  }

  /* ── Répartition ── */
  .dist-row {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 8px;
    font-family: Arial, sans-serif;
    font-size: 10pt;
  }
  .dist-label { width: 110px; flex-shrink: 0; color: #374151; }
  .dist-bar-bg { flex: 1; height: 10px; background: #e2e8f0; border-radius: 5px; overflow: hidden; }
  .dist-bar { height: 100%; border-radius: 5px; }
  .dist-count { width: 24px; text-align: right; font-weight: bold; color: #1e293b; }
  .dist-pct { width: 34px; text-align: right; color: #94a3b8; font-size: 9pt; }
  .dist-top { flex: 2; color: #64748b; font-size: 9pt; font-style: italic; }

  /* ── Entités principales ── */
  .entity-table { width: 100%; border-collapse: collapse; font-family: Arial, sans-serif; font-size: 10pt; }
  .entity-table th {
    background: #1e40af; color: white; padding: 7px 10px;
    text-align: left; font-size: 9pt; text-transform: uppercase; letter-spacing: .05em;
  }
  .entity-table td { padding: 6px 10px; border-bottom: 1px solid #f1f5f9; }
  .entity-table tr:nth-child(even) td { background: #f8fafc; }
  .type-badge {
    display: inline-block;
    padding: 1px 6px;
    border-radius: 3px;
    font-size: 8pt;
    font-weight: bold;
    font-family: Arial, sans-serif;
    text-transform: uppercase;
  }
  .conf-bar-bg { width: 60px; height: 6px; background: #e2e8f0; border-radius: 3px; display: inline-block; vertical-align: middle; }
  .conf-bar { height: 100%; border-radius: 3px; display: inline-block; }

  /* ── Chronologie ── */
  .timeline-list { list-style: none; padding: 0; margin: 0; }
  .timeline-item {
    display: flex;
    gap: 14px;
    padding: 10px 0;
    border-bottom: 1px solid #f1f5f9;
    font-family: Arial, sans-serif;
    font-size: 10pt;
  }
  .tl-date {
    width: 90px;
    flex-shrink: 0;
    font-weight: bold;
    color: #ca8a04;
    font-size: 9pt;
    padding-top: 1px;
  }
  .tl-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #ca8a04;
    flex-shrink: 0;
    margin-top: 4px;
  }
  .tl-content { flex: 1; }
  .tl-title { font-weight: bold; color: #1e293b; }
  .tl-desc { color: #64748b; font-size: 9pt; margin-top: 2px; }

  /* ── Relations ── */
  .rel-table { width: 100%; border-collapse: collapse; font-family: Arial, sans-serif; font-size: 10pt; }
  .rel-table th {
    background: #f1f5f9; color: #475569; padding: 7px 10px;
    text-align: left; font-size: 9pt; border-bottom: 2px solid #e2e8f0;
  }
  .rel-table td { padding: 6px 10px; border-bottom: 1px solid #f1f5f9; }
  .rel-type {
    display: inline-block; padding: 1px 8px; border-radius: 12px;
    background: #e0e7ff; color: #3730a3; font-size: 8.5pt; font-weight: 600;
  }

  /* ── Analyse / Conclusion ── */
  .text-block {
    background: #fafafa;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 14px 16px;
    font-size: 11pt;
    line-height: 1.7;
    color: #374151;
  }
  .conclusion-box {
    background: #f0fdf4;
    border-left: 4px solid #16a34a;
    padding: 14px 16px;
    border-radius: 0 6px 6px 0;
    font-size: 11pt;
    line-height: 1.7;
  }

  /* ── Pied de page ── */
  .footer {
    font-family: Arial, sans-serif;
    font-size: 8pt;
    color: #94a3b8;
    text-align: center;
    margin-top: 32px;
    padding-top: 10px;
    border-top: 1px solid #e2e8f0;
  }
</style>
</head>
<body>

<!-- ══ PAGE DE GARDE ══════════════════════════════════════════════════════ -->
<div class="cover">
  <div class="cover-logo">Temporal Atlas — Plateforme d'analyse historique</div>
  <div class="cover-title">Rapport d'analyse</div>
  <div class="cover-subtitle">Extraction automatique d'entités nommées</div>
  <div class="cover-rule"></div>
  <div class="cover-meta">
    <strong>Date d'analyse :</strong> ${dateStr} à ${timeStr}<br>
    <strong>Entités extraites :</strong> ${entities.length}<br>
    <strong>Relations détectées :</strong> ${relations.length}<br>
    <strong>Confiance moyenne NER :</strong> ${avgConf} %<br>
    <strong>Modèle :</strong> XLM-RoBERTa (fine-tuné — corpus historique fr/en)<br>
    <strong>Généré par :</strong> Temporal Atlas — PFE 2025–2026
  </div>
</div>

<!-- ══ CORPS DU RAPPORT ═══════════════════════════════════════════════════ -->

<!-- 1. Résumé automatique -->
<div class="section">
  <div class="section-header">
    <span class="section-num">1</span>
    <span class="section-title">Résumé automatique</span>
  </div>
  <div class="summary-box">${summary}</div>
</div>

<!-- 2. Statistiques générales -->
<div class="section">
  <div class="section-header">
    <span class="section-num">2</span>
    <span class="section-title">Statistiques générales</span>
  </div>
  <div class="stats-grid">
    <div class="stat-card">
      <div class="stat-num">${entities.length}</div>
      <div class="stat-lbl">Entités</div>
    </div>
    <div class="stat-card">
      <div class="stat-num">${relations.length}</div>
      <div class="stat-lbl">Relations</div>
    </div>
    <div class="stat-card">
      <div class="stat-num">${geocoded}</div>
      <div class="stat-lbl">Géocodés</div>
    </div>
    <div class="stat-card">
      <div class="stat-num">${datedCount}</div>
      <div class="stat-lbl">Datés</div>
    </div>
    <div class="stat-card">
      <div class="stat-num">${avgConf} %</div>
      <div class="stat-lbl">Confiance</div>
    </div>
  </div>
</div>

<!-- 3. Répartition des entités -->
<div class="section">
  <div class="section-header">
    <span class="section-num">3</span>
    <span class="section-title">Répartition des entités</span>
  </div>
  ${byTypeRows.map(r => `
  <div class="dist-row">
    <div class="dist-label">${r.label}</div>
    <div class="dist-bar-bg">
      <div class="dist-bar" style="width:${r.pct}%;background:${r.color}"></div>
    </div>
    <div class="dist-count">${r.count}</div>
    <div class="dist-pct">${r.pct} %</div>
    <div class="dist-top">${r.topN}</div>
  </div>`).join('') || '<p style="color:#94a3b8;font-size:10pt">Aucune entité détectée.</p>'}
</div>

<!-- 4. Entités principales -->
<div class="section">
  <div class="section-header">
    <span class="section-num">4</span>
    <span class="section-title">Entités principales</span>
  </div>
  <table class="entity-table">
    <thead>
      <tr>
        <th style="width:36%">Nom</th>
        <th style="width:16%">Type</th>
        <th style="width:22%">Confiance</th>
        <th>Contexte</th>
      </tr>
    </thead>
    <tbody>
      ${entities.slice(0, 20).map(e => {
        const color = TYPE_COLORS[e.type] || '#6b7280';
        const conf  = Math.round((e.confidence ?? 0.8) * 100);
        const ctx   = (e.context || '').slice(0, 60).replace(/</g,'&lt;');
        return `<tr>
          <td><strong>${(e.name || '').replace(/</g,'&lt;')}</strong></td>
          <td><span class="type-badge" style="background:${color}20;color:${color}">${e.type}</span></td>
          <td>
            <span class="conf-bar-bg"><span class="conf-bar" style="width:${conf}%;background:${conf>=80?'#16a34a':conf>=60?'#ca8a04':'#dc2626'}"></span></span>
            <span style="font-size:9pt;color:#64748b;margin-left:6px">${conf} %</span>
          </td>
          <td style="color:#64748b;font-size:9pt;font-style:italic">${ctx}${ctx.length===60?'…':''}</td>
        </tr>`;
      }).join('') || '<tr><td colspan="4" style="color:#94a3b8">Aucune entité.</td></tr>'}
    </tbody>
  </table>
</div>

<!-- 5. Chronologie des événements -->
<div class="section">
  <div class="section-header">
    <span class="section-num">5</span>
    <span class="section-title">Chronologie des événements</span>
  </div>
  ${timeline.length ? `
  <ul class="timeline-list">
    ${timeline.slice(0, 20).map(ev => `
    <li class="timeline-item">
      <div class="tl-date">${(ev.date || 'Ind.').replace(/T.*/,'')}</div>
      <div class="tl-dot"></div>
      <div class="tl-content">
        <div class="tl-title">${(ev.title || 'Événement').replace(/</g,'&lt;')}</div>
        ${ev.description ? `<div class="tl-desc">${ev.description.replace(/</g,'&lt;')}</div>` : ''}
      </div>
    </li>`).join('')}
  </ul>` : '<p style="color:#94a3b8;font-size:10pt">Aucun événement daté détecté dans ce document.</p>'}
</div>

<!-- 6. Relations détectées -->
<div class="section">
  <div class="section-header">
    <span class="section-num">6</span>
    <span class="section-title">Relations détectées</span>
  </div>
  ${relations.length ? `
  <table class="rel-table">
    <thead>
      <tr>
        <th style="width:35%">Source</th>
        <th style="width:22%">Relation</th>
        <th style="width:35%">Cible</th>
        <th>Conf.</th>
      </tr>
    </thead>
    <tbody>
      ${relations.slice(0, 20).map(r => `<tr>
        <td>${(r.sourceName || r.source || '?').replace(/</g,'&lt;')}</td>
        <td><span class="rel-type">${(r.type || r.relation_type || '?').replace(/</g,'&lt;')}</span></td>
        <td>${(r.targetName || r.target || '?').replace(/</g,'&lt;')}</td>
        <td style="font-size:9pt;color:#64748b">${r.confidence ? Math.round(r.confidence*100)+'%' : '—'}</td>
      </tr>`).join('')}
    </tbody>
  </table>` : '<p style="color:#94a3b8;font-size:10pt">Aucune relation extraite pour ce document.</p>'}
</div>

<!-- 7. Analyse historique -->
<div class="section">
  <div class="section-header">
    <span class="section-num">7</span>
    <span class="section-title">Analyse historique</span>
  </div>
  <div class="text-block">${historique}</div>
</div>

<!-- 8. Conclusion automatique -->
<div class="section">
  <div class="section-header">
    <span class="section-num">8</span>
    <span class="section-title">Conclusion automatique</span>
  </div>
  <div class="conclusion-box">${conclusion}</div>
</div>

<!-- Pied de page -->
<div class="footer">
  Rapport généré automatiquement par Temporal Atlas · ${dateStr} · Modèle NER : XLM-RoBERTa (fine-tuné) · PFE 2025–2026
</div>

</body>
</html>`;
}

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
        // domcontentloaded évite d'attendre les CDN externes (Leaflet, fonts, etc.)
        await page.setContent(htmlContent, { waitUntil: 'domcontentloaded', timeout: 15000 });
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
        await page.setContent(htmlContent, { waitUntil: 'domcontentloaded', timeout: 15000 });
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

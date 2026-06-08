import { useCallback, useMemo, useState } from 'react'
import type { Entity, Relation } from '@/types'

// ── Générateurs HTML interactifs (client-side, sans serveur) ─────────────────

function downloadHtml(html: string, filename: string) {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}

function generateInteractiveMapHtml(entities: Entity[], relations: Relation[]): string {
  const geocoded = entities.filter(e => e.latitude != null && e.longitude != null)
  const TYPE_COLORS: Record<string, string> = {
    PER: '#3b82f6', LOC: '#22c55e', ORG: '#a855f7', EVT: '#ef4444', DATE: '#eab308',
  }
  const TYPE_LABELS: Record<string, string> = {
    PER: 'Personnage', LOC: 'Lieu', ORG: 'Organisation', EVT: 'Événement', DATE: 'Date',
  }
  const center = geocoded.length
    ? [
        geocoded.reduce((s, e) => s + e.latitude!, 0) / geocoded.length,
        geocoded.reduce((s, e) => s + e.longitude!, 0) / geocoded.length,
      ]
    : [48.8566, 2.3522]

  const markersJs = geocoded.map(e => {
    const color = TYPE_COLORS[e.type] ?? '#6b7280'
    const label = TYPE_LABELS[e.type] ?? e.type
    const ctx   = (e.context ?? '').replace(/'/g, "\\'").slice(0, 120)
    const conf  = Math.round((e.confidence ?? 0.8) * 100)
    return `
      L.circleMarker([${e.latitude}, ${e.longitude}], {
        radius: 8, color: '${color}', fillColor: '${color}',
        fillOpacity: 0.85, weight: 2,
      }).addTo(map)
       .bindPopup('<b style="color:${color}">${e.name.replace(/'/g, "\\'")}</b><br>'
         + '<span style="font-size:11px;color:#64748b">${label} · ${conf}%</span><br>'
         + '<em style="font-size:10px;color:#94a3b8">${ctx}…</em>');`
  }).join('\n')

  const legendItems = Object.entries(TYPE_COLORS).map(([t, c]) =>
    `<div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">
       <span style="width:12px;height:12px;border-radius:50%;background:${c};display:inline-block"></span>
       <span style="font-size:11px">${TYPE_LABELS[t]}</span>
     </div>`
  ).join('')

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title>Temporal Atlas — Carte géographique interactive</title>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family: system-ui, sans-serif; background:#0f172a; }
    #map { height:100vh; }
    #legend { position:fixed; bottom:20px; left:20px; background:rgba(15,23,42,0.9);
      color:white; padding:12px 16px; border-radius:12px; border:1px solid rgba(255,255,255,0.1);
      z-index:1000; min-width:160px; }
    #legend h3 { font-size:11px; color:#94a3b8; text-transform:uppercase;
      letter-spacing:.08em; margin-bottom:8px; }
    #header { position:fixed; top:0; left:0; right:0; background:rgba(15,23,42,0.95);
      color:white; padding:12px 20px; z-index:1000; display:flex; align-items:center;
      gap:12px; border-bottom:1px solid rgba(255,255,255,0.08); }
    #header h1 { font-size:14px; font-weight:700; }
    #header p  { font-size:11px; color:#64748b; }
  </style>
</head>
<body>
  <div id="header">
    <div>
      <h1>Temporal Atlas — Carte géographique interactive</h1>
      <p>${geocoded.length} lieu${geocoded.length > 1 ? 'x' : ''} géocodé${geocoded.length > 1 ? 's' : ''} · ${relations.length} relation${relations.length > 1 ? 's' : ''} · Cliquez sur un marqueur pour les détails</p>
    </div>
  </div>
  <div id="map" style="padding-top:50px"></div>
  <div id="legend">
    <h3>Légende</h3>
    ${legendItems}
  </div>
  <script>
    const map = L.map('map').setView([${center[0]}, ${center[1]}], 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: 'OpenStreetMap contributors'
    }).addTo(map);
    ${markersJs}
  </script>
</body>
</html>`
}

function generateInteractiveTimelineHtml(entities: Entity[], _relations: Relation[]): string {
  const TYPE_COLORS: Record<string, string> = {
    PER: '#3b82f6', LOC: '#22c55e', ORG: '#a855f7', EVT: '#ef4444', DATE: '#eab308',
  }
  const TYPE_LABELS: Record<string, string> = {
    PER: 'Personnage', LOC: 'Lieu', ORG: 'Organisation', EVT: 'Événement', DATE: 'Date',
  }

  const dated = entities
    .filter(e => e.date || /\d{3,4}/.test(e.context ?? ''))
    .map(e => ({
      ...e,
      year: parseInt((e.date ?? e.context?.match(/\d{3,4}/)?.[0] ?? '0').slice(0, 4), 10),
    }))
    .filter(e => e.year > 0 && e.year < 2200)
    .sort((a, b) => a.year - b.year)

  const items = dated.map(e => {
    const color = TYPE_COLORS[e.type] ?? '#6b7280'
    const label = TYPE_LABELS[e.type] ?? e.type
    const ctx   = (e.context ?? '').replace(/"/g, '&quot;').slice(0, 100)
    return `{ name:"${e.name.replace(/"/g, '&quot;')}", year:${e.year}, type:"${e.type}", color:"${color}", label:"${label}", ctx:"${ctx}" }`
  }).join(',\n    ')

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title>Temporal Atlas — Chronologie interactive</title>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family:system-ui,sans-serif; background:#0f172a; color:white; overflow-x:hidden; }
    header { background:rgba(15,23,42,.98); padding:16px 24px; border-bottom:1px solid rgba(255,255,255,.08); }
    header h1 { font-size:15px; font-weight:700; }
    header p  { font-size:11px; color:#64748b; margin-top:2px; }
    .filters { padding:12px 24px; display:flex; gap:8px; flex-wrap:wrap; background:#111827; border-bottom:1px solid rgba(255,255,255,.06); }
    .filter-btn { padding:4px 12px; border-radius:20px; font-size:11px; font-weight:600;
      border:1px solid; cursor:pointer; transition:all .15s; background:transparent; color:white; }
    .filter-btn.active { opacity:1; } .filter-btn:not(.active) { opacity:.4; }
    .timeline { padding:24px; overflow-x:auto; }
    .year-group { margin-bottom:24px; }
    .year-label { font-size:12px; font-weight:700; color:#eab308; margin-bottom:8px; padding:2px 8px;
      background:#78350f20; border-left:3px solid #eab308; border-radius:0 4px 4px 0; display:inline-block; }
    .events { display:flex; flex-wrap:wrap; gap:8px; margin-left:8px; }
    .event-card { padding:8px 12px; border-radius:10px; border:1px solid; cursor:pointer;
      max-width:200px; transition:transform .1s; }
    .event-card:hover { transform:translateY(-2px); }
    .event-name { font-size:12px; font-weight:600; }
    .event-type { font-size:10px; opacity:.7; margin-top:2px; }
    .event-ctx  { font-size:10px; opacity:.5; margin-top:4px; line-height:1.3; font-style:italic; }
    .modal { display:none; position:fixed; inset:0; background:rgba(0,0,0,.7);
      align-items:center; justify-content:center; z-index:100; }
    .modal.open { display:flex; }
    .modal-box { background:#1e293b; border:1px solid rgba(255,255,255,.1); border-radius:16px;
      padding:24px; max-width:420px; width:90%; }
    .modal-box h2 { font-size:15px; margin-bottom:4px; }
    .modal-box p  { font-size:12px; color:#94a3b8; line-height:1.6; margin-top:8px; }
    .close-btn { float:right; background:none; border:none; color:#94a3b8; font-size:18px; cursor:pointer; }
    .legend { padding:0 24px 16px; display:flex; gap:12px; flex-wrap:wrap; }
    .legend-item { display:flex; align-items:center; gap:4px; font-size:10px; color:#94a3b8; }
    .legend-dot  { width:10px; height:10px; border-radius:50%; flex-shrink:0; }
    .stats { padding:0 24px 16px; font-size:11px; color:#64748b; }
  </style>
</head>
<body>
  <header>
    <h1>Temporal Atlas — Chronologie interactive</h1>
    <p>${dated.length} entité${dated.length > 1 ? 's' : ''} datée${dated.length > 1 ? 's' : ''} · Cliquez sur une carte pour les détails · Filtrez par type</p>
  </header>
  <div class="filters" id="filters"></div>
  <div class="legend" id="legend"></div>
  <div class="stats" id="stats"></div>
  <div class="timeline" id="timeline"></div>
  <div class="modal" id="modal">
    <div class="modal-box">
      <button class="close-btn" onclick="closeModal()">×</button>
      <h2 id="m-name"></h2>
      <div id="m-badge" style="display:inline-block;padding:2px 8px;border-radius:12px;font-size:10px;margin:4px 0"></div>
      <p id="m-ctx"></p>
    </div>
  </div>

  <script>
    const ITEMS = [
    ${items}
    ];
    const TYPES = ['PER','LOC','ORG','EVT','DATE'];
    const LABELS = { PER:'Personnage', LOC:'Lieu', ORG:'Organisation', EVT:'Événement', DATE:'Date' };
    let active = new Set(TYPES);

    function render() {
      const filtered = ITEMS.filter(e => active.has(e.type));
      const byYear   = {};
      filtered.forEach(e => { if (!byYear[e.year]) byYear[e.year] = []; byYear[e.year].push(e); });
      const tl = document.getElementById('timeline');
      tl.innerHTML = Object.entries(byYear).sort((a,b)=>Number(a[0])-Number(b[0])).map(([y,evts]) =>
        \`<div class="year-group">
           <div class="year-label">\${y}</div>
           <div class="events">\${evts.map(e =>
             \`<div class="event-card" style="border-color:\${e.color}40;background:\${e.color}12" onclick="showModal('\${e.name.replace(/'/g,"\\\\'")}','\${e.label}','\${e.color}','\${e.ctx.replace(/'/g,"\\\\'")}')">
                <div class="event-name" style="color:\${e.color}">\${e.name}</div>
                <div class="event-type">\${e.label}</div>
                \${e.ctx ? \`<div class="event-ctx">\${e.ctx}…</div>\` : ''}
              </div>\`).join('')}</div>
         </div>\`).join('');
      document.getElementById('stats').textContent =
        \`\${filtered.length} entité\${filtered.length>1?'s':''} affichée\${filtered.length>1?'s':''} sur \${ITEMS.length}\`;
    }

    function showModal(name,label,color,ctx) {
      document.getElementById('m-name').textContent = name;
      const b = document.getElementById('m-badge');
      b.textContent = label; b.style.background = color+'25'; b.style.color = color;
      document.getElementById('m-ctx').textContent = ctx ? '« '+ctx+' »' : 'Aucun contexte disponible.';
      document.getElementById('modal').classList.add('open');
    }
    function closeModal() { document.getElementById('modal').classList.remove('open'); }

    // Filters
    const filtersEl = document.getElementById('filters');
    TYPES.forEach(t => {
      const colors = {PER:'#3b82f6',LOC:'#22c55e',ORG:'#a855f7',EVT:'#ef4444',DATE:'#eab308'};
      const count  = ITEMS.filter(e=>e.type===t).length;
      if (!count) return;
      const btn = document.createElement('button');
      btn.className = 'filter-btn active';
      btn.style.borderColor = colors[t];
      btn.style.color = colors[t];
      btn.textContent = LABELS[t]+' ('+count+')';
      btn.onclick = () => {
        if (active.has(t)) active.delete(t); else active.add(t);
        btn.classList.toggle('active', active.has(t));
        render();
      };
      filtersEl.appendChild(btn);
    });

    // Legend
    const legendEl = document.getElementById('legend');
    Object.entries({PER:'#3b82f6',LOC:'#22c55e',ORG:'#a855f7',EVT:'#ef4444',DATE:'#eab308'}).forEach(([t,c])=>{
      if (!ITEMS.some(e=>e.type===t)) return;
      legendEl.innerHTML += \`<div class="legend-item"><div class="legend-dot" style="background:\${c}"></div>\${LABELS[t]}</div>\`;
    });

    render();
  </script>
</body>
</html>`
}

interface SummaryPanelProps {
  entities: Entity[]
  relations: Relation[]
  sessionId: string
  originalText: string
  onExport: (format: 'pdf' | 'png', type: 'map' | 'timeline' | 'summary') => Promise<void>
}

const TYPE_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  PER:  { label: 'Personnages',    color: '#3b82f6', bg: '#eff6ff' },
  LOC:  { label: 'Lieux',          color: '#22c55e', bg: '#f0fdf4' },
  ORG:  { label: 'Organisations',  color: '#a855f7', bg: '#faf5ff' },
  EVT:  { label: 'Événements',     color: '#ef4444', bg: '#fef2f2' },
  DATE: { label: 'Dates',          color: '#eab308', bg: '#fefce8' },
}

export default function SummaryPanel({
  entities, relations, sessionId, originalText, onExport,
}: SummaryPanelProps) {
  const [summary, setSummary]           = useState<string | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [exportLoading, setExportLoading]   = useState<string | null>(null)

  // ── Calculs statistiques ────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const byType: Record<string, number> = {}
    entities.forEach(e => { byType[e.type] = (byType[e.type] || 0) + 1 })
    const geocoded  = entities.filter(e => e.latitude != null && e.longitude != null).length
    const withDate  = entities.filter(e => e.date).length
    const avgConf   = entities.length
      ? entities.reduce((s, e) => s + (e.confidence ?? 0.8), 0) / entities.length : 0
    const topEntities = [...entities]
      .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0))
      .slice(0, 8)
    return { byType, geocoded, withDate, avgConf, topEntities }
  }, [entities])

  // ── Mots-clés essentiels (top 3 par type) ────────────────────────────────────
  const keywords = useMemo(() => {
    const result: Array<{ type: string; name: string; conf: number }> = []
    Object.keys(TYPE_CONFIG).forEach(type => {
      entities
        .filter(e => e.type === type)
        .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0))
        .slice(0, 3)
        .forEach(e => result.push({ type, name: e.name, conf: e.confidence ?? 0.8 }))
    })
    return result
  }, [entities])

  // ── Chronologie clé (dates + events) ─────────────────────────────────────────
  const keyChronology = useMemo(() => {
    const dated = entities
      .filter(e => e.date || e.type === 'DATE')
      .map(e => ({
        ...e,
        year: e.date ? parseInt(e.date.slice(0, 4), 10)
          : parseInt((e.name.match(/\d{3,4}/)?.[0] ?? '0'), 10),
      }))
      .filter(e => e.year > 0 && e.year < 2200)
      .sort((a, b) => a.year - b.year)

    // Associer chaque date à un événement proche
    const events = entities.filter(e => e.type === 'EVT')
    return dated.slice(0, 8).map(d => {
      const nearEvent = events.find(ev =>
        ev.context && d.context && (
          ev.context.includes(d.name) || d.context.includes(ev.name)
        )
      )
      return { year: d.year, label: d.name, event: nearEvent?.name }
    })
  }, [entities])

  // ── Points à retenir (générés depuis la distribution) ─────────────────────
  const takeaways = useMemo(() => {
    const points: string[] = []
    const { byType } = stats
    const total = entities.length
    if (total === 0) return []

    const topPER = entities.filter(e => e.type === 'PER')
      .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0)).slice(0, 3)
    const topEVT = entities.filter(e => e.type === 'EVT')
      .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0)).slice(0, 2)
    const topLOC = entities.filter(e => e.type === 'LOC')
      .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0)).slice(0, 2)

    if (topPER.length > 0) {
      const names = topPER.map(e => e.name).join(', ')
      points.push(`Les acteurs principaux du texte sont : ${names}.`)
    }
    if (topEVT.length > 0) {
      const evts = topEVT.map(e => e.name).join(' et ')
      points.push(`Les événements marquants identifiés : ${evts}.`)
    }
    if (topLOC.length > 0) {
      const locs = topLOC.map(e => e.name).join(', ')
      points.push(`Les lieux stratégiques du récit : ${locs}.`)
    }
    if ((byType['PER'] ?? 0) > (byType['LOC'] ?? 0)) {
      points.push('Le texte est centré sur des acteurs individuels — analyse biographique recommandée.')
    } else if ((byType['LOC'] ?? 0) > (byType['PER'] ?? 0)) {
      points.push('Le texte est riche en lieux — une lecture géographique est pertinente.')
    }
    if ((byType['EVT'] ?? 0) >= 3) {
      points.push(`${byType['EVT']} événements clés identifiés — construire une chronologie.`)
    }
    if (stats.geocoded > 0) {
      points.push(`${stats.geocoded} lieu${stats.geocoded > 1 ? 'x' : ''} géocodé${stats.geocoded > 1 ? 's' : ''} — visualisation cartographique disponible.`)
    }
    if (relations.length > 0) {
      points.push(`${relations.length} relation${relations.length > 1 ? 's' : ''} entre entités — consulter le graphe de connaissances.`)
    }
    return points.slice(0, 5)
  }, [entities, stats, relations])

  // ── Questions de révision ─────────────────────────────────────────────────
  const reviewQuestions = useMemo(() => {
    const questions: string[] = []
    const persons = entities.filter(e => e.type === 'PER').slice(0, 3)
    const events  = entities.filter(e => e.type === 'EVT').slice(0, 3)
    const dates   = entities.filter(e => e.type === 'DATE').slice(0, 2)
    const locs    = entities.filter(e => e.type === 'LOC').slice(0, 2)

    if (persons[0]) questions.push(`Qui est ${persons[0].name} et quel est son rôle dans le texte ?`)
    if (events[0])  questions.push(`Quelles sont les causes et conséquences de « ${events[0].name} » ?`)
    if (persons[0] && events[0])
      questions.push(`Comment ${persons[0].name} est-il lié à l'événement « ${events[0].name} » ?`)
    if (dates[0])   questions.push(`Que s'est-il passé en ${dates[0].name} ? Pourquoi cette date est-elle importante ?`)
    if (locs[0] && events[1])
      questions.push(`Quel rôle joue ${locs[0].name} dans le déroulement des événements ?`)
    if (persons[1] && persons[2])
      questions.push(`Comparez les rôles de ${persons[1].name} et ${persons[2].name} dans ce texte.`)

    return questions.slice(0, 5)
  }, [entities])

  // ── Synthèse Mistral ─────────────────────────────────────────────────────
  const fetchSummary = useCallback(async () => {
    if (!originalText.trim()) return
    setSummaryLoading(true)
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000'
      const entityById = Object.fromEntries(entities.map(e => [e.id, e.name]))
      const resp = await fetch(`${apiUrl}/api/v1/analytics/${sessionId}/summarize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          original_text: originalText,
          entities: entities.map(e => ({ name: e.name, type: e.type })),
          relations: relations.map(r => ({
            source_name: r.sourceName || (r.sourceId ? entityById[r.sourceId] : '') || r.sourceId || '',
            target_name: r.targetName || (r.targetId ? entityById[r.targetId] : '') || r.targetId || '',
            relation_type: r.type ?? '',
          })),
        }),
      })
      const data = await resp.json()
      setSummary(data.success ? data.summary : 'Service Mistral non disponible pour le moment.')
    } catch {
      setSummary('Erreur lors de la génération de la synthèse.')
    } finally {
      setSummaryLoading(false)
    }
  }, [sessionId, originalText, entities, relations])

  const handleExport = async (format: 'pdf' | 'png', type: 'map' | 'timeline' | 'summary') => {
    const key = `${type}-${format}`
    setExportLoading(key)
    try { await onExport(format, type) } finally { setExportLoading(null) }
  }

  if (entities.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
        <svg className="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        <p className="text-sm text-slate-500">Analysez un texte pour générer la synthèse</p>
      </div>
    )
  }

  return (
    <div className="p-5 space-y-5 text-white">

      {/* ── Statistiques globales ─────────────────────────────────────────── */}
      <section>
        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
          <span className="w-1.5 h-3 rounded-sm bg-indigo-500" />
          Statistiques globales
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Entités extraites',   value: entities.length,                        color: '#6366f1' },
            { label: 'Relations détectées', value: relations.length,                       color: '#22c55e' },
            { label: 'Lieux géocodés',      value: stats.geocoded,                         color: '#3b82f6' },
            { label: 'Confiance moyenne',   value: `${Math.round(stats.avgConf * 100)} %`, color: '#f59e0b' },
          ].map(s => (
            <div key={s.label}
              className="bg-slate-800/60 border border-white/8 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold" style={{ color: s.color }}>{s.value}</p>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Répartition par type ─────────────────────────────────────────── */}
      <section>
        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
          <span className="w-1.5 h-3 rounded-sm bg-purple-500" />
          Répartition par type
        </h4>
        <div className="space-y-2">
          {Object.entries(TYPE_CONFIG).map(([type, cfg]) => {
            const count = stats.byType[type] || 0
            const pct = entities.length ? (count / entities.length) * 100 : 0
            return (
              <div key={type} className="flex items-center gap-3">
                <span className="w-24 text-[11px] text-slate-400 text-right flex-shrink-0">
                  {cfg.label}
                </span>
                <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, background: cfg.color }} />
                </div>
                <span className="w-6 text-[11px] text-slate-300 font-semibold flex-shrink-0">
                  {count}
                </span>
              </div>
            )
          })}
        </div>
      </section>

      {/* ── Mots-clés essentiels ─────────────────────────────────────────── */}
      {keywords.length > 0 && (
        <section>
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
            <span className="w-1.5 h-3 rounded-sm bg-cyan-500" />
            Mots-clés essentiels
            <span className="ml-1 text-[9px] text-slate-600 normal-case font-normal">
              — entités les plus fiables par catégorie
            </span>
          </h4>
          <div className="flex flex-wrap gap-2">
            {keywords.map((kw, i) => {
              const cfg = TYPE_CONFIG[kw.type]
              return (
                <span key={i}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold"
                  style={{
                    background: `${cfg.color}15`,
                    color: cfg.color,
                    border: `1px solid ${cfg.color}35`,
                  }}
                >
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                    style={{ background: cfg.color }} />
                  {kw.name}
                  <span className="opacity-40 text-[9px]">{cfg.label}</span>
                </span>
              )
            })}
          </div>
        </section>
      )}

      {/* ── Chronologie clé ──────────────────────────────────────────────── */}
      {keyChronology.length > 0 && (
        <section>
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
            <span className="w-1.5 h-3 rounded-sm bg-amber-500" />
            Chronologie clé
          </h4>
          <div className="relative pl-4 space-y-2">
            <div className="absolute left-0 top-1 bottom-1 w-px bg-amber-500/30" />
            {keyChronology.map((item, i) => (
              <div key={i} className="relative flex gap-3 items-start">
                <span className="absolute -left-[5px] w-2.5 h-2.5 rounded-full border-2
                  border-amber-500 bg-slate-900 flex-shrink-0 mt-0.5" />
                <div className="ml-3">
                  <span className="text-[11px] font-bold text-amber-400">{item.year}</span>
                  {item.event ? (
                    <span className="text-[11px] text-slate-300 ml-2">{item.event}</span>
                  ) : (
                    <span className="text-[11px] text-slate-500 ml-2">{item.label}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── Points à retenir ─────────────────────────────────────────────── */}
      {takeaways.length > 0 && (
        <section>
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
            <span className="w-1.5 h-3 rounded-sm bg-emerald-500" />
            Points à retenir
          </h4>
          <ul className="space-y-2">
            {takeaways.map((point, i) => (
              <li key={i} className="flex gap-2 items-start text-[12px] text-slate-300 leading-snug">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 flex-shrink-0 mt-1.5" />
                {point}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── Entités principales ───────────────────────────────────────────── */}
      {stats.topEntities.length > 0 && (
        <section>
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
            <span className="w-1.5 h-3 rounded-sm bg-blue-500" />
            Entités principales
            <span className="ml-1 text-[9px] text-slate-600 normal-case font-normal">
              — classées par confiance NER
            </span>
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {stats.topEntities.map(e => {
              const cfg = TYPE_CONFIG[e.type]
              return (
                <div key={e.id} className="rounded-lg border px-3 py-2"
                  style={{ borderColor: `${cfg?.color}40`, background: `${cfg?.color}10` }}>
                  <p className="text-xs font-semibold text-white truncate">{e.name}</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-[10px]" style={{ color: cfg?.color }}>{cfg?.label}</span>
                    <span className="text-[10px] text-slate-500">
                      {Math.round((e.confidence ?? 0.8) * 100)} %
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* ── Questions de révision ─────────────────────────────────────────── */}
      {reviewQuestions.length > 0 && (
        <section>
          <h4 className="text-[10px] font-bold text-amber-400/70 uppercase tracking-widest mb-3 flex items-center gap-1.5">
            <span className="w-1.5 h-3 rounded-sm bg-amber-500" />
            Questions de révision
          </h4>
          <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl px-4 py-3 space-y-2">
            {reviewQuestions.map((q, i) => (
              <div key={i} className="flex gap-2.5 text-[12px] text-slate-300 leading-snug">
                <span className="font-bold text-amber-400/60 flex-shrink-0 w-5">{i + 1}.</span>
                {q}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── Synthèse académique Mistral ───────────────────────────────────── */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
            <span className="w-1.5 h-3 rounded-sm bg-blue-600" />
            Synthèse académique
          </h4>
          {!summary && (
            <button onClick={fetchSummary} disabled={summaryLoading}
              className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500
                disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center gap-2">
              {summaryLoading ? (
                <>
                  <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Génération…
                </>
              ) : 'Générer avec Mistral'}
            </button>
          )}
          {summary && (
            <button onClick={() => { setSummary(null); fetchSummary() }}
              className="text-[11px] text-slate-500 hover:text-slate-300 transition">
              Régénérer
            </button>
          )}
        </div>

        {summary ? (
          <div className="bg-slate-800/40 border border-white/8 rounded-xl p-4">
            <p className="text-[13px] text-slate-200 leading-relaxed whitespace-pre-line">{summary}</p>
            <div className="flex items-center justify-end gap-2 mt-3 pt-3 border-t border-white/8">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-500 flex-shrink-0" />
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">Mistral AI</span>
            </div>
          </div>
        ) : !summaryLoading ? (
          <div className="bg-slate-800/20 border border-dashed border-white/10 rounded-xl p-6 text-center">
            <p className="text-sm text-slate-600">
              Cliquez sur "Générer avec Mistral" pour obtenir une synthèse académique du texte analysé.
            </p>
          </div>
        ) : (
          <div className="bg-slate-800/20 border border-white/8 rounded-xl p-6 text-center">
            <svg className="animate-spin w-5 h-5 text-blue-500 mx-auto mb-2" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <p className="text-sm text-slate-500">Mistral génère la synthèse…</p>
          </div>
        )}
      </section>

      {/* ── Export ───────────────────────────────────────────────────────── */}
      <section>
        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
          <span className="w-1.5 h-3 rounded-sm bg-slate-500" />
          Exporter l'analyse
        </h4>

        <div className="space-y-2">

          {/* Rapport PDF — export principal */}
          <div className="bg-slate-800/50 border border-white/8 rounded-xl p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-200">Rapport d'analyse complet</p>
                <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                  Entités, relations, statistiques NER, points clés et conclusions — format PDF pour impression ou dépôt académique.
                </p>
              </div>
              <button
                onClick={() => handleExport('pdf', 'summary')}
                disabled={exportLoading === 'summary-pdf'}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500
                  disabled:opacity-50 disabled:cursor-not-allowed transition text-xs font-semibold text-white flex-shrink-0"
              >
                {exportLoading === 'summary-pdf'
                  ? <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                  : <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                }
                PDF
              </button>
            </div>
          </div>

          {/* Carte + Chronologie sur la même ligne */}
          <div className="grid grid-cols-2 gap-2">

            {/* Carte géographique */}
            <div className="bg-slate-800/50 border border-white/8 rounded-xl p-3 space-y-2">
              <div>
                <p className="text-xs font-semibold text-slate-200">Carte géographique</p>
                <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                  Localisation des entités sur une carte mondiale.
                </p>
              </div>
              <div className="space-y-1.5">
                <button
                  onClick={() => handleExport('png', 'map')}
                  disabled={exportLoading === 'map-png'}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg
                    bg-slate-700/60 hover:bg-slate-600/60 border border-white/8 hover:border-white/20
                    disabled:opacity-50 disabled:cursor-not-allowed transition text-xs text-slate-300"
                >
                  {exportLoading === 'map-png'
                    ? <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                    : <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                  }
                  PNG — impression
                </button>
                <button
                  onClick={() => downloadHtml(generateInteractiveMapHtml(entities, relations), 'temporal-atlas-carte.html')}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg
                    bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/25
                    hover:border-emerald-500/40 transition text-xs text-emerald-300 font-medium"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                  </svg>
                  HTML — interactive
                </button>
              </div>
            </div>

            {/* Chronologie */}
            <div className="bg-slate-800/50 border border-white/8 rounded-xl p-3 space-y-2">
              <div>
                <p className="text-xs font-semibold text-slate-200">Chronologie</p>
                <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                  Frise temporelle des événements détectés.
                </p>
              </div>
              <div className="space-y-1.5">
                <button
                  onClick={() => handleExport('pdf', 'timeline')}
                  disabled={exportLoading === 'timeline-pdf'}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg
                    bg-slate-700/60 hover:bg-slate-600/60 border border-white/8 hover:border-white/20
                    disabled:opacity-50 disabled:cursor-not-allowed transition text-xs text-slate-300"
                >
                  {exportLoading === 'timeline-pdf'
                    ? <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                    : <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                  }
                  PDF — impression
                </button>
                <button
                  onClick={() => downloadHtml(generateInteractiveTimelineHtml(entities, relations), 'temporal-atlas-chronologie.html')}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg
                    bg-amber-600/15 hover:bg-amber-600/25 border border-amber-500/25
                    hover:border-amber-500/40 transition text-xs text-amber-300 font-medium"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  HTML — interactive
                </button>
              </div>
            </div>

          </div>
        </div>
      </section>

    </div>
  )
}

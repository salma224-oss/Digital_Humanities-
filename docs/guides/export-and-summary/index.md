# Export & summary

Synthèse pédagogique et exports pour cours ou rapport.

## Synthèse Mistral

`SummaryPanel.tsx` appelle :

`POST /api/v1/analytics/{session_id}/summarize`

Produit un résumé académique structuré à partir du texte source, des entités et relations.

## Exports

| Format | Type | Usage |
|--------|------|-------|
| PNG | Carte, timeline, synthèse | Projection en classe |
| PDF | Rapport composite | Distribution aux étudiants |

Implémentation : callbacks `onExport` dans Explorer / Classroom, backend `backend-api/src/routes/export.js` (Puppeteer selon config).

## Statistiques locales

Le panneau affiche :

- Comptage par type d'entité
- Taux de géocodage
- Entités les plus confiantes
- Nombre de relations

## StoryPin (export narratif)

Depuis la carte : récit première personne → export SVG possible côté client.

Pas d'export image BD générée par IA.

# Phase 4 — Mode Classroom + Export (Mois 5)

<p align="center">
  <img src="images/phase4_classroom.svg" alt="Phase 4 classroom" width="700">
</p>

## Objectifs

- Authentification **multi-rôles** (professeur, étudiant)
- **Sessions** Classroom avec partage temps réel
- **Annotations** collaboratives (Socket.IO)
- **Export** pédagogique PDF / PNG

## Mode Classroom

<p align="center">
  <img src="../../guides/classroom-mode/images/06_classroom.svg" alt="Classroom mode" width="700">
</p>

*Professeur partage une analyse ; les étudiants reçoivent entités, graphe et visualisations.*

[Guide Classroom →](../../guides/classroom-mode/index.md)

## Flux temps réel

```mermaid
sequenceDiagram
    participant P as Professeur
    participant S as Socket.IO
    participant E as Étudiants
    P->>S: share_analysis
    S->>E: broadcast entities + graph
    E->>S: annotation
    S->>P: notification
```

## Export & synthèse

<p align="center">
  <img src="../../guides/nlp-pipeline/images/01_ner_results.svg" alt="Summary export" width="700">
</p>

*Panneau Synthèse — statistiques + résumé Mistral + export.*

[Guide Export →](../../guides/export-and-summary/index.md)

## Non livré (CDC)

- Bibliothèque communautaire publique (`visualizations.is_public` en SQL seulement)

## Suite

→ [Phase 5 — Tests & finalisation](../phase-5/index.md)

# Classroom mode

<p align="center">
  <img src="images/06_classroom.svg" alt="Classroom mode" width="700">
</p>

Environnement pédagogique : le **professeur** pilote l'analyse, les **étudiants** explorent la même session en temps réel.

## Routes & auth

| Route | Rôle |
|-------|------|
| `/classroom` | Professeur, étudiant, admin |
| Magic-link | Email académique → JWT Classroom |

Backend : `backend-api/src/routes/auth.js`, `sessions.js`, `socket/classroom.js`

## Architecture Classroom

```mermaid
flowchart TB
    P[Professeur] -->|Analyse NLP| NLP[FastAPI]
    P -->|shareAnalysis| WS[Socket.IO]
    WS --> S1[Étudiant 1]
    WS --> S2[Étudiant 2]
    P --> PG[(PostgreSQL sessions)]
```

## Fonctionnalités

| Fonction | Statut |
|----------|--------|
| Création / rejoindre session | Oui |
| Partage analyse (entités, graphe) | Oui — `useClassroomSocket` |
| Annotations temps réel | Oui |
| Onglets identiques à Explorer | Oui (carte, graphe, what-if, …) |
| Tableau de bord avancé stats classe | Partiel |
| Export session PDF professeur | Oui via SummaryPanel |

## Fichiers clés

- `frontend/src/pages/ClassroomPage.tsx` (~1800 lignes)
- `frontend/src/hooks/useClassroomSocket.ts`
- `frontend/src/services/api.ts` → `classroomApi`

## Différence avec Explorer

| | Explorer | Classroom |
|---|----------|-------------|
| Auth | Email / mot de passe | Magic-link académique |
| Données | Historique local + API | Session partagée |
| Graphe | HistoricalGraphView | GraphView + partage WS |

## Guide professeur (résumé)

1. Se connecter en mode Classroom
2. Créer une session, coller le texte, **Analyser**
3. Vérifier carte / graphe
4. **Partager** avec le code session
5. Les étudiants rejoignent et annotent

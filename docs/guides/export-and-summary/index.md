# Synthèse Académique & Exports

Le module **Synthèse Académique & Exports** de **Temporal Atlas** regroupe les outils de génération de résumés de cours intelligents, d'analyses statistiques de textes historiques et de moteurs d'exportation de rapports pédagogiques sous formats PDF, PNG et HTML interactif autonome.

---

## Ce que ça fait

Ce module remplit deux rôles principaux :
1. **Fiche de Révision & Analyse Statistique** : Calcule et affiche des métriques globales, des mots-clés par type, une chronologie clé, des points à retenir dynamiques, et des questions de révision pour tester les connaissances.
2. **Synthèse LLM** : Interroge l'API Mistral pour rédiger un résumé structuré en trois volets : la thèse générale du document, la liste commentée des acteurs clés et le fil conducteur chronologique.
3. **Moteur d'Export Hybride** : 
   * **Exports Statiques (Serveur)** : Convertit l'état de la carte, de la frise ou du rapport de synthèse en fichiers PDF ou PNG à l'aide d'un service d'exportation Node.js/Puppeteer.
   * **Exports Interactifs (Client)** : Génère et télécharge instantanément des pages HTML autonomes et interactives (embarquant Leaflet pour la carte et du code custom pour la frise) pour une consultation hors ligne.

### Schéma du Flux de Génération et d'Export
```mermaid
flowchart TD
    subgraph Analyse & Statistiques
        TXT[Texte source analysé]
        ENT[Liste d'entités validées]
        CALC[Calcul de statistiques, points clés et questions]
        MIST[Mistral API /summarize]
    end

    subgraph Interface Synthèse (SummaryPanel.tsx)
        UI_STATS[Statistiques & Répartition]
        UI_QA[Questions de révision & Mots-clés]
        UI_SUM[Résumé académique rédigé]
    end

    subgraph Moteur d'Export
        B_EXP[Proxy Backend /api/export/{type} - Puppeteer]
        CLI_HTML[Générateur HTML Interactif Client]
    end

    subgraph Fichiers en Sortie
        PDF[Rapport PDF ou Frise PDF]
        PNG[Image Haute Résolution PNG de la Carte]
        HTML[Fichiers HTML interactifs autonomes]
    end

    TXT & ENT --> CALC & MIST
    CALC --> UI_STATS & UI_QA
    MIST --> UI_SUM
    UI_STATS & UI_QA & UI_SUM --> B_EXP & CLI_HTML
    B_EXP --> PDF & PNG
    CLI_HTML --> HTML
```

---

## Composants Détaillés de la Synthèse

L'onglet **Synthèse** (ou **Summary**) de l'application est conçu comme un tableau de bord pédagogique complet :

| Composant | Description / Mode de calcul | Intérêt pédagogique |
| :--- | :--- | :--- |
| **Statistiques Globales** | Nombre d'entités, de relations, de lieux géocodés et moyenne de confiance globale du modèle NER. | Donne une vue d'ensemble quantitative du document historique. |
| **Répartition par type** | Graphique en barres horizontales colorées montrant la distribution relative des classes d'entités (`PER`, `LOC`, `ORG`, `EVT`, `DATE`). | Permet d'identifier si le document est plutôt biographique (PER), géographique (LOC) ou chronologique (DATE). |
| **Mots-clés Essentiels** | Sélection des 3 entités de chaque classe ayant le plus haut taux de confiance d'extraction NER. | Met en évidence les concepts clés sans le bruit du texte brut. |
| **Chronologie Clé** | Ordonnancement automatique des 8 premières dates détectées et association avec un événement (`EVT`) présent dans le même contexte textuel. | Fournit un mini-fil conducteur temporel structuré. |
| **Points à Retenir** | Génération de phrases récapitulatives basées sur l'analyse de la distribution (ex: liste des acteurs majeurs, types de relations détectées). | Résume les grandes lignes du document sous forme de puces. |
| **Questions de Révision** | Création automatique de 5 questions de révision ciblées (ex: *Qui est X et son rôle ?*, *Comparez Y et Z*, *Que s'est-il passé en date D ?*). | Permet à l'étudiant d'auto-évaluer sa compréhension ou à l'enseignant de préparer sa séance. |
| **Synthèse Académique (Mistral)** | Résumé approfondi en trois sections (Thèse, Protagonistes, Fil conducteur) généré par l'API de modèle de langage. | Fournit une lecture fluide du document sans le jargon ou le bruit. |

---

## Utilisation : Quand et comment ça fonctionne

### Quand l'utiliser ?
* **Préparer des fiches de révision** : Pour générer instantanément une fiche récapitulative claire à partir d'un texte historique complexe.
* **Créer des supports de cours** : Pour exporter des images haute résolution de cartes géospatiales ou de frises temporelles à insérer dans des présentations (PowerPoint, etc.).
* **Distribuer des rapports papier** : Pour télécharger un rapport composite PDF complet de la session à distribuer aux étudiants.
* **Travailler hors ligne** : Pour exporter une version interactive HTML locale de la carte ou de la frise ne nécessitant pas de serveur actif.

### Comment ça fonctionne (Étapes)
1. **Accéder à l'onglet** : Sélectionner l'onglet **Synthèse** après avoir soumis le texte historique.
2. **Consulter les sections automatiques** : Parcourir les statistiques, les mots-clés, la chronologie clé, les points à retenir et les questions de révision.
3. **Générer le résumé Mistral** : Cliquer sur **Générer avec Mistral**. Le système interroge le backend NLP qui extrait le prompt structuré, l'envoie à Mistral AI en format JSON et l'affiche à l'écran.
4. **Lancer un export** :
   * **Exporter le rapport PDF** : Dans la section *Exporter l'analyse*, cliquer sur **PDF** à côté du Rapport complet.
   * **Exporter la carte en PNG** : Cliquer sur **PNG — impression** sous *Carte géographique*.
   * **Exporter la carte en HTML interactive** : Cliquer sur **HTML — interactive** pour enregistrer un fichier HTML autonome intégrant la carte et les marqueurs cliquables.
   * **Exporter la frise en HTML interactive** : Cliquer sur **HTML — interactive** sous *Chronologie* pour enregistrer la frise chronologique groupée par année avec filtres interactifs locaux.

### Schéma d'Interaction de l'Utilisateur (Export Serveur)
```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant S as Panneau Synthèse (SummaryPanel)
    participant B as Backend API (/api/export)
    participant E as Service Export (Puppeteer)

    U->>S: Clique sur Exporter en PDF/PNG
    S->>B: Requête POST /api/export/summary {data, format}
    Note over B: Initialise l'environnement de rendu HTML temporaire
    B->>E: Génère le document via Puppeteer headless browser
    E-->>B: Retourne le buffer binaire (Blob PDF ou PNG)
    B-->>S: Envoie le fichier binaire en réponse
    Note over S: Déclenche le téléchargement client-side
    S->>U: Télécharge le fichier "temporal-atlas-summary.pdf"
```

---

## Spécifications Techniques

### Configuration du Service d'Export
* **Puppeteer** : Le backend Node.js (`backend-api`) pilote un navigateur Chromium en tâche de fond pour capturer le rendu exact des visualisations réactives (D3.js, CSS grid).
* **StoryPin (Export SVG)** : Permet d'exporter localement et instantanément la structure narrative d'un marqueur de carte en format vectoriel sans faire appel au serveur.
* **Générateur HTML Client-side** : Fonctions autonomes dans `SummaryPanel.tsx` assemblant le code HTML et CSS Leaflet + JavaScript de base de façon dynamique.

### Fichiers clés
* [SummaryPanel.tsx](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/frontend/src/components/Summary/SummaryPanel.tsx) : Interface de synthèse, calcul des statistiques pédagogiques, et déclencheur d'exports client/serveur.
* [export.js (routes)](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-api/src/routes/export.js) : API d'exportation Node.js / Puppeteer.


# Synthèse Académique & Exports

La **Synthèse Académique & Exports** de **Temporal Atlas** regroupe les fonctionnalités de génération de résumés de cours intelligents et les outils d'exportation de rapports pédagogiques sous format PDF ou PNG.

---

## Ce que ça fait

Ce module remplit deux rôles principaux :
1. **Synthèse LLM** : Interroge l'API Mistral pour rédiger un résumé structuré en trois volets : la thèse générale du document, la liste commentée des acteurs clés et le fil conducteur chronologique.
2. **Moteur d'Export** : Convertit l'état actuel de l'application (carte géographique, frise chronologique ou rapport de synthèse) en fichiers téléchargeables pour une utilisation hors ligne, à l'aide d'un service d'exportation PDF/PNG piloté par le serveur.

### Schéma du Flux de Génération et d'Export
```mermaid
flowchart TD
    subgraph Génération de Synthèse
        TXT[Texte source analysé]
        ENT[Liste d'entités validées]
        MIST[Mistral API /summarize]
        SUM[Résumé académique rédigé]
    end

    subgraph Moteur d'Export
        UI[Composants UI : Map, Timeline, Summary]
        B_EXP[Proxy Backend /api/export/{type}]
        PUPP[Export Server : Puppeteer / SVG Render]
    end

    subgraph Fichiers en Sortie
        PDF[Rapport Composite PDF]
        PNG[Image Haute Résolution PNG]
    end

    TXT & ENT --> MIST --> SUM
    UI & SUM --> B_EXP --> PUPP
    PUPP --> PDF & PNG
```

---

## Utilisation : Quand et comment ça fonctionne

### Quand l'utiliser ?
* **Préparer des fiches de révision** : Pour générer instantanément une fiche récapitulative claire à partir d'un texte historique complexe.
* **Créer des supports de cours** : Pour exporter des images haute résolution de cartes géospatiales ou de frises temporelles à insérer dans des présentations (PowerPoint, etc.).
* **Distribuer des rapports papier** : Pour télécharger un rapport composite PDF complet de la session à distribuer aux étudiants.

### Comment ça fonctionne (Étapes)
1. **Accéder à l'onglet** : Sélectionner l'onglet **Synthèse** (ou **Summary**).
2. **Consulter la synthèse générée** : Le système affiche automatiquement la thèse principale, la liste des protagonistes et la dynamique du texte.
3. **Consulter les statistiques** : Visualiser les graphiques de répartition par type d'entités et le taux de géocodage réussi des lieux.
4. **Lancer un export** :
   * Cliquer sur le bouton **Exporter en PDF** pour obtenir le rapport textuel imprimable.
   * Depuis la carte ou la frise, cliquer sur les boutons d'export dédiés pour récupérer l'image correspondante en **PNG** ou le vecteur en **SVG**.

### Schéma d'Interaction de l'Utilisateur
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

### Fichiers clés
* [SummaryPanel.tsx](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/frontend/src/components/Summary/SummaryPanel.tsx) : Interface de synthèse et déclencheur d'exports.
* [export.js (routes)](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-api/src/routes/export.js) : API d'exportation Node.js / Puppeteer.

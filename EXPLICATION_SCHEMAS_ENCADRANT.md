# Explication des Schémas par Phase — Pour l'Encadrant

Ce document explique chaque schéma "Ce que ça fait" que vous retrouvez dans les guides GitHub, avec des explications claires et des analogies.

---

## INTRODUCTION: Comment fonctionne Temporal Atlas globalement

```
Utilisateur → Upload PDF/Texte → Backend NLP traite → 4 Visualisations s'affichent
```

Un utilisateur historien upload un texte historique (ex: texte sur Napoléon). Le système:
1. **Extrait les informations** (personnages, lieux, dates, relations)
2. **Organise ces données** dans 4 "lentilles" (onglets)
3. **Affiche les résultats**

---

## PHASE 1: NLP PIPELINE — "Ce que ça fait"

### Le Schéma Principal

```mermaid
flowchart TD
    subgraph Entrée
        TXT[Texte brut ou PDF]
    end

    subgraph Prétraitement
        OCR[Nettoyage OCR & Corrections Regex]
        ROM[Normalisation des chiffres romains]
    end

    subgraph Pipeline["FastAPI - api/v1/process"]
        NER[Extraction d'Entités Named Entity Recognition]
        REG[Fallback Regex pour Dates FR]
        REL[Extraction de Relations REBEL]
        GEO[Géocodage Nominatim + Cache]
    end

    subgraph Base de Connaissances
        NEO[(Persistance Neo4j / Mémoire)]
    end

    subgraph Sorties
        JSON[Structure JSON Unifiée]
    end

    TXT --> OCR --> ROM --> NER
    NER --> REG
    REG --> REL
    REL --> GEO
    GEO --> NEO
    NEO --> JSON
```

### Ce que ça veut dire, étape par étape

**ÉTAPE 1: Entrée (Utilisateur soumet)**
- L'utilisateur colle un texte ou upload un PDF
- Exemple: "Napoléon Bonaparte a conquis l'Égypte le 15 mai 1798"

**ÉTAPE 2: Nettoyage (Préparation du texte)**
- **OCR Cleanup**: Corriger les erreurs de lecture (si PDF scanné)
  - Ex: Si le texte dit "Mehmet II" mais c'est écrit mal, on corrige
- **Roman numeral normalization**: Convertir "XIIe siècle" → "12e siècle"

**ÉTAPE 3: Extraction d'Entités (NLP)**
- **NER (Named Entity Recognition)**: Identifier les types d'informations
  - `PERSONNE`: Napoléon Bonaparte
  - `LIEU`: Égypte
  - `DATE`: 15 mai 1798
  - `ÉVÉNEMENT`: Conquête
  - `ORGANISATION`: (si présente)

**ÉTAPE 4: Extraction de Relations (REBEL)**
- Trouver les **connections** entre entités
- Exemple: `Napoléon` --[conquiert]--> `Égypte`
- Crée des triplets: (Sujet - Relation - Objet)

**ÉTAPE 5: Géocodage (Localisation)**
- Convertir les noms de lieux en coordonnées GPS
- Exemple: "Égypte" → Latitude: 26.8°N, Longitude: 30.8°E
- Utilise Nominatim API (OpenStreetMap)

**ÉTAPE 6: Stockage (Base de Connaissances)**
- Tout se stocke en Neo4j (base de données graphe) ou en mémoire
- Pour réutilisation ultérieure

**ÉTAPE 7: Sortie**
- Format JSON unifié que le Frontend peut afficher

### Analogie simple pour l'expliquer
> "C'est comme lire une histoire et écrire sur des fiches:
> - Fiche personnages: Napoléon, Joséphine, Nelson...
> - Fiche lieux: Paris, Égypte, Londres...
> - Fiche dates: 1789, 1798, 1815...
> - Fiche relations: Napoléon aime Joséphine, Napoléon conquiert Égypte..."

---

## PHASE 2: GEOSPATIAL MAPPING — "Ce que ça fait"

### Le Schéma Principal

```mermaid
flowchart TD
    subgraph Données
        LOC[Entités de lieu LOC géocodées]
        REL[Relations géographiques situées]
        DATE[Entités temporelles DATE associées]
    end

    subgraph Rendu Carte Mapbox
        M_MK[Marqueurs colorés par entité]
        M_AR[Arcs animés entre lieux reliés]
        M_FB[WebGLFallback si GPU limité]
    end

    subgraph Contrôles Temporels
        SLIDER[Slider Temporel / Bouton Play]
        FILTER[Filtrage des lieux selon entity.date]
    end

    LOC --> M_MK
    REL --> M_AR
    DATE --> SLIDER
    SLIDER -->|Affiche progressivement| M_MK
    SLIDER -->|Met à jour| M_AR
```

### Ce que ça veut dire

**Trois Sources de Données**
1. **LOC (Lieux)**: Tous les endroits cités dans le texte avec coordonnées GPS
2. **REL (Relations)**: Les connections entre lieux ("A -> B", "B -> C")
3. **DATE (Dates)**: Les moments auxquels les événements se produisent

**Rendu sur la Carte**
- **Marqueurs**: Points colorés sur la carte pour chaque lieu
- **Arcs**: Flèches animées montrant les chemins (ex: route commerciale, campagne militaire)
- **Fallback**: Si l'ordinateur est faible, utilise rendu léger

**Contrôle Temporel (La partie interactive)**
- **Slider**: Un curseur pour avancer/reculer dans le temps
- **Play**: Bouton pour animer automatiquement
- **Filtrage**: Masquer les lieux qui ne sont pas encore "arrivés"

### Exemple pratique
Utilisateur upload un texte sur les **Campagnes Napoléoniennes**:
1. **Marqueurs** s'affichent: Paris, Austerlitz, Égypte, Waterloo
2. **Arcs** se tracent: Paris → Austerlitz, Paris → Égypte
3. **Slider à 1789**: On voit juste Paris
4. **Slider à 1798**: Apparaît Égypte + arc Paris-Égypte
5. **Slider à 1815**: Apparaît Waterloo + arc
6. **Click Play**: Ça anime comme un film!

### Analogie simple
> "C'est une carte interactive avec un curseur temps. Vous regardez l'histoire se dérouler géographiquement, comme si vous suiviez une armée avec le doigt sur une carte physique, mais en automatique."

---

## PHASE 3: TIMELINE (Frise Chronologique) — "Ce que ça fait"

### Le Schéma Principal

```mermaid
flowchart TD
    subgraph Saisie brute
        TXT[Texte d'origine]
        ENT[Entités de type DATE extraites]
    end

    subgraph Service de Traitement["timeline_service.py"]
        SPLIT[Découpage en phrases complètes]
        EXT_Y[Extraction & validation de l'année numérique]
        FIND[Recherche de la phrase contenant l'année et l'entité]
        QUAL[Validation de qualité : élimine fragments, minuscules, sans verbe]
        TITLE[Génération de titres courts via regex fallback]
    end

    subgraph Enrichissement LLM["Mistral API (Optionnel)"]
        LLM[Appel batch Mistral : Titre narratif 2-4 mots + Description immersive]
    end

    subgraph Rendu Visuel["TimelineView.tsx"]
        D3[Visualisation interactive D3.js]
    end

    TXT & ENT --> SPLIT
    SPLIT --> EXT_Y --> FIND --> QUAL --> TITLE
    TITLE -->|Si clé API présente| LLM
    TITLE -->|Sinon Fallback| D3
    LLM --> D3
```

### Ce que ça veut dire

**Extraction Brute**
1. Prendre le texte d'origine
2. Chercher toutes les dates extraites (ex: 1789, 1815)

**Traitement (timeline_service.py)**
1. **Découpage**: Diviser le texte en phrases complètes
2. **Extraction d'année**: Retrouver chaque année, la valider numériquement
3. **Recherche**: Pour chaque année, trouver la phrase qui la contient
4. **Nettoyage**: Vérifier que la phrase est valide (pas trop courte, pas juste du bruit)
5. **Titre auto**: Générer un titre court (ex: "Bataille de..." ) via expression régulière

**Enrichissement Optionnel (IA Mistral)**
- Si vous avez la clé API Mistral: Demander à l'IA de réécrire le titre et la description de manière plus narrative
- Exemple: "1789" + "Storming of the Bastille" → IA dit: "Prise de la Bastille: Le peuple se soulève"

**Rendu (D3.js)**
- Afficher les événements sur une frise horizontale interactive
- Chaque point = un événement à une année

### Exemple pratique
Texte: "Le 14 juillet 1789, les parisiens ont pris la Bastille. Le 21 janvier 1793, Louis XVI a été exécuté."

**Résultat**:
- Point 1: 1789 - "Prise de la Bastille" - Description: "Les parisiens se révoltent..."
- Point 2: 1793 - "Exécution de Louis XVI" - Description: "Le roi est jugé et condamné..."

**Interaction**: Cliquer sur un point = voir les détails en popup

### Analogie simple
> "C'est une frise histoire classique (comme au musée), mais interactive. Au lieu de lire "1789: révolution", vous voyez une frise avec les événements clés en ordre chronologique, et si vous cliquez, vous avez plus de détails."

---

## PHASE 4: KNOWLEDGE GRAPH — "Ce que ça fait"

### Le Schéma Principal

```mermaid
flowchart TD
    subgraph Extraction
        ENT[Entités historiques : 14 types]
        REL[Relations extraites : 13 types]
    end

    subgraph Analyse Topologique["NetworkX Python"]
        DEG[Centralité de degré / PageRank]
        COM[Détection de communautés géopolitiques]
        FIND[Détection de patterns : Alliance, Conflit, Hub, Broker, Hiérarchie]
    end

    subgraph Rendu Visuel["vis-network JavaScript"]
        PHYS[Force-directed Layout ForceAtlas2]
        COLL[Code couleur par communauté]
        INTE[Explorateur de nœuds interactif]
    end

    ENT & REL --> DEG & COM & FIND
    DEG & COM & FIND --> PHYS & COLL & INTE
```

### Ce que ça veut dire

**Extraction des Données**
- **ENT**: Les 14 types d'entités (personnes, lieux, organisations, etc.)
- **REL**: Les 13 types de relations ("conquiert", "épouse", "allié avec", etc.)

**Analyse Topologique (Backend avec NetworkX)**
1. **Centralité**: Quel personnage/lieu est le plus important?
   - PageRank: Qui a le plus de connexions?
   - Exemple: Napoléon a 50 connexions → très central
2. **Communautés**: Groupes d'entités liées entre elles
   - Exemple: Bloc "France", Bloc "Autriche", Bloc "Russie"
3. **Patterns**: Détecter automatiquement les structures
   - "Alliance": Deux communautés qui collaborent
   - "Conflit": Deux communautés en opposition
   - "Hub": Une entité centrale reliant tous
   - "Broker": Une entité qui relie deux groupes séparés
   - "Hiérarchie": Une structure de chef/subordonnés

**Rendu Visuel (Frontend)**
1. **ForceAtlas2**: Algorithme qui place les nœuds pour que le graphe soit lisible
   - Les entités liées se rapprochent
   - Les entités non liées s'éloignent
2. **Couleurs**: Chaque communauté a sa couleur
3. **Interactivité**: Cliquer sur un nœud pour voir ses connexions

### Exemple pratique
Texte sur les "Guerres Napoléoniennes":

**Graphe généré**:
- **Nœuds**: Napoléon, France, Autriche, Russie, Britannique, Nelson, Koutouzov, Talleyrand
- **Relations**: 
  - Napoléon →[commande]→ France
  - France →[conflit]→ Autriche
  - France →[conflit]→ Russie
  - Britannia →[allié]→ Autriche
  - Nelson →[commande]→ Britannia

**Analyse automatique**:
- Napoléon: Centralité = 0.95 (très important)
- Communauté "Bloc Napoléonien": [France, Napoléon, Talleyrand]
- Communauté "Coalition": [Autriche, Russie, Britannia, Nelson]
- Pattern détecté: "CONFLIT entre deux blocs majeurs"

**Rendu**:
- Bloc Napoléonien: Couleur rouge (gauche)
- Coalition: Couleur bleu (droite)
- Arc rouge-bleu: "CONFLIT"

### Analogie simple
> "C'est comme un organigramme de société, mais pour une bataille. Vous voyez qui dirige qui, qui combat qui, qui est allié avec qui. Et le système vous dit automatiquement: 'Napoléon est le chef', 'Il y a deux camps opposés', etc."

---

## BONUS: Comment Extraire Données d'un PDF/URL?

### Architecture générale

```mermaid
graph TB
    subgraph User["Utilisateur"]
        UPLOAD["Sélectionne PDF/URL"]
    end
    
    subgraph Frontend["React (Client-Side)"]
        PDF_JS["pdfjs-dist"]
        LOAD["fetch() si URL"]
    end
    
    subgraph Backend["FastAPI (Serveur)"]
        EXTRACT["Extraction texte"]
        CLEAN["Nettoyage"]
    end
    
    subgraph Output["Texte extrait"]
        TEXT["String texte brut"]
    end
    
    UPLOAD -->|Si PDF small| PDF_JS
    UPLOAD -->|Si URL| LOAD
    UPLOAD -->|Si DOCX/PPTX| EXTRACT
    PDF_JS -->|Client-side| TEXT
    LOAD -->|Client-side| TEXT
    EXTRACT -->|Server-side| CLEAN
    CLEAN --> TEXT
```

### Cas 1: PDF (Petit - Frontend)
**Code Frontend (React)**:
```javascript
import * as pdfjsLib from 'pdfjs-dist';

async function extractFromPDF(file) {
    const pdf = await pdfjsLib.getDocument(file).promise;
    let fullText = '';
    
    for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const text = textContent.items.map(item => item.str).join(' ');
        fullText += text + '\n';
    }
    
    return fullText; // Envoyer au backend NLP
}
```

**Avantage**: Rapide, pas d'upload massif  
**Limitation**: Pas bon pour les PDFs scannés (image) → OCR nécessaire

### Cas 2: PDF Scanné ou DOCX/PPTX (Backend)
**Code Backend (FastAPI)**:
```python
from fastapi import UploadFile
import pytesseract  # OCR pour images
from docx import Document
from pptx import Presentation

@app.post("/api/v1/extract")
async def extract_text(file: UploadFile):
    if file.filename.endswith('.pdf'):
        # Pour PDF complexes/scannés
        import pdf2image
        images = pdf2image.convert_from_bytes(await file.read())
        text = '\n'.join([pytesseract.image_to_string(img) for img in images])
    
    elif file.filename.endswith('.docx'):
        doc = Document(await file.read())
        text = '\n'.join([p.text for p in doc.paragraphs])
    
    elif file.filename.endswith('.pptx'):
        prs = Presentation(await file.read())
        text = '\n'.join([shape.text for slide in prs.slides for shape in slide.shapes])
    
    return {"text": text}
```

### Cas 3: URL / Web Page
**Code Frontend**:
```javascript
async function extractFromURL(url) {
    const response = await fetch(url);
    const html = await response.text();
    
    // Parser HTML pour extraire le contenu pertinent
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const text = doc.body.innerText; // Juste le texte
    
    return text;
}
```

**Ou Backend**:
```python
import requests
from bs4 import BeautifulSoup

@app.post("/api/v1/extract-url")
async def extract_from_url(url: str):
    response = requests.get(url)
    soup = BeautifulSoup(response.content, 'html.parser')
    
    # Enlever scripts/styles
    for script in soup(["script", "style"]):
        script.decompose()
    
    text = soup.get_text()
    lines = (line.strip() for line in text.splitlines())
    chunks = (phrase.strip() for line in lines for phrase in line.split("  "))
    text = ' '.join(chunk for chunk in chunks if chunk)
    
    return {"text": text}
```

### Flux complet d'upload

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant F as Frontend React
    participant PDF as pdfjs-dist (Optional)
    participant API as Backend FastAPI
    participant NLP as Pipeline NLP
    
    U->>F: Clique "Importer PDF" ou colle URL
    
    alt Si PDF petit (< 50MB)
        F->>PDF: Charge le PDF côté client
        PDF-->>F: Retourne texte extrait
        F->>API: POST /api/v1/process {text}
    else Si PDF grand ou DOCX/PPTX
        F->>F: Uploader le fichier au backend
        F->>API: POST /api/v1/extract {fichier}
        API-->>API: Extraction (pytesseract, python-docx)
        API-->>F: Retourne le texte
        F->>API: POST /api/v1/process {texte}
    else Si URL
        U->>F: Colle URL
        F->>API: POST /api/v1/extract-url {url}
        API->>API: Fetch + Parse HTML
        API-->>F: Retourne texte
        F->>API: POST /api/v1/process {texte}
    end
    
    API->>NLP: Envoie au pipeline
    NLP-->>F: Résultats (entities, relations, dates)
    F->>U: Affiche 4 onglets (Résultats, Carte, Timeline, Graphe)
```

### Fichiers clés pour extraction

```
backend-nlp/
├── app/
│   └── routers/
│       ├── process.py          [POST /api/v1/process - texte]
│       └── extract.py          [POST /api/v1/extract - fichiers]

frontend/
├── src/
│   └── components/
│       └── AnalysisPanel.tsx   [Upload PDF/URL]
```

---

## Résumé pour l'encadrant

### Les 4 Phases Principales (Onglets)

| Phase | Schéma clé | Ce qu'il fait | Pour quoi |
|-------|-----------|--------------|-----------|
| **1. NLP Pipeline** | Texte → Entités/Relations | Extrait: PER, LOC, ORG, EVT, DATE | Comprendre le contenu |
| **2. Carte** | Lieux → Points/Arcs sur carte | Visualise les trajets/emplacements + animation temps | Voir la géographie |
| **3. Frise** | Dates → Points chronologiques | Crée une chronologie lisible et narrative | Comprendre le temps |
| **4. Graphe** | Entités+Relations → Réseau | Affiche qui/quoi est central/connecté | Comprendre les structures |

### Flux Utilisateur Simple
```
1. Upload texte/PDF/URL
2. Backend extrait les infos
3. Résultats s'affichent dans 4 vues
4. Utilisateur explore et crée des analyses
```

### Technologies
- **Backend NLP**: Python (FastAPI, XLM-RoBERTa, REBEL, Nominatim)
- **Frontend**: React (Mapbox, D3.js, vis-network)
- **Data**: Neo4j (graphe) ou mémoire

---

**Vous êtes prêt à expliquer à votre encadrant!** 🎓

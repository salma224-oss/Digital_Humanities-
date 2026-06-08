# Script Démo Vidéo — Temporal Atlas
**Durée : 6-8 minutes | 2 scénarios | Screencast + voix off**

---

## Comprendre le projet avant d'expliquer

### Ce que fait Temporal Atlas en une phrase
> *Tu colles un texte historique → le projet détecte automatiquement les personnages, lieux, dates et événements → les affiche sur une carte, une frise chronologique, un graphe de connaissances → génère une analyse IA — en moins de 3 secondes.*

### Les 2 modes principaux

| Mode | Qui l'utilise | Comment y accéder |
|---|---|---|
| **Explorateur** | N'importe qui (sans compte) | http://localhost:5173/explorer |
| **Classroom** | Professeur + Étudiants (compte requis) | http://localhost:5173/classroom |

---

## PRÉPARATION (avant d'enregistrer)

### Texte riche pour le test Explorateur
Copie ce texte dans un fichier `test_explorer.txt` :

```
La Révolution française éclata en 1789 avec la prise de la Bastille le 14 juillet.
Napoléon Bonaparte, né en Corse en 1769, devint Premier Consul en 1799 puis Empereur
des Français en 1804. Il remporta la bataille d'Austerlitz le 2 décembre 1805 contre
l'Autriche et la Russie, commandées par François II et Alexandre Ier. Le Congrès de
Vienne de 1815, réuni après la défaite de Waterloo, redessinait la carte de l'Europe.
L'Empire ottoman, dirigé par Mahmoud II à Istanbul, observait ces bouleversements.
En Orient, Muhammad Ali fondait l'Égypte moderne à Alexandrie. La Révolution
industrielle transformait l'Angleterre depuis Birmingham et Manchester. Karl Marx
rédigeait Le Manifeste du Parti communiste à Bruxelles en 1848. La guerre de Crimée
opposa la France, l'Angleterre et l'Empire ottoman à la Russie de 1853 à 1856.
```

### PDF pour le test Classroom
Utilise n'importe quel cours d'histoire en PDF (2-5 pages). Si tu n'en as pas, crée un fichier Word avec le texte ci-dessus et convertis-le en PDF.

### Comptes à préparer
- Créer un compte **professeur** : email prof@test.com, lors de l'inscription choisir "Professeur"
- Créer un compte **étudiant** : email etudiant@test.com, lors de l'inscription choisir "Étudiant"
- Ouvrir **2 navigateurs** (ou onglet normal + fenêtre privée) pour simuler prof + étudiant

---

## TEST 1 — MODE EXPLORATEUR (3 minutes)

### Ce que tu vas montrer
> *Mode libre, sans compte, pour analyser un texte historique. 7 onglets à explorer.*

---

### [00:00 – 00:20] Introduction

**Voix off :**
> *"Temporal Atlas est une plateforme qui transforme automatiquement des textes historiques
> en visualisations interactives. Je vais vous montrer ses deux modes : l'Explorateur libre
> et le mode Classroom pédagogique."*

**Écran :** Page d'accueil → cliquer "Explorer sans compte"

---

### [00:20 – 00:50] Analyse du texte → Onglet Résultats

**Action :** Coller le texte riche dans la zone de saisie → cliquer "Analyser"

**Voix off :**
> *"Je colle un texte historique sur la période napoléonienne. Le pipeline NLP s'exécute
> en moins de 3 secondes. Voici les résultats : le modèle XLM-RoBERTa identifie
> automatiquement 14 entités réparties en 5 types."*

**Ce que tu vois dans l'onglet Résultats :**
- Compteurs colorés en haut : Personnes / Lieux / Organisations / Événements / Dates
- Liste détaillée : chaque entité avec son type, score de confiance et extrait de contexte
- Ex : "Napoléon Bonaparte" (Personne, 99%), "Austerlitz" (Lieu, 98%), "1805" (Date, 97%)

**Montre :** Clique sur une entité → le passage source est surligné dans le texte original

---

### [00:50 – 01:20] Onglet Carte

**Action :** Cliquer sur l'onglet "Carte"

**Voix off :**
> *"L'onglet Carte géolocalise automatiquement tous les lieux mentionnés.
> Chaque marqueur correspond à une entité LOC géocodée via Nominatim.
> Le slider temporel permet de filtrer par période : ici je fais défiler
> de 1789 à 1856 pour voir l'évolution géographique du récit."*

**Ce que tu vois :**
- Carte Mapbox avec marqueurs : Paris, Corse, Austerlitz, Vienne, Istanbul, Alexandrie...
- Slider en bas : fais glisser de gauche à droite
- Clusters automatiques quand les lieux sont proches

**Montre :** Clique sur un marqueur → nom de l'entité + contexte

---

### [01:20 – 01:50] Onglet Frise chronologique

**Action :** Cliquer sur l'onglet "Frise"

**Voix off :**
> *"La frise chronologique reconstruit automatiquement la timeline du texte.
> Les événements sont ordonnés de 1789 à 1856. Chaque point représente
> une date ou un événement extrait. On peut zoomer avec la molette."*

**Ce que tu vois :**
- Timeline horizontale D3.js avec les dates : 1769, 1789, 1799, 1804, 1805, 1815, 1848, 1853...
- Les événements liés aux dates (Révolution française → 1789, Austerlitz → 1805)
- Utilise la molette pour zoomer sur une période précise

---

### [01:50 – 02:20] Onglet Graphe de connaissances

**Action :** Cliquer sur l'onglet "Graphe"

**Voix off :**
> *"Le graphe de connaissances relie les entités entre elles selon les relations
> extraites du texte. L'algorithme ForceAtlas2 positionne les entités les plus
> connectées au centre — ici Napoléon Bonaparte est le nœud pivot avec
> le plus de connexions. Les couleurs distinguent les types d'entités."*

**Ce que tu vois :**
- Nœuds colorés : bleu=PER, vert=LOC, orange=ORG, violet=EVT, jaune=DATE
- Napoléon au centre, relié à Austerlitz (combat), 1805 (contemporain_de), France (titre_de)
- Relations : "dirige", "titre_de", "combat", "allié_de", "situé_à"

**Montre :** Clique sur le nœud "Napoléon Bonaparte" → ses connexions s'illuminent
**Montre :** Fais glisser un nœud → la physique réorganise le graphe

---

### [02:20 – 02:45] Onglet Analytics

**Action :** Cliquer sur l'onglet "Analytics"

**Voix off :**
> *"L'onglet Analytics applique des algorithmes d'analyse de réseau sur le graphe.
> Le PageRank identifie les entités les plus influentes — Napoléon domine.
> La détection d'anomalies signale Constantinople comme atypique car
> elle manque de données temporelles. Les clusters regroupent
> les entités géographiquement ou temporellement liées."*

**Ce que tu vois :**
- **Pivots du récit** : classement PageRank → Napoléon #1, Empire français #2
- **Éléments atypiques** : Constantinople (pas de date associée)
- **Regroupements** : cluster Europe 1789-1815, cluster Orient 1848-1856

---

### [02:45 – 03:15] Onglet What-If (point fort !)

**Action :** Cliquer sur "What-If" → taper l'hypothèse → cliquer "Simuler"

**Hypothèse à taper :**
> *"Et si Napoléon avait gagné la bataille de Waterloo ?"*

**Voix off :**
> *"Le module What-If contrefactuel est l'innovation centrale du projet.
> Je formule une hypothèse historique : et si Napoléon avait gagné Waterloo ?
> Mistral AI génère en temps réel une analyse contrefactuelle structurée :
> frise comparative réel vs alternatif, entités impactées, chaîne causale en 5 étapes,
> incertitudes historiographiques. C'est de l'histoire simulée par intelligence artificielle."*

**Ce que tu vois :**
- Frise comparative : Scénario réel | Scénario alternatif
- Entités modifiées : Wellington (modifié), Louis XVIII (supprimé), Empire français (émergent)
- Chaîne causale : 1→2→3→4→5 étapes
- Niveau de confiance : Élevé / Modéré / Faible par conséquence

---

### [03:15 – 03:30] Onglet Synthèse

**Action :** Cliquer sur "Synthèse"

**Voix off :**
> *"L'onglet Synthèse génère automatiquement un résumé académique du texte
> en trois paragraphes : contexte historique, acteurs principaux, enjeux causaux.
> Il est exportable en PDF pour usage en cours."*

**Montre :** Cliquer sur "Exporter PDF"

---

## TEST 2 — MODE CLASSROOM (3-4 minutes)

### Ce que tu vas montrer
> *Un professeur crée une session, importe un PDF de cours, lance l'analyse,
> partage avec les étudiants en temps réel. Les étudiants voient les mêmes
> visualisations et peuvent annoter.*

---

### [03:30 – 04:00] Connexion Professeur + Création de session

**Action (navigateur 1 — Professeur) :**
1. Aller sur http://localhost:5173/auth → se connecter en tant que professeur
2. Aller sur /classroom → "Créer une nouvelle session"
3. Remplir : Nom = "Cours sur la Révolution française", Niveau = "Terminale", Matière = "Histoire"
4. Cliquer "Créer"

**Voix off :**
> *"Le mode Classroom permet à un enseignant de créer une session collaborative.
> Je crée une session pour un cours sur la Révolution française.
> Un code de session à 8 caractères est généré automatiquement — c'est ce code
> que les étudiants utiliseront pour rejoindre."*

**Ce que tu vois :**
- Interface Professeur avec : zone de texte, bouton PDF, liste des participants, code de session
- Code de session en haut (ex : "ABC12345") → cliquer "Copier"

---

### [04:00 – 04:30] Connexion Étudiant

**Action (navigateur 2 — Étudiant) :**
1. Aller sur /auth → se connecter en tant qu'étudiant (ou s'inscrire)
2. Aller sur /classroom → "Rejoindre une session"
3. Coller le code de session → "Rejoindre"
4. Remplir le profil étudiant si demandé (Niveau : Terminale, Style : visuel 🗺️)

**Voix off :**
> *"Dans un autre onglet, je simule un étudiant qui rejoint la session avec le code.
> Il remplit son profil pédagogique — niveau, filière, style d'apprentissage.
> Côté professeur, le participant apparaît instantanément dans la liste."*

**Ce que tu montres :**
- Navigateur Étudiant : écran d'attente "En attente du professeur..."
- Navigateur Professeur : la liste des participants se met à jour en temps réel

---

### [04:30 – 05:15] Import PDF + Analyse

**Action (navigateur Professeur) :**
1. Cliquer "Importer PDF" → sélectionner le fichier PDF de cours
2. Attendre l'extraction du texte
3. Cliquer "Analyser"
4. Attendre les résultats (~3 secondes)

**Voix off :**
> *"Le professeur importe son cours PDF directement dans l'interface.
> Le texte est extrait automatiquement côté client avec PDF.js.
> Ensuite le pipeline NLP s'exécute : NER multilingue, géocodage, graphe Neo4j.
> En 3 secondes, toutes les entités historiques du cours sont détectées."*

**Ce que tu vois :**
- Barre de progression pendant l'extraction PDF
- Texte extrait qui apparaît dans la zone de saisie
- Après analyse : onglet Résultats avec les entités du cours

---

### [05:15 – 05:45] Partage en temps réel

**Action (navigateur Professeur) :**
- Cliquer le bouton "Partager avec les étudiants" (bouton bleu)

**Action (navigateur Étudiant) :**
- Observe ce qui se passe automatiquement

**Voix off :**
> *"Le professeur clique 'Partager'. Via WebSocket Socket.IO,
> l'analyse est diffusée instantanément à tous les étudiants connectés.
> L'étudiant voit apparaître les mêmes visualisations sans rien faire —
> carte, frise, graphe — tout est synchronisé en temps réel."*

**Ce que tu montres :**
- **Split screen** si possible : Professeur à gauche, Étudiant à droite
- L'étudiant passe automatiquement de "En attente..." aux visualisations
- Les deux voient le même graphe, la même carte

---

### [05:45 – 06:15] Navigation étudiant + Annotations

**Action (navigateur Étudiant) :**
1. Naviguer entre les onglets (Carte → Graphe → Analytics)
2. Aller dans l'onglet "Annotations"
3. Taper : "Question : Pourquoi la bataille d'Austerlitz est-elle décisive ?"
4. Envoyer

**Action (navigateur Professeur) :**
- Voir l'annotation apparaître dans le panel Annotations

**Voix off :**
> *"Chaque étudiant navigue librement dans les visualisations partagées.
> Le système d'annotations collaboratives permet à l'étudiant de poser
> des questions ou noter des observations — le professeur les voit en temps réel.
> C'est comme une classe virtuelle enrichie par l'intelligence artificielle."*

---

### [06:15 – 06:30] Vue historique des sessions

**Voix off :**
> *"Toutes les analyses d'une session sont conservées dans l'historique.
> Le professeur peut reprendre une session précédente, les étudiants
> retrouvent les cours partagés pour réviser."*

**Montre :** Panel "Historique" → liste des analyses précédentes → cliquer sur une → elle recharge

---

### [06:30 – 07:00] Conclusion

**Voix off :**
> *"Temporal Atlas combine : extraction d'entités nommées multilingue avec XLM-RoBERTa,
> visualisation géospatiale Mapbox, graphe Neo4j, simulation contrefactuelle Mistral AI,
> et mode Classroom temps réel Socket.IO — le tout en moins de 3 secondes par analyse.
> Développé dans le cadre du PFE 2026 à l'ENSAM Meknès."*

**Slide final :**
```
┌─────────────────────────────────────────────┐
│           TEMPORAL ATLAS                     │
│                                              │
│  NER : XLM-RoBERTa  ·  F1 = 0.79           │
│  Langues : fr · en · ar · es                │
│  Graphe : Neo4j  ·  Carte : Mapbox          │
│  What-If : Mistral AI                       │
│  Temps réel : Socket.IO                     │
│                                              │
│  PFE 2026 — ENSAM Meknès                   │
└─────────────────────────────────────────────┘
```

---

## Ce que tu expliques à ton prof — résumé de chaque partie

| Partie visible | Ce que c'est techniquement | Ce que tu dis |
|---|---|---|
| "Analyser" | Pipeline FastAPI → XLM-RoBERTa NER → Neo4j | *"Pipeline NLP en Python, modèle fine-tuné sur 65 000 phrases"* |
| Onglet Résultats | JSON retourné par `/api/v1/process` | *"Extraction d'entités nommées : 5 types, score de confiance"* |
| Onglet Carte | Mapbox GL + géocodage Nominatim | *"Géocodage automatique des lieux + visualisation Mapbox"* |
| Onglet Frise | D3.js timeline | *"Timeline chronologique générée depuis les dates extraites"* |
| Onglet Graphe | vis-network ForceAtlas2 + Neo4j | *"Knowledge Graph stocké dans Neo4j, rendu avec ForceAtlas2"* |
| Onglet Analytics | PageRank + DBSCAN + anomalies | *"Algorithmes ML : PageRank centralité, DBSCAN clustering"* |
| What-If | Mistral API + prompt engineering | *"LLM Mistral pour simulation contrefactuelle structurée en JSON"* |
| Synthèse | Mistral API résumé académique | *"Résumé académique généré par IA, exportable en PDF"* |
| Mode Classroom | Socket.IO + JWT + PostgreSQL | *"Mode temps réel : WebSocket pour synchronisation prof-étudiants"* |
| Import PDF | PDF.js côté client | *"Extraction texte PDF côté navigateur sans serveur"* |

---

## Conseils d'enregistrement

- **Résolution :** 1920×1080, zoom navigateur 90%
- **Outil :** OBS Studio (gratuit) ou Loom
- **Astuce :** Enregistre chaque test séparément, monte ensuite
- **Son :** Micro proche, pas d'écho
- **Timing :** Ne précipite pas les transitions, laisse 1-2s après chaque action

# Guide de Présentation de Soutenance de Fin d'Études (PFE)
## Projet : Temporal Atlas
### Auteur : Salma Oulkiass | Encadrant : Salah Eddine Essebbar
### Université Mohammed V de Rabat · Année Académique 2025–2026

---

## 📋 DIRECTIVES GÉNÉRALES DE PRÉSENTATION
* **Police recommandée** : **Sans-Serif** (ex: *Inter*, *Arial*, *Roboto*).
* **Mise en page** : 
  * Pagination claire en bas à droite (ex: `Slide X/18`).
  * Mots-clés et schémas uniquement (pas de longs paragraphes).
* **Gestion du temps** : 
  * Durée cible : **20 minutes** (environ 1 minute par slide + 3 minutes de démonstration).

---

## 🖥️ STRUCTURE DE LA PRÉSENTATION (19 DIAPOSITIVES)

### Slide 1 : Titre (Diapositive de Garde)
* **Pagination** : Slide 1/19
* **Visuel de la slide** :
  * Logo : Université Mohammed V de Rabat
  * Titre : **TEMPORAL ATLAS**
  * Sous-titre : *Exploration historique automatisée : extraction, cartographie, chronologie et réseau sémantique*
  * Cadre : Projet de Fin d'Études (PFE) — Génie Industriel | AI & Data Science
  * Auteur : Salma Oulkiass | Encadrant : M. Salah Eddine Essebbar
* **🗣️ Script Oral (45s)** :
  > "Monsieur le président du jury, mesdames et messieurs, bonjour. Je vous présente aujourd'hui mon Projet de Fin d'Études intitulé Temporal Atlas, réalisé sous la direction de Monsieur Essebbar. Il s'agit d'une plateforme web d'exploration historique automatisée à la croisée des Humanités Numériques et de l'Ingénierie des Données."

---

### Slide 2 : Plan de la présentation
* **Pagination** : Slide 2/19
* **Visuel de la slide** :
  * 01. Contexte, Problématique & Objectifs
  * 02. Méthodologie & Architecture Système
  * 03. Le Pipeline NLP (Extraction & Géocodage)
  * 04. Interfaces Visuelles & Moteurs Analytiques
  * 05. Démonstration Pratique (Demo Live)
  * 06. Validation, Tests & Performances
  * 07. Conclusion & Perspectives
* **🗣️ Script Oral (30s)** :
  > "Voici le plan de ma présentation. Nous débuterons par la problématique et nos objectifs. Nous détaillerons ensuite l'architecture système et le cœur de l'application : le pipeline NLP et les moteurs analytiques. Enfin, nous enchaînerons sur une démonstration en direct, avant de conclure sur les performances et les perspectives du projet."

---

### Slide 3 : Contexte & Problématique
* **Pagination** : Slide 3/19
* **Visuel de la slide** :
  * **Contexte** : Essor des Humanités Numériques, numérisation de masse du patrimoine.
  * **Problème** : Textes denses, repérage difficile des lieux/dates, charge cognitive lourde pour l'historien/enseignant.
  * **Limites actuelles** : Outils SIG trop complexes, NLP brut sans sémantique, SQL inadapté aux réseaux d'alliances.
* **🗣️ Script Oral (1min)** :
  > "Malgré la numérisation massive des archives historiques, ces textes restent difficiles à exploiter. Ils contiennent une densité extrême d'informations (personnages, dates hétérogènes, anciens lieux). Les outils actuels sont cloisonnés : les SIG cartographient bien mais n'analysent pas le texte, et les bases de données classiques gèrent mal les réseaux géopolitiques complexes. L'historien ou l'enseignant perd donc un temps précieux en analyses manuelles."

---

### Slide 4 : Objectifs & Cahier des charges
* **Pagination** : Slide 4/19
* **Visuel de la slide** :
  * **Piliers fonctionnels** :
    1. Ingestion de textes bruts (PDF, Web).
    2. Extraction automatique (Personnes, Lieux, Dates, Relations).
    3. Visualisation multidimensionnelle (Cartes, Frise, Graphe).
    4. Simulations ("What-If" et Mode collaboratif).
  * **Contraintes** : Local-First (confidentialité), rapidité (< 2 sec par document).
* **🗣️ Script Oral (45s)** :
  > "Face à ce constat, nous avons conçu Temporal Atlas. L'application devait permettre l'ingestion de textes pour en extraire automatiquement les entités et relations clés, afin de les projeter sur des cartes, des frises chronologiques et des réseaux interactifs. Une contrainte technique forte a été imposée : l'architecture devait fonctionner de manière autonome en local (sans dépendance au cloud) pour garantir la confidentialité et la réactivité."

---

### Slide 5 : Méthodologie & Stack Technique
* **Pagination** : Slide 5/19
* **Visuel de la slide** :
  * **Cycle** : Méthodologie Agile (6 mois : architecture, backends, frontend, validations).
  * **Technologies** :
    * *Frontend* : React 18 / TypeScript
    * *Backends* : Python / FastAPI (NLP) & Node.js / Express (API)
    * *Bases de données* : Neo4j (Graphe) & PostgreSQL (Relationnel)
* **🗣️ Script Oral (45s)** :
  > "Le développement a duré 6 mois en méthodologie Agile. Techniquement, React assure une interface utilisateur fluide. Nous utilisons Python et FastAPI pour le traitement intensif de l'intelligence artificielle, couplé à Node.js pour la gestion temps réel des connexions web. Côté données, Neo4j modélise nativement nos graphes de connaissances historiques, tandis que PostgreSQL gère l'authentification et les sessions."

---

### Slide 6 : Architecture Globale (3-Tiers)
* **Pagination** : Slide 6/19
* **Visuel de la slide** :
  * Schéma de l'architecture : Frontend React REST/WebSocket vers Node Backend (PostgreSQL) et FastAPI NLP (Neo4j, Nominatim API).
* **🗣️ Script Oral (45s)** :
  > "Voici l'architecture globale en 3-tiers découplé. Le Frontend React communique avec le backend Node.js pour les sessions et le collaboratif via WebSockets. Les lourdes requêtes d'analyse textuelle sont envoyées au backend FastAPI sous Python. Ce dernier orchestre les modèles NLP, interroge Nominatim pour le géocodage, et stocke le réseau sémantique directement dans Neo4j. Ce découpage garantit qu'une analyse IA ne ralentit pas la navigation des autres utilisateurs."

---

### Slide 7 : Pipeline NLP : Prétraitement et Extraction d'Entités (NER)
* **Pagination** : Slide 7/19
* **Visuel de la slide** :
  * **1. Prétraitement** : Nettoyage OCR, normalisation chiffres romains.
  * **2. Modèle NER** : XLM-RoBERTa (multilingue) + GLiNER (Zero-shot).
  * **Entités détectées** : PER (Personnes), LOC (Lieux), ORG (Organisations), EVT (Événements).
* **🗣️ Script Oral (1min)** :
  > "Le cœur de l'innovation réside dans notre pipeline IA. Une fois le document ingéré, nous normalisons le texte, notamment en convertissant les chiffres romains pour les siècles. Ensuite, le modèle de deep learning XLM-RoBERTa extrait les Personnes, Lieux, Organisations et Événements. Nous avons calibré avec précision les seuils de confiance de l'IA pour minimiser le bruit tout en maximisant la détection géographique."

---

### Slide 8 : Résultats du Benchmark des Modèles NER
* **Pagination** : Slide 8/19
* **Visuel de la slide** :

| Modèle évalué | F1 Global | Précision / Rappel | F1 par Entité (PER / LOC / ORG / DATE / EVT) | Temps d'entraînement (GPU T4) |
| :--- | :---: | :---: | :--- | :--- |
| `xlm-roberta-base` | **0.8460** | 0.8224 / 0.8711 | PER: 0.71 \| LOC: 0.84 \| ORG: 0.72 \| DATE: **0.98** \| EVT: **1.00** | ✅ **37 min** (10 epochs) - Léger & Rapide |
| `xlm-roberta-large` | **0.8641** | **0.8446** / **0.8844** | PER: **0.73** \| LOC: **0.86** \| ORG: **0.76** \| DATE: 0.97 \| EVT: **1.00** | 🏆 **~2h00** (7 epochs) - Précis mais Lourd |

* **Constats clés** :
  * **`xlm-roberta-large`** : Atteint le meilleur score F1 global (0.8641), démontrant la capacité d'apprentissage accrue liée à sa taille (560M paramètres), mais au prix d'un temps de calcul élevé.
  * **`xlm-roberta-base`** (Sélectionné) : Offre un excellent score F1 global de 0.8460, avec un temps de calcul optimisé pour notre cahier des charges de traitement en temps réel local.
* **🗣️ Script Oral (1min)** :
  > "Voici les résultats de notre benchmark NER mené sur GPU T4, comparant les versions base et large de XLM-RoBERTa. Comme l'illustre le tableau, la version large obtient la meilleure performance brute avec un F1-score de 86,4%, notamment sur les entités géographiques complexes. Cependant, elle requiert un temps de calcul près de quatre fois plus élevé. C'est pourquoi nous avons sélectionné XLM-RoBERTa-base : avec un F1-score très solide de 84,6% obtenu en 37 minutes, il garantit la réactivité de l'application en local tout en maintenant une précision exceptionnelle, notamment sur les dates et événements."

---

### Slide 9 : Pipeline NLP : Relations, Dates et Géocodage
* **Pagination** : Slide 9/19
* **Visuel de la slide** :
  * **Relations** : Modèle Seq2Seq REBEL (ex: *Napoléon [led_by] Grande Armée*).
  * **Dates** : Parser Regex hybride -> ISO 8601.
  * **Géocodage** : API Nominatim avec cache SQLite local et algorithme de désambiguïsation.
* **🗣️ Script Oral (1min)** :
  > "Extraire des noms ne suffit pas. Le modèle REBEL analyse les phrases pour générer des triplets sémantiques (Sujet, Relation, Objet) couvrant 13 interactions géopolitiques. En parallèle, un parser hybride convertit les formulations temporelles anciennes en standard ISO. Enfin, chaque Lieu est géolocalisé via l'API Nominatim. Un cache local SQLite ultra-rapide et un algorithme de désambiguïsation évitent de confondre des villes homonymes."

---

### Slide 10 : Stockage Graphe (Neo4j) & Gestion d'État (Zustand)
* **Pagination** : Slide 10/19
* **Visuel de la slide** :
  * **Backend** : Schéma Neo4j (Nœuds connectés par des arêtes relationnelles).
  * **Frontend** : Zustand Store (Synchronisation instantanée).
* **🗣️ Script Oral (45s)** :
  > "Les résultats sont persistés dans la base de données Neo4j, parfaitement adaptée pour représenter des réseaux relationnels historiques. Côté frontend, j'ai implémenté Zustand pour centraliser l'état de l'application. Si l'utilisateur corrige manuellement une entité ou une date, Zustand met à jour instantanément la carte, la frise et le graphe sans le moindre rechargement de page."

---

### Slide 11 : Rendu Visuel : Cartographie & Narration StoryPin
* **Pagination** : Slide 11/19
* **Visuel de la slide** :
  * **Cartographie spatio-temporelle** : Mapbox GL, arcs de conflits animés, slider temporel.
  * **StoryPin** : IA Générative (Mistral) générant des notices historiques au clic sur la carte.
* **🗣️ Script Oral (1min)** :
  > "L'onglet Carte projette les données sur un fond interactif Mapbox. L'innovation majeure est le slider temporel : en le déplaçant, les troupes et batailles s'affichent chronologiquement. De plus, grâce au 'StoryPin', un simple clic sur un lieu déclenche une requête en arrière-plan vers un modèle Mistral qui rédige dynamiquement une petite synthèse pédagogique contextualisée sur cet endroit, facilitant la lecture pour les étudiants."

---

### Slide 12 : Rendu Visuel : Frise Chronologique & Réseau Sémantique
* **Pagination** : Slide 12/19
* **Visuel de la slide** :
  * **Frise (D3.js)** : Axe temporel horizontal interactif.
  * **Graphe (vis-network / ForceAtlas2)** : Visualisation du réseau de pouvoir (zoom, focus).
* **🗣️ Script Oral (45s)** :
  > "Au-delà de la géographie, l'onglet Frise Chronologique, propulsé par D3.js, ordonne les événements de gauche à droite de manière dynamique. L'onglet Graphe, quant à lui, visualise la structure globale du pouvoir et des alliances. Il s'appuie sur l'algorithme ForceAtlas2 qui regroupe physiquement les entités historiques fortement liées, permettant de repérer d'un coup d'œil les différentes factions en présence."

---

### Slide 13 : Moteur Analytique : Centralités et Motifs Géopolitiques
* **Pagination** : Slide 13/19
* **Visuel de la slide** :
  * Utilisation de **NetworkX** (Python).
  * Détection de l'importance (PageRank), des factions (Louvain).
  * Identification de motifs : Hubs, Alliances, Conflits, Intermédiaires (Brokers).
* **🗣️ Script Oral (45s)** :
  > "Temporal Atlas va plus loin que la simple visualisation en intégrant un moteur d'analyse topologique via NetworkX. Il calcule le PageRank pour identifier les leaders absolus du scénario et l'algorithme de Louvain colore les alliances géopolitiques opposées. Le système détecte même automatiquement des motifs complexes comme les 'Brokers', des intermédiaires diplomatiques reliant deux factions isolées."

---

### Slide 14 : Simulations Avancées : What-If & Modèle de Propagation SIR
* **Pagination** : Slide 14/19
* **Visuel de la slide** :
  * **What-If** : Simulation contre-factuelle ("Et si un leader disparaissait ?").
  * **Propagation SIR** : Modélisation de la diffusion d'idées/conquêtes sur le réseau.
* **🗣️ Script Oral (1min)** :
  > "La plateforme permet l'expérimentation. Le moteur 'What-If' autorise l'utilisateur à modifier le passé (par exemple, supprimer un personnage clé) ; le réseau recalcule alors son nouvel équilibre de pouvoir. Ensuite, nous avons intégré le modèle SIR, utilisé en épidémiologie, pour simuler la diffusion d'une idée ou d'une invasion. L'influence se propage géographiquement de nœud en nœud au fil du temps."

---

### Slide 15 : Outil collaboratif (Classroom) & Scénarios
* **Pagination** : Slide 15/19
* **Visuel de la slide** :
  * **Mode Classroom** : Synchronisation temps réel via WebSockets entre Enseignant et Étudiants.
  * **Scénarios validés** : Bataille de Poitiers, Empire Ottoman, Révolution Française (Benchmark avancé).
* **🗣️ Script Oral (45s)** :
  > "Pensé pour l'enseignement, le Mode Classroom permet au professeur de prendre le contrôle des écrans de ses élèves via WebSockets. Chaque interaction de l'enseignant se reflète instantanément chez les apprenants. Nous avons validé le système sur 3 cas concrets : de la bataille de Poitiers jusqu'aux complexes réseaux géopolitiques de l'ère napoléonienne."

---

### Slide 16 : Démonstration en direct
* **Pagination** : Slide 16/19
* **Visuel de la slide** :
  * Capture d'écran principale.
  * Étapes de la démo : Ingestion -> Slider Cartographique -> Graphe -> Simulation What-If.
* **🗣️ Script Oral (3min)** :
  > *"Je vais maintenant procéder à une démonstration en direct pour vous illustrer concrètement ces interactions."*
  > *(Réaliser la démo)* :
  > 1. Présenter l'extraction NER et les entités.
  > 2. Animer la carte avec le slider temporel.
  > 3. Montrer l'éclatement du graphe et isoler une faction.
  > 4. Simuler une modification "What-If" rapide.

---

### Slide 17 : Validation, Tests & Performances
* **Pagination** : Slide 17/19
* **Visuel de la slide** :
  * **Qualité** : Pytest (Backend) & Vitest (Frontend), CI/CD GitHub Actions.
  * **Performance** : Pipeline NLP total = ~1.05s par document standard (Géocodage avec cache < 15ms).
  * **Validation Utilisateur** : Évalué à 4.6/5 par des enseignants en Histoire-Géographie.
* **🗣️ Script Oral (1min)** :
  > "Le système est sécurisé par des suites de tests automatisées (Pytest et Vitest). Nos benchmarks montrent un temps de réponse excellent d'environ une seconde pour le traitement IA complet d'un document standard sur une machine locale, bien en deçà de la limite visée. Enfin, les playtests avec les professeurs d'histoire ont validé l'immense utilité pédagogique du slider temporel et des frises, justifiant pleinement notre démarche."

---

### Slide 18 : Conclusion & Perspectives
* **Pagination** : Slide 18/19
* **Visuel de la slide** :
  * **Bilan** : Plateforme locale, performante et complète.
  * **Perspectives** : OCR pour manuscrits anciens, LLMs 100% locaux (Llama 3), déploiement institutionnel cloud.
* **🗣️ Script Oral (45s)** :
  > "En conclusion, Temporal Atlas est une plateforme complète allant de l'ingestion IA jusqu'au rendu interactif, qui répond au besoin d'exploiter les textes historiques. À l'avenir, nous envisageons d'intégrer des modèles d'OCR avancés pour lire les manuscrits anciens et de remplacer l'API Mistral par un LLM léger exécuté localement, garantissant une autonomie parfaite."

---

### Slide 19 : Diapositive de Fin
* **Pagination** : Slide 19/19
* **Visuel de la slide** :
  * Identique à la diapositive de garde.
  * **Merci pour votre attention. Place aux questions.**
* **🗣️ Script Oral (15s)** :
  > "Je vous remercie pour votre attention et je suis désormais à votre entière disposition pour répondre à vos questions."

---

## ❓ FOIRE AUX QUESTIONS (FAQ) AVEC LE JURY
*Préparez vos réponses aux questions techniques prévisibles du jury.*

#### Q1 : Pourquoi avoir choisi le modèle REBEL pour l'extraction de relations plutôt qu'un LLM comme GPT-4 ou Mistral ?
* **Réponse recommandée** : 
  > "REBEL est un modèle déterministe optimisé pour extraire des triplets sémantiques. Il est rapide et tourne localement, contrairement aux LLMs lourds qui introduisent des coûts et une forte latence. Nous réservons les LLMs (comme Mistral) uniquement pour la narration textuelle (StoryPin)."

#### Q2 : Comment gérez-vous le problème du géocodage ambigu avec Nominatim ?
* **Réponse recommandée** :
  > "Nous incluons le contexte général dans la requête Nominatim. S'il reste une ambiguïté, notre algorithme priorise la ville la plus peuplée ou historiquement cohérente avec la région détectée. De plus, un cache SQLite évite de répéter l'erreur une fois corrigée manuellement."

#### Q3 : Neo4j est-il vraiment nécessaire pour un graphe de cette taille ?
* **Réponse recommandée** :
  > "Un graphe JSON en mémoire suffit pour un prototype. Neo4j est justifié pour notre vision à long terme : persister des milliers d'analyses et pouvoir effectuer des requêtes Cypher complexes pour l'analyse géopolitique transversale à large échelle."

#### Q4 : Comment fonctionne mathématiquement l'algorithme de propagation dans votre moteur ?
* **Réponse recommandée** :
  > "Nous utilisons le modèle SIR. Un nœud (ville) est 'Susceptible'. Lors d'un événement, il devient 'Infecté' et propage cette 'infection' idéologique ou militaire via les arêtes du graphe de connaissances, avant de devenir 'Rétabli' (stable)."

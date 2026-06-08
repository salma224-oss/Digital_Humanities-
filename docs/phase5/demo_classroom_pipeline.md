# Pipeline Démo Classroom — Révolution française
**Guide pas à pas pour l'enregistrement vidéo**

---

## AVANT DE COMMENCER — Checklist

```
□ Terminal 1 : backend-nlp démarré  → http://localhost:8000/health  ✓
□ Terminal 2 : backend-api démarré  → http://localhost:3000/health  ✓
□ Terminal 3 : frontend démarré     → http://localhost:5173         ✓
□ Navigateur A : Chrome normal       → compte PROFESSEUR connecté
□ Navigateur B : Chrome privé/Firefox → compte ÉTUDIANT connecté
□ Résolution : 1920×1080  |  Zoom navigateur : 90%
□ OBS ou Loom prêt à enregistrer
```

---

## ÉTAPE 1 — Connexion Professeur (Navigateur A)

**URL :** http://localhost:5173/auth

```
Email    : salmaoulk18@gmail.com
Password : [ton mot de passe]
```

→ Tu arrives sur `/classroom` avec le rôle **Professeur**

---

## ÉTAPE 2 — Créer la session Classroom

**Cliquer "Créer une nouvelle session"**

| Champ | Valeur à saisir |
|---|---|
| Nom de la session | `Cours : La Révolution française` |
| Niveau | `Terminale` |
| Matière | `Histoire` |
| Description | `Analyse des causes, événements et conséquences` |

→ **Note le code de session** (ex: `REV12345`) affiché en haut à droite

---

## ÉTAPE 3 — Connexion Étudiant (Navigateur B)

**URL :** http://localhost:5173/auth

→ Se connecter avec le compte étudiant
→ Aller sur `/classroom` → "Rejoindre une session"
→ Coller le **code de session** → "Rejoindre"
→ Remplir le profil si demandé :
  - Niveau : Terminale
  - Style d'apprentissage : Visuel 🗺️

**Résultat côté étudiant :**
```
⏳ En attente du professeur...
   La session "Cours : La Révolution française" est active.
   Votre professeur n'a pas encore partagé d'analyse.
```

**Résultat côté professeur :**
```
👥 Participants (2)
   • salmaoulk18@gmail.com  [Professeur]
   • etudiant@test.com      [Étudiant]  ← apparaît en temps réel
```

---

## ÉTAPE 4 — Coller le texte du cours

**Dans l'interface Professeur**, coller ce texte dans la zone de saisie :

```
La Révolution française débute en 1789 et marque un tournant majeur dans
l'histoire de la France et du monde. Elle met fin à l'Ancien Régime, un
système politique dominé par la monarchie absolue.

La société française était divisée en trois ordres : le clergé, la noblesse
et le tiers état. Le tiers état représentait la majorité de la population
mais supportait la plupart des impôts.

Parmi les événements importants figurent la prise de la Bastille le 14
juillet 1789, l'abolition des privilèges le 4 août 1789 et la Déclaration
des droits de l'homme et du citoyen.

Entre 1793 et 1794, la Terreur est marquée par une forte répression politique.
Plus tard, Napoléon Bonaparte prend le pouvoir et établit l'Empire en 1804.

La Révolution française diffuse les idées de liberté, d'égalité et de
souveraineté populaire. Elle inspire de nombreux mouvements politiques
dans le monde.
```

> **Note :** Version condensée du PDF (sans les répétitions) pour une démo plus propre.
> Le PDF original contient les mêmes paragraphes répétés 4 fois — utilise la version ci-dessus.

---

## ÉTAPE 5 — Lancer l'analyse

**Cliquer "Analyser"** → attendre ~2-3 secondes

---

## RÉSULTATS ATTENDUS — Ce que le modèle va détecter

### Onglet Résultats

| # | Entité | Type | Confiance | Contexte extrait |
|---|---|---|---|---|
| 1 | Révolution française | EVT | ~85% | *"La **Révolution française** débute en 1789"* |
| 2 | France | LOC | ~92% | *"dans l'histoire de la **France**"* |
| 3 | Ancien Régime | ORG | ~78% | *"met fin à l'**Ancien Régime**"* |
| 4 | 1789 | DATE | ~90% | *"débute en **1789**"* |
| 5 | 14 juillet 1789 | DATE | ~88% | *"la Bastille le **14 juillet 1789**"* |
| 6 | 4 août 1789 | DATE | ~85% | *"des privilèges le **4 août 1789**"* |
| 7 | prise de la Bastille | EVT | ~80% | *"figurent la **prise de la Bastille**"* |
| 8 | Déclaration des droits | EVT | ~75% | *"la **Déclaration des droits** de l'homme"* |
| 9 | 1793 | DATE | ~87% | *"Entre **1793** et 1794"* |
| 10 | 1794 | DATE | ~87% | *"Entre 1793 et **1794**"* |
| 11 | Terreur | EVT | ~82% | *"la **Terreur** est marquée"* |
| 12 | Napoléon Bonaparte | PER | ~98% | *"**Napoléon Bonaparte** prend le pouvoir"* |
| 13 | 1804 | DATE | ~91% | *"établit l'Empire en **1804**"* |
| 14 | Empire | ORG | ~76% | *"établit l'**Empire** en 1804"* |

**Total attendu : ~14 entités**

---

### Onglet Carte

**Ce qui s'affiche :**
- 1 marqueur sur la **France** (Paris, coordonnées ~48.8°N, 2.3°E)
- Possiblement : Bastille géocodée comme quartier de Paris

**Ce que tu dis :**
> *"La carte géolocalise automatiquement les lieux. Ici le texte parle principalement
> de la France — un seul marqueur central. Sur un texte multilingue avec plus de lieux,
> la carte serait plus dense."*

---

### Onglet Frise chronologique

**Ce qui s'affiche :**
```
1789 ──── 14 juil. 1789 ──── 4 août 1789 ──── 1793 ──── 1794 ──── 1804
  │              │                  │             │          │         │
  │        Prise Bastille    Abolition        Début      Fin        Empire
  │                          privilèges      Terreur   Terreur   Napoléon
Révolution
française
```

**Ce que tu dis :**
> *"La frise reconstruit automatiquement la chronologie : de 1789 à 1804,
> les 6 dates clés du cours sont ordonnées avec leurs événements associés.
> Les élèves peuvent zoomer sur une période précise."*

---

### Onglet Graphe de connaissances

**Nœuds attendus :**
```
[Napoléon Bonaparte] ─── fonde ────→ [Empire]
[Révolution française] ── situé_à ──→ [France]
[prise de la Bastille] ── contemporain_de ──→ [1789]
[Terreur] ────────────── contemporain_de ──→ [1793]
[Terreur] ────────────── contemporain_de ──→ [1794]
```

**Nœud central (PageRank) :** Révolution française ou France

**Ce que tu dis :**
> *"Le graphe relie les entités selon les relations extraites du texte.
> Napoléon Bonaparte est lié à l'Empire qu'il fonde en 1804.
> La prise de la Bastille est liée à la date du 14 juillet 1789.
> Le nœud le plus connecté — la Révolution française — est le pivot narratif du cours."*

---

### Onglet Analytics

**Ce qui s'affiche :**

**Pivots du récit (PageRank) :**
```
#1  Révolution française  — centralité la plus haute
#2  France
#3  Napoléon Bonaparte
#4  prise de la Bastille
#5  1789
```

**Éléments atypiques :**
- Possible : "Déclaration des droits de l'homme" (entité longue, isolée)

**Ce que tu dis :**
> *"L'algorithme PageRank identifie les entités les plus importantes du cours :
> la Révolution française est le pivot central. C'est un outil pour aider
> les élèves à identifier les concepts clés d'un document."*

---

### Onglet What-If

**Hypothèse à taper :**
```
Et si la prise de la Bastille n'avait pas eu lieu le 14 juillet 1789 ?
```

**Ce que Mistral va générer :**
```
Frise comparative :
1789  → Maintien de l'Ancien Régime, report ou absence de révolution
1793  → Absence de la Terreur ou forme différente de conflit
1804  → Napoléon Bonaparte n'aurait pas accédé au pouvoir par ce chemin
XIXe  → Évolution différente des démocraties européennes

Entités impactées :
- Révolution française  [modifié]
- Napoléon Bonaparte    [modifié — trajectoire différente]
- Ancien Régime         [émergent — survie possible]
- Terreur               [supprimé]
```

**Ce que tu dis :**
> *"Le What-If est la fonctionnalité la plus innovante.
> Je pose une hypothèse contrefactuelle : et si la Bastille n'avait pas été prise ?
> Mistral AI génère en temps réel une analyse historique structurée.
> C'est un outil pédagogique pour développer la pensée critique des élèves."*

---

## ÉTAPE 6 — Partager avec les étudiants

**Cliquer le bouton "Partager avec les étudiants"** (bouton bleu)

**Côté Étudiant (Navigateur B) — ce qui se passe automatiquement :**
```
AVANT : "En attente du professeur..."
APRÈS : Les visualisations apparaissent instantanément
        → Carte, Frise, Graphe, Analytics disponibles
        → Même données que le professeur
```

**Ce que tu montres :**
- Split-screen ou switch rapide entre les deux navigateurs
- L'étudiant passe automatiquement à l'onglet Carte (style visuel 🗺️)

---

## ÉTAPE 7 — Interaction étudiant

**Dans le Navigateur B (Étudiant) :**

1. Naviguer sur l'onglet **Graphe** → observer les connexions
2. Aller dans **Annotations** → taper :
   ```
   Question : Quelle est la différence entre la Révolution et la Terreur ?
   ```
3. Envoyer

**Dans le Navigateur A (Professeur) :**
- L'annotation apparaît dans le panel Annotations
- Répondre : `La Terreur (1793-1794) est une phase de la Révolution, caractérisée par la répression des opposants.`

---

## ÉTAPE 8 — What-If côté étudiant

**L'étudiant peut aussi utiliser le What-If** sur la même analyse partagée :
```
Et si Napoléon Bonaparte n'avait pas pris le pouvoir en 1804 ?
```

---

## TIMING RECOMMANDÉ

| Étape | Durée | Ce qui se passe |
|---|---|---|
| Setup + Login | 30s | Connexions prof + étudiant |
| Création session | 20s | Formulaire + code généré |
| Étudiant rejoint | 15s | Apparaît dans la liste |
| Coller texte | 10s | Paste dans la zone |
| Analyse | 3s | Pipeline NLP |
| Résultats tab | 30s | Montrer les 14 entités |
| Carte | 20s | Marqueur France |
| Frise | 20s | Chronologie 1789-1804 |
| Graphe | 30s | Nœuds + connexions |
| Analytics | 20s | PageRank |
| What-If | 45s | Hypothèse + réponse Mistral |
| Partage | 10s | Bouton + réaction étudiant |
| Annotations | 30s | Question-réponse |
| **TOTAL** | **~4 min** | |

---

## SCRIPT VOIX OFF — Phrases clés

```
[Login]
"Je me connecte en tant que professeur et crée une session
pour mon cours de Terminale sur la Révolution française."

[Étudiant rejoint]
"Un étudiant vient de rejoindre la session via le code — 
je le vois apparaître instantanément dans la liste des participants."

[Analyse]
"Je colle mon cours et je clique Analyser. En 3 secondes,
14 entités historiques sont détectées automatiquement :
Napoléon Bonaparte, la prise de la Bastille, les dates clés de 1789 à 1804."

[Frise]
"La frise chronologique reconstruit la timeline du cours.
Les élèves voient visuellement l'enchaînement des événements."

[What-If]
"Et si la Bastille n'avait pas été prise ? Mistral AI simule
l'histoire alternative : maintien de l'Ancien Régime,
absence de la Terreur, trajectoire différente pour Napoléon."

[Partage]
"Je partage l'analyse d'un clic. L'étudiant voit immédiatement
les mêmes visualisations sur son écran, en temps réel."

[Annotations]
"L'étudiant pose une question dans le système d'annotations.
Je peux y répondre directement — c'est une classe virtuelle
enrichie par l'intelligence artificielle."
```

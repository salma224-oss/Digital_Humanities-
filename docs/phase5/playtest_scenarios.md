# Scénarios de Playtest — Phase 5
**Temporal Atlas — PFE 2026 — ENSAM Meknès**

---

## Protocole de test utilisateur

**Durée par session :** 45 minutes  
**Profil testeurs :** Professeurs d'histoire et de géographie (niveau lycée / université)  
**Objectif :** Valider l'ergonomie, la pertinence des analyses NER et la valeur pédagogique

---

## Scénario 1 — Professeur d'Histoire (Niveau Lycée)

### Contexte
Préparation d'un cours sur les croisades pour des élèves de Terminale.

### Texte de test

```
La première croisade fut proclamée par le pape Urbain II au concile de Clermont
en novembre 1095. Les croisés partirent de Constantinople en 1096 et prirent
Jérusalem le 15 juillet 1099 après un siège de cinq semaines. Godefroy de Bouillon
fut élu premier souverain du nouveau royaume de Jérusalem. Saladin, sultan
d'Égypte et de Syrie, reconquit Jérusalem en 1187 après la bataille de Hattin.
La troisième croisade, menée par Richard Cœur de Lion, Philippe II Auguste
et Frédéric Barberousse, tenta sans succès de reprendre la ville sainte.
Le traité de Jaffa en 1192 accorda aux chrétiens l'accès aux lieux saints.
```

### Tâches demandées au testeur

1. **[T1]** Charger le texte dans l'interface → onglet Analyser
2. **[T2]** Vérifier que les entités suivantes sont bien détectées :
   - Personnages : Urbain II, Godefroy de Bouillon, Saladin, Richard Cœur de Lion
   - Lieux : Constantinople, Jérusalem, Égypte, Syrie
   - Dates : 1095, 1096, 1099, 1187, 1192
   - Événements : première croisade, bataille de Hattin
3. **[T3]** Explorer la carte géospatiale — vérifier que Jérusalem, Constantinople sont bien positionnées
4. **[T4]** Consulter la timeline — vérifier la chronologie 1095 → 1099 → 1187 → 1192
5. **[T5]** Ouvrir le Knowledge Graph — identifier les relations PER → EVT → LOC
6. **[T6]** Utiliser le What-If : *"Et si Saladin n'avait pas gagné la bataille de Hattin ?"*
7. **[T7]** Exporter le résultat en PDF pour usage en classe

### Critères d'évaluation (grille 1-5)

| Critère | Note | Commentaire |
|---------|------|-------------|
| Facilité de prise en main | /5 | |
| Précision de la NER (entités correctes) | /5 | |
| Utilité de la carte géospatiale | /5 | |
| Clarté de la timeline | /5 | |
| Pertinence du Knowledge Graph | /5 | |
| Valeur pédagogique globale | /5 | |

---

## Scénario 2 — Professeur de Géographie (Niveau Université)

### Contexte
Cours sur les grandes migrations humaines et la géographie historique.

### Texte de test

```
Les grandes invasions germaniques du Ve siècle transformèrent profondément
la carte de l'Europe occidentale. Les Wisigoths, venus des régions du Danube,
s'établirent en Aquitaine puis en Espagne après la chute de Rome en 476.
Les Vandales traversèrent la Gaule, l'Espagne et fondèrent un royaume
en Afrique du Nord, prenant Carthage en 439. Les Huns d'Attila ravagèrent
la Gaule jusqu'à leur défaite aux champs Catalauniques en 451.
Les Francs, sous Clovis, unifièrent la Gaule à partir de 481 et
firent de Paris leur capitale. Les Lombards envahirent l'Italie en 568.
```

### Tâches demandées au testeur

1. **[T1]** Analyser le texte → observer la distribution géographique des entités LOC
2. **[T2]** Sur la carte : activer le slider temporel → observer les migrations
3. **[T3]** Identifier les clusters géographiques (Europe occidentale, Afrique du Nord)
4. **[T4]** Créer une session Classroom → partager avec étudiants simulés
5. **[T5]** Annoter sur la carte : "Zone de migration des Vandales"
6. **[T6]** Utiliser Analytics → PageRank des lieux (quels territoires sont les plus connectés ?)
7. **[T7]** What-If : *"Et si les Huns avaient gagné aux champs Catalauniques ?"*

### Critères d'évaluation (grille 1-5)

| Critère | Note | Commentaire |
|---------|------|-------------|
| Pertinence géospatiale (carte) | /5 | |
| Slider temporel — compréhension | /5 | |
| Mode Classroom — utilisabilité | /5 | |
| Analytics — lisibilité | /5 | |
| What-If — qualité narrative | /5 | |
| Adoption en contexte pédagogique | /5 | |

---

## Scénario 3 — Test multilingue (Arabe + Français)

### Contexte
Cours sur la civilisation arabo-islamique médiévale.

### Texte de test (bilingue)

```
Ibn Battuta, né à Tanger en 1304, est le plus grand voyageur du Moyen Âge.
Parti en 1325 pour le pèlerinage à La Mecque, il parcourut pendant 29 ans
plus de 120 000 km à travers le monde islamique, l'Afrique, l'Inde et la Chine.
Il visita Constantinople, Delhi, Tombouctou et Quanzhou.
Son œuvre, le Rihla, fut rédigée à Fès en 1355 avec l'aide du sultan mérinide
Abou Inan Faris.

ابن بطوطة، المغامر المغربي الكبير، زار مالي وتمبكتو ودلهي
وسجّل رحلاته في كتاب الرحلة الشهير.
```

### Tâches

1. Analyser le texte bilingue
2. Vérifier que les entités arabes sont détectées (ابن بطوطة = PER)
3. Vérifier la carte : Tanger, La Mecque, Delhi, Tombouctou, Quanzhou
4. Observer si les entités arabes et françaises référençant la même personne sont fusionnées

---

## Fiche de retour — À remplir par chaque testeur

```
Nom (optionnel) : ___________________
Discipline enseignée : ___________________
Niveau (lycée / université / chercheur) : ___________________

1. Ce que j'ai trouvé le plus utile :
   ___________________________________________

2. Ce qui m'a posé problème :
   ___________________________________________

3. Fonctionnalité manquante que j'aimerais voir :
   ___________________________________________

4. Utiliserais-tu cet outil en cours ? (Oui / Non / Peut-être)
   ___________________________________________

5. Note globale (1-10) : ____
```

---

## Métriques à collecter pendant les playtests

| Métrique | Méthode de mesure | Cible |
|----------|------------------|-------|
| Temps pour analyser un texte de 200 mots | Chronomètre | < 5 secondes |
| Taux d'entités correctement détectées | Vérification manuelle | > 80% |
| Temps avant première action réussie | Chronomètre | < 2 minutes |
| Taux de satisfaction global | Fiche retour | ≥ 7/10 |
| Erreurs NER signalées | Fiche retour | < 3 par session |

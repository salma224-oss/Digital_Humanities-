# ===========================================
# RAPPORT PFE - STRUCTURE
# ===========================================

Ce dossier contient les chapitres du rapport de Projet de Fin d'Etudes.

## Structure du rapport

```
rapport-pfe/
├── 01-introduction.md
├── 02-etat-de-lart.md
├── 03-conception-architecture.md
├── 04-implementation.md
├── 05-evaluation-resultats.md
├── 06-conclusion-perspectives.md
├── annexes/
│   ├── captures-ecran.md
│   ├── code-source.md
│   └── resultats-tests.md
└── README.md
```

## Chapitres

### Chapitre 1: Introduction et Contexte
- Problématique et gap du marché Digital Humanities
- Objectifs du projet
- Périmètre du stage

### Chapitre 2: État de l'Art
- Outils existants (Palladio, Recogito, etc.)
- Modèles NLP pré-entraînés utilisés
- Technologies de visualisation géospatiale
- Justification des choix techniques

### Chapitre 3: Conception et Architecture
- Architecture technique complète
- Modélisation du knowledge graph Neo4j
- Design du pipeline NLP
- Design des prompts LLM

### Chapitre 4: Implémentation
- Pipeline NLP (NER + RE + géocodage + Neo4j)
- Modules ML (clustering, anomalies, PageRank)
- Visualisation interactive
- What If Engine et Propagation Engine
- Mode Classroom et StoryPin

### Chapitre 5: Évaluation et Résultats
- Benchmark qualité NER
- Tests utilisateurs
- Performances techniques

### Chapitre 6: Conclusion et Perspectives
- Apports du projet
- Limites identifiées
- Perspectives d'évolution

## Instructions de rédaction

1. Chaque chapitre doit être autonome et bien structuré
2. Utiliser un vocabulaire technique précis
3. Chaque affirmation technique doit être justifiée
4. Inclure des schémas et diagrammes
5. Documenter les sources et références

## Commandes utiles

```bash
# Générer le PDF final (avec pandoc)
pandoc --pdf-engine=xelatex \
  01-introduction.md \
  02-etat-de-lart.md \
  03-conception-architecture.md \
  04-implementation.md \
  05-evaluation-resultats.md \
  06-conclusion-perspectives.md \
  -o rapport_pfe.pdf
```

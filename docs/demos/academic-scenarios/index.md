# Academic demo scenarios

<p align="center">
  <img src="images/demo_napoleon.svg" alt="Napoleon demo scenario" width="700">
</p>

Trois textes intégrés dans `frontend/src/data/historicalScenarios.ts` pour démonstrations et playtests avec enseignants.

## Scénarios

### 1. Bataille de Poitiers (732)

- **ID :** `bataille-poitiers-732`
- **Difficulté :** intermédiaire
- **Entités attendues (indicatif) :** 4 PER, 5 LOC, 3 ORG, 2 EVT, 3 DATE
- **Thème :** Charles Martel vs califat omeyyade

### 2. Empire ottoman — Soliman

- **ID :** `empire-ottoman-soliman`
- **Difficulté :** avancé
- **Entités attendues :** 6 PER, 8 LOC, 4 ORG, 5 EVT, 6 DATE

### 3. Révolution française & Napoléon

- **ID :** `napoleon-revolution-1789-1815`
- **Difficulté :** avancé
- **Entités attendues :** 8 PER, 9 LOC, 5 ORG, 7 EVT, 7 DATE
- **Recommandé** pour vidéo de soutenance

## Utilisation

1. Mode **Explorer** → menu scénarios
2. Sélectionner un scénario → le texte remplit la zone d'analyse
3. Lancer **Analyser**

## Validation NLP

Fixtures de test : `backend-nlp/tests/fixtures/playtest_scenarios.json`

Tests d'intégration (local) :

```bash
cd backend-nlp
pytest -m integration tests/test_playtest_metrics.py
```

## What-If suggéré par scénario

| Scénario | Hypothèse exemple |
|----------|-------------------|
| Poitiers | Et si Charles Martel avait perdu en 732 ? |
| Ottoman | Et si Rhodes n'était pas tombée en 1522 ? |
| Napoléon | Et si Waterloo avait été une victoire française ? |

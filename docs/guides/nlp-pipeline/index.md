# NLP Pipeline

<p align="center">
  <img src="images/01_ner_results.svg" alt="NER results" width="700">
</p>

Le cœur de Temporal Atlas : transformation **texte brut → entités structurées → relations → graphe**.

## Endpoint principal

`POST /api/v1/process`

Implémentation : `backend-nlp/app/routers/process.py`

## Étapes du pipeline

```mermaid
flowchart TD
    T[Texte] --> N[1. NER]
    N --> R[2. Relations]
    R --> G[3. Géocodage]
    G --> K[4. Knowledge Graph]
    K --> OUT[Réponse JSON]
```

| Étape | Service | Technologie |
|-------|---------|-------------|
| NER | `ner_service.py` | `NER_BACKEND` : `ontonotes` (défaut), `gliner`, `wikineural_hf`, `custom` |
| Relations | `relation_service.py` | Patterns regex FR/EN ; REBEL si modèle local |
| Géocodage | `geocoding_service.py` | Nominatim + cache |
| Graphe | `graph_service.py` | Neo4j ou fallback mémoire |

## Types d'entités

| Code | Description |
|------|-------------|
| `PER` | Personnage historique |
| `LOC` | Lieu |
| `ORG` | Organisation / institution |
| `EVT` | Événement |
| `DATE` | Date ou période |

## Relations canoniques (extrait)

`combat`, `dirige`, `gouverne`, `alliance`, `situé_à`, `allié_de`, `conquiert`, `contemporain_de`, etc.

## Extraction de fichiers

`POST /api/v1/extract` — PDF (pdfplumber), DOCX, PPTX côté serveur ; PDF aussi via pdfjs côté client.

## Configuration

```bash
# backend-nlp/.env
NER_BACKEND=ontonotes   # ou gliner, custom
```

## Benchmark

```bash
cd backend-nlp
python scripts/benchmark_pipeline.py --api http://localhost:8000 --runs 5
```

## Fichiers clés

- `app/services/ner_service.py`
- `app/services/relation_service.py`
- `app/models/schemas.py`

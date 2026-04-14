# ===========================================
# API Documentation
# The Temporal Atlas - Backend NLP
# ===========================================

**Base URL**: `http://localhost:8000` (dev)  
**Swagger UI**: `http://localhost:8000/docs`  
**ReDoc**: `http://localhost:8000/redoc`

---

## Authentication

Currently no authentication required (Phase 1-2).  
Authentication via JWT will be added in Phase 4.

---

## Endpoints

### Health Check

#### `GET /health`

Health check endpoint.

**Response 200:**
```json
{
  "status": "healthy",
  "service": "temporal-atlas-nlp",
  "version": "0.1.0-alpha"
}
```

#### `GET /health/detailed`

Detailed health check with service status.

**Response 200:**
```json
{
  "status": "healthy",
  "services": {
    "nlp": "operational",
    "neo4j": "connected",
    "postgres": "connected"
  }
}
```

---

### NLP Pipeline

#### `POST /api/v1/process`

Process a historical text and extract entities, relations, and knowledge graph.

**Request Body:**
```json
{
  "text": "string (required)",
  "language": "auto | fr | en | ar | es | de",
  "options": {
    "extractRelations": true,
    "geocode": true,
    "generateEmbeddings": true
  },
  "sessionId": "optional session ID"
}
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "entities": [
      {
        "id": "entity_0",
        "name": "Peste Noire",
        "type": "EVT",
        "confidence": 0.95,
        "start_pos": 4,
        "end_pos": 15,
        "context": "La Peste Noire frappa l'Europe",
        "normalized_name": "peste noire",
        "date_iso": "1347-01-01",
        "latitude": null,
        "longitude": null,
        "country_code": null
      }
    ],
    "relations": [
      {
        "id": "relation_0",
        "source_name": "Peste Noire",
        "target_name": "Europe",
        "relation_type": "affected_area",
        "confidence": 0.75,
        "extraction_method": "rebel"
      }
    ],
    "graph": {
      "nodes": [...],
      "edges": [...]
    },
    "language_detected": "fr",
    "processing_time": {
      "ner": 2.5,
      "relations": 3.2,
      "geocoding": 4.1,
      "total": 10.2
    }
  },
  "metadata": {
    "total_entities": 9,
    "total_relations": 5,
    "entity_types": {
      "PER": 1,
      "LOC": 4,
      "ORG": 1,
      "EVT": 1,
      "DATE": 2
    }
  }
}
```

**Error 400:**
```json
{
  "success": false,
  "error": {
    "code": "INVALID_TEXT",
    "message": "Text must not be empty"
  }
}
```

**Error 500:**
```json
{
  "success": false,
  "error": {
    "code": "PROCESSING_ERROR",
    "message": "Failed to process text",
    "details": "NER model initialization failed"
  }
}
```

---

#### `POST /api/v1/process/batch`

Process multiple texts in batch.

**Request Body:**
```json
{
  "texts": ["text1", "text2", "..."],
  "language": "auto",
  "sessionId": "optional"
}
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "results": [
      { "entities": [...], "relations": [...] },
      { "entities": [...], "relations": [...] }
    ],
    "total_processed": 2
  }
}
```

---

### What If Engine

#### `POST /api/v1/whatif`

Run a counterfactual simulation.

**Request Body:**
```json
{
  "sessionId": "required",
  "hypothesis": "Et si la Peste Noire n'avait pas atteint Paris?",
  "parameters": {
    "timeShift": 0,
    "locationChange": null,
    "actorReplacement": null
  }
}
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "original_timeline": [
      {
        "date": "1347",
        "event": "Peste Noire arrive en Sicile"
      }
    ],
    "alternative_timeline": [
      {
        "date": "1347",
        "event": "Peste Noire contourne la France"
      }
    ],
    "consequences": [
      {
        "type": "positive",
        "description": "Morts evitées à Paris",
        "magnitude": "major",
        "estimation_quantitative": "500000"
      }
    ],
    "reasoning": "...",
    "incertitudes": ["..."]
  }
}
```

---

### Propagation Engine

#### `POST /api/v1/propagate`

Run SIR model propagation on the knowledge graph.

**Request Body:**
```json
{
  "sessionId": "required",
  "sourceEntityId": "optional - starting node",
  "parameters": {
    "beta": 0.3,
    "gamma": 0.1,
    "iterations": 50
  }
}
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "propagation": {
      "iterations": [
        {
          "step": 0,
          "susceptible": 100,
          "infected": 1,
          "recovered": 0
        }
      ]
    },
    "animation_frames": [
      {
        "timestamp": "1347-01-01",
        "entities": {
          "infected": ["Paris", "Lyon"],
          "recovered": ["Sicile"]
        }
      }
    ]
  }
}
```

---

### Analytics

#### `GET /api/v1/analytics/{session_id}`

Get ML analytics for a session.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "clusters": [
      {
        "id": "cluster_0",
        "label": "Pandemie Europeenne",
        "eventIds": ["peste_1347", "peste_1348"],
        "centroid": {
          "latitude": 45.0,
          "longitude": 5.0
        },
        "temporalPeriod": "1347-1350"
      }
    ],
    "anomalies": [
      {
        "entityId": "peste_1347",
        "anomalyScore": 0.85,
        "reason": "Point de depart de la pandemie"
      }
    ],
    "pagerank": [
      {
        "nodeId": "philippe_vi",
        "score": 0.15,
        "rank": 1
      }
    ]
  }
}
```

---

#### `GET /api/v1/analytics/{session_id}/clusters`

Get only clustering results.

---

#### `GET /api/v1/analytics/{session_id}/pagerank`

Get only PageRank results.

---

#### `GET /api/v1/analytics/{session_id}/anomalies`

Get only anomaly detection results.

---

### Graph

#### `GET /api/v1/graph/{session_id}`

Get the full knowledge graph for a session.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "nodes": [
      {
        "id": "entity_0",
        "label": "Peste Noire",
        "type": "EVT",
        "properties": {
          "confidence": 0.95,
          "context": "...",
          "date": "1347"
        }
      }
    ],
    "edges": [
      {
        "id": "relation_0",
        "source": "entity_0",
        "target": "entity_1",
        "label": "affected_area",
        "properties": {
          "confidence": 0.75
        }
      }
    ]
  }
}
```

---

#### `DELETE /api/v1/graph/{session_id}/clear`

Clear all graph data for a session.

---

### Geocoding

#### `POST /api/v1/geocode`

Geocode a single location.

**Request Body:**
```json
{
  "location": "Paris, France",
  "cache": true
}
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "location": "Paris",
    "latitude": 48.8566,
    "longitude": 2.3522,
    "country_code": "FR",
    "cached": false
  }
}
```

---

## Error Codes

| Code | Description |
|------|-------------|
| `INVALID_TEXT` | Text is empty or invalid |
| `TEXT_TOO_LONG` | Text exceeds 100KB limit |
| `LANGUAGE_NOT_SUPPORTED` | Requested language not supported |
| `SESSION_NOT_FOUND` | Session ID does not exist |
| `GRAPH_NOT_FOUND` | No graph data for session |
| `MODEL_LOAD_ERROR` | Failed to load ML model |
| `PROCESSING_ERROR` | General processing error |
| `NEO4J_ERROR` | Neo4j connection/query error |
| `RATE_LIMIT_EXCEEDED` | Too many requests |

---

## Rate Limits

| Endpoint | Limit |
|----------|-------|
| `/api/v1/process` | 10 requests/minute |
| `/api/v1/geocode` | 1 request/second |
| `/api/v1/whatif` | 5 requests/minute |
| Other endpoints | 100 requests/minute |

---

## Examples

### cURL

```bash
# Process text
curl -X POST http://localhost:8000/api/v1/process \
  -H "Content-Type: application/json" \
  -d '{
    "text": "La Peste Noire frappa l\'Europe en 1347.",
    "language": "auto"
  }'

# Get analytics
curl http://localhost:8000/api/v1/analytics/session_123

# What If simulation
curl -X POST http://localhost:8000/api/v1/whatif \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId": "session_123",
    "hypothesis": "Et si Napoleon avait gagne a Waterloo?"
  }'
```

### Python

```python
import requests

# Process text
response = requests.post(
    "http://localhost:8000/api/v1/process",
    json={
        "text": "La Peste Noire frappa l'Europe en 1347.",
        "language": "auto"
    }
)
result = response.json()
print(result["data"]["entities"])
```

### JavaScript

```javascript
// Process text
const response = await fetch('http://localhost:8000/api/v1/process', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    text: "La Peste Noire frappa l'Europe en 1347.",
    language: "auto"
  })
});
const result = await response.json();
console.log(result.data.entities);
```

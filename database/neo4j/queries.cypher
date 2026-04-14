# ===========================================
# THE TEMPORAL ATLAS
# Cypher Queries Library - Phase 1 Week 3
# ===========================================

# Ce fichier contient les requêtes Cypher couramment utilisées
# dans l'application The Temporal Atlas.

# ===========================================
# 1. CRUD - ENTITÉS
# ===========================================

# --- Créer une entité ---
# Input: id, name, type, confidence, sessionId, etc.
CREATE (e:Entity {
  id: $id,
  name: $name,
  type: $type,
  normalizedName: $normalizedName,
  confidence: $confidence,
  sessionId: $sessionId,
  startPos: $startPos,
  endPos: $endPos,
  context: $context,
  date: $date,
  latitude: $latitude,
  longitude: $longitude,
  countryCode: $countryCode,
  createdAt: datetime()
})
RETURN e;

# --- Créer une entité avec MERGE (idempotent) ---
MERGE (e:Entity {id: $id, sessionId: $sessionId})
SET e.name = $name,
    e.type = $type,
    e.normalizedName = $normalizedName,
    e.confidence = $confidence,
    e.startPos = $startPos,
    e.endPos = $endPos,
    e.context = $context
RETURN e;

# --- Lire une entité par ID ---
MATCH (e:Entity {id: $id, sessionId: $sessionId})
RETURN e;

# --- Lire toutes les entités d'une session ---
MATCH (s:Session {id: $sessionId})-[:CONTAINS]->(e:Entity)
RETURN e
ORDER BY e.startPos;

# --- Mettre à jour une entité ---
MATCH (e:Entity {id: $id, sessionId: $sessionId})
SET e.latitude = $latitude,
    e.longitude = $longitude
RETURN e;

# --- Supprimer une entité (et ses relations) ---
MATCH (e:Entity {id: $id, sessionId: $sessionId})
DETACH DELETE e;

# ===========================================
# 2. CRUD - RELATIONS
# ===========================================

# --- Créer une relation ---
MATCH (source:Entity {id: $sourceId, sessionId: $sessionId})
MATCH (target:Entity {id: $targetId, sessionId: $sessionId})
CREATE (source)-[r:RELATES_TO {
  id: $relId,
  type: $type,
  confidence: $confidence,
  source: $source,
  sessionId: $sessionId,
  createdAt: datetime()
}]->(target)
RETURN r;

# --- Créer une relation avec MERGE ---
MATCH (source:Entity {id: $sourceId, sessionId: $sessionId})
MATCH (target:Entity {id: $targetId, sessionId: $sessionId})
MERGE (source)-[r:RELATES_TO {type: $type}]->(target)
SET r.id = $relId,
    r.confidence = $confidence,
    r.sessionId = $sessionId
RETURN r;

# --- Lire les relations d'une entité ---
MATCH (e:Entity {id: $entityId})-[:RELATES_TO]-(related)
RETURN related;

# --- Lire les relations par type ---
MATCH (e:Entity {sessionId: $sessionId})-[r:RELATES_TO {type: $type}]-(related)
RETURN e, r, related;

# --- Supprimer une relation ---
MATCH ()-[r:RELATES_TO {id: $relId}]-()
DELETE r;

# ===========================================
# 3. REQUÊTES ANALYTIQUES
# ===========================================

# --- Compter les entités par type ---
MATCH (e:Entity {sessionId: $sessionId})
RETURN e.type AS type, count(*) AS count
ORDER BY count DESC;

# --- Compter les relations par type ---
MATCH ()-[r:RELATES_TO {sessionId: $sessionId}]-()
RETURN r.type AS type, count(*) AS count
ORDER BY count DESC;

# --- Trouver les entités les plus connectées ---
MATCH (e:Entity {sessionId: $sessionId})-[r]-(other)
RETURN e.name, e.type, count(r) AS connections
ORDER BY connections DESC
LIMIT 10;

# --- Trouver les événements avec leurs lieux ---
MATCH (event:Entity {sessionId: $sessionId, type: 'EVT'})
OPTIONAL MATCH (event)-[:RELATES_TO {type: 'occurred_in'}]->(location:Entity {type: 'LOC'})
RETURN event.name AS event, location.name AS location, location.latitude, location.longitude;

# --- Trouver les personnages d'une période ---
MATCH (person:Entity {sessionId: $sessionId, type: 'PER'})
WHERE person.date IS NOT NULL
  AND toInteger(person.date) >= $startYear
  AND toInteger(person.date) <= $endYear
RETURN person.name, person.date
ORDER BY toInteger(person.date);

# --- Trouver les relations causales ---
MATCH (cause:Entity)-[r:RELATES_TO {type: 'caused'}]->(effect:Entity)
WHERE cause.sessionId = $sessionId
RETURN cause.name AS cause, effect.name AS effect;

# ===========================================
# 4. PAGENK (avec NetworkX en Python)
# ===========================================

# Exporter le graphe pour PageRank Python
MATCH (e:Entity {sessionId: $sessionId})
OPTIONAL MATCH (e)-[r]-(other)
RETURN e.id AS source, other.id AS target, r.type AS relationship
LIMIT 10000;

# Alternative: Utiliser APOC si disponible
# CALL apoc.algo.pageRank([e IN nodes | e.id], [r IN rels | {source: startNode(r).id, target: endNode(r).id}])

# ===========================================
# 5. CLUSTERING SPATIO-TEMPOREL
# ===========================================

# Regrouper les entités par lieu (clustering simple)
MATCH (e:Entity {sessionId: $sessionId, type: 'LOC'})
WHERE e.latitude IS NOT NULL AND e.longitude IS NOT NULL
WITH e.latitude AS lat, e.longitude AS lon, collect(e) AS entities
WHERE size(entities) > 1
RETURN lat, lon, [e IN entities | e.name] AS names, size(entities) AS count;

# Trouver les entités proches d'un lieu (rayon en degrés)
MATCH (e:Entity {sessionId: $sessionId})
WHERE e.latitude IS NOT NULL AND e.longitude IS NOT NULL
  AND distance(point({latitude: e.latitude, longitude: e.longitude}),
              point({latitude: $lat, longitude: $lon})) < $radius
RETURN e.name, e.type, e.latitude, e.longitude,
       distance(point({latitude: e.latitude, longitude: e.longitude}),
                point({latitude: $lat, longitude: $lon})) AS distKm
ORDER BY distKm;

# ===========================================
# 6. TIMELINE
# ===========================================

# Obtenir la timeline des événements
MATCH (e:Entity {sessionId: $sessionId})
WHERE e.type IN ['EVT', 'PER'] AND e.date IS NOT NULL
RETURN e.name AS name, e.type AS type, e.date AS date
ORDER BY toInteger(e.date);

# Obtenir les événements entre deux dates
MATCH (e:Entity {sessionId: $sessionId, type: 'EVT'})
WHERE e.date IS NOT NULL
  AND toInteger(e.date) >= $startYear
  AND toInteger(e.date) <= $endYear
RETURN e.name, e.date, e.context
ORDER BY toInteger(e.date);

# ===========================================
# 7. WHAT IF ENGINE
# ===========================================

# Créer un scénario What If
MATCH (original:Entity {id: $originalId, sessionId: $sessionId})
CREATE (whatif:WhatIfScenario {
  id: $scenarioId,
  hypothesis: $hypothesis,
  result: $result,
  createdAt: datetime()
})
CREATE (whatif)-[:ALTERNATIVE_TO {originalId: $originalId}]->(original)
RETURN whatif;

# Lire les alternatives d'une entité
MATCH (e:Entity {id: $entityId})-[:ALTERNATIVE_TO]-(s:WhatIfScenario)
RETURN s.id, s.hypothesis, s.result;

# Supprimer un scénario What If
MATCH (s:WhatIfScenario {id: $scenarioId})
DETACH DELETE s;

# ===========================================
# 8. EXPORT
# ===========================================

# Exporter le graphe complet en JSON
MATCH (e:Entity {sessionId: $sessionId})
OPTIONAL MATCH (e)-[r]->(related)
WITH e, collect(CASE WHEN related IS NOT NULL THEN {
  targetId: related.id,
  targetName: related.name,
  targetType: related.type,
  relationType: r.type,
  confidence: r.confidence
} END) AS relations
RETURN collect({
  id: e.id,
  name: e.name,
  type: e.type,
  date: e.date,
  latitude: e.latitude,
  longitude: e.longitude,
  confidence: e.confidence,
  relations: [r IN relations WHERE r IS NOT NULL]
}) AS graph;

# ===========================================
# 9. NETTOYAGE
# ===========================================

# Supprimer tous les doublons (garder le premier)
MATCH (e1:Entity), (e2:Entity)
WHERE e1.normalizedName = e2.normalizedName
  AND e1.type = e2.type
  AND e1.sessionId = e2.sessionId
  AND e1.id > e2.id
DETACH DELETE e1;

# Supprimer les relations orphelines
MATCH ()-[r:RELATES_TO]->()
WHERE NOT EXISTS((:Entity)-[:RELATES_TO]->() WHERE ENDNODE(r) = r)
DETACH DELETE r;

# Supprimer tous les données d'une session
MATCH (s:Session {id: $sessionId})
OPTIONAL MATCH (s)-[:CONTAINS]->(e:Entity)
OPTIONAL MATCH (e)-[r]-()
DETACH DELETE e, r
DELETE s;

# ===========================================
# 10. PERFORMANCE
# ===========================================

# Requête optimisée pour affichage carte
MATCH (e:Entity {sessionId: $sessionId})
WHERE e.latitude IS NOT NULL AND e.longitude IS NOT NULL
  AND e.type IN $types
RETURN e.id AS id, e.name AS name, e.type AS type,
       e.latitude AS lat, e.longitude AS lng,
       e.date AS date, e.confidence AS confidence
LIMIT 1000;

# Requête optimisée pour timeline
MATCH (e:Entity {sessionId: $sessionId})
WHERE e.date IS NOT NULL
WITH e ORDER BY toInteger(e.date)
RETURN collect({
  id: e.id,
  name: e.name,
  type: e.type,
  date: e.date,
  latitude: e.latitude,
  longitude: e.longitude
}) AS events;

# ===========================================
# NOTES
# ===========================================

# - Utiliser des transactions pour les bulk inserts
# - Les index doivent être créés avant les requêtes
# - Pour les grosses sessions, utiliser LIMIT et PAGINATION
# - Les distances sont en mètres dans Neo4j 5.x

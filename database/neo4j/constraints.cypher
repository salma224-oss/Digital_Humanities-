// ===========================================
// THE TEMPORAL ATLAS
// Neo4j Constraints & Indexes - Phase 1
// ===========================================

// ===========================================
// CONSTRAINTS - Assure l'unicité
// ===========================================

// Contrainte: chaque entité est unique par session
CREATE CONSTRAINT entity_unique IF NOT EXISTS
FOR (e:Entity) REQUIRE (e.id, e.sessionId) IS UNIQUE;

// Contrainte: chaque relation est unique
CREATE CONSTRAINT relation_unique IF NOT EXISTS  
FOR ()-[r:RELATES_TO]-() REQUIRE r.id IS UNIQUE;

// Contrainte: chaque session est unique
CREATE CONSTRAINT session_unique IF NOT EXISTS
FOR (s:Session) REQUIRE s.id IS UNIQUE;

// ===========================================
// INDEXES - Accélère les requêtes fréquentes
// ===========================================

// Index sur le type d'entité (pour filtrer PER/LOC/ORG)
CREATE INDEX entity_type IF NOT EXISTS
FOR (e:Entity) ON (e.type);

// Index sur le nom normalisé (pour déduplication)
CREATE INDEX entity_normalized_name IF NOT EXISTS
FOR (e:Entity) ON (e.normalizedName);

// Index sur les dates (pour timeline)
CREATE INDEX entity_date IF NOT EXISTS
FOR (e:Entity) ON (e.date);

// Index sur les coordonnées (pour clustering spatial)
CREATE INDEX entity_coordinates IF NOT EXISTS
FOR (e:Entity) ON (e.latitude, e.longitude);

// Index sur le type de relation
CREATE INDEX relation_type IF NOT EXISTS
FOR ()-[r:RELATES_TO]-() ON (r.type);

// Index sur la session (pour requêtes par session)
CREATE INDEX entity_session IF NOT EXISTS
FOR (e:Entity) ON (e.sessionId);
CREATE INDEX relation_session IF NOT EXISTS
FOR ()-[r:RELATES_TO]-() ON (r.sessionId);

// ===========================================
// LABELS - Définition des nodes
// ===========================================

// Entity types
// :Entity (abstract)
//   └── :Person (type = "PER")
//   └── :Location (type = "LOC")
//   └── :Organization (type = "ORG")
//   └── :Event (type = "EVT")
//   └── :Date (type = "DATE")

// :Session - Représente une session de traitement

// ===========================================
// RELATIONSHIP TYPES
// ===========================================

// :RELATES_TO - Relation générique entre entités
//   Propriétés: type, confidence, source, date

// Relations temporelles
// :HAPPENED_BEFORE
// :HAPPENED_AFTER
// :CONTEMPORARY_WITH

// Relations spatiales
// :LOCATED_IN
// :NEAR

// Relations sociales
// :MEMBER_OF
// :LEAD_BY
// :ALLIED_WITH
// :CONFLICT_WITH

// Relations sémantiques
// :CAUSED
// :RESULTED_IN
// :INFLUENCED

// ===========================================
// APOC PROCEDURES (si disponible)
// ===========================================

// Exemple de requête APOC pour bulk insert
// CALL apoc.periodic.iterate(
//   'UNWIND $data AS row RETURN row',
//   'CREATE (e:Entity) SET e = row.entity',
//   {batchSize: 1000, parallel: true}
// )

// ===========================================
// VUES (optionnel) - Pour requêtes fréquentes
// ===========================================

// Vue: Tous les lieux d'une session
// CREATE VIEW session_locations AS
// MATCH (e:Entity {sessionId: $sessionId, type: "LOC"})
// RETURN e.id AS id, e.name AS name, e.latitude AS lat, e.longitude AS lng;


// ===========================================
// INDEXES COMPOSITES — Phase 5 (optimisation)
// ===========================================

// Index composite sessionId + type (requête la plus fréquente du pipeline)
CREATE INDEX entity_session_type IF NOT EXISTS
FOR (e:Entity) ON (e.sessionId, e.type);

// Index composite sessionId + date (timeline queries)
CREATE INDEX entity_session_date IF NOT EXISTS
FOR (e:Entity) ON (e.sessionId, e.date);

// Index full-text sur le nom (recherche textuelle)
CREATE FULLTEXT INDEX entity_name_fulltext IF NOT EXISTS
FOR (e:Entity) ON EACH [e.name, e.normalizedName];

// ===========================================
// NOTES POUR PHASE 2
// ===========================================

// Requêtes Cypher utiles pour le pipeline:

// 1. Créer une entité
// CREATE (e:Entity {
//   id: randomUUID(),
//   sessionId: $sessionId,
//   name: $name,
//   type: $type,
//   normalizedName: toLower(trim($name)),
//   confidence: $confidence,
//   startPos: $startPos,
//   endPos: $endPos,
//   context: $context,
//   date: $date,
//   latitude: $latitude,
//   longitude: $longitude
// })

// 2. Créer une relation
// MATCH (s:Entity {id: $sourceId}), (t:Entity {id: $targetId})
// CREATE (s)-[r:RELATES_TO {
//   id: randomUUID(),
//   sessionId: $sessionId,
//   type: $relationType,
//   confidence: $confidence,
//   source: 'rebel'
// }]->(t)

// 3. Récupérer le graphe complet d'une session
// MATCH (e:Entity {sessionId: $sessionId})
// OPTIONAL MATCH (e)-[r]->(other)
// RETURN e, collect(r) as relations, collect(other) as targets

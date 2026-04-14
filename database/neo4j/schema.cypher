# ===========================================
# THE TEMPORAL ATLAS
# Neo4j Complete Schema - Phase 1 Week 3
# ===========================================

# ===========================================
# CONSTRAINTS
# ===========================================

-- Contraintes d'unicité
CREATE CONSTRAINT entity_unique IF NOT EXISTS
FOR (e:Entity) REQUIRE (e.id, e.sessionId) IS UNIQUE;

CREATE CONSTRAINT session_unique IF NOT EXISTS
FOR (s:Session) REQUIRE s.id IS UNIQUE;

CREATE CONSTRAINT whatif_unique IF NOT EXISTS
FOR (w:WhatIfScenario) REQUIRE w.id IS UNIQUE;

-- Contraintes optionnelles
CREATE CONSTRAINT user_id IF NOT EXISTS
FOR (u:User) REQUIRE u.id IS UNIQUE;

CREATE CONSTRAINT annotation_id IF NOT EXISTS
FOR (a:Annotation) REQUIRE a.id IS UNIQUE;

# ===========================================
# INDEXES
# ===========================================

-- Index sur les types d'entités (filtrage rapide)
CREATE INDEX entity_type IF NOT EXISTS
FOR (e:Entity) ON (e.type);

-- Index sur les noms normalisés (déduplication)
CREATE INDEX entity_normalized IF NOT EXISTS
FOR (e:Entity) ON (e.normalizedName);

-- Index sur les dates (timeline)
CREATE INDEX entity_date IF NOT EXISTS
FOR (e:Entity) ON (e.date);

-- Index sur les coordonnées (clustering spatial)
CREATE INDEX entity_coords IF NOT EXISTS
FOR (e:Entity) ON (e.latitude, e.longitude);

-- Index sur le sessionId (requêtes par session)
CREATE INDEX entity_session IF NOT EXISTS
FOR (e:Entity) ON (e.sessionId);

-- Index sur les types de relations
CREATE INDEX relation_type IF NOT EXISTS
FOR ()-[r:RELATES_TO]-() ON (r.type);

CREATE INDEX relation_session IF NOT EXISTS
FOR ()-[r:RELATES_TO]-() ON (r.sessionId);

# ===========================================
# NODE LABELS
# ===========================================

# Entity (abstract) - Représente une entité extraite du texte
# Sous-types:
#   - :Person (type = "PER")
#   - :Location (type = "LOC")
#   - :Organization (type = "ORG")
#   - :Event (type = "EVT")
#   - :Date (type = "DATE")

# Session - Représente une session de traitement
# Properties: id, name, createdAt, settings

# User - Utilisateur de la plateforme
# Properties: id, username, email, role

# Annotation - Annotation collaborative
# Properties: id, type, data, createdAt

# WhatIfScenario - Scénario contrefactuel
# Properties: id, hypothesis, result, createdAt

# ===========================================
# RELATIONSHIP TYPES
# ===========================================

# --- Relations structurales ---
# :RELATES_TO - Relation générique entre entités
#   Propriétés: type, confidence, source, sessionId, createdAt

# --- Relations temporelles ---
# :HAPPENED_BEFORE - Relation temporelle avant
# :HAPPENED_AFTER - Relation temporelle après
# :CONTEMPORARY_WITH - Relation temporelle contemporaine
# :PART_OF - Entité fait partie d'un événement/ensemble

# --- Relations spatiales ---
# :LOCATED_IN - Entité située dans un lieu
# :OCCURRED_IN - Événement s'est produit dans un lieu
# :BORN_IN - Personne née dans un lieu
# :DIED_IN - Personne décédée dans un lieu
# :CAPITAL_OF - Lieu est capitale de

# --- Relations sociales ---
# :MEMBER_OF - Membre d'une organisation
# :LEAD_BY - Organisé par (leadership)
# :FOUNDED_BY - Fondé par
# :ALLIED_WITH - Allié avec
# :CONFLICT_WITH - En conflit avec
# :MARRIED_TO - Marié à
# :CHILD_OF - Enfant de
# :SIBLING_OF - Frère/sœur de
# :RULED_BY - Dirigé par
# :RULED - A dirigé

# --- Relations causales ---
# :CAUSED - A causé
# :RESULTED_IN - A résulté en
# :INFLUENCED - A influencé
# :ENABLED - A permis
# :PREVENTED - A empêché

# --- Relations sémantiques ---
# :MENTIONS - Mentionne
# :DESCRIBES - Décrit
# :REFERENCES - Référence

# --- Relations What If ---
# :DERIVED_FROM - Scénario dérivé d'une entité
# :ALTERNATIVE_TO - Alternative à

# ===========================================
# UTILITY FUNCTIONS (APOC)
# ===========================================

# Exemple: Ajouter une entité avec toutes ses propriétés
# CALL apoc.create.node(['Entity'], {
#   id: 'entity_123',
#   name: 'Napoleon Bonaparte',
#   type: 'PER',
#   normalizedName: 'napoleon bonaparte',
#   confidence: 0.95,
#   sessionId: 'session_456',
#   date: '1769',
#   latitude: 41.9028,
#   longitude: 12.4964,
#   context: 'Napoleon Bonaparte etait un general...'
# })

# ===========================================
# EXAMPLE DATA (TEST)
# ===========================================

# Créer une session de test
CREATE (s:Session {
  id: 'session_test',
  name: 'Test Peste Noire',
  createdAt: datetime(),
  settings: {mode: 'explorer'}
})

# Créer des entités de test
CREATE (e1:Entity {
  id: 'entity_1',
  name: 'Peste Noire',
  type: 'EVT',
  normalizedName: 'peste noire',
  confidence: 0.95,
  sessionId: 'session_test',
  date: '1347',
  context: 'La Peste Noire frappa l\'Europe'
})

CREATE (e2:Entity {
  id: 'entity_2',
  name: 'Paris',
  type: 'LOC',
  normalizedName: 'paris',
  confidence: 0.98,
  sessionId: 'session_test',
  latitude: 48.8566,
  longitude: 2.3522,
  countryCode: 'FR'
})

CREATE (e3:Entity {
  id: 'entity_3',
  name: 'Philippe VI',
  type: 'PER',
  normalizedName: 'philippe vi',
  confidence: 0.92,
  sessionId: 'session_test',
  date: '1293',
  context: 'Le roi Philippe VI de France'
})

CREATE (e4:Entity {
  id: 'entity_4',
  name: 'France',
  type: 'LOC',
  normalizedName: 'france',
  confidence: 0.95,
  sessionId: 'session_test',
  latitude: 46.2276,
  longitude: 2.2137,
  countryCode: 'FR'
})

CREATE (e5:Entity {
  id: 'entity_5',
  name: 'Sicile',
  type: 'LOC',
  normalizedName: 'sicile',
  confidence: 0.90,
  sessionId: 'session_test',
  latitude: 37.5999,
  longitude: 14.0154,
  countryCode: 'IT'
})

# Créer des relations
MATCH (peste:Entity {id: 'entity_1'})
MATCH (paris:Entity {id: 'entity_2'})
CREATE (peste)-[:RELATES_TO {
  id: 'rel_1',
  type: 'affected',
  confidence: 0.85,
  source: 'rebel',
  sessionId: 'session_test'
}]->(paris)

MATCH (peste:Entity {id: 'entity_1'})
MATCH (sicile:Entity {id: 'entity_5'})
CREATE (peste)-[:RELATES_TO {
  id: 'rel_2',
  type: 'reached',
  confidence: 0.80,
  source: 'rebel',
  sessionId: 'session_test'
}]->(sicile)

MATCH (philippe:Entity {id: 'entity_3'})
MATCH (france:Entity {id: 'entity_4'})
CREATE (philippe)-[:RELATES_TO {
  id: 'rel_3',
  type: 'ruled',
  confidence: 0.90,
  source: 'ner_inferred',
  sessionId: 'session_test'
}]->(france)

MATCH (philippe:Entity {id: 'entity_3'})
MATCH (france:Entity {id: 'entity_4'})
CREATE (france)-[:RELATES_TO {
  id: 'rel_4',
  type: 'capital_of',
  confidence: 0.95,
  source: 'geocoding',
  sessionId: 'session_test'
}]->(paris)

# Relations temporelles
MATCH (peste:Entity {name: 'Peste Noire'})
MATCH (philippe:Entity {name: 'Philippe VI'})
CREATE (peste)-[:CONTEMPORARY_WITH {
  id: 'rel_5',
  sessionId: 'session_test'
}]->(philippe)

# Associer à la session
MATCH (s:Session {id: 'session_test'})
MATCH (e:Entity {sessionId: 'session_test'})
CREATE (s)-[:CONTAINS]->(e)

RETURN 'Test data created' AS result;

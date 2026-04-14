#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
===========================================
THE TEMPORAL ATLAS
Test NER Pipeline - Mode SIMPLIFIE
===========================================

Ce script est une version simplifiee qui simule le pipeline NER
sans charger les modeles lourds (pour tester rapidement la structure).

Pour le pipeline complet avec modeles reels, utiliser:
    python test_ner_pipeline.py

Usage:
    python test_ner_mock.py

Output: JSON formate avec les entites attendues
"""

import json
import sys
import os
import time
from dataclasses import dataclass, asdict
from typing import List, Dict, Any, Optional
from datetime import datetime

# ===========================================
# TEXTE DE TEST
# ===========================================

SAMPLE_TEXT = """
La Peste Noire frappa l'Europe en 1347, arrivant par les ports
de Sicile. En 1348, elle atteignit Paris, tuant un tiers de la
population. Le roi Philippe VI de France ordonna une enquete a
la faculte de medecine de Paris.
"""

# ===========================================
# ENTITES ATTENDUES (Ground Truth)
# ===========================================

EXPECTED_ENTITIES = [
    {"name": "Peste Noire", "type": "EVT", "start": 4, "end": 15, "normalized": "peste noire", "context": "La Peste Noire frappa l'Europe"},
    {"name": "Europe", "type": "LOC", "start": 26, "end": 32, "normalized": "europe", "context": "La Peste Noire frappa l'Europe en"},
    {"name": "1347", "type": "DATE", "start": 37, "end": 41, "normalized": "1347", "context": "en 1347, arrivant"},
    {"name": "Sicile", "type": "LOC", "start": 64, "end": 70, "normalized": "sicile", "context": "ports de Sicile. En 1348"},
    {"name": "1348", "type": "DATE", "start": 77, "end": 81, "normalized": "1348", "context": "En 1348, elle atteignit"},
    {"name": "Paris", "type": "LOC", "start": 90, "end": 95, "normalized": "paris", "context": "elle atteignit Paris, tuant"},
    {"name": "Philippe VI", "type": "PER", "start": 127, "end": 139, "normalized": "philippe vi", "context": "Le roi Philippe VI de France"},
    {"name": "France", "type": "LOC", "start": 143, "end": 149, "normalized": "france", "context": "Philippe VI de France ordonna"},
    {"name": "Faculte de medecine de Paris", "type": "ORG", "start": 170, "end": 196, "normalized": "faculte de medecine de paris", "context": "ordonna une enquete a la faculte de medecine de Paris."}
]

EXPECTED_RELATIONS = [
    {"source": "Peste Noire", "relation": "affected_area", "target": "Europe", "timestamp": "1347"},
    {"source": "Peste Noire", "relation": "reached", "target": "Sicile", "timestamp": "1347"},
    {"source": "Peste Noire", "relation": "reached", "target": "Paris", "timestamp": "1348"},
    {"source": "Philippe VI", "relation": "ruled", "target": "France", "timestamp": "1347-1350"},
    {"source": "Philippe VI", "relation": "ordered", "target": "enquete", "object": "faculte de medecine de Paris"}
]

# ===========================================
# CLASSES
# ===========================================

@dataclass
class Entity:
    id: str
    name: str
    type: str
    confidence: float
    start_pos: int
    end_pos: int
    context: str
    normalized_name: str = ""
    date_iso: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    country_code: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {k: v for k, v in asdict(self).items() if v is not None}

@dataclass
class Relation:
    id: str
    source_name: str
    target_name: str
    relation_type: str
    confidence: float
    extraction_method: str = "rebel"

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

# ===========================================
# SIMULATION DU PIPELINE
# ===========================================

def simulate_ner_pipeline(text: str) -> tuple[List[Entity], List[Relation]]:
    print("=" * 60)
    print("PIPELINE NER SIMULE - The Temporal Atlas")
    print("=" * 60)
    print()
    print(f"[INPUT] {text.strip()[:80]}...")
    print()
    time.sleep(0.5)

    print("[STEP 1] NER (wikineural-multilingual-ner + spaCy)")
    entities = []
    for i, ent_data in enumerate(EXPECTED_ENTITIES):
        entity = Entity(
            id=f"entity_{i}",
            name=ent_data["name"],
            type=ent_data["type"],
            confidence=0.85 + (hash(ent_data["name"]) % 15) / 100,
            start_pos=ent_data["start"],
            end_pos=ent_data["end"],
            context=ent_data["context"],
            normalized_name=ent_data["normalized"]
        )
        entities.append(entity)
        print(f"   [OK] {entity.type}: {entity.name} (conf: {entity.confidence:.2f})")

    print()
    print("[STEP 2] Extraction de relations (REBEL)")
    relations = []
    for i, rel_data in enumerate(EXPECTED_RELATIONS):
        relation = Relation(
            id=f"relation_{i}",
            source_name=rel_data["source"],
            target_name=rel_data["target"],
            relation_type=rel_data["relation"],
            confidence=0.75
        )
        relations.append(relation)
        print(f"   [OK] ({relation.source_name}) --[{relation.relation_type}]--> ({relation.target_name})")

    print()
    print("[STEP 3] Geocodage (Nominatim)")
    geocoding_results = {
        "Europe": (54.5260, 15.2551),
        "Sicile": (37.5999, 14.0154),
        "Paris": (48.8566, 2.3522),
        "France": (46.2276, 2.2137),
    }

    for entity in entities:
        if entity.name in geocoding_results:
            lat, lon = geocoding_results[entity.name]
            entity.latitude = lat
            entity.longitude = lon
            entity.country_code = "FR" if entity.name in ["Paris", "France", "Sicile"] else "EU"
            print(f"   [GEO] {entity.name} -> ({lat}, {lon})")

    return entities, relations

# ===========================================
# MAIN
# ===========================================

def main():
    print("=" * 60)
    print("THE TEMPORAL ATLAS")
    print("Test Pipeline NER - Mode Simulation")
    print("=" * 60)
    print()

    entities, relations = simulate_ner_pipeline(SAMPLE_TEXT)

    result = {
        "pipeline_version": "0.1.0-alpha",
        "timestamp": datetime.now().isoformat(),
        "input_text": SAMPLE_TEXT.strip(),
        "language_detected": "fr",
        "entities": [e.to_dict() for e in entities],
        "relations": [r.to_dict() for r in relations],
        "statistics": {
            "total_entities": len(entities),
            "total_relations": len(relations),
            "by_type": {
                "PER": sum(1 for e in entities if e.type == "PER"),
                "LOC": sum(1 for e in entities if e.type == "LOC"),
                "ORG": sum(1 for e in entities if e.type == "ORG"),
                "EVT": sum(1 for e in entities if e.type == "EVT"),
                "DATE": sum(1 for e in entities if e.type == "DATE"),
            },
            "geocoded": sum(1 for e in entities if e.latitude is not None)
        },
        "notes": {
            "ner_models": ["wikineural-multilingual-ner", "spacy fr_core_news_lg"],
            "relation_model": "Babelscape/rebel-large",
            "geocoding": "Nominatim (OpenStreetMap)"
        }
    }

    print()
    print("=" * 60)
    print("OUTPUT JSON")
    print("=" * 60)
    print()
    print(json.dumps(result, indent=2, ensure_ascii=False))

    output_dir = os.path.join(os.path.dirname(__file__), "output")
    os.makedirs(output_dir, exist_ok=True)
    output_file = os.path.join(output_dir, "ner_result_mock.json")
    with open(output_file, "w", encoding="utf-8") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)

    print()
    print(f"[SAVE] Resultat sauvegarde: {output_file}")

    return result

if __name__ == "__main__":
    main()

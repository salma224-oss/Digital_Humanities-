"""
Test script for the NLP pipeline
Phase 2: Core Pipeline NLP + ML

Usage:
    python test_pipeline_real.py

This script tests the actual pipeline without requiring:
- GPU
- Large models (uses mocks if models unavailable)
"""

import asyncio
import json
import sys
import os

# Add parent directory to path
sys.path.insert(0, os.path.dirname(__file__))

from app.models.schemas import Entity, EntityType, Relation, ProcessRequest
from app.routers.process import process_text

SAMPLE_TEXT = """
La Peste Noire frappa l'Europe en 1347, arrivant par les ports
de Sicile. En 1348, elle atteignit Paris, tuant un tiers de la
population. Le roi Philippe VI de France ordonna une enquête à
la faculté de médecine de Paris.
"""

async def test_pipeline():
    """Test the complete NLP pipeline."""
    print("=" * 60)
    print("THE TEMPORAL ATLAS - Pipeline NLP Test")
    print("=" * 60)
    print()
    print(f"Input text ({len(SAMPLE_TEXT)} chars):")
    print(SAMPLE_TEXT.strip()[:100] + "...")
    print()

    # Create request
    request = ProcessRequest(
        text=SAMPLE_TEXT,
        language="auto",
        session_id="test_session_001",
        options={
            "extract_relations": True,
            "geocode": False,  # Skip geocoding for faster test
            "generate_embeddings": False
        }
    )

    print("[1] Testing NER extraction...")
    try:
        from app.services.ner_service import NERService
        ner = NERService()
        ner.initialize()
        entities = await ner.extract_entities(request.text, "auto", request.session_id)
        print(f"    Extracted {len(entities)} entities")
        for e in entities[:5]:
            print(f"    - {e.type}: {e.name} (conf: {e.confidence:.2f})")
        if len(entities) > 5:
            print(f"    ... and {len(entities) - 5} more")
    except Exception as e:
        print(f"    NER Error: {e}")
        entities = []

    print()
    print("[2] Testing relation extraction...")
    try:
        from app.services.relation_service import RelationExtractionService
        rel_svc = RelationExtractionService()
        rel_svc.initialize()
        relations = await rel_svc.extract_relations(request.text, entities, request.session_id)
        print(f"    Extracted {len(relations)} relations")
        for r in relations[:5]:
            print(f"    - {r.source_name} --[{r.relation_type}]--> {r.target_name}")
    except Exception as e:
        print(f"    Relation Error: {e}")
        relations = []

    print()
    print("[3] Testing full pipeline endpoint...")
    try:
        response = await process_text(request)
        print(f"    Success: {response.success}")
        print(f"    Session ID: {response.session_id}")
        print(f"    Language: {response.language_detected}")
        print(f"    Entities: {len(response.entities)}")
        print(f"    Relations: {len(response.relations)}")
        print(f"    Graph nodes: {len(response.graph.nodes) if response.graph else 0}")
        print(f"    Processing time: {response.processing_time}")
        
        # Save result
        result = {
            "session_id": response.session_id,
            "language": response.language_detected,
            "entities": [e.model_dump() for e in response.entities],
            "relations": [r.model_dump() for r in response.relations],
            "graph": response.graph.model_dump() if response.graph else None,
            "processing_time": response.processing_time,
            "metadata": response.metadata
        }
        
        output_dir = os.path.join(os.path.dirname(__file__), "output")
        os.makedirs(output_dir, exist_ok=True)
        output_file = os.path.join(output_dir, "pipeline_test_result.json")
        
        with open(output_file, "w", encoding="utf-8") as f:
            json.dump(result, f, indent=2, ensure_ascii=False)
        
        print()
        print(f"[SAVE] Result saved to: {output_file}")
        
    except Exception as e:
        print(f"    Pipeline Error: {e}")
        import traceback
        traceback.print_exc()

    print()
    print("=" * 60)
    print("Test complete!")
    print("=" * 60)


if __name__ == "__main__":
    asyncio.run(test_pipeline())

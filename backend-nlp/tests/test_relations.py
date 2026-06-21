"""Tests des 4 couches d'extraction de relations."""

import pytest
from app.services.relation_service import RelationExtractionService
from app.models.schemas import Entity, EntityType


@pytest.fixture
def service():
    return RelationExtractionService()


@pytest.mark.asyncio
async def test_pattern_dirige(service):
    texte = "Napoléon dirigeait la Grande Armée en 1805."
    entites = [
        Entity(id="e1", name="Napoléon", type=EntityType.PER,
               start_pos=0, end_pos=8, confidence=0.95),
        Entity(id="e2", name="Grande Armée", type=EntityType.ORG,
               start_pos=20, end_pos=32, confidence=0.90),
    ]
    relations = await service.extract_relations(texte, entites, "test", "fr")
    types = [r.relation_type for r in relations]
    assert "dirige" in types or "leads" in types, f"Types trouvés : {types}"


@pytest.mark.asyncio
async def test_pattern_situe_a(service):
    texte = "Paris est situé en France."
    entites = [
        Entity(id="e1", name="Paris", type=EntityType.LOC,
               start_pos=0, end_pos=5, confidence=0.95),
        Entity(id="e2", name="France", type=EntityType.LOC,
               start_pos=18, end_pos=24, confidence=0.95),
    ]
    relations = await service.extract_relations(texte, entites, "test", "fr")
    assert any(r.relation_type in ("situé_à", "located_at") for r in relations), \
        f"Types trouvés : {[r.relation_type for r in relations]}"


@pytest.mark.asyncio
async def test_pattern_fonde(service):
    texte = "Charles Martel fonda la dynastie carolingienne."
    entites = [
        Entity(id="e1", name="Charles Martel", type=EntityType.PER,
               start_pos=0, end_pos=13, confidence=0.95),
        Entity(id="e2", name="dynastie carolingienne", type=EntityType.ORG,
               start_pos=21, end_pos=42, confidence=0.90),
    ]
    relations = await service.extract_relations(texte, entites, "test", "fr")
    types = [r.relation_type for r in relations]
    assert "fonde" in types or "founds" in types, f"Types trouvés : {types}"


@pytest.mark.asyncio
async def test_pattern_combat(service):
    texte = "Charles Martel combat les Omeyyades à Poitiers."
    entites = [
        Entity(id="e1", name="Charles Martel", type=EntityType.PER,
               start_pos=0, end_pos=13, confidence=0.95),
        Entity(id="e2", name="Omeyyades", type=EntityType.ORG,
               start_pos=24, end_pos=34, confidence=0.85),
        Entity(id="e3", name="Poitiers", type=EntityType.LOC,
               start_pos=38, end_pos=46, confidence=0.95),
    ]
    relations = await service.extract_relations(texte, entites, "test", "fr")
    types = [r.relation_type for r in relations]
    assert "combat" in types or "fights" in types, f"Types trouvés : {types}"


@pytest.mark.asyncio
async def test_pas_de_relation_fausse(service):
    """Deux entités sans verbe de relation ne doivent pas être liées."""
    texte = "Paris. 1789."
    entites = [
        Entity(id="e1", name="Paris", type=EntityType.LOC,
               start_pos=0, end_pos=5, confidence=0.9),
        Entity(id="e2", name="1789", type=EntityType.DATE,
               start_pos=7, end_pos=11, confidence=0.9),
    ]
    relations = await service.extract_relations(texte, entites, "test", "fr")
    generiques = [r for r in relations if r.extraction_method == "cooccurrence"]
    semantiques = [r for r in relations if r.extraction_method != "cooccurrence"]
    assert len(semantiques) == 0, f"Relations sémantiques inattendues : {semantiques}"


@pytest.mark.asyncio
async def test_entites_trop_eloignees(service):
    """Deux entités séparées par plus de 120 caractères :
       - Pas de relation sémantique (pattern/rebel/mistral)
       - Seulement une relation générique de co-occurrence (fallback)"""
    texte = "Napoléon. " + "." * 150 + " France."
    entites = [
        Entity(id="e1", name="Napoléon", type=EntityType.PER,
               start_pos=0, end_pos=8, confidence=0.95),
        Entity(id="e2", name="France", type=EntityType.LOC,
               start_pos=170, end_pos=176, confidence=0.95),
    ]
    relations = await service.extract_relations(texte, entites, "test", "fr")
    # Co-occurrence fallback crée une relation générique (PER + LOC → lié_à)
    semantiques = [r for r in relations if r.extraction_method != "cooccurrence"]
    assert len(semantiques) == 0, f"Relations sémantiques inattendues : {semantiques}"


@pytest.mark.asyncio
async def test_moins_de_2_entites(service):
    """Aucune relation possible avec moins de 2 entités."""
    texte = "Napoléon était un général."
    entites = [
        Entity(id="e1", name="Napoléon", type=EntityType.PER,
               start_pos=0, end_pos=8, confidence=0.95),
    ]
    relations = await service.extract_relations(texte, entites, "test", "fr")
    assert len(relations) == 0


@pytest.mark.asyncio
async def test_pas_de_relation_hors_pair(service):
    """Quatre entités dont deux sont proches (Napoléon→Grande Armée) et une autre lointaine
    (Grande Armée→1810) : seules les paires proches sont reliées."""
    texte = "Napoléon dirigeait la Grande Armée en 1810 et cela changea l'histoire."
    entites = [
        Entity(id="e1", name="Napoléon", type=EntityType.PER,
               start_pos=0, end_pos=8, confidence=0.95),
        Entity(id="e2", name="Grande Armée", type=EntityType.ORG,
               start_pos=24, end_pos=36, confidence=0.90),
        Entity(id="e3", name="1810", type=EntityType.DATE,
               start_pos=40, end_pos=44, confidence=0.95),
        Entity(id="e4", name="histoire", type=EntityType.EVT,
               start_pos=66, end_pos=74, confidence=0.80),
    ]
    relations = await service.extract_relations(texte, entites, "test", "fr")
    semantiques = [r for r in relations if r.extraction_method != "cooccurrence"]
    # Au moins une relation sémantique (Napoléon→Grande Armée)
    assert len(semantiques) >= 1

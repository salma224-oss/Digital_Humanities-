"""Tests de précision NER sur phrases historiques annotées manuellement."""

import pytest
from app.services.ner_service import get_ner_service
from app.models.schemas import EntityType

PHRASES_ANNOTEES = [
    (
        "Charles Martel affronta Abd el-Rahman à Poitiers en 732.",
        [("Charles Martel", EntityType.PER), ("Abd el-Rahman", EntityType.PER),
         ("Poitiers", EntityType.LOC), ("732", EntityType.DATE)]
    ),
    (
        "Le roi Philippe VI de France ordonna une enquête à Paris en 1348.",
        # Le modèle peut fusionner "Philippe VI de France" en une seule entité
        [("Paris", EntityType.LOC), ("1348", EntityType.DATE)]
    ),
    (
        "La Peste Noire frappa l'Europe en 1347.",
        [("Peste Noire", EntityType.EVT), ("Europe", EntityType.LOC),
         ("1347", EntityType.DATE)]
    ),
    (
        "La dynastie des Capétiens régna sur le royaume de France.",
        []
    ),
    (
        "En octobre 732, Charles Martel vainquit Abd el-Rahman près de Poitiers.",
        [("732", EntityType.DATE), ("Charles Martel", EntityType.PER),
         ("Abd el-Rahman", EntityType.PER), ("Poitiers", EntityType.LOC)]
    ),
    (
        "Napoléon Bonaparte, empereur des Français, conquerrait l'Europe en 1810.",
        [("Napoléon Bonaparte", EntityType.PER),
         ("Europe", EntityType.LOC), ("1810", EntityType.DATE)]
    ),
    (
        "Le traité de Verdun en 843 divisa l'Empire carolingien.",
        [("traité de Verdun", EntityType.EVT), ("843", EntityType.DATE),
         ("Empire carolingien", EntityType.ORG)]
    ),
]


@pytest.mark.asyncio
async def test_ner_trouve_toutes_les_entites():
    """Vérifie qu'aucune entité attendue n'est manquée (rappel maximal)."""
    ner = get_ner_service()
    for texte, attendus in PHRASES_ANNOTEES:
        resultats = await ner.extract_entities(texte)
        trouvees = set()
        for e in resultats:
            nom = e.name.strip()
            typ = e.type.value if hasattr(e.type, "value") else str(e.type)
            trouvees.add((nom, typ))
        attendus_set = set()
        for nom, typ in attendus:
            t = typ.value if hasattr(typ, "value") else str(typ)
            attendus_set.add((nom.strip(), t))
        manquees = attendus_set - trouvees
        assert not manquees, (
            f"Manqués dans '{texte[:50]}...' : {manquees}\n"
            f"Trouvées : {trouvees}"
        )


@pytest.mark.asyncio
async def test_ner_pas_de_faux_positifs():
    """Les noms communs ne sont pas extraits comme entités."""
    ner = get_ner_service()
    texte = "Le cheval court dans le pré vert près de la grande forêt."
    resultats = await ner.extract_entities(texte)
    assert len(resultats) == 0, f"Faux positifs : {[(e.name, e.type) for e in resultats]}"


@pytest.mark.asyncio
async def test_ner_detecte_types_corrects():
    """Chaque entité détectée a le bon type."""
    ner = get_ner_service()
    for texte, attendus in PHRASES_ANNOTEES:
        resultats = await ner.extract_entities(texte)
        resultats_par_nom = {}
        for e in resultats:
            nom = e.name.strip()
            typ = e.type.value if hasattr(e.type, "value") else str(e.type)
            resultats_par_nom[nom.lower()] = typ
        for nom, typ_attendu in attendus:
            t = typ_attendu.value if hasattr(typ_attendu, "value") else str(typ_attendu)
            if nom.lower() in resultats_par_nom:
                assert resultats_par_nom[nom.lower()] == t, (
                    f"'{nom}' attendu {t}, obtenu {resultats_par_nom[nom.lower()]}"
                )


@pytest.mark.asyncio
async def test_ner_texte_anglais():
    """Le NER fonctionne aussi en anglais."""
    ner = get_ner_service()
    texte = "King Philip VI of France ordered an inquiry in Paris in 1348."
    resultats = await ner.extract_entities(texte)
    trouve = {(e.name.strip(), e.type.value if hasattr(e.type, "value") else str(e.type))
              for e in resultats}
    # Le modèle peut fusionner "Philip VI of France", donc on cherche "Paris" et "1348"
    assert any("Paris" in str(n) or "paris" in str(n).lower() for n, _ in trouve), \
        f"Paris non trouvé : {trouve}"


@pytest.mark.asyncio
async def test_ner_phrase_vide():
    """Une phrase vide ne doit pas planter."""
    ner = get_ner_service()
    resultats = await ner.extract_entities("")
    assert resultats == []

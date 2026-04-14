"""
===========================================
THE TEMPORAL ATLAS
Pipeline NER Complet - Phase 1 Semaine 1
===========================================

Script de test pour le pipeline NLP complet:
- NER multilingue (wikineural + spaCy)
- Extraction de relations (REBEL)
- Géocodage (Nominatim)
- Output JSON structuré

Usage:
    python test_ner_pipeline.py

Requirements:
    pip install transformers torch spacy sentence-transformers neo4j geopy
    python -m spacy download fr_core_news_lg en_core_web_trf
"""

import asyncio
import json
import sys
import time
from dataclasses import dataclass, asdict
from typing import List, Dict, Any, Optional
from pathlib import Path

# ===========================================
# CONFIGURATION
# ===========================================

SAMPLE_TEXT = """
La Peste Noire frappa l'Europe en 1347, arrivant par les ports
de Sicile. En 1348, elle atteignit Paris, tuant un tiers de la
population. Le roi Philippe VI de France ordonna une enquête à
la faculté de médecine de Paris.
"""

@dataclass
class Entity:
    """Représente une entité nommée extraite"""
    id: str
    name: str
    type: str  # PER, LOC, ORG, EVT, DATE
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
    """Représente une relation extraite via REBEL"""
    id: str
    source_name: str
    target_name: str
    relation_type: str
    confidence: float
    source: str = "rebel"

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

@dataclass
class PipelineResult:
    """Résultat complet du pipeline NLP"""
    text: str
    language: str
    entities: List[Entity]
    relations: List[Relation]
    processing_time: Dict[str, float]
    total_entities: int = 0
    total_relations: int = 0

    def to_dict(self) -> Dict[str, Any]:
        return {
            "text": self.text,
            "language": self.language,
            "entities": [e.to_dict() for e in self.entities],
            "relations": [r.to_dict() for r in self.relations],
            "processing_time": self.processing_time,
            "summary": {
                "total_entities": self.total_entities,
                "total_relations": self.total_relations,
                "entity_types": self._count_by_type(),
                "geocoded_entities": self._count_geocoded()
            }
        }

    def _count_by_type(self) -> Dict[str, int]:
        counts = {}
        for e in self.entities:
            counts[e.type] = counts.get(e.type, 0) + 1
        return counts

    def _count_geocoded(self) -> int:
        return sum(1 for e in self.entities if e.latitude is not None)

# ===========================================
# SERVICE 1: NER avec wikineural + spaCy
# ===========================================

class NERService:
    """
    Service d'extraction d'entités nommées.
    Utilise wikineural-multilingual-ner pour la détection multilingue
    et spaCy pour le post-processing et la désambiguïsation.
    """

    def __init__(self):
        self.wiki_ner_model = None
        self.spacy_models = {}
        self._initialized = False

    def initialize(self):
        """Charge les modèles en mémoire"""
        if self._initialized:
            return

        print("📦 Chargement des modèles NER...")

        # 1. Charger wikineural-multilingual-ner
        print("   • wikineural-multilingual-ner ( HuggingFace )")
        from transformers import AutoModelForTokenClassification, AutoTokenizer
        self.wiki_ner_model_name = "Babelscape/wikineural-multilingual-ner"
        self.wiki_tokenizer = AutoTokenizer.from_pretrained(self.wiki_ner_model_name)
        self.wiki_model = AutoModelForTokenClassification.from_pretrained(self.wiki_ner_model_name)
        print("     ✓ Modèle wikineural chargé")

        # 2. Charger spaCy pour post-processing
        print("   • spaCy fr_core_news_lg")
        import spacy
        self.spacy_models["fr"] = spacy.load("fr_core_news_lg")
        print("     ✓ spaCy français chargé")

        print("   • spaCy en_core_web_trf")
        self.spacy_models["en"] = spacy.load("en_core_web_trf")
        print("     ✓ spaCy anglais chargé")

        self._initialized = True
        print("✅ NER Service initialisé\n")

    def detect_language(self, text: str) -> str:
        """Détecte la langue principale du texte"""
        # Heuristique simple basée sur les mots clés
        french_indicators = ["la", "le", "les", "de", "du", "des", "et", "en", "est", "à", "par", "une"]
        text_lower = text.lower()
        french_count = sum(1 for word in french_indicators if f" {word} " in f" {text_lower} ")

        if french_count >= 2:
            return "fr"
        return "en"  # Défaut anglais

    async def extract_entities(self, text: str) -> List[Entity]:
        """Extrait les entités du texte"""
        if not self._initialized:
            self.initialize()

        language = self.detect_language(text)
        print(f"🔍 Langue détectée: {language}")
        print(f"📝 Texte: {text[:100]}...")

        entities = []

        # 1. wikineural pour extraction initiale
        wiki_entities = await self._extract_wikineural(text)

        # 2. spaCy pour enrichissement
        spacy_entities = await self._extract_spacy(text, language)

        # 3. Fusionner les résultats
        entities = self._merge_entities(wiki_entities, spacy_entities, text)

        # 4. Post-processing: dates et normalisation
        entities = self._post_process(entities, text)

        return entities

    async def _extract_wikineural(self, text: str) -> List[Dict[str, Any]]:
        """Extrait les entités via wikineural-multilingual-ner"""
        import torch

        # Tokeniser
        inputs = self.wiki_tokenizer(
            text,
            return_tensors="pt",
            truncation=True,
            max_length=512
        )

        # Prédire
        with torch.no_grad():
            outputs = self.wiki_model(**inputs)

        # Décoder les prédictions
        predictions = torch.argmax(outputs.logits, dim=2)
        tokens = self.wiki_tokenizer.convert_ids_to_tokens(inputs["input_ids"][0])

        # Mapper les labels
        labels = self.wiki_model.config.id2label

        # Grouper les tokens en entités
        entities = []
        current_entity = None

        for token, pred_id in zip(tokens, predictions[0]):
            label = labels[pred_id.item()]

            if token in ["[CLS]", "[SEP]", "[PAD]"]:
                continue

            # B- = Beginning, I- = Inside
            if label.startswith("B-"):
                if current_entity:
                    entities.append(current_entity)
                current_entity = {
                    "name": token,
                    "type": label[2:],  # Enlever "B-"
                    "start": inputs.word_ids().index(token) if hasattr(inputs, 'word_ids') else 0,
                    "tokens": [token]
                }
            elif label.startswith("I-") and current_entity:
                current_entity["tokens"].append(token)
                current_entity["name"] += " " + token

        if current_entity:
            entities.append(current_entity)

        return entities

    async def _extract_spacy(self, text: str, language: str) -> List[Dict[str, Any]]:
        """Extrait les entités via spaCy"""
        if language not in self.spacy_models:
            return []

        nlp = self.spacy_models[language]
        doc = nlp(text)

        entities = []
        for ent in doc.ents:
            # Mapper les types spaCy vers nos types
            type_mapping = {
                "PERSON": "PER",
                "ORG": "ORG",
                "LOC": "LOC",
                "GPE": "LOC",  # Countries, cities, states
                "DATE": "DATE",
                "EVENT": "EVT"
            }
            entity_type = type_mapping.get(ent.label_, ent.label_)

            entities.append({
                "name": ent.text,
                "type": entity_type,
                "start": ent.start_char,
                "end": ent.end_char,
                "context": text[max(0, ent.start_char-20):ent.end_char+20],
                "confidence": 0.9  # spaCy ne donne pas de score direct ici
            })

        return entities

    def _merge_entities(self, wiki_entities: List[Dict], spacy_entities: List[Dict], text: str) -> List[Entity]:
        """Fusionne les entités de wikineural et spaCy"""
        all_entities = []

        # Ajouter les entités spaCy (plus fiables pour le français)
        for ent in spacy_entities:
            entity = Entity(
                id=f"ent_{len(all_entities)}",
                name=ent["name"],
                type=ent["type"],
                confidence=ent.get("confidence", 0.8),
                start_pos=ent.get("start", ent.get("start_pos", 0)),
                end_pos=ent.get("end", ent.get("end_pos", 0)),
                context=ent.get("context", ""),
                normalized_name=self._normalize(ent["name"])
            )
            all_entities.append(entity)

        return all_entities

    def _post_process(self, entities: List[Entity], text: str) -> List[Entity]:
        """Post-processing: dates, normalisation, déduplication"""

        # 1. Normaliser les noms
        for entity in entities:
            entity.normalized_name = self._normalize(entity.name)

            # Extraire le contexte
            if entity.start_pos > 0 or entity.end_pos < len(text):
                start = max(0, entity.start_pos - 30)
                end = min(len(text), entity.end_pos + 30)
                entity.context = text[start:end]

        # 2. Dédupliquer par nom normalisé
        seen = {}
        unique_entities = []
        for entity in entities:
            key = f"{entity.normalized_name}_{entity.type}"
            if key not in seen:
                seen[key] = True
                unique_entities.append(entity)

        return unique_entities

    def _normalize(self, text: str) -> str:
        """Normalise un texte pour la comparaison"""
        import unicodedata
        # Minuscules, supprimer accents, espaces multiples
        text = text.lower().strip()
        text = unicodedata.normalize('NFD', text)
        text = ''.join(c for c in text if unicodedata.category(c) != 'Mn')
        text = ' '.join(text.split())
        return text

# ===========================================
# SERVICE 2: Extraction de Relations (REBEL)
# ===========================================

class RelationExtractionService:
    """
    Service d'extraction de relations via REBEL (Babelscape/rebel-large).
    Extrait des triplets (sujet, relation, objet) du texte.
    """

    def __init__(self):
        self.model = None
        self.tokenizer = None
        self._initialized = False

    def initialize(self):
        """Charge le modèle REBEL"""
        if self._initialized:
            return

        print("📦 Chargement du modèle REBEL...")
        from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

        model_name = "Babelscape/rebel-large"
        self.tokenizer = AutoTokenizer.from_pretrained(model_name)
        self.model = AutoModelForSeq2SeqLM.from_pretrained(model_name)

        self._initialized = True
        print("✅ REBEL chargé\n")

    async def extract_relations(self, text: str, entities: List[Entity]) -> List[Relation]:
        """Extrait les relations du texte"""
        if not self._initialized:
            self.initialize()

        # Tokeniser le texte en chunks de 512 tokens
        inputs = self.tokenizer(
            text,
            return_tensors="pt",
            padding=True,
            truncation=True,
            max_length=512
        )

        # Générer les triplets
        from transformers import Seq2SeqTrainingArguments, Seq2SeqTrainer
        import torch

        with torch.no_grad():
            outputs = self.model.generate(
                inputs.input_ids,
                attention_mask=inputs.attention_mask,
                max_length=256,
                num_beams=3,
                early_stopping=True
            )

        # Décoder les résultats
        decoded = self.tokenizer.batch_decode(outputs, skip_special_tokens=False)[0]

        # Parser les triplets du format REBEL
        relations = self._parse_rebel_output(decoded, entities)

        return relations

    def _parse_rebel_output(self, output: str, entities: List[Entity]) -> List[Relation]:
        """Parse le format REBEL en triplets"""
        relations = []

        # Le format REBEL est: <triplet>sujet <relation> objet </triplet>...
        import re

        # Extraire les triplets
        triplet_pattern = r'<triplet>([^<]+)<relation>([^<]+)</relation>([^<]+)</triplet>'
        matches = re.findall(triplet_pattern, output)

        entity_names = {e.normalized_name for e in entities}

        for i, (subject, relation, obj) in enumerate(matches):
            subject = subject.strip()
            obj = obj.strip()
            relation = relation.strip()

            # Filtrer les triplets sans rapport avec les entités
            if subject.lower() in entity_names or obj.lower() in entity_names or len(matches) <= 3:
                relation = Relation(
                    id=f"rel_{i}",
                    source_name=subject,
                    target_name=obj,
                    relation_type=relation,
                    confidence=0.7  # REBEL ne donne pas de score de confiance
                )
                relations.append(relation)

        return relations

# ===========================================
# SERVICE 3: Géocodage (Nominatim)
# ===========================================

class GeocodingService:
    """
    Service de géocodage via Nominatim (OpenStreetMap).
    Gratuit, sans clé API, limité à 1 requête/seconde.
    """

    def __init__(self, cache: Optional[Dict[str, Dict]] = None):
        self.base_url = "https://nominatim.openstreetmap.org/search"
        self.cache = cache or {}
        self.request_count = 0

    async def geocode(self, location_name: str) -> Optional[Dict[str, Any]]:
        """Géocode un lieu en coordonnées GPS"""

        # Vérifier le cache
        normalized = location_name.lower().strip()
        if normalized in self.cache:
            print(f"   📍 Cache hit: {location_name}")
            return self.cache[normalized]

        import httpx

        params = {
            "q": location_name,
            "format": "json",
            "limit": 1,
            "addressdetails": 1
        }

        headers = {
            "User-Agent": "TheTemporalAtlas/1.0 (PFE Project)"
        }

        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    self.base_url,
                    params=params,
                    headers=headers,
                    timeout=10.0
                )
                self.request_count += 1

                if response.status_code == 200:
                    data = response.json()
                    if data:
                        result = {
                            "latitude": float(data[0]["lat"]),
                            "longitude": float(data[0]["lon"]),
                            "country_code": data[0].get("address", {}).get("country_code", "").upper(),
                            "display_name": data[0].get("display_name", "")
                        }
                        # Mettre en cache
                        self.cache[normalized] = result
                        return result
        except Exception as e:
            print(f"   ⚠️ Erreur géocodage {location_name}: {e}")

        return None

    async def geocode_entities(self, entities: List[Entity]) -> List[Entity]:
        """Géocode tous les lieux dans les entités"""
        import asyncio

        for entity in entities:
            if entity.type == "LOC":
                # Limiter le taux à 1 req/sec (Nominatim)
                await asyncio.sleep(1.1)

                result = await self.geocode(entity.name)
                if result:
                    entity.latitude = result["latitude"]
                    entity.longitude = result["longitude"]
                    entity.country_code = result["country_code"]
                    print(f"   📍 {entity.name} → {result['latitude']}, {result['longitude']}")

        return entities

# ===========================================
# PIPELINE PRINCIPAL
# ===========================================

class NLPPipeline:
    """
    Pipeline NLP complet qui orchestre tous les services.
    """

    def __init__(self):
        self.ner_service = NERService()
        self.rebel_service = RelationExtractionService()
        self.geocoding_service = GeocodingService()
        self._initialized = False

    def initialize(self):
        """Initialise tous les services"""
        print("=" * 50)
        print("THE TEMPORAL ATLAS - Pipeline NER")
        print("=" * 50)
        print()

        self.ner_service.initialize()
        self.rebel_service.initialize()

        self._initialized = True

    async def process(self, text: str, geocode: bool = True) -> PipelineResult:
        """Traite un texte et retourne les entités et relations"""

        if not self._initialized:
            self.initialize()

        result = PipelineResult(
            text=text,
            language="fr",
            entities=[],
            relations=[],
            processing_time={}
        )

        # Étape 1: NER
        print("\n" + "=" * 50)
        print("ÉTAPE 1: Extraction d'entités (NER)")
        print("=" * 50)
        start = time.time()
        entities = await self.ner_service.extract_entities(text)
        result.processing_time["ner"] = time.time() - start
        result.entities = entities
        print(f"✅ {len(entities)} entités extraites")

        # Afficher les entités
        for e in entities:
            print(f"   • {e.type}: {e.name}")

        # Étape 2: Relations
        print("\n" + "=" * 50)
        print("ÉTAPE 2: Extraction de relations (REBEL)")
        print("=" * 50)
        start = time.time()
        relations = await self.rebel_service.extract_relations(text, entities)
        result.processing_time["relations"] = time.time() - start
        result.relations = relations
        print(f"✅ {len(relations)} relations extraites")

        # Afficher les relations
        for r in relations:
            print(f"   • {r.source_name} --[{r.relation_type}]--> {r.target_name}")

        # Étape 3: Géocodage (optionnel)
        if geocode:
            print("\n" + "=" * 50)
            print("ÉTAPE 3: Géocodage (Nominatim)")
            print("=" * 50)
            start = time.time()
            entities = await self.geocoding_service.geocode_entities(entities)
            result.processing_time["geocoding"] = time.time() - start
            print(f"✅ Géocodage terminé en {result.processing_time['geocoding']:.2f}s")

        # Résumé
        result.total_entities = len(result.entities)
        result.total_relations = len(result.relations)

        return result

# ===========================================
# MAIN
# ===========================================

async def main():
    """Point d'entrée principal"""

    pipeline = NLPPipeline()

    print("📄 Texte de test:")
    print("-" * 40)
    print(SAMPLE_TEXT)
    print("-" * 40)
    print()

    # Traiter le texte
    result = await pipeline.process(SAMPLE_TEXT, geocode=False)

    # Afficher le résumé
    print("\n" + "=" * 50)
    print("RÉSUMÉ")
    print("=" * 50)
    print(f"Langue: {result.language}")
    print(f"Entités extraites: {result.total_entities}")
    print(f"Relations extraites: {result.total_relations}")
    print(f"Temps de traitement total: {sum(result.processing_time.values()):.2f}s")

    # Afficher les types d'entités
    print("\n📊 Répartition par type:")
    for etype, count in result.to_dict()["summary"]["entity_types"].items():
        print(f"   {etype}: {count}")

    # Output JSON
    print("\n" + "=" * 50)
    print("OUTPUT JSON")
    print("=" * 50)

    output = result.to_dict()
    print(json.dumps(output, indent=2, ensure_ascii=False))

    # Sauvegarder dans un fichier
    output_path = Path(__file__).parent / "output" / "ner_result.json"
    output_path.parent.mkdir(exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(output, f, indent=2, ensure_ascii=False)

    print(f"\n💾 Résultat sauvegardé dans: {output_path}")

    return output

if __name__ == "__main__":
    # Pour Python < 3.11
    if sys.version_info < (3, 11):
        import asyncio
        asyncio.run(main())
    else:
        main()

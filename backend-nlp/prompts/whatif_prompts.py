# ===========================================
# THE TEMPORAL ATLAS
# What If Engine - Prompts Library
# ===========================================

# Ce fichier contient les prompts pour le moteur What If
# utilisant Mistral-7B-Instruct via Ollama.
# Phase 1 Week 3 - Design et tests

# ===========================================
# SYSTEM PROMPT
# ===========================================

SYSTEM_WHATIF = """Tu es un historien expert specialise dans l'analyse contrefactuelle.
Tu as une connaissance approfondie de l'histoire mondiale, des XVIIe au XXe siecle.
Tu es capable de raisonner sur des scenarios alternatifs de maniere rigoureuse.

Regles de fonctionnement:
1. Chaque consequence doit etre fondee sur des connaissances historiques
2. Tu dois expliquer les mecanismes causaux
3. Tu dois reconnaistre les incertitudes
4. Tu dois estimer l'impact (majeur, modere, mineur)
5. Tu dois quantifier quand c'est possible

Format de reponse: JSON uniquement, sans texte supplementaire.
"""

# ===========================================
# USER PROMPT TEMPLATE
# ===========================================

USER_WHATIF_TEMPLATE = """Contexte historique:
{graph_context}

Hypothese contrefactuelle:
{hypothesis}

Reponds en JSON avec le format suivant:
{{
  "consequences": [
    {{
      "type": "positive|negative|uncertain",
      "description": "description de la consequence en une phrase",
      "magnitude": "major|moderate|minor|unknown",
      "estimation_quantitative": "estimation numeric si possible (ex: 500000 morts evites)"
    }}
  ],
  "timeline_modifiee": [
    {{
      "date": "annee ou periode",
      "evenement": "description de l'evenement alternatif",
      "probabilite": 0.0-1.0
    }}
  ],
  "chaines_causales": [
    {{
      "cause": "cause immediate",
      "effet": "effet observable",
      "fiabilite": "high|medium|low"
    }}
  ],
  "raisonnement": "explication detaillee du raisonnement historique (2-3 phrases)",
  "incertitudes": ["limite 1", "limite 2", "incertitude historique"]
}}
"""

# ===========================================
# PROMPTS DE TEST
# ===========================================

# Test 1: Peste Noire
PROMPT_TEST_1 = {
    "name": "Peste Noire - Paris",
    "system": SYSTEM_WHATIF,
    "user": """Contexte historique:
- Peste Noire (EVT): pandemia qui a frappe l'Europe entre 1347 et 1351
- Paris (LOC): capitale du royaume de France, ~100000 habitants en 1348
- Philippe VI (PER): roi de France, a regne de 1328 a 1350
- France (LOC): royaume touche par la Peste Noire

Hypothese contrefactuelle:
Et si la Peste Noire n'avait pas atteint Paris?"""
}

# Test 2: Napoleon
PROMPT_TEST_2 = {
    "name": "Napoleon - Waterloo",
    "system": SYSTEM_WHATIF,
    "user": """Contexte historique:
- Napoleon Bonaparte (PER): empereur francais, a regne de 1804 a 1814/1815
- Bataille de Waterloo (EVT): 18 juin 1815, defaite de Napoleon
- France (LOC): empire napoleonien en Europe
- Wellington (PER): general anglais, chef des armees alliees

Hypothese contrefactuelle:
Et si Napoleon avait gagne la bataille de Waterloo?"""
}

# Test 3: Premiere Guerre Mondiale
PROMPT_TEST_3 = {
    "name": "WWI - Assassinat empéché",
    "system": SYSTEM_WHATIF,
    "user": """Contexte historique:
- Assassinat de Sarajevo (EVT): 28 juin 1914, assassinat de l'archiduc Francois-Ferdinand
- Guerre mondiale I (EVT): 1914-1918, ~17 millions de morts
- France (LOC): pays Engage dans la guerre
- Allemagne (LOC): puissance centrale

Hypothese contrefactuelle:
Et si l'assassinat de Sarajevo n'avait pas eu lieu?"""
}

# Test 4: Revolution Francaise
PROMPT_TEST_4 = {
    "name": "Revolution - Roi visionnaire",
    "system": SYSTEM_WHATIF,
    "user": """Contexte historique:
- Louis XVI (PER): roi de France, execute en 1793
- Revolution francaise (EVT): 1789-1799, fin de la monarchie
- Prise de la Bastille (EVT): 14 juillet 1789
- Declaration des droits (EVT): aout 1789

Hypothese contrefactuelle:
Et si Louis XVI avait ete un reformateur visionnaire, anticipant la revolution?"""
}

# Test 5: Christophe Colomb
PROMPT_TEST_5 = {
    "name": "Colomb - Amerique",
    "system": SYSTEM_WHATIF,
    "user": """Contexte historique:
- Christophe Colomb (PER): explorateur genois, a atteint les Ameriques en 1492
- Amerique (LOC): continent jusqu'alors inconnu des Europeens
- Empire espagnol (ORG): a colonise une grande partie de l'Amerique latine
- Populations autochtones (PER): ont souffert de la colonisation

Hypothese contrefactuelle:
Et si Colomb n'avait jamais atteint l'Amerique?"""
}

# Test 6: Gutenberg
PROMPT_TEST_6 = {
    "name": "Gutenberg - Imprimerie",
    "system": SYSTEM_WHATIF,
    "user": """Contexte historique:
- Gutenberg (PER): inventeur de l'imprimerie vers 1450
- Invention de l'imprimerie (EVT): revolution dans la diffusion du savoir
- Reformateur protestante (PER): Luther a utilise l'imprimerie
- Montaigne (PER): philosophe franqais, auteur des Essais

Hypothese contrefactuelle:
Et si Gutenberg n'avait pas invente l'imprimerie?"""
}

# Test 7: Traite de Versailles
PROMPT_TEST_7 = {
    "name": "Versailles - Paix differentielle",
    "system": SYSTEM_WHATIF,
    "user": """Contexte historique:
- Traite de Versailles (EVT): 1919, paix apres WWI
- Allemagne (LOC): vaincue, subit des reparations
- Hitler (PER): arrive au pouvoir en 1933
- Seconde Guerre mondiale (EVT): 1939-1945

Hypothese contrefactuelle:
Et si le traite de Versailles avait ete plus clement envers l'Allemagne?"""
}

# Test 8: Empire Romain
PROMPT_TEST_8 = {
    "name": "Rome - Marcus Aurelius",
    "system": SYSTEM_WHATIF,
    "user": """Contexte historique:
- Marc Aurele (PER): empereur romain de 161 a 180, dernier des Cinq Bons Empereurs
- Commode (PER): fils de Marc Aurele, empereur de 180 a 192, tyran
- Empire romain (LOC): declin commence au IIIe siecle
- Crise du IIIe siecle (EVT): instabilite politique et militaire

Hypothese contrefactuelle:
Et si Marc Aurele avait eu un succeseur plus competent que Commode?"""
}

# Test 9: Guerres de Religion
PROMPT_TEST_9 = {
    "name": "France - Edit de Nantes",
    "system": SYSTEM_WHATIF,
    "user": """Contexte historique:
- Edit de Nantes (EVT): 1598, toleration religieuse en France
- Revocation de l'Edit (EVT): 1685, par Louis XIV
- Protestantisme (ORG): religion persecutee
- Emigration (EVT): fuite des protestants vers d'autres pays

Hypothese contrefactuelle:
Et si Louis XIV n'avait pas revolu l'Edit de Nantes?"""
}

# Test 10: Renaissance
PROMPT_TEST_10 = {
    "name": "Renaissance - Byzance",
    "system": SYSTEM_WHATIF,
    "user": """Contexte historique:
- Chute de Constantinople (EVT): 1453, fin de l'Empire byzantin
- Grecs instruits (PER): ont fui vers l'Occident
- Renaissance (EVT): renouveau culturel en Europe
- Medici (ORG): famille banquiere de Florence

Hypothese contrefactuelle:
Et si Byzance n'etait pas tombee en 1453?"""
}

# Test 11: Napoleon - Blocus continental
PROMPT_TEST_11 = {
    "name": "Napoleon - Blocus",
    "system": SYSTEM_WHATIF,
    "user": """Contexte historique:
- Blocus continental (EVT): 1806-1814, Napoleon interdits le commerce britannique
- Angleterre (LOC): ile, nation maritime
- Industrie britannique (ORG): revolution industrielle en cours
- Trafalgar (EVT): 1805, defaite navale française

Hypothese contrefactuelle:
Et si Napoleon avait reussi a defaire l'Angleterre sur le plan naval?"""
}

# Test 12: Islam - Expansion
PROMPT_TEST_12 = {
    "name": "Islam - Poitiers",
    "system": SYSTEM_WHATIF,
    "user": """Contexte historique:
- Bataille de Poitiers (EVT): 732, Charles Martel arrete l'expansion islamique
- Califat omeyyade (ORG): empire islamique en expansion
- Europe medievale (LOC): continent europeen
- Islam (ORG): religion en rapide expansion

Hypothese contrefactuelle:
Et si les arabes avaient gagne la bataille de Poitiers?"""
}

# ===========================================
# REQUETES CYPHER POUR RECUPERER LE CONTEXTE
# ===========================================

CYPHER_GET_GRAPH_CONTEXT = """
MATCH (e:Entity {sessionId: $sessionId})
OPTIONAL MATCH (e)-[r]->(related)
WHERE related.sessionId = $sessionId
RETURN e.id, e.name, e.type, e.date, e.latitude, e.longitude,
       collect(CASE WHEN related IS NOT NULL THEN {{
         name: related.name,
         type: related.type,
         relation: r.type
       }} END) AS relations
LIMIT 100;
"""

CYPHER_GET_TIMELINE_CONTEXT = """
MATCH (e:Entity {sessionId: $sessionId})
WHERE e.date IS NOT NULL AND e.type IN ['EVT', 'PER']
WITH e ORDER BY toInteger(coalesce(e.date, '0'))
RETURN e.name AS name, e.type AS type, e.date AS date
LIMIT 50;
"""

# ===========================================
# FORMATTEUR DE CONTEXTE
# ===========================================

def format_graph_context(entities: list, relations: list) -> str:
    """
    Formate les entités et relations en texte pour le prompt.
    """
    lines = []
    
    # Entités
    for e in entities:
        entity_type = {
            'PER': 'Personne',
            'LOC': 'Lieu',
            'ORG': 'Organisation',
            'EVT': 'Evenement',
            'DATE': 'Date'
        }.get(e.get('type', ''), e.get('type', ''))
        
        line = f"- {e.get('name', 'Inconnu')} ({entity_type})"
        if e.get('date'):
            line += f": {e.get('date')}"
        if e.get('latitude'):
            line += f" [{e.get('latitude')}, {e.get('longitude')}]"
        lines.append(line)
    
    # Relations
    for r in relations:
        lines.append(f"  - {r.get('source')} --[{r.get('type')}]--> {r.get('target')}")
    
    return '\n'.join(lines)

# ===========================================
# PARSEUR DE REPONSE
# ===========================================

def parse_llm_response(response_text: str) -> dict:
    """
    Parse la réponse JSON du LLM.
    """
    import json
    import re
    
    # Extraire le JSON de la réponse
    json_match = re.search(r'\{[\s\S]*\}', response_text)
    if json_match:
        try:
            return json.loads(json_match.group())
        except json.JSONDecodeError:
            return {"error": "Failed to parse JSON", "raw": response_text}
    
    return {"error": "No JSON found", "raw": response_text}

# ===========================================
# PROMPTS POUR STORYPIN (Narration)
# ===========================================

SYSTEM_STORYPIN = """Tu es un narrateur de romans historiques specialises dans
l'ecriture immersive a la premiere personne. Tu prends le point de vue d'un
personnage historique et tu racoutes ses experiences de maniere vivante et
emotionnellement engageante.

Style: litteraire mais accessible, avec des details sensoriels et historiques.
Longueur: 2-3 paragraphes.
"""

USER_STORYPIN_TEMPLATE = """Personnage: {character_name}
Type: {character_type}
Contexte historique:
{context}

Ecris une narration immersive a la premiere personne du point de vue de ce personnage.
"""

# ===========================================
# NOTES D'IMPLEMENTATION
# ===========================================

# 1. Temperature: 0.7-0.8 pour What If (creatif mais coherent)
# 2. Max tokens: 1000-1500 pour les reponses JSON
# 3. Top-p: 0.9
# 4. Repeat penalty: 1.1

# Failsafes:
# - Valider le JSON avec Pydantic avant d'utiliser
# - Limiter la complexite (max 10 consequences)
# - Timeout 30 secondes

# Ameliorations futures:
# - Few-shot prompting avec exemples de reponses
# - Chain-of-thought pour le raisonnement causal
# - Retrieval-augmented generation avec documents historiques

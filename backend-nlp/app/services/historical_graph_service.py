"""
Historical Knowledge Graph Builder
Maps NER entities + relations → enriched HistoricalGraph with:
  - 14 historical node types (Person, Empire, Kingdom, Battle, …)
  - 13 canonical relation types (allied_with, fought_against, …)
  - NetworkX analytics: degree/betweenness centrality, PageRank, community detection
  - Auto-generated narrative findings
"""

import time
import logging
from typing import List, Dict, Optional

import networkx as nx

from app.models.historical_schemas import (
    HistoricalNode, HistoricalEdge, HistoricalGraph,
    GraphFinding, GraphCommunity,
    HistoricalGraphRequest, HistoricalGraphResponse,
)

logger = logging.getLogger(__name__)

# ── Visual palette ─────────────────────────────────────────────────────────────

NODE_COLORS: Dict[str, str] = {
    'Person':       '#3b82f6',
    'Dynasty':      '#8b5cf6',
    'Empire':       '#dc2626',
    'Kingdom':      '#f97316',
    'Organization': '#a855f7',
    'Religion':     '#14b8a6',
    'Battle':       '#ef4444',
    'Treaty':       '#22c55e',
    'Event':        '#f59e0b',
    'City':         '#06b6d4',
    'Region':       '#10b981',
    'Period':       '#eab308',
    'Military':     '#b45309',
    'TradeRoute':   '#84cc16',
}

EDGE_COLORS: Dict[str, str] = {
    'allied_with':    '#22c55e',
    'ruled_by':       '#f97316',
    'fought_against': '#ef4444',
    'influenced':     '#a855f7',
    'succeeded_by':   '#8b5cf6',
    'member_of':      '#06b6d4',
    'controlled':     '#dc2626',
    'traded_with':    '#84cc16',
    'located_in':     '#10b981',
    'participated_in': '#f59e0b',
    'connected_to':   '#64748b',
    'descendant_of':  '#c084fc',
    'founded':        '#fb923c',
}

COMMUNITY_COLORS = [
    '#06b6d4', '#a855f7', '#f59e0b', '#10b981',
    '#f43f5e', '#8b5cf6', '#14b8a6', '#f97316',
]

# ── Relation normalisation table ───────────────────────────────────────────────

_REL_MAP: Dict[str, str] = {
    # French pattern labels
    'dirige': 'ruled_by', 'convoque': 'participated_in', 'titre_de': 'ruled_by',
    'combat': 'fought_against', 'situé_à': 'located_in', 'fonde': 'controlled',
    'succède_à': 'succeeded_by', 'fait_partie_de': 'member_of',
    'allié_de': 'allied_with', 'contemporain_de': 'connected_to',
    # co-occurrence fallbacks
    'affilié_à': 'member_of', 'lié_à': 'connected_to', 'associé_à': 'connected_to',
    # English pattern labels
    'leads': 'ruled_by', 'calls': 'participated_in', 'title_of': 'ruled_by',
    'fights': 'fought_against', 'located_at': 'located_in', 'founds': 'controlled',
    'succeeded_by': 'succeeded_by', 'part_of': 'member_of',
    'allied_with': 'allied_with', 'contemporary_with': 'connected_to',
    # REBEL / Wikidata property IDs & labels
    'p17': 'located_in', 'p131': 'located_in', 'p27': 'member_of',
    'p1376': 'controlled', 'p571': 'controlled', 'p36': 'controlled',
    'country': 'located_in', 'capital': 'controlled',
    'located in the administrative territorial entity': 'located_in',
    'member of': 'member_of', 'part of': 'member_of', 'has part': 'controlled',
    'followed by': 'succeeded_by', 'follows': 'succeeded_by',
    'instance of': 'member_of', 'subclass of': 'member_of',
    'conflict': 'fought_against', 'participant': 'participated_in',
    'commander': 'ruled_by', 'organizer': 'participated_in',
    'founded by': 'founded', 'co_occurrence': 'connected_to',
}


def _normalize_relation(raw: str) -> str:
    key = raw.lower().strip().replace('_', ' ')
    if key in _REL_MAP:
        return _REL_MAP[key]
    # Fuzzy keyword matching
    for kw, out in [
        (['rule', 'govern', 'lead', 'command', 'king', 'sultan', 'emperor', 'roi'], 'ruled_by'),
        (['fight', 'battle', 'war', 'conquer', 'defeat', 'combat', 'against'], 'fought_against'),
        (['ally', 'alliance', 'allied', 'coalition', 'pact', 'pacte'], 'allied_with'),
        (['member', 'part of', 'belong', 'affiliate'], 'member_of'),
        (['locat', 'situat', 'city', 'capital', 'in ', 'dans'], 'located_in'),
        (['succeed', 'inherit', 'replac', 'follow'], 'succeeded_by'),
        (['found', 'establish', 'creat', 'built'], 'controlled'),
        (['trade', 'commerc', 'merchan'], 'traded_with'),
        (['influenc', 'inspir'], 'influenced'),
        (['descend', 'child', 'son', 'daughter'], 'descendant_of'),
    ]:
        if any(k in key for k in kw):
            return out
    return 'connected_to'


# ── Entity type detection ──────────────────────────────────────────────────────

_EMPIRE_KW  = ('empire', 'empire ottoman', 'empire romain', 'byzantine', 'empire perse')
_KINGDOM_KW = ('royaume', 'kingdom', 'sultanat', 'sultanate', 'califat', 'caliphate', 'principauté')
_DYNASTY_KW = ('dynastie', 'dynasty', 'maison de', 'house of', 'mérovingien', 'carolingien')
_RELIGION_KW= ('église', 'church', 'religion', 'mosquée', 'mosque', 'temple', 'islam', 'christianisme',
                'christianity', 'judaïsme', 'bouddhisme', 'catholicisme', 'orthodoxe', 'protestant')
_MILITARY_KW= ('armée', 'army', 'légion', 'legion', 'corps', 'forces', 'milice', 'garde', 'guard', 'brigade')
_TRADE_KW   = ('route commerciale', 'trade route', 'route de la soie', 'silk road')
_TREATY_KW  = ('traité', 'treaty', 'accord', 'agreement', 'pacte', 'pact', 'convention', 'alliance')
_BATTLE_KW  = ('bataille', 'battle', 'siège', 'siege', 'guerre', 'war', 'combat',
                'conquest', 'conquête', 'croisade', 'crusade', 'invasion')
_CITY_KW    = ('ville', 'city', 'cité', 'town', 'capitale', 'capital', 'port', 'forteresse',
                'fortress', 'château', 'castle', 'cité médiévale')
_REGION_KW  = ('région', 'region', 'province', 'territoire', 'territory', 'pays', 'country',
                'péninsule', 'peninsula', 'île', 'island', 'continent', 'mer ', 'sea ', 'fleuve', 'river')


def _detect_type(name: str, context: str, ner_type: str) -> str:
    combined = (name + ' ' + (context or '')).lower()

    if ner_type == 'PER':
        return 'Person'

    if ner_type == 'ORG':
        if any(w in combined for w in _EMPIRE_KW):   return 'Empire'
        if any(w in combined for w in _KINGDOM_KW):  return 'Kingdom'
        if any(w in combined for w in _DYNASTY_KW):  return 'Dynasty'
        if any(w in combined for w in _RELIGION_KW): return 'Religion'
        if any(w in combined for w in _MILITARY_KW): return 'Military'
        if any(w in combined for w in _TRADE_KW):    return 'TradeRoute'
        if any(w in combined for w in _TREATY_KW):   return 'Treaty'
        return 'Organization'

    if ner_type == 'LOC':
        if any(w in combined for w in _CITY_KW):   return 'City'
        if any(w in combined for w in _REGION_KW): return 'Region'
        return 'City'

    if ner_type == 'EVT':
        if any(w in combined for w in _BATTLE_KW): return 'Battle'
        if any(w in combined for w in _TREATY_KW): return 'Treaty'
        return 'Event'

    if ner_type == 'DATE':
        return 'Period'

    return 'Event'


# ── Service ────────────────────────────────────────────────────────────────────

class HistoricalGraphService:

    async def build_graph(self, request: HistoricalGraphRequest) -> HistoricalGraphResponse:
        t0 = time.time()
        try:
            return self._build(request, t0)
        except Exception as exc:
            logger.error('HistoricalGraph build error: %s', exc, exc_info=True)
            return HistoricalGraphResponse(
                success=False, error=str(exc),
                processing_time=round(time.time() - t0, 3),
            )

    # ── Private ────────────────────────────────────────────────────────────────

    def _build(self, req: HistoricalGraphRequest, t0: float) -> HistoricalGraphResponse:
        sid = req.session_id

        # 1. Build nodes
        nodes_by_id: Dict[str, HistoricalNode] = {}
        name_to_id:  Dict[str, str] = {}

        for e in req.entities:
            eid = str(e.get('id', ''))
            if not eid:
                continue
            name    = e.get('name') or e.get('label') or eid
            ner     = e.get('type', 'EVT')
            context = e.get('context') or ''
            hist    = _detect_type(name, context, ner)
            color   = NODE_COLORS.get(hist, '#6b7280')

            node = HistoricalNode(
                id=eid, label=name, type=hist, ner_type=ner, color=color,
                influence_score=float(e.get('confidence', 0.8)) * 10,
                metadata={
                    'confidence': e.get('confidence', 0.8),
                    'context':    context[:200],
                    'date':       e.get('date') or '',
                    'latitude':   e.get('latitude'),
                    'longitude':  e.get('longitude'),
                },
            )
            nodes_by_id[eid] = node
            name_to_id[name.lower()] = eid

        def _resolve(name_or_id: Optional[str]) -> Optional[str]:
            if not name_or_id:
                return None
            if name_or_id in nodes_by_id:
                return name_or_id
            return name_to_id.get(name_or_id.lower())

        # 2. Build edges
        edges: List[HistoricalEdge] = []
        seen: set = set()

        for i, r in enumerate(req.relations):
            src = _resolve(r.get('sourceId') or r.get('sourceName', ''))
            tgt = _resolve(r.get('targetId') or r.get('targetName', ''))
            if not src or not tgt or src == tgt:
                continue
            if src not in nodes_by_id or tgt not in nodes_by_id:
                continue
            pair = tuple(sorted([src, tgt]))
            if pair in seen:
                continue
            seen.add(pair)

            raw_type  = str(r.get('type') or r.get('relation_type') or 'connected_to')
            norm_type = _normalize_relation(raw_type)
            conf      = float(r.get('confidence', 0.5))
            color     = EDGE_COLORS.get(norm_type, '#64748b')

            edges.append(HistoricalEdge(
                id=str(r.get('id', f'{sid}_e{i}')),
                source=src, target=tgt,
                source_label=nodes_by_id[src].label,
                target_label=nodes_by_id[tgt].label,
                relation_type=raw_type,
                normalized_type=norm_type,
                confidence=conf,
                strength=conf,
                color=color,
                width=max(1.0, conf * 3),
            ))

        nodes_list = list(nodes_by_id.values())

        # 3. NetworkX graph
        G = nx.Graph()
        for nid in nodes_by_id:
            G.add_node(nid)
        for ed in edges:
            G.add_edge(ed.source, ed.target, weight=ed.strength, relation=ed.normalized_type)

        # 4. Centrality & influence scoring
        if len(G.nodes) > 0 and len(G.edges) > 0:
            try:
                deg   = nx.degree_centrality(G)
                bet   = nx.betweenness_centrality(G, weight='weight')
                pr    = nx.pagerank(G, weight='weight', max_iter=200)
            except Exception:
                n = max(len(G.nodes), 1)
                deg = {v: 0.0 for v in G}
                bet = {v: 0.0 for v in G}
                pr  = {v: 1/n for v in G}

            max_bet = max(bet.values()) or 1e-6
            max_pr  = max(pr.values())  or 1e-6

            for node in nodes_list:
                d = deg.get(node.id, 0.0)
                b = bet.get(node.id, 0.0)
                p = pr.get(node.id, 0.0)
                node.centrality      = round(d, 4)
                node.betweenness     = round(b, 4)
                node.pagerank        = round(p, 4)
                node.influence_score = round(
                    (0.40 * d + 0.35 * b / max_bet + 0.25 * p / max_pr) * 100, 1
                )
                node.size   = int(15 + node.influence_score * 0.45)
                node.degree = G.degree(node.id)

        # 5. Community detection (greedy modularity)
        communities: List[GraphCommunity] = []
        if len(G.nodes) >= 3 and len(G.edges) >= 2:
            try:
                for ci, comm_set in enumerate(
                    nx.community.greedy_modularity_communities(G)
                ):
                    comm_ids = list(comm_set)
                    label    = self._community_label(comm_ids, nodes_by_id)
                    color    = COMMUNITY_COLORS[ci % len(COMMUNITY_COLORS)]
                    communities.append(GraphCommunity(
                        id=f'c{ci}', label=label, member_ids=comm_ids,
                        size=len(comm_ids), color=color,
                    ))
                    for nid in comm_ids:
                        if nid in nodes_by_id:
                            nodes_by_id[nid].community_id = ci
            except Exception:
                pass

        # 6. Narrative findings
        findings = self._findings(nodes_list, edges, communities)

        # 7. Stats
        type_dist: Dict[str, int] = {}
        for n in nodes_list:
            type_dist[n.type] = type_dist.get(n.type, 0) + 1
        rel_dist: Dict[str, int] = {}
        for ed in edges:
            rel_dist[ed.normalized_type] = rel_dist.get(ed.normalized_type, 0) + 1

        stats = {
            'node_count':           len(nodes_list),
            'edge_count':           len(edges),
            'community_count':      len(communities),
            'type_distribution':    type_dist,
            'relation_distribution': rel_dist,
            'density':              round(nx.density(G), 4) if len(G.nodes) > 1 else 0,
            'avg_degree':           round(
                sum(d for _, d in G.degree()) / max(len(G.nodes), 1), 2
            ),
        }

        graph = HistoricalGraph(
            session_id=sid, nodes=nodes_list, edges=edges,
            communities=communities, findings=findings, stats=stats,
        )
        return HistoricalGraphResponse(
            success=True, graph=graph,
            processing_time=round(time.time() - t0, 3),
        )

    # ── Helpers ────────────────────────────────────────────────────────────────

    def _community_label(self, ids: List[str], nodes_by_id: Dict) -> str:
        types: Dict[str, int] = {}
        names: List[str] = []
        for nid in ids[:6]:
            n = nodes_by_id.get(nid)
            if n:
                types[n.type] = types.get(n.type, 0) + 1
                names.append(n.label)
        dom = max(types, key=types.get) if types else 'Entités'
        top = ', '.join(names[:2])
        return f"{dom} · {top}" if names else dom

    def _findings(
        self,
        nodes: List[HistoricalNode],
        edges: List[HistoricalEdge],
        communities: List[GraphCommunity],
    ) -> List[GraphFinding]:
        out: List[GraphFinding] = []
        if not nodes:
            return out

        # Top influencer
        ranked = sorted(nodes, key=lambda n: n.influence_score, reverse=True)
        n0 = ranked[0]
        out.append(GraphFinding(
            type='hub',
            title=f"Acteur dominant : {n0.label}",
            description=(
                f"{n0.label} ({n0.type}) concentre la plus grande influence dans ce réseau "
                f"(score {n0.influence_score:.1f}/100). C'est autour de cet acteur que le récit s'organise."
            ),
            entities=[n0.id],
            importance=n0.influence_score / 100,
        ))

        # Strategic broker (high betweenness)
        brokers = sorted(nodes, key=lambda n: n.betweenness, reverse=True)
        if brokers and brokers[0].betweenness > 0.05:
            b = brokers[0]
            out.append(GraphFinding(
                type='broker',
                title=f"Pont stratégique : {b.label}",
                description=(
                    f"{b.label} joue un rôle d'intermédiaire clé entre plusieurs sphères du réseau "
                    f"(centralité d'intermédiarité : {b.betweenness:.2%}). "
                    f"Sa disparition fragmenterait le graphe."
                ),
                entities=[b.id],
                importance=b.betweenness,
            ))

        # Key alliance
        alliances = [e for e in edges if e.normalized_type == 'allied_with']
        if alliances:
            a = max(alliances, key=lambda e: e.confidence)
            out.append(GraphFinding(
                type='alliance',
                title=f"Alliance clé : {a.source_label} ↔ {a.target_label}",
                description=(
                    f"Une alliance stratégique unit {a.source_label} et {a.target_label} "
                    f"(confiance : {a.confidence:.0%}). Cette relation est structurante pour le réseau."
                ),
                entities=[a.source, a.target],
                importance=a.confidence,
            ))

        # Main conflict
        conflicts = [e for e in edges if e.normalized_type == 'fought_against']
        if conflicts:
            c = max(conflicts, key=lambda e: e.confidence)
            out.append(GraphFinding(
                type='conflict',
                title=f"Conflit : {c.source_label} vs {c.target_label}",
                description=(
                    f"Un affrontement oppose {c.source_label} et {c.target_label}. "
                    f"Ce conflit est un point de tension majeur dans le réseau historique."
                ),
                entities=[c.source, c.target],
                importance=c.confidence,
            ))

        # Largest community
        if communities:
            lg = max(communities, key=lambda c: c.size)
            out.append(GraphFinding(
                type='cluster',
                title=f"Sphère dominante : {lg.label}",
                description=(
                    f"Le plus grand regroupement ({lg.size} entités) forme un bloc cohérent "
                    f"autour de {lg.label}. Ce cluster représente probablement une sphère géopolitique ou culturelle."
                ),
                entities=lg.member_ids[:5],
                importance=min(lg.size / max(len(communities) * 3, 1), 1.0),
            ))

        # Power chain (ruled_by)
        chains = [e for e in edges if e.normalized_type == 'ruled_by']
        if chains:
            ch = max(chains, key=lambda e: e.confidence)
            out.append(GraphFinding(
                type='hierarchy',
                title=f"Hiérarchie politique : {ch.source_label} → {ch.target_label}",
                description=(
                    f"Une relation de pouvoir s'établit : {ch.source_label} exerce une autorité "
                    f"sur {ch.target_label}. Cette hiérarchie structure les rapports de force."
                ),
                entities=[ch.source, ch.target],
                importance=ch.confidence * 0.9,
            ))

        return sorted(out, key=lambda f: f.importance, reverse=True)


# ── Singleton ──────────────────────────────────────────────────────────────────

_service: Optional[HistoricalGraphService] = None


def get_historical_graph_service() -> HistoricalGraphService:
    global _service
    if _service is None:
        _service = HistoricalGraphService()
    return _service

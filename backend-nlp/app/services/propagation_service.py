"""
Propagation Engine — SIR multi-nœuds sur Knowledge Graph historique

Modèle SIR discret avec :
  • Sources multiples (multi-seed)
  • Beta pondéré par la confiance de la relation (diffusion réaliste)
  • Suivi de la chaîne d'infection (qui a infecté qui, à quelle étape)
  • Structure du graphe renvoyée pour la visualisation D3 côté frontend
"""

import numpy as np
import networkx as nx
from typing import Dict, Any, List, Optional
from dataclasses import dataclass, field
import logging

from app.models.schemas import Entity, Relation

logger = logging.getLogger(__name__)


@dataclass
class SIRConfig:
    beta:      float = 0.30   # taux d'infection de base
    gamma:     float = 0.10   # taux de rétablissement
    max_steps: int   = 50
    seed:      int   = 42


# Facteur multiplicateur de beta selon le type de relation
RELATION_BETA_BOOST: Dict[str, float] = {
    # Relations à forte contagion
    "participates_in": 1.4,
    "participated_in": 1.4,
    "combat":          1.3,
    "fought_against":  1.3,
    "located_in":      1.2,
    "connected_to":    1.1,
    # Relations à faible contagion
    "succeeded_by":    0.8,
    "descendant_of":   0.7,
    "traded_with":     0.9,
}

# Facteur selon le type d'entité cible (certaines propagent plus)
ENTITY_TYPE_SUSCEPTIBILITY: Dict[str, float] = {
    "LOC": 1.2,   # les lieux sont très susceptibles (carrefours)
    "PER": 1.0,
    "ORG": 0.9,
    "EVT": 1.1,
    "DATE": 0.6,
}


class PropagationEngine:

    def __init__(self, config: Optional[SIRConfig] = None):
        self.config = config or SIRConfig()

    async def simulate(
        self,
        entities:           List[Entity],
        relations:          List[Relation],
        source_entity_ids:  Optional[List[str]] = None,
        beta:               Optional[float] = None,
        gamma:              Optional[float] = None,
    ) -> Dict[str, Any]:
        """
        Simulation SIR multi-nœuds sur le graphe de connaissance.

        Returns
        -------
        dict avec :
          graph            – nœuds + arêtes pour D3
          steps            – courbe S/I/R par étape
          animation_frames – état complet par étape (pour animer le graphe)
          infection_chains – qui a infecté qui à quelle étape
          final_state      – état final
          statistics       – métriques agrégées
        """
        beta  = beta  if beta  is not None else self.config.beta
        gamma = gamma if gamma is not None else self.config.gamma

        G, entity_meta = self._build_weighted_graph(entities, relations)

        if len(G.nodes) == 0:
            return {"error": "Aucune entité à simuler.", "steps": [], "graph": {"nodes": [], "edges": []}}

        # ── Initialisation multi-seed ─────────────────────────────────────────
        seeds: List[str] = []
        if source_entity_ids:
            seeds = [eid for eid in source_entity_ids if eid in G.nodes]
        if not seeds:
            # Fallback : nœud le plus connecté
            seeds = [max(G.nodes, key=lambda n: G.degree(n))]

        susceptible: set = set(G.nodes) - set(seeds)
        infected:    set = set(seeds)
        recovered:   set = set()

        np.random.seed(self.config.seed)

        steps:            List[Dict] = []
        animation_frames: List[Dict] = []
        infection_chains: List[Dict] = []

        for step_num in range(self.config.max_steps):
            # Enregistrer l'état courant
            steps.append({
                "step":        step_num,
                "susceptible": len(susceptible),
                "infected":    len(infected),
                "recovered":   len(recovered),
            })
            animation_frames.append({
                "step": step_num,
                "entities": {
                    "susceptible": list(susceptible),
                    "infected":    list(infected),
                    "recovered":   list(recovered),
                },
            })

            if not infected:
                break

            new_infected:  set = set()
            new_recovered: set = set()

            for node in list(infected):
                # Propagation vers les voisins susceptibles
                for neighbor in G.neighbors(node):
                    if neighbor not in susceptible:
                        continue

                    # Beta pondéré par : confiance de l'arête + type de relation + type entité cible
                    edge_data       = G.get_edge_data(node, neighbor) or {}
                    edge_weight     = float(edge_data.get("weight", 0.5))
                    rel_type        = str(edge_data.get("relation_type", ""))
                    rel_boost       = RELATION_BETA_BOOST.get(rel_type, 1.0)
                    target_type     = entity_meta.get(neighbor, {}).get("type", "LOC")
                    susceptibility  = ENTITY_TYPE_SUSCEPTIBILITY.get(target_type, 1.0)

                    effective_beta = min(0.95, beta * rel_boost * susceptibility * (0.6 + 0.4 * edge_weight))

                    if np.random.random() < effective_beta:
                        new_infected.add(neighbor)
                        infection_chains.append({
                            "step":      step_num,
                            "from_id":   node,
                            "to_id":     neighbor,
                            "from_name": entity_meta.get(node,     {}).get("name", node),
                            "to_name":   entity_meta.get(neighbor, {}).get("name", neighbor),
                        })

                # Rétablissement
                if np.random.random() < gamma:
                    new_recovered.add(node)

            susceptible -= new_infected
            infected     = (infected - new_recovered) | new_infected
            recovered   |= new_recovered

        # Dernier frame
        animation_frames.append({
            "step": len(animation_frames),
            "entities": {
                "susceptible": list(susceptible),
                "infected":    list(infected),
                "recovered":   list(recovered),
            },
        })

        # ── Structure du graphe pour D3 ───────────────────────────────────────
        nodes_d3 = [
            {
                "id":        nid,
                "name":      entity_meta.get(nid, {}).get("name",      nid),
                "type":      entity_meta.get(nid, {}).get("type",      "LOC"),
                "degree":    G.degree(nid),
                "latitude":  entity_meta.get(nid, {}).get("latitude"),
                "longitude": entity_meta.get(nid, {}).get("longitude"),
            }
            for nid in G.nodes
        ]
        edges_d3 = [
            {
                "source":        u,
                "target":        v,
                "weight":        float(d.get("weight", 0.5)),
                "relation_type": str(d.get("relation_type", "")),
            }
            for u, v, d in G.edges(data=True)
        ]

        stats = self._compute_statistics(steps, len(G.nodes), infection_chains)
        logger.info(
            "SIR terminé : %d étapes, %d infectés au pic, %d chaînes",
            len(steps), stats.get("peak_infected", 0), len(infection_chains),
        )

        return {
            "config": {
                "beta":                  beta,
                "gamma":                 gamma,
                "initial_infected_ids":  seeds,
                "total_nodes":           len(G.nodes),
            },
            "graph":             {"nodes": nodes_d3, "edges": edges_d3},
            "steps":             steps,
            "animation_frames":  animation_frames,
            "infection_chains":  infection_chains,
            "final_state": {
                "susceptible": len(susceptible),
                "infected":    len(infected),
                "recovered":   len(recovered),
            },
            "statistics":        stats,
        }

    # ── Construction du graphe ────────────────────────────────────────────────

    def _build_weighted_graph(
        self,
        entities:  List[Entity],
        relations: List[Relation],
    ) -> tuple[nx.Graph, Dict[str, Dict]]:
        G = nx.Graph()
        entity_meta: Dict[str, Dict] = {}

        for e in entities:
            G.add_node(e.id, label=e.name, type=e.type)
            entity_meta[e.id] = {
                "name":      e.name,
                "type":      e.type,
                "latitude":  getattr(e, "latitude",  None),
                "longitude": getattr(e, "longitude", None),
            }

        name_to_id = {e.name.lower(): e.id for e in entities}
        # Aussi indexer sans accents pour tolérance
        norm_map = {
            self._norm(e.name): e.id for e in entities
        }

        for rel in relations:
            src = self._resolve_id(rel.source_name, name_to_id, norm_map, entities)
            tgt = self._resolve_id(rel.target_name, name_to_id, norm_map, entities)
            if src and tgt and src != tgt:
                G.add_edge(
                    src, tgt,
                    weight=float(rel.confidence),
                    relation_type=getattr(rel, "relation_type", ""),
                )

        return G, entity_meta

    def _resolve_id(self, name: str, name_map: dict, norm_map: dict, entities: List[Entity]) -> Optional[str]:
        if not name:
            return None
        key = name.lower()
        if key in name_map:
            return name_map[key]
        nk = self._norm(name)
        if nk in norm_map:
            return norm_map[nk]
        # Correspondance partielle
        for k, eid in name_map.items():
            if key in k or k in key:
                return eid
        return None

    @staticmethod
    def _norm(s: str) -> str:
        import unicodedata
        return unicodedata.normalize("NFD", s.lower()).encode("ascii", "ignore").decode().strip()

    # ── Statistiques ──────────────────────────────────────────────────────────

    def _compute_statistics(
        self,
        steps:            List[Dict],
        total_nodes:      int,
        infection_chains: List[Dict],
    ) -> Dict[str, Any]:
        if not steps:
            return {}

        peak = max(steps, key=lambda s: s["infected"])
        final = steps[-1]
        attack_rate = round(final["recovered"] / total_nodes, 3) if total_nodes else 0
        unique_infected = len({c["to_id"] for c in infection_chains})

        return {
            "peak_infected":     peak["infected"],
            "peak_step":         peak["step"],
            "final_susceptible": final["susceptible"],
            "final_infected":    final["infected"],
            "final_recovered":   final["recovered"],
            "attack_rate":       attack_rate,
            "total_steps":       len(steps),
            "unique_infected":   unique_infected,
            "total_transmissions": len(infection_chains),
        }


# ── Singleton ─────────────────────────────────────────────────────────────────

_engine: Optional[PropagationEngine] = None


def get_propagation_engine() -> PropagationEngine:
    global _engine
    if _engine is None:
        _engine = PropagationEngine()
    return _engine

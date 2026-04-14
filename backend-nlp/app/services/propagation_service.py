"""
Propagation Engine - SIR Model on Knowledge Graph
Phase 3: Epidemic/Influence spreading simulation on the knowledge graph

Simulates how an entity or concept spreads through the knowledge graph
using a discrete SIR (Susceptible-Infected-Recovered) model.
"""

import numpy as np
import networkx as nx
from typing import Dict, Any, List, Optional, Tuple
from dataclasses import dataclass
import logging

from app.models.schemas import Entity, Relation

logger = logging.getLogger(__name__)


@dataclass
class SIRState:
    """State of the SIR model at a given time step."""
    step: int
    susceptible: int
    infected: List[str]  # List of entity IDs
    recovered: List[str]  # List of entity IDs
    total_nodes: int


@dataclass
class SIRConfig:
    """Configuration for SIR model."""
    beta: float = 0.3  # Infection rate
    gamma: float = 0.1  # Recovery rate
    max_steps: int = 50
    seed: int = 42


class PropagationEngine:
    """
    SIR model propagation engine on the knowledge graph.
    
    Used to simulate how information, diseases, or influence
    spread through the network of historical entities.
    """

    def __init__(self, config: Optional[SIRConfig] = None):
        self.config = config or SIRConfig()
        self._initialized = False

    def initialize(self) -> None:
        """Initialize the propagation engine."""
        self._initialized = True
        logger.info("Propagation engine initialized")

    async def simulate(
        self,
        entities: List[Entity],
        relations: List[Relation],
        source_entity_id: Optional[str] = None,
        beta: Optional[float] = None,
        gamma: Optional[float] = None
    ) -> Dict[str, Any]:
        """
        Run SIR simulation on the entity graph.
        
        Args:
            entities: List of entities (nodes)
            relations: List of relations (edges)
            source_entity_id: Starting node for infection
            beta: Infection rate (overrides config)
            gamma: Recovery rate (overrides config)
            
        Returns:
            Dict with simulation results and animation frames
        """
        if not self._initialized:
            self.initialize()

        beta = beta or self.config.beta
        gamma = gamma or self.config.gamma

        logger.info(f"Running SIR simulation: beta={beta}, gamma={gamma}")

        # Build NetworkX graph
        G = self._build_graph(entities, relations)

        if len(G.nodes) == 0:
            return {
                "error": "No entities to simulate",
                "steps": []
            }

        # Initialize states
        initial_infected = [source_entity_id] if source_entity_id else [list(G.nodes)[0]]
        susceptible = set(G.nodes) - set(initial_infected)
        infected = set(initial_infected)
        recovered = set()

        history: List[SIRState] = []
        animation_frames: List[Dict[str, Any]] = []

        # Run simulation
        for step in range(self.config.max_steps):
            # Record state
            state = SIRState(
                step=step,
                susceptible=len(susceptible),
                infected=list(infected),
                recovered=list(recovered),
                total_nodes=len(G.nodes)
            )
            history.append(state)

            # Create animation frame
            frame = {
                "step": step,
                "entities": {
                    "susceptible": list(susceptible),
                    "infected": list(infected),
                    "recovered": list(recovered)
                }
            }
            animation_frames.append(frame)

            # Check termination
            if len(infected) == 0:
                break

            # New infections and recoveries
            new_infected = set()
            new_recovered = set()

            for node in infected:
                # Get neighbors
                neighbors = list(G.neighbors(node))

                for neighbor in neighbors:
                    if neighbor in susceptible:
                        # Infection probability
                        if np.random.random() < beta:
                            new_infected.add(neighbor)

                # Recovery probability
                if np.random.random() < gamma:
                    new_recovered.add(node)

            # Update states
            susceptible -= new_infected
            infected = infected - new_recovered | new_infected
            recovered |= new_recovered

        # Compute statistics
        stats = self._compute_statistics(history, len(G.nodes))

        logger.info(f"SIR simulation complete: {len(history)} steps")

        return {
            "config": {
                "beta": beta,
                "gamma": gamma,
                "initial_infected": initial_infected,
                "total_nodes": len(G.nodes)
            },
            "steps": [
                {
                    "step": s.step,
                    "susceptible": s.susceptible,
                    "infected": len(s.infected),
                    "recovered": len(s.recovered)
                }
                for s in history
            ],
            "animation_frames": animation_frames,
            "final_state": {
                "susceptible": len(susceptible),
                "infected": len(infected),
                "recovered": len(recovered)
            },
            "statistics": stats
        }

    def _build_graph(
        self,
        entities: List[Entity],
        relations: List[Relation]
    ) -> nx.Graph:
        """Build a NetworkX graph from entities and relations."""
        G = nx.Graph()

        # Add nodes
        for entity in entities:
            G.add_node(entity.id, label=entity.name, type=entity.type)

        # Add edges
        entity_map = {e.name.lower(): e.id for e in entities}
        
        for relation in relations:
            # Find source and target by name
            source_id = self._find_entity_id(relation.source_name, entity_map, entities)
            target_id = self._find_entity_id(relation.target_name, entity_map, entities)

            if source_id and target_id and source_id != target_id:
                # Use weight based on confidence
                G.add_edge(
                    source_id, 
                    target_id, 
                    weight=relation.confidence,
                    relation_type=relation.relation_type
                )

        return G

    def _find_entity_id(
        self,
        name: str,
        entity_map: Dict[str, str],
        entities: List[Entity]
    ) -> Optional[str]:
        """Find entity ID by name."""
        name_lower = name.lower()
        
        if name_lower in entity_map:
            return entity_map[name_lower]

        # Try partial match
        for key, entity_id in entity_map.items():
            if name_lower in key or key in name_lower:
                return entity_id

        return None

    def _compute_statistics(
        self,
        history: List[SIRState],
        total_nodes: int
    ) -> Dict[str, Any]:
        """Compute statistics from simulation history."""
        if not history:
            return {}

        # Peak infection
        peak_infected = max(history, key=lambda s: len(s.infected))
        
        # Final state
        final = history[-1]

        # Attack rate (total infected/recovered)
        attack_rate = len(final.recovered) / total_nodes if total_nodes > 0 else 0

        # Time to peak
        time_to_peak = peak_infected.step

        return {
            "peak_infected": len(peak_infected.infected),
            "peak_step": time_to_peak,
            "final_susceptible": final.susceptible,
            "final_infected": len(final.infected),
            "final_recovered": len(final.recovered),
            "attack_rate": round(attack_rate, 3),
            "total_steps": len(history)
        }


# Singleton
_propagation_engine: Optional[PropagationEngine] = None


def get_propagation_engine() -> PropagationEngine:
    """Get the singleton propagation engine instance."""
    global _propagation_engine
    if _propagation_engine is None:
        _propagation_engine = PropagationEngine()
        _propagation_engine.initialize()
    return _propagation_engine

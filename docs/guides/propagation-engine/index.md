# Moteur de Propagation (Modèle SIR)

![Moteur de Propagation](images/05_propagation.svg)

Le moteur de **Propagation** de **Temporal Atlas** est un simulateur de diffusion réseau permettant de modéliser comment une idée, une influence géopolitique, ou une épidémie (ex: *la peste noire*) se propage à travers les nœuds connectés de votre document historique.

---

## Ce que ça fait

Ce module applique le modèle épidémiologique mathématique **SIR (Susceptible, Infected, Recovered)** sur la topologie du graphe de connaissances. À chaque itération de la simulation, le système calcule la probabilité pour un nœud de contaminer ses voisins directs selon des coefficients définis, puis met à jour l'état de chaque entité.

### Schéma de Transition d'États (Modèle SIR)
```mermaid
stateDiagram-v2
    [*] --> S : Susceptible (Sain - vulnérable à la propagation)
    S --> I : Infected (Actif - propage le phénomène à ses voisins) : Taux de Transmission (Beta)
    I --> R : Recovered (Immunisé / Éteint - ne participe plus) : Taux de Récupération (Gamma)
    R --> [*]
```

### Schéma du Flux Réseau de Propagation
```mermaid
flowchart LR
    N_S1[Nœud Susceptible] -- Connexion --> N_I[Nœud Infecté Source]
    N_I -- Connexion --> N_S2[Nœud Susceptible]
    
    subgraph Itération n
        N_I
    end

    subgraph Itération n+1
        N_I -->|Transmission Beta| N_I_New1[Nœud Infecté]
        N_I -->|Rétablissement Gamma| N_R[Nœud Rétabli]
        N_S1 -.->|Non infecté (proba)| N_S1_New[Nœud Susceptible]
    end
```

---

## Utilisation : Quand et comment ça fonctionne

### Quand l'utiliser ?
* **Simuler des épidémies historiques** : Observer la vitesse de contagion d'une peste ou d'un virus dans les villes commerçantes du Moyen Âge (PageRank élevé).
* **Analyser la propagation d'idées ou révolutions** : Modéliser la diffusion d'idées politiques (ex: *les idées de la Révolution française à partir de Paris vers les autres provinces*).
* **Étudier la résilience du réseau** : Découvrir si le retrait ou l'immunisation de certains nœuds (les brokers ou hubs) stoppe la propagation globale.

### Comment ça fonctionne (Étapes)
1. **Accéder à l'onglet** : Sélectionner l'onglet **Propagation** après avoir analysé votre texte.
2. **Sélectionner l'entité source** : Choisir le nœud de départ (l'entité infectée initiale, ex: *Paris* ou *Gênes*) dans le menu déroulant.
3. **Configurer les paramètres** :
   * **Taux de transmission ($\beta$)** : Probabilité de propager le phénomène à chaque voisin connecté à chaque tour (ex: 0,3).
   * **Taux de récupération ($\gamma$)** : Probabilité pour un nœud infecté de passer à l'état rétabli/inactif à chaque tour (ex: 0,1).
   * **Nombre d'itérations** : Nombre de pas de temps simulés (ex: 15).
4. **Lancer la simulation** : Cliquer sur **Lancer la propagation** (Play) pour visualiser en temps réel la progression de la contagion sur la carte ou le tableau statistique.

### Schéma d'Interaction de l'Utilisateur
```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant P as Panneau Propagation (PropagationPanel)
    participant B as Backend NLP (/api/v1/propagate)
    participant S as Service SIR (propagation_service.py)

    U->>P: Sélectionne l'entité source (ex: "Gênes") et règle Beta/Gamma
    U->>P: Clique sur "Simuler"
    P->>B: Requête POST /propagate {source_id, beta, gamma, iterations, graph}
    B->>S: Exécute la boucle SIR sur le graphe de session
    Note over S: Itère de t = 0 à Max : met à jour les états S, I, R pour chaque nœud
    S-->>B: Retourne l'historique des états par itération
    B-->>P: Transmet les données de simulation JSON
    P->>U: Affiche les courbes statistiques (Sain/Infecté/Rétabli) et anime les nœuds sur la carte
```

---

## Spécifications Techniques

### Paramètres de Simulation
* **Beta ($\beta$)** : Intervalle $[0, 1]$. Un taux plus élevé accélère la propagation.
* **Gamma ($\gamma$)** : Intervalle $[0, 1]$. Un taux plus élevé réduit la durée de l'infection d'un nœud.
* **Seuils structurels** : Les nœuds dotés de liens plus nombreux (degré élevé) ou de connexions trans-communautés (betweenness élevé) propagent le phénomène beaucoup plus vite.

### Fichiers clés
* [PropagationPanel.tsx](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/frontend/src/components/Propagation/PropagationPanel.tsx) : Panneau de commande et de visualisation des graphiques SIR.
* [propagation_service.py](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/services/propagation_service.py) : Algorithme SIR sur graphe NetworkX.
* [propagation.py (router)](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/routers/propagation.py) : Point d'accès FastAPI.

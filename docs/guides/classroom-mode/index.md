# Mode Classroom (Environnement Pédagogique)

<p align="center">
  <img src="images/06_classroom.svg" alt="Classroom mode" width="700">
</p>

Le **mode Classroom** (classe virtuelle) de **Temporal Atlas** offre un espace collaboratif en temps réel où un enseignant (Professeur) pilote l'analyse de textes historiques et diffuse les visualisations sur les écrans de ses élèves (Étudiants).

---

## Ce que ça fait

Ce module établit un canal de communication bidirectionnel persistant (WebSockets via Socket.IO) entre le professeur et les étudiants.
1. **Écran Professeur** : Permet de créer une session, d'importer et d'analyser un texte historique, de diffuser les résultats, et d'observer les statistiques de connexion de la classe.
2. **Écran Étudiant** : Reçoit instantanément le texte analysé, la carte, la frise et le graphe sans avoir à relancer l'analyse coûteuse en calcul NLP. Permet aux étudiants d'ajouter des annotations locales partagées.

### Schéma d'Architecture Pédagogique (Temps Réel)
```mermaid
flowchart TB
    subgraph Écran Enseignant
        PROF[Professeur] -->|1. Crée la Session / Code| WS_S
        PROF -->|2. Lance Analyse NLP| NLP[Backend NLP FastAPI]
        PROF -->|3. Diffuse les résultats| WS_S
    end

    subgraph Serveur de Synchronisation
        WS_S[Socket.IO Server Node.js]
    end

    subgraph Écrans Élèves
        WS_S -->|4. Push en temps réel| E1[Étudiant 1]
        WS_S -->|4. Push en temps réel| E2[Étudiant 2]
    end

    NLP -->|Résultats JSON| PROF
    E1 & E2 -.->|Annotations collaboratives| WS_S
```

---

## Utilisation : Quand et comment ça fonctionne

### Quand l'utiliser ?
* **Cours magistraux en amphithéâtre** : Pour animer une séance d'étude de texte historique projetée au tableau tout en permettant aux étudiants de manipuler la carte sur leurs propres ordinateurs/tablettes.
* **Séances de travaux dirigés (TD)** : Pour proposer des activités interactives basées sur des scénarios historiques prédéfinis.

### Comment ça fonctionne (Étapes)
#### Pour l'Enseignant (Professeur)
1. **Se connecter** : Choisir la connexion par mail académique (rôle *Professeur*).
2. **Créer une session** : Se rendre dans l'onglet **Classroom** et cliquer sur **Créer une nouvelle session**. Noter le code de session généré (ex: `ATLAS-402`).
3. **Lancer l'analyse** : Saisir le texte ou charger le PDF d'étude et cliquer sur **Analyser & Diffuser**.
4. **Partager** : Communiquer le code `ATLAS-402` aux étudiants.

#### Pour l'Étudiant
1. **Rejoindre** : Se connecter à la plateforme en mode *Étudiant*.
2. **Entrer le code** : Saisir le code de session communiqué par le professeur (ex: `ATLAS-402`) et cliquer sur **Rejoindre**.
3. **Explorer** : L'écran de l'étudiant se synchronise instantanément. Il peut maintenant naviguer de manière autonome dans la carte, le graphe, et ajouter ses propres annotations.

### Schéma du Flux d'Interaction de la Classe
```mermaid
sequenceDiagram
    actor P as Professeur
    participant S as Serveur Classroom (WebSockets)
    actor E as Étudiant

    P->>S: Crée une session (Code: "ATLAS-402")
    S-->>P: Session active, en attente de connexion
    E->>S: Rejoint la session "ATLAS-402"
    S-->>P: Notification d'arrivée de l'étudiant
    P->>S: Diffuse les résultats NLP (entities, graph)
    S->>E: Événement "analysis:shared" → Met à jour l'état local
    E->>E: Rendu automatique de la carte et du graphe
    E->>S: Envoie une annotation de lieu
    S->>P: Met à jour le tableau de bord professeur
```

---

## Spécifications Techniques

### Gestion des Rôles & Sécurité
* **Magic-Link Académique** : Connexion simplifiée par e-mail universitaire qui attribue automatiquement le jeton JWT correspondant au rôle (*professor* ou *student*).
* **Isolation des sessions** : Les connexions Socket.IO sont segmentées dans des "rooms" privées correspondant à chaque code de session pour garantir la confidentialité et la bande passante.

### Fichiers clés
* [ClassroomPage.tsx](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/frontend/src/pages/ClassroomPage.tsx) : Interface globale unifiée du mode Classroom.
* [useClassroomSocket.ts](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/frontend/src/hooks/useClassroomSocket.ts) : Hook gérant la connexion Socket.IO et les récepteurs d'événements.
* [classroom.js (socket)](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-api/src/socket/classroom.js) : Gestionnaire d'événements côté serveur Node.js.

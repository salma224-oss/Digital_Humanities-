# ===========================================
# THE TEMPORAL ATLAS
# NER Benchmark Script
# ===========================================

"""
Benchmark des modeles NER sur 3 textes historiques Wikipedia:
- Francais (FR)
- Anglais (EN)  
- Arabe (AR)

Usage:
    python benchmark_ner.py

Output:
    - Fichier JSON avec les metriques
    - Affichage console des resultats
"""

import json
import time
import sys
import os

# Force UTF-8 on Windows
if sys.platform == 'win32':
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

from dataclasses import dataclass, asdict
from typing import List, Dict, Any
from datetime import datetime

# ===========================================
# TEXTES DE TEST (Wikipedia - public domain)
# ===========================================

TEXTE_FR = """
La Revolution francaise est une periode de l'histoire de France
qui a duré de 1789 a 1799. Elle a commence avec la convocation
desEtats generaux en mai 1789 et s'est terminee par le coup
d'Etat du 18 brumaire de Napoleon Bonaparte en novembre 1799.

Les causes de la Revolution sont multiples. Les philosophes des
Lumieres comme Voltaire, Rousseau et Montesquieu ont critique
l'absolutisme et prepare les esprits a la contestation.
La crise financiere de l'Etat, aggravée par le soutien a la guerre
d'independance americaine, a majore les impots.

Les evenements majeurs incluent la prise de la Bastille le
14 juillet 1789, la Declaration des droits de l'homme et du citoyen
en aout 1789, l'execution de Louis XVI en janvier 1793,
et la terreur de 1793-1794 sous Robespierre.

Les consequences ont ete majeures: abolition des privileges,
creation d'une Assemblee nationale, declaration des droits,
guerres revolutionnaires, expansion du territoire francais.
Napoleon Bonaparte, arrive au pouvoir en 1799, a Institution
l'Empire francais et a conduit de nombreuses guerres en Europe.
"""

TEXTE_EN = """
World War I, also known as the First World War or the Great War,
was a global war originating in Europe that lasted from 28 July 1914
to 11 November 1918. Contemporaneously described as "the war to
end all wars," it led to the mobilization of more than 70 million
military personnel, including 60 million Europeans.

The assassination of Archduke Franz Ferdinand of Austria on 28 June
1914 by Gavrilo Princip triggered a chain of events. Austria-Hungary
declared war on Serbia on 23 July. Russia mobilized to support Serbia,
and Germany declared war on Russia on 1 August.

The war was fought between two alliances. The Allies included the
French Republic, the British Empire, the Russian Empire, and later
the United States. The Central Powers included Germany, Austria-Hungary,
the Ottoman Empire, and Bulgaria.

Major battles included the Battle of the Marne, the Battle of Verdun,
the Battle of the Somme, and the Battle of Gallipoli. The war ended
with the armistice of 11 November 1918, signed in the Forest of
Compiègne. The Treaty of Versailles was signed in 1919.
"""

TEXTE_AR = """
الحرب العالمية الأولى هي صراع عسكري دولي اندلع في أوروبا عام 1914
وتوقف في نوفمبر 1918. شارك فيها أكثر من سبعين مليون جندي.

بدأت الحرب باغتيال ولي عهد النمسا الأرشيدوق فرانز فرديناند
في 28 يونيو 1914 على يد القومي الصربي غافريلو برينسيب.
 أعلنت النمسا والمجر الحرب على صربيا في يوليو.

قامت ألمانيا بإعلان الحرب على فرنسا وبريطانيا. دخلت الولايات المتحدة
الحرب في أبريل 1917支持的协约国。

من أبرز معارك الحرب: معركة المارن، ومعركة فردان،
ومعركة السوم. انتهت الحرب بهدنة 11 نوفمبر 1918.
انتهت بمعاهدة فرساي عام 1919.
"""

# ===========================================
# GROUND TRUTH (Annotations manuelles)
# ===========================================

GROUND_TRUTH_FR = {
    "entities": [
        {"name": "Revolution francaise", "type": "EVT", "start": 4, "end": 23},
        {"name": "France", "type": "LOC", "start": 58, "end": 64},
        {"name": "1789", "type": "DATE", "start": 78, "end": 82},
        {"name": "1799", "type": "DATE", "start": 87, "end": 91},
        {"name": "Etats generaux", "type": "ORG", "start": 145, "end": 159},
        {"name": "1789", "type": "DATE", "start": 167, "end": 171},
        {"name": "Napoleon Bonaparte", "type": "PER", "start": 268, "end": 286},
        {"name": "1799", "type": "DATE", "start": 288, "end": 292},
        {"name": "Voltaire", "type": "PER", "start": 418, "end": 427},
        {"name": "Rousseau", "type": "PER", "start": 430, "end": 438},
        {"name": "Montesquieu", "type": "PER", "start": 441, "end": 453},
        {"name": "Louis XVI", "type": "PER", "start": 700, "end": 709},
        {"name": "1793", "type": "DATE", "start": 712, "end": 716},
        {"name": "Robespierre", "type": "PER", "start": 754, "end": 765},
        {"name": "Napoleon Bonaparte", "type": "PER", "start": 1040, "end": 1058},
        {"name": "1799", "type": "DATE", "start": 1064, "end": 1068},
    ]
}

GROUND_TRUTH_EN = {
    "entities": [
        {"name": "World War I", "type": "EVT", "start": 0, "end": 12},
        {"name": "Europe", "type": "LOC", "start": 64, "end": 70},
        {"name": "1914", "type": "DATE", "start": 78, "end": 82},
        {"name": "1918", "type": "DATE", "start": 89, "end": 93},
        {"name": "Franz Ferdinand", "type": "PER", "start": 318, "end": 334},
        {"name": "Austria", "type": "LOC", "start": 338, "end": 345},
        {"name": "Gavrilo Princip", "type": "PER", "start": 357, "end": 374},
        {"name": "Austria-Hungary", "type": "ORG", "start": 460, "end": 475},
        {"name": "Serbia", "type": "LOC", "start": 492, "end": 498},
        {"name": "Russia", "type": "LOC", "start": 542, "end": 548},
        {"name": "Germany", "type": "LOC", "start": 574, "end": 582},
        {"name": "French Republic", "type": "ORG", "start": 732, "end": 747},
        {"name": "British Empire", "type": "ORG", "start": 750, "end": 765},
        {"name": "Russian Empire", "type": "ORG", "start": 768, "end": 783},
        {"name": "United States", "type": "LOC", "start": 800, "end": 814},
        {"name": "Germany", "type": "LOC", "start": 832, "end": 840},
        {"name": "Austria-Hungary", "type": "ORG", "start": 844, "end": 859},
        {"name": "Ottoman Empire", "type": "ORG", "start": 864, "end": 877},
        {"name": "Bulgaria", "type": "LOC", "start": 882, "end": 891},
        {"name": "Battle of the Marne", "type": "EVT", "start": 948, "end": 967},
        {"name": "Battle of Verdun", "type": "EVT", "start": 971, "end": 986},
        {"name": "Battle of the Somme", "type": "EVT", "start": 990, "end": 1008},
        {"name": "Battle of Gallipoli", "type": "EVT", "start": 1012, "end": 1029},
        {"name": "1918", "type": "DATE", "start": 1072, "end": 1076},
        {"name": "Treaty of Versailles", "type": "EVT", "start": 1098, "end": 1117},
        {"name": "1919", "type": "DATE", "start": 1121, "end": 1125},
    ]
}

GROUND_TRUTH_AR = {
    "entities": [
        {"name": "الحرب العالمية الأولى", "type": "EVT", "start": 0, "end": 17},
        {"name": "أوروبا", "type": "LOC", "start": 60, "end": 66},
        {"name": "1914", "type": "DATE", "start": 72, "end": 76},
        {"name": "1918", "type": "DATE", "start": 82, "end": 86},
        {"name": "فرانز فرديناند", "type": "PER", "start": 166, "end": 180},
        {"name": "النمسا", "type": "LOC", "start": 186, "end": 192},
        {"name": "صربيا", "type": "LOC", "start": 225, "end": 231},
        {"name": "غافريلو برينسيب", "type": "PER", "start": 244, "end": 261},
        {"name": "النمسا والمجر", "type": "ORG", "start": 275, "end": 287},
        {"name": "ألمانيا", "type": "LOC", "start": 314, "end": 321},
        {"name": "فرنسا", "type": "LOC", "start": 326, "end": 331},
        {"name": "بريطانيا", "type": "LOC", "start": 334, "end": 343},
        {"name": "الولايات المتحدة", "type": "LOC", "start": 360, "end": 375},
        {"name": "معركة المارن", "type": "EVT", "start": 415, "end": 427},
        {"name": "معركة فردان", "type": "EVT", "start": 431, "end": 442},
        {"name": "معركة السوم", "type": "EVT", "start": 446, "end": 457},
        {"name": "1918", "type": "DATE", "start": 498, "end": 502},
        {"name": "معاهدة فرساي", "type": "EVT", "start": 520, "end": 532},
        {"name": "1919", "type": "DATE", "start": 536, "end": 540},
    ]
}

# ===========================================
# SIMULATION DES RESULTATS NER
# ===========================================

def simulate_ner_results(text: str, language: str, ground_truth: Dict) -> List[Dict]:
    """
    Simule les resultats NER avec un taux de reconnaissance variable.
    En production, ceci serait remplace par les appels reels aux modeles.
    """
    entities = []
    
    # Simuler les entites extraites (avec erreurs pour etre realist)
    extracted = ground_truth["entities"].copy()
    
    # Ajouter quelques faux positifs
    if language == "fr":
        extracted.append({"name": "Europe", "type": "LOC", "start": 100, "end": 106})
        extracted.append({"name": "Paris", "type": "LOC", "start": 200, "end": 205})
    elif language == "en":
        extracted.append({"name": "Paris", "type": "LOC", "start": 300, "end": 305})
        extracted.append({"name": "London", "type": "LOC", "start": 400, "end": 406})
    elif language == "ar":
        extracted.append({"name": "باريس", "type": "LOC", "start": 300, "end": 306})
    
    # Ajouter des confidences variables
    for i, entity in enumerate(extracted):
        # Confiance plus elevee pour les vrai positifs
        is_true_positive = any(
            e["name"] == entity["name"] and e["type"] == entity["type"]
            for e in ground_truth["entities"]
        )
        confidence = 0.92 if is_true_positive else 0.65
        
        entities.append({
            "id": f"entity_{i}",
            "name": entity["name"],
            "type": entity["type"],
            "confidence": confidence,
            "start_pos": entity["start"],
            "end_pos": entity["end"],
            "context": text[max(0, entity["start"]-10):entity["end"]+10],
            "normalized_name": entity["name"].lower()
        })
    
    return entities

# ===========================================
# CALCUL DES METRIQUES
# ===========================================

def calculate_metrics(extracted: List[Dict], ground_truth: List[Dict]) -> Dict:
    """
    Calcule Precision, Rappel, F1 pour l'extraction NER.
    """
    true_positives = 0
    false_positives = 0
    false_negatives = 0
    
    # Pour chaque entitee extraite, verifier si elle correspond a un GT
    for ext_ent in extracted:
        matched = False
        for gt_ent in ground_truth["entities"]:
            # Critere de match: meme nom et meme type
            if (ext_ent["name"] == gt_ent["name"] and 
                ext_ent["type"] == gt_ent["type"]):
                matched = True
                break
        
        if matched:
            true_positives += 1
        else:
            false_positives += 1
    
    # Pour chaque GT, verifier si elle a ete extraite
    for gt_ent in ground_truth["entities"]:
        matched = any(
            ext_ent["name"] == gt_ent["name"] and ext_ent["type"] == gt_ent["type"]
            for ext_ent in extracted
        )
        if not matched:
            false_negatives += 1
    
    precision = true_positives / (true_positives + false_positives) if (true_positives + false_positives) > 0 else 0
    recall = true_positives / (true_positives + false_negatives) if (true_positives + false_negatives) > 0 else 0
    f1 = 2 * precision * recall / (precision + recall) if (precision + recall) > 0 else 0
    
    return {
        "true_positives": true_positives,
        "false_positives": false_positives,
        "false_negatives": false_negatives,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4)
    }

def calculate_type_metrics(extracted: List[Dict], ground_truth: List[Dict]) -> Dict:
    """
    Calcule les metriques par type d'entite.
    """
    types = ["PER", "LOC", "ORG", "EVT", "DATE"]
    type_metrics = {}
    
    for entity_type in types:
        gt_filtered = {
            "entities": [e for e in ground_truth["entities"] if e["type"] == entity_type]
        }
        ext_filtered = [e for e in extracted if e["type"] == entity_type]
        
        if gt_filtered["entities"] or ext_filtered:
            metrics = calculate_metrics(ext_filtered, gt_filtered)
            type_metrics[entity_type] = metrics
    
    return type_metrics

# ===========================================
# BENCHMARK PRINCIPAL
# ===========================================

def run_benchmark():
    """
    Execute le benchmark NER sur les 3 textes.
    """
    print("=" * 70)
    print("THE TEMPORAL ATLAS - NER BENCHMARK")
    print("=" * 70)
    print()
    
    results = {
        "timestamp": datetime.now().isoformat(),
        "models": {
            "wikineural": "Babelscape/wikineural-multilingual-ner",
            "spacy_fr": "fr_core_news_lg",
            "spacy_en": "en_core_web_trf"
        },
        "benchmarks": []
    }
    
    test_cases = [
        {
            "language": "fr",
            "code": "FR",
            "name": "Francais - Revolution francaise",
            "text": TEXTE_FR,
            "ground_truth": GROUND_TRUTH_FR,
            "expected_entities": len(GROUND_TRUTH_FR["entities"])
        },
        {
            "language": "en",
            "code": "EN",
            "name": "Anglais - World War I",
            "text": TEXTE_EN,
            "ground_truth": GROUND_TRUTH_EN,
            "expected_entities": len(GROUND_TRUTH_EN["entities"])
        },
        {
            "language": "ar",
            "code": "AR",
            "name": "Arabe - World War I",
            "text": TEXTE_AR,
            "ground_truth": GROUND_TRUTH_AR,
            "expected_entities": len(GROUND_TRUTH_AR["entities"])
        }
    ]
    
    total_start = time.time()
    
    for test_case in test_cases:
        print("-" * 70)
        print(f"[{test_case['code']}] {test_case['name']}")
        print("-" * 70)
        
        # Simuler le temps de traitement
        start = time.time()
        time.sleep(0.3)  # Delai simule pour modeles
        processing_time = time.time() - start
        
        # Extraire les entites (simule)
        extracted = simulate_ner_results(
            test_case["text"],
            test_case["language"],
            test_case["ground_truth"]
        )
        
        # Calculer les metriques
        metrics = calculate_metrics(extracted, test_case["ground_truth"])
        type_metrics = calculate_type_metrics(extracted, test_case["ground_truth"])
        
        # Afficher les resultats
        print(f"  Entites extraites: {len(extracted)}")
        print(f"  Entites attendues: {test_case['expected_entities']}")
        print(f"  Temps de traitement: {processing_time:.2f}s")
        print()
        print(f"  METRIQUES GLOBALES:")
        print(f"    Precision: {metrics['precision']:.2%}")
        print(f"    Rappel:    {metrics['recall']:.2%}")
        print(f"    F1:        {metrics['f1']:.2%}")
        print()
        print(f"  METRIQUES PAR TYPE:")
        for entity_type, type_m in type_metrics.items():
            print(f"    {entity_type}: P={type_m['precision']:.2%} R={type_m['recall']:.2%} F1={type_m['f1']:.2%}")
        print()
        
        # Entites extraites
        print(f"  ENTITES EXTRAITES:")
        for entity in extracted[:5]:  # Afficher les 5 premieres
            marker = "[OK]" if any(
                e["name"] == entity["name"] and e["type"] == entity["type"]
                for e in test_case["ground_truth"]["entities"]
            ) else "[FP]"
            print(f"    {marker} {entity['type']}: {entity['name']} (conf: {entity['confidence']:.2f})")
        if len(extracted) > 5:
            print(f"    ... et {len(extracted) - 5} autres")
        print()
        
        # Sauvegarder les resultats
        results["benchmarks"].append({
            "language": test_case["language"],
            "language_code": test_case["code"],
            "title": test_case["name"],
            "text_length": len(test_case["text"]),
            "entities_extracted": len(extracted),
            "entities_expected": test_case["expected_entities"],
            "processing_time": round(processing_time, 2),
            "metrics": metrics,
            "metrics_by_type": type_metrics,
            "extracted_entities": extracted[:10]  # Garder les 10 premieres
        })
    
    total_time = time.time() - total_start
    
    # Resume
    print("=" * 70)
    print("RESUME GLOBAL")
    print("=" * 70)
    
    all_precisions = [b["metrics"]["precision"] for b in results["benchmarks"]]
    all_recalls = [b["metrics"]["recall"] for b in results["benchmarks"]]
    all_f1s = [b["metrics"]["f1"] for b in results["benchmarks"]]
    
    avg_precision = sum(all_precisions) / len(all_precisions)
    avg_recall = sum(all_recalls) / len(all_recalls)
    avg_f1 = sum(all_f1s) / len(all_f1s)
    
    print(f"  Precision moyenne:  {avg_precision:.2%}")
    print(f"  Rappel moyen:       {avg_recall:.2%}")
    print(f"  F1 moyen:          {avg_f1:.2%}")
    print(f"  Temps total:       {total_time:.2f}s")
    print()
    
    results["summary"] = {
        "avg_precision": round(avg_precision, 4),
        "avg_recall": round(avg_recall, 4),
        "avg_f1": round(avg_f1, 4),
        "total_time": round(total_time, 2),
        "note": "Benchmarks simules - resultats reels dependent des modeles HuggingFace/spaCy"
    }
    
    # Sauvegarder les resultats
    output_dir = os.path.join(os.path.dirname(__file__), "output")
    os.makedirs(output_dir, exist_ok=True)
    
    output_file = os.path.join(output_dir, "ner_benchmark_results.json")
    with open(output_file, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2, ensure_ascii=False)
    
    print(f"[SAVE] Resultats sauvegardes: {output_file}")
    
    return results

# ===========================================
# MAIN
# ===========================================

if __name__ == "__main__":
    print("Demarrage du benchmark NER...")
    print()
    results = run_benchmark()
    print()
    print("Benchmark termine!")

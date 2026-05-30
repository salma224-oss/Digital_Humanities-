#!/usr/bin/env python3
"""
Benchmark Temporal Atlas NLP pipeline — Phase 5 performance report.

Usage:
  python scripts/benchmark_pipeline.py --api http://localhost:8000 --runs 5
  python scripts/benchmark_pipeline.py --runs 3 --output benchmark_results.json
"""

from __future__ import annotations

import argparse
import json
import statistics
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx

DEFAULT_TEXT = """
En octobre 732, Charles Martel affronta les forces d'Abd el-Rahman entre Poitiers et Tours.
La victoire des Francs en 732 mit fin à l'expansion omeyyade en Gaule.
"""

SCENARIOS = {
    "short": DEFAULT_TEXT.strip(),
    "medium": DEFAULT_TEXT.strip() * 3,
}


def percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    sorted_v = sorted(values)
    k = (len(sorted_v) - 1) * (p / 100.0)
    f = int(k)
    c = min(f + 1, len(sorted_v) - 1)
    if f == c:
        return sorted_v[f]
    return sorted_v[f] + (sorted_v[c] - sorted_v[f]) * (k - f)


def run_once(client: httpx.Client, api: str, text: str) -> dict:
    t0 = time.perf_counter()
    r = client.post(
        f"{api.rstrip('/')}/api/v1/process",
        json={"text": text, "language": "fr", "options": {"geocode": True, "extract_relations": True}},
        timeout=180.0,
    )
    elapsed = time.perf_counter() - t0
    r.raise_for_status()
    body = r.json()
    times = body.get("processingTimes") or body.get("processing_times") or {}
    return {
        "total_s": elapsed,
        "server_times": times,
        "entity_count": len(body.get("entities") or []),
        "relation_count": len(body.get("relations") or []),
        "node_count": len((body.get("graph") or {}).get("nodes") or []),
    }


def benchmark_scenario(client: httpx.Client, api: str, name: str, text: str, runs: int) -> dict:
    totals: list[float] = []
    samples: list[dict] = []
    for _ in range(runs):
        sample = run_once(client, api, text)
        totals.append(sample["total_s"])
        samples.append(sample)
        time.sleep(0.5)

    return {
        "scenario": name,
        "chars": len(text),
        "runs": runs,
        "total_s": {
            "min": min(totals),
            "max": max(totals),
            "mean": statistics.mean(totals),
            "p50": percentile(totals, 50),
            "p95": percentile(totals, 95),
        },
        "last_sample": samples[-1],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark Temporal Atlas /process")
    parser.add_argument("--api", default="http://localhost:8000", help="NLP API base URL")
    parser.add_argument("--runs", type=int, default=3, help="Runs per scenario")
    parser.add_argument("--scenarios", default="short,medium", help="Comma-separated: short,medium")
    parser.add_argument("--output", default="benchmark_results.json", help="JSON output path")
    args = parser.parse_args()

    selected = [s.strip() for s in args.scenarios.split(",") if s.strip()]
    results = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "api": args.api,
        "runs_per_scenario": args.runs,
        "scenarios": [],
    }

    with httpx.Client() as client:
        health = client.get(f"{args.api.rstrip('/')}/health", timeout=10.0)
        health.raise_for_status()

        for name in selected:
            if name not in SCENARIOS:
                print(f"Unknown scenario: {name}")
                continue
            print(f"Benchmarking '{name}' ({args.runs} runs)...")
            results["scenarios"].append(
                benchmark_scenario(client, args.api, name, SCENARIOS[name], args.runs)
            )

    out = Path(args.output)
    out.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(f"Wrote {out.resolve()}")
    for s in results["scenarios"]:
        p95 = s["total_s"]["p95"]
        print(f"  {s['scenario']}: P95={p95:.2f}s entities={s['last_sample']['entity_count']}")


if __name__ == "__main__":
    main()

# Loopify — backend

FastAPI + SQLAlchemy + SQLite. Python 3.11+.

## Running locally

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# optional: load the regional demo scenario (Malatya, Turkey)
python -m app.seed_data

uvicorn app.main:app --reload --port 8000
```

API docs (Swagger UI) are then available at `http://localhost:8000/docs`.

## Architecture

- `app/models.py` — SQLAlchemy ORM models: `Business`, `Material` (supply),
  `MaterialNeed` (demand), `Match`
- `app/taxonomy.py` — the rule-based category compatibility map that gates
  which (material, need) pairs are even considered
- `app/matching.py` — the hybrid matching engine: rule filtering, semantic
  similarity (sentence-transformers, with an automatic TF-IDF fallback if the
  model can't be downloaded), proximity, and quantity fit, combined into one
  ranked score
- `app/impact.py` — distance, transport cost, disposal cost avoided, and net
  CO2e saved, all with documented assumptions
- `app/routers/` — the REST API (businesses, materials, needs, matches)
- `app/seed_data.py` — a realistic regional demo scenario with three
  industrial-symbiosis pairs (wood, metal, textile)

## Notes on the matching engine

`semantic_similarity()` loads `all-MiniLM-L6-v2` (sentence-transformers) on
first use. If it can't be downloaded (no network access to Hugging Face at
that moment), it falls back to a TF-IDF-based cosine similarity automatically
— logged once, not retried per request — so the rest of the platform keeps
working end to end rather than failing on a single external dependency.

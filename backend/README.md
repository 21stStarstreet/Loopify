# Loopify backend

FastAPI, SQLAlchemy, SQLite. Python 3.10+.

## Running locally

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

python -m app.seed_data          # load the Malatya demo scenario
uvicorn app.main:app --reload    # API docs at http://localhost:8000/docs
```

The first run downloads the multilingual embedding model in the background.
Until it is ready the API serves scores from the TF-IDF backend;
`GET /health` shows which backend is active. `python -m app.seed_data` waits
for the model so the demo data is scored with embeddings when possible.

Environment variables:

- `LOOPIFY_DISABLE_EMBEDDINGS=1` runs fully offline on the TF-IDF backend.
- `LOOPIFY_DATABASE_URL` points at another database (default
  `sqlite:///./loopify.db`).

If you pull a version with schema changes, re-run `python -m app.seed_data`
to recreate the database.

## Key endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/needs/{id}/find-matches` | rank materials for a need |
| POST | `/materials/{id}/find-matches` | rank open needs for a material |
| GET | `/needs/{id}/screening` | every listing checked against a need, with verdicts |
| PATCH | `/matches/{id}/status` | proposed, accepted, completed, declined |
| GET | `/matches/summary/impact` | potential, committed and realized impact |
| GET | `/matches/summary/methodology` | factors, sources, success metrics, limitations |
| GET | `/materials/?category=&q=&business_id=` | browse and search supply |

## Tests and benchmark

```bash
pip install -r requirements-dev.txt
pytest
python -m app.evaluate
```

See the root README for how matching and impact accounting work.

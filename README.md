<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/loopify-wordmark-dark.png">
    <img src="brand/loopify-wordmark-light.png" alt="Loopify" width="340">
  </picture>
</h1>

**One business's waste is another business's raw material. Loopify finds the match.**

Loopify is an industrial-symbiosis platform for small and mid-sized
manufacturers. A business lists the surplus it would otherwise pay to throw
away (wood offcuts, fabric scraps, metal shavings, fruit pulp, cardboard,
rubble) and Loopify finds nearby businesses that can use it as an input,
ranks the options, explains every decision, and quantifies the tons, CO2e and
money saved.

Built for [Arbiter Hacks V1](https://arbiter-hacks-v1.devpost.com), Theme
Track: **Rethinking Waste**.

---

## The waste problem

Household recycling gets most of the attention, but industrial and commercial
waste is where the volume is. Factories and workshops produce clean,
predictable, often single-material surplus every day. Much of it is landfilled
or burned, not because it has no value, but because the business that could
use it is invisible: a sawmill doesn't know which furniture workshop wants its
oak offcuts, and an apricot packer doesn't know that an activated-carbon maker
across the industrial zone would take its pit shells.

Industrial symbiosis (one company's waste becoming another's feedstock) is a
proven model, but today it depends on chance, personal networks, or
consultants. It works best at a regional scale, where short trucking
distances keep the exchange cheap and the climate math positive. That is
exactly where discovery is hardest for small firms.

## What Loopify does

1. **List what you have, or what you need.** Category, condition, quantity,
   location and a free-text description, in the business's own language.
2. **Two-way matching.** Posting a need ranks the materials that could fill
   it; listing a material immediately shows the businesses that could use it.
3. **Explained decisions.** Every proposal comes with plain-language reasons,
   and a screening report shows every listing that was ruled out and why
   (incompatible category, too far, not what the buyer described, weak fit).
4. **Exchange lifecycle.** Proposed, accepted, completed or declined; accepting
   takes both listings off the market so they are not promised twice.
5. **Honest impact accounting.** Tons diverted, net CO2e after transport, and
   disposal cost avoided, split into potential, committed and realized, with
   the methodology and its sources shown next to the numbers.
6. **Map view** of every business and exchange in the region.

## How matching works

```mermaid
flowchart LR
    A[Material listing] --> F{Category\ncompatible?}
    N[Need listing] --> F
    F -- no --> R1[Ruled out:\nincompatible category]
    F -- yes --> D{Within the buyer's\nmax distance?}
    D -- no --> R2[Ruled out:\ntoo far]
    D -- yes --> S[Description fit\nchar n-gram evidence\n+ multilingual embedding]
    S --> G{Enough descriptive\nevidence?}
    G -- no --> R3[Ruled out:\nnot what the buyer needs]
    G -- yes --> P[Score = compatibility x\n0.50 fit + 0.25 proximity\n+ 0.25 quantity fit\nx purity check]
    P --> T{Score above\nthreshold?}
    T -- no --> R4[Ruled out:\nweak fit]
    T -- yes --> M[Proposed match\n+ reasons + impact]
```

- **Category compatibility** (`backend/app/taxonomy.py`) encodes real reuse
  pathways: wood to furniture, biomass or engineered-wood feedstock; textile
  to textile or insulation; metal to foundry input; and so on. Direct reuse
  scores 1.0, cross-category paths less, and the weight multiplies the whole
  score so a cross-category path must be a clearly better fit to outrank a
  direct one.
- **Description fit** is what category can't capture: an activated-carbon
  maker and a biogas plant both post "organic" needs, but one wants hard
  apricot shells and the other wet fruit pulp. Listings are written in
  Turkish, so the lexical signal is character n-gram TF-IDF, which copes
  with Turkish suffixes far better than word-level TF-IDF. A multilingual
  sentence-embedding model (`paraphrase-multilingual-MiniLM-L12-v2`) is
  loaded in the background and blended into the ranking.
- **What we measured about embeddings.** On live screening data from the
  demo region, the embedding model scored topical similarity rather than
  suitability: for a furniture workshop's hardwood need it rated sawdust at
  0.77 and broken pallets at 0.74, while rating a genuinely suitable pair
  (LDPE film for a PE recycler) at only 0.49. No threshold separates those,
  so the embedding does not decide on its own whether a pair is proposed.
  The lexical signal does (it separates all 23 hand-labeled pairs in
  `backend/app/evaluate.py`), and the embedding refines the ranking and
  admits near-paraphrases, such as the same material described in two
  languages.
- **Purity check** (`backend/app/quality.py`): embeddings are weak at negation
  and at small, decisive details. When a buyer asks for clean or unmixed
  input and a listing mentions oil residue or mixed material, the match is
  ranked down and the reason is shown.
- **Regulated streams**: chemical and electronic waste are still matched
  (licensed recovery is the right outcome for them) but every such match is
  flagged as requiring licensed carriers and facilities.

## Measuring success

Every figure is computed per match and aggregated without double counting:

| Metric | Definition |
|---|---|
| Tons diverted | min(quantity offered, quantity needed), converted to metric tons |
| Net CO2e saved | tons x avoided-emissions factor (by category) - tons x km x 0.10 kg CO2e/t-km |
| Disposal cost avoided | tons x typical tipping fee (by category) |
| Needs filled | share of posted needs with an accepted or completed exchange |
| Median exchange distance | of committed exchanges; shorter means more local loops |

Totals are reported three ways:

- **Potential**: a one-to-one allocation of materials to needs. Several
  candidates usually compete for one need, and one material can be proposed to
  several needs, so summing every candidate would count the same tons many
  times. Loopify allocates greedily by score, committed exchanges first, and
  never counts a material or need twice (`backend/app/allocation.py`).
- **Committed**: exchanges both sides accepted.
- **Realized**: exchanges marked completed.

Truck emissions use UK Government (DESNZ/BEIS) GHG conversion factors for an
average-laden diesel HGV (about 0.097-0.114 kg CO2e per tonne-km). Avoided
emissions per category are conservative, order-of-magnitude values informed
by the recycling-versus-landfill differences in the US EPA Waste Reduction
Model (WARM). The full table, sources and limitations are served by
`GET /matches/summary/methodology` and shown on the dashboard. A long haul of
a low-value material correctly comes out net negative.

## The demo scenario: Malatya, Turkey

The seed data is a 33-business scenario around Malatya, built from the
region's real economy: apricot drying and packing (Malatya is the world's
largest dried-apricot producer), sugar beet processing, woodworking and
furniture, textiles and carpet weaving, metal fabrication and casting in the
organized industrial zone, construction, and food retail. All business names
are fictional.

It is designed so the engine's behavior is visible: competing candidates,
listings ruled out for distance or description, a contaminated scrap
listing ranked below a clean one, regulated chemical and e-waste streams, and
a few exchanges already accepted and completed.

## Running it

Requirements: Python 3.9+ (the macOS default works), Node 20+.

```bash
# backend
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m app.seed_data          # first run downloads the embedding model
uvicorn app.main:app --reload    # http://localhost:8000, docs at /docs

# frontend (second terminal)
cd frontend
npm install
npm run dev                      # http://localhost:5173
```

Set `LOOPIFY_DISABLE_EMBEDDINGS=1` to run fully offline on the TF-IDF
backend. `GET /health` reports which backend is active.

## Quality checks

```bash
cd backend
pip install -r requirements-dev.txt
pytest                           # 34 tests: impact math, matching verdicts, allocation, API lifecycle
python -m app.evaluate           # labeled benchmark of the semantic layer on the active backend
```

## Architecture

```
backend/   FastAPI, SQLAlchemy, SQLite (Postgres-ready via LOOPIFY_DATABASE_URL)
  app/taxonomy.py     category reuse pathways, regulated streams
  app/matching.py     filters, semantic backends, calibration, scoring, two-way search
  app/quality.py      purity requirements vs contamination signals
  app/impact.py       distance, transport, disposal and CO2e factors, methodology
  app/allocation.py   one-to-one allocation for honest totals
  app/explain.py      plain-language reasons per match
  app/routers/        REST API
  app/seed_data.py    Malatya scenario
  app/evaluate.py     labeled semantic benchmark
  tests/              pytest suite
frontend/  React, TypeScript, Vite, Tailwind, Leaflet
brand/     logo, wordmark and icon (SVG and PNG)
```

## Limitations and next steps

- Impact figures are pre-exchange estimates; a production version would
  record actual weighbridge tonnage on completion.
- Quantities are matched whole; splitting one large listing across several
  buyers is the next allocation feature.
- Accounts, verified business identities and messaging between the two sides
  are out of scope for the hackathon build.
- Local partners that fit naturally: municipal waste departments, organized
  industrial zone administrations and chambers of industry, which already
  hold the list of businesses that Loopify needs to reach critical mass.

## License

MIT, see [LICENSE](LICENSE).

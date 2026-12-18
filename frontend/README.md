# Loopify frontend

React, TypeScript, Vite, Tailwind CSS, Leaflet.

## Running locally

```bash
npm install
cp .env.local.example .env.local   # optional: VITE_API_BASE, defaults to http://localhost:8000
npm run dev                        # http://localhost:5173
```

The backend (see `../backend`) must be running.

## Tabs

- **Dashboard**: potential, committed and realized impact, needs filled, the
  methodology behind every number, and all matches ranked by fit.
- **Map**: businesses colored by role, exchanges drawn as lines colored by
  status and weighted by tons.
- **Browse materials**: search and filter listed supply.
- **List material**: list surplus and immediately see which open needs it
  could fill.
- **Post a need**: post an input need, get ranked proposals and a screening
  report of what was ruled out and why.
- **My business**: a business's own listings, screening per open need, and
  accept, decline or complete its matches.

## Structure

- `src/api.ts`: typed client for every backend endpoint
- `src/components/MatchCard.tsx`: score breakdown, reasons, quality and
  compliance notes, lifecycle actions
- `src/components/ScreeningPanel.tsx`: verdict for every listing checked
  against a need
- `src/components/MethodologyPanel.tsx`: impact factors, sources, success
  metrics and limitations
- `src/components/MapView.tsx`: Leaflet map
- `src/components/Dashboard.tsx`, `MaterialsBrowser.tsx`, `MaterialForm.tsx`,
  `NeedForm.tsx`, `BusinessView.tsx`, `BusinessPicker.tsx`, `ScoreBar.tsx`

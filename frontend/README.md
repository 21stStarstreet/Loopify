# Loopify — frontend

React + TypeScript + Vite, styled with Tailwind CSS.

## Running locally

```bash
npm install
cp .env.local.example .env.local   # set VITE_API_BASE to the backend URL
npm run dev
```

The dev server runs at `http://localhost:5173` by default and expects the
backend API (see `../backend`) to be running and reachable at the URL set in
`VITE_API_BASE` (defaults to `http://localhost:8000`).

## Structure

- `src/api.ts` — typed client for every backend endpoint
- `src/components/BusinessPicker.tsx` — select an existing business or create one inline
- `src/components/MaterialForm.tsx` — list a surplus/waste material (supply side)
- `src/components/NeedForm.tsx` — post an input need and immediately see ranked matches
- `src/components/Dashboard.tsx` — aggregate impact (CO2e saved, disposal cost avoided) and full match history
- `src/components/MatchCard.tsx` / `ScoreBar.tsx` — match display with the full score breakdown, not just a single number

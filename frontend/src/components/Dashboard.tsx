import { useCallback, useEffect, useState } from 'react'
import { api, type ImpactSummary, type MatchDetail } from '../api'
import MatchCard from './MatchCard'
import MethodologyPanel from './MethodologyPanel'

function StatCard({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-1 text-3xl font-bold ${accent}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  )
}

function fmt(n: number, digits = 0) {
  return n.toLocaleString(undefined, { maximumFractionDigits: digits })
}

function ImpactPanel({ summary }: { summary: ImpactSummary | null }) {
  if (!summary) return null
  const { potential, committed, realized } = summary
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Tons diverted (potential)"
          value={fmt(potential.tons_diverted, 1)}
          sub={`${potential.matches} non-conflicting matches out of ${summary.candidate_matches} candidates`}
          accent="text-slate-800"
        />
        <StatCard
          label="CO2e saved (potential)"
          value={`${fmt(potential.co2e_saved_kg)} kg`}
          sub="net of transport emissions"
          accent="text-emerald-600"
        />
        <StatCard
          label="Disposal cost avoided (potential)"
          value={`$${fmt(potential.disposal_cost_avoided_usd)}`}
          sub={`transport cost $${fmt(potential.transport_cost_usd)}`}
          accent="text-sky-600"
        />
      </div>
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Needs filled</p>
          <p className="mt-1 text-slate-700">
            <span className="font-semibold">{summary.needs_filled}</span> of {summary.needs_posted} posted needs have a
            committed exchange
            {summary.median_committed_distance_km !== null &&
              `, median ${fmt(summary.median_committed_distance_km, 1)} km`}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Committed (accepted + completed)</p>
          <p className="mt-1 text-slate-700">
            <span className="font-semibold">{committed.matches}</span> matches,{' '}
            <span className="font-semibold">{fmt(committed.tons_diverted, 1)} t</span>,{' '}
            <span className="font-semibold text-emerald-700">{fmt(committed.co2e_saved_kg)} kg CO2e</span>
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Realized (completed exchanges)</p>
          <p className="mt-1 text-slate-700">
            <span className="font-semibold">{realized.matches}</span> matches,{' '}
            <span className="font-semibold">{fmt(realized.tons_diverted, 1)} t</span>,{' '}
            <span className="font-semibold text-emerald-700">{fmt(realized.co2e_saved_kg)} kg CO2e</span>
          </p>
        </div>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const [summary, setSummary] = useState<ImpactSummary | null>(null)
  const [matches, setMatches] = useState<MatchDetail[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const refresh = useCallback(() => {
    setLoading(true)
    setLoadError(null)
    return Promise.all([api.impactSummary(), api.listMatches()])
      .then(([s, m]) => {
        setSummary(s)
        setMatches(m)
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Failed to load dashboard'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  function handleStatusChange(updated: MatchDetail) {
    setMatches((prev) => prev.map((m) => (m.id === updated.id ? updated : m)))
    // Impact totals (completed vs. total) depend on status, so refresh them too.
    api.impactSummary().then(setSummary).catch(() => {})
  }

  if (loadError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Couldn't load the dashboard: {loadError}.{' '}
        <button type="button" onClick={refresh} className="font-medium underline">
          Retry
        </button>
      </div>
    )
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Loading...</p>
  }

  return (
    <div className="space-y-6">
      <ImpactPanel summary={summary} />
      <MethodologyPanel />

      <div>
        <h2 className="mb-3 text-sm font-semibold text-slate-700">All matches, ranked by fit</h2>
        {matches.length === 0 ? (
          <p className="text-sm text-slate-500">
            No matches yet. List a material and post a need to see Loopify find a match.
          </p>
        ) : (
          <div className="space-y-3">
            {matches.map((m) => (
              <MatchCard key={m.id} match={m} onStatusChange={handleStatusChange} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

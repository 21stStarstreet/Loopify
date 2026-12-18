import { useCallback, useEffect, useState } from 'react'
import { api, type ImpactSummary, type MatchDetail } from '../api'
import MatchCard from './MatchCard'

function StatCard({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-1 text-3xl font-bold ${accent}`}>{value}</p>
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Matches made" value={String(summary?.total_matches ?? 0)} accent="text-slate-800" />
        <StatCard
          label="CO2e saved"
          value={`${(summary?.total_co2e_saved_kg ?? 0).toLocaleString()} kg`}
          accent="text-emerald-600"
        />
        <StatCard
          label="Disposal cost avoided"
          value={`$${(summary?.total_disposal_cost_avoided_usd ?? 0).toLocaleString()}`}
          accent="text-sky-600"
        />
      </div>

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

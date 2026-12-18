import { useCallback, useEffect, useState } from 'react'
import { api, type ImpactSummary, type ImpactTotals, type MatchDetail, type MatchStatus } from '../api'
import MatchCard, { STATUS_LABEL, STATUS_SWATCH } from './MatchCard'
import MethodologyPanel from './MethodologyPanel'

function fmt(n: number, digits = 0) {
  return n.toLocaleString(undefined, { maximumFractionDigits: digits })
}

function Figure({ children }: { children: React.ReactNode }) {
  return <span className="font-display text-[1.35em] font-bold text-ink">{children}</span>
}

const LEDGER_ROWS: { key: 'potential' | 'committed' | 'realized'; label: string; note: string }[] = [
  { key: 'potential', label: 'Possible now', note: 'best non-conflicting set of proposals' },
  { key: 'committed', label: 'Agreed', note: 'accepted or delivered' },
  { key: 'realized', label: 'Delivered', note: 'material has moved' },
]

function Ledger({ summary }: { summary: ImpactSummary }) {
  const cell = 'px-4 py-3 text-right font-display text-xl font-semibold'
  const head = 'px-4 pb-2 pt-3 text-right text-[13px] font-medium text-ink-soft'
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse">
        <thead>
          <tr className="border-b border-rule">
            <th className="px-4 pb-2 pt-3 text-left text-[13px] font-medium text-ink-soft">Stage</th>
            <th className={head}>Exchanges</th>
            <th className={head}>Tonnes diverted</th>
            <th className={head}>Net CO2e saved</th>
            <th className={head}>Disposal avoided</th>
            <th className={head}>Transport cost</th>
          </tr>
        </thead>
        <tbody>
          {LEDGER_ROWS.map(({ key, label, note }) => {
            const t: ImpactTotals = summary[key]
            return (
              <tr key={key} className="border-b border-rule-soft last:border-b-0">
                <th scope="row" className="px-4 py-3 text-left align-top">
                  <span className="block font-semibold text-ink">{label}</span>
                  <span className="block text-[13px] font-normal text-ink-faint">{note}</span>
                </th>
                <td className={`${cell} text-ink`}>{t.matches}</td>
                <td className={`${cell} text-ink`}>{fmt(t.tons_diverted, 1)}</td>
                <td className={`${cell} text-oxide`}>{fmt(t.co2e_saved_kg)} kg</td>
                <td className={`${cell} text-ink`}>${fmt(t.disposal_cost_avoided_usd)}</td>
                <td className={`${cell} text-ink-soft`}>${fmt(t.transport_cost_usd)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

const FILTERS: (MatchStatus | 'all')[] = ['all', 'proposed', 'accepted', 'completed']

export default function Dashboard() {
  const [summary, setSummary] = useState<ImpactSummary | null>(null)
  const [matches, setMatches] = useState<MatchDetail[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [filter, setFilter] = useState<MatchStatus | 'all'>('all')

  const refresh = useCallback(() => {
    setLoading(true)
    setLoadError(null)
    return Promise.all([api.impactSummary(), api.listMatches()])
      .then(([s, m]) => {
        setSummary(s)
        setMatches(m)
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'unknown error'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  function handleStatusChange(updated: MatchDetail) {
    setMatches((prev) => prev.map((m) => (m.id === updated.id ? updated : m)))
    api.impactSummary().then(setSummary).catch(() => {})
  }

  if (loadError) {
    return (
      <div className="border-l-[3px] border-signal bg-signal-wash px-4 py-3 text-ink">
        The overview could not be loaded ({loadError}). Check that the backend is running on port 8000, then{' '}
        <button type="button" onClick={refresh} className="link">
          try again
        </button>
        .
      </div>
    )
  }

  if (loading || !summary) {
    return <p className="text-ink-soft">Loading the regional ledger.</p>
  }

  const p = summary.potential
  const visible = matches.filter((m) => (filter === 'all' ? m.status !== 'declined' : m.status === filter))

  return (
    <div className="space-y-14">
      <section className="space-y-6">
        <h2 className="max-w-3xl text-[22px] leading-snug text-ink-soft sm:text-[26px]">
          Across {summary.needs_posted} posted needs, <Figure>{p.matches}</Figure> exchanges could keep{' '}
          <Figure>{fmt(p.tons_diverted, 1)} tonnes</Figure> of surplus out of landfill and save{' '}
          <Figure>{fmt(p.co2e_saved_kg / 1000, 1)} t</Figure> of CO2e after transport.
        </h2>

        <Ledger summary={summary} />

        <p className="max-w-3xl text-[15px] leading-relaxed text-ink-soft">
          {summary.needs_filled} of {summary.needs_posted} needs already have an agreed exchange
          {summary.median_committed_distance_km !== null &&
            `, with a median haul of ${fmt(summary.median_committed_distance_km, 1)} km`}
          . {summary.candidate_matches} candidate pairings were proposed in total; when several compete for the
          same need, only one is counted.
        </p>

        <MethodologyPanel />
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-rule pb-3">
          <h2 className="h-section">Exchanges, best fit first</h2>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by status">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
                className={`inline-flex items-center gap-1.5 border px-3 py-1 text-sm font-medium ${
                  filter === f ? 'border-ink bg-ink text-paper' : 'border-rule text-ink hover:border-ink'
                }`}
                style={{ borderRadius: 2 }}
              >
                {f !== 'all' && <span className={`inline-block h-2 w-2 ${STATUS_SWATCH[f]}`} />}
                {f === 'all' ? 'All' : STATUS_LABEL[f]}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <p className="text-ink-soft">
            Nothing here yet. List a material or post a need and Loopify will propose exchanges.
          </p>
        ) : (
          <div className="space-y-4">
            {visible.map((m) => (
              <MatchCard key={m.id} match={m} onStatusChange={handleStatusChange} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

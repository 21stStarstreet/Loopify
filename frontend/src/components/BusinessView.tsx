import { useEffect, useState } from 'react'
import { api, type Business, type Material, type MaterialNeed, type MatchDetail } from '../api'
import MatchCard from './MatchCard'
import ScreeningPanel from './ScreeningPanel'

interface Props {
  businesses: Business[]
}

const LISTING_STATUS_STYLE: Record<string, string> = {
  listed: 'bg-emerald-100 text-emerald-700',
  matched: 'bg-sky-100 text-sky-700',
  claimed: 'bg-slate-200 text-slate-700',
  archived: 'bg-slate-100 text-slate-500',
}

function ListingRow({ label, status, meta }: { label: string; status: string; meta: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-2.5">
      <div>
        <p className="text-sm font-medium text-slate-800">{label}</p>
        <p className="text-xs text-slate-500">{meta}</p>
      </div>
      <span
        className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${LISTING_STATUS_STYLE[status] ?? 'bg-slate-100 text-slate-600'}`}
      >
        {status}
      </span>
    </div>
  )
}

export default function BusinessView({ businesses }: Props) {
  const [businessId, setBusinessId] = useState<number | ''>('')
  const [materials, setMaterials] = useState<Material[]>([])
  const [needs, setNeeds] = useState<MaterialNeed[]>([])
  const [matches, setMatches] = useState<MatchDetail[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!businessId) {
      setMaterials([])
      setNeeds([])
      setMatches([])
      return
    }
    setLoading(true)
    setError(null)
    Promise.all([
      api.listMaterials({ business_id: businessId }),
      api.listNeeds({ business_id: businessId }),
      api.listMatches(),
    ])
      .then(([mats, nds, allMatches]) => {
        setMaterials(mats)
        setNeeds(nds)
        // A match involves this business if it supplied the material or
        // posted the need — either side should be able to act on it.
        setMatches(
          allMatches.filter((m) => m.supplier.id === businessId || m.consumer.id === businessId),
        )
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load business data'))
      .finally(() => setLoading(false))
  }, [businessId])

  function handleStatusChange(updated: MatchDetail) {
    setMatches((prev) => prev.map((m) => (m.id === updated.id ? updated : m)))
  }

  return (
    <div className="space-y-6">
      <div>
        <label className="label">View listings and matches for</label>
        <select
          className="input w-full max-w-sm"
          value={businessId}
          onChange={(e) => setBusinessId(e.target.value ? Number(e.target.value) : '')}
        >
          <option value="">Select a business...</option>
          {businesses.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} — {b.city}
            </option>
          ))}
        </select>
      </div>

      {!businessId ? (
        <p className="text-sm text-slate-500">
          Pick a business above to see what it has listed and the matches it's involved in.
        </p>
      ) : error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>
      ) : loading ? (
        <p className="text-sm text-slate-500">Loading...</p>
      ) : (
        <>
          <div>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Materials offered ({materials.length})</h2>
            {materials.length === 0 ? (
              <p className="text-sm text-slate-500">No materials listed yet.</p>
            ) : (
              <div className="space-y-2">
                {materials.map((m) => (
                  <ListingRow
                    key={m.id}
                    label={`${m.category.replace('_', ' ')}${m.subcategory ? ` · ${m.subcategory}` : ''}`}
                    status={m.status}
                    meta={`${m.quantity_value} ${m.quantity_unit}`}
                  />
                ))}
              </div>
            )}
          </div>

          <div>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Needs posted ({needs.length})</h2>
            {needs.length === 0 ? (
              <p className="text-sm text-slate-500">No needs posted yet.</p>
            ) : (
              <div className="space-y-2">
                {needs.map((n) => (
                  <div key={n.id} className="space-y-1.5">
                    <ListingRow
                      label={`${n.category.replace('_', ' ')}${n.subcategory ? ` · ${n.subcategory}` : ''}`}
                      status={n.status}
                      meta={`${n.quantity_value} ${n.quantity_unit} · within ${n.max_distance_km} km`}
                    />
                    {n.status === 'listed' && <ScreeningPanel needId={n.id} />}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Matches involving this business ({matches.length})</h2>
            {matches.length === 0 ? (
              <p className="text-sm text-slate-500">No matches yet for this business's listings.</p>
            ) : (
              <div className="space-y-3">
                {matches
                  .sort((a, b) => b.final_score - a.final_score)
                  .map((m) => (
                    <MatchCard key={m.id} match={m} onStatusChange={handleStatusChange} />
                  ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

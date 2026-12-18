import { useEffect, useState } from 'react'
import { api, type Business, type Material, type MaterialNeed, type MatchDetail } from '../api'
import MatchCard, { applyMatchUpdate } from './MatchCard'
import ScreeningPanel from './ScreeningPanel'

interface Props {
  businesses: Business[]
}

const LISTING_STATUS: Record<string, { label: string; swatch: string }> = {
  listed: { label: 'Open', swatch: 'bg-copper' },
  matched: { label: 'Promised', swatch: 'bg-ink' },
  claimed: { label: 'Delivered', swatch: 'bg-oxide' },
  archived: { label: 'Archived', swatch: 'bg-rule' },
}

function Status({ status }: { status: string }) {
  const s = LISTING_STATUS[status] ?? { label: status, swatch: 'bg-rule' }
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-ink">
      <span className={`inline-block h-2.5 w-2.5 ${s.swatch}`} />
      {s.label}
    </span>
  )
}

function title(category: string, subcategory?: string | null) {
  return subcategory ?? category.replace('_', ' ')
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
        // Either side of an exchange can act on it.
        setMatches(allMatches.filter((m) => m.supplier.id === businessId || m.consumer.id === businessId))
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'unknown error'))
      .finally(() => setLoading(false))
  }, [businessId])

  function handleStatusChange(updated: MatchDetail) {
    setMatches((prev) => applyMatchUpdate(prev, updated))
  }

  const business = businesses.find((b) => b.id === businessId)

  return (
    <div className="space-y-10">
      <div className="grid gap-4 sm:grid-cols-[1fr_20rem] sm:items-end">
        <div>
          <h2 className="h-section">{business ? business.name : 'My business'}</h2>
          <p className="mt-1 text-ink-soft">
            {business
              ? `${business.sector.replace(/_/g, ' ')}, ${business.region ?? business.city}`
              : 'Choose a business to see its listings and the exchanges it is part of.'}
          </p>
        </div>
        <div>
          <label className="label" htmlFor="bv-business">
            Business
          </label>
          <select
            id="bv-business"
            className="input"
            value={businessId}
            onChange={(e) => setBusinessId(e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">Choose a business</option>
            {businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}, {b.region ?? b.city}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!businessId ? null : error ? (
        <p className="border-l-[3px] border-signal bg-signal-wash px-3 py-2 text-ink">
          This business could not be loaded ({error}).
        </p>
      ) : loading ? (
        <p className="text-ink-soft">Loading listings.</p>
      ) : (
        <>
          <div className="grid gap-8 lg:grid-cols-2">
            <section>
              <h3 className="border-b border-rule pb-2 font-display text-xl font-semibold text-ink">
                Offering ({materials.length})
              </h3>
              {materials.length === 0 ? (
                <p className="pt-3 text-ink-soft">Nothing listed. Use List material to offer surplus.</p>
              ) : (
                <ul>
                  {materials.map((m) => (
                    <li key={m.id} className="flex items-start justify-between gap-4 border-b border-rule-soft py-3">
                      <div className="min-w-0">
                        <p className="font-semibold first-letter:uppercase text-ink">{title(m.category, m.subcategory)}</p>
                        <p className="text-sm text-ink-soft">
                          {m.quantity_value} {m.quantity_unit}
                        </p>
                      </div>
                      <Status status={m.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h3 className="border-b border-rule pb-2 font-display text-xl font-semibold text-ink">
                Looking for ({needs.length})
              </h3>
              {needs.length === 0 ? (
                <p className="pt-3 text-ink-soft">No needs posted. Use Post a need to find local inputs.</p>
              ) : (
                <ul>
                  {needs.map((n) => (
                    <li key={n.id} className="space-y-2 border-b border-rule-soft py-3">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="font-semibold first-letter:uppercase text-ink">{title(n.category, n.subcategory)}</p>
                          <p className="text-sm text-ink-soft">
                            {n.quantity_value} {n.quantity_unit}, from up to {n.max_distance_km} km away
                          </p>
                        </div>
                        <Status status={n.status} />
                      </div>
                      {n.status === 'listed' && <ScreeningPanel needId={n.id} />}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="space-y-4">
            <h3 className="border-b border-rule pb-2 font-display text-xl font-semibold text-ink">
              Exchanges involving {business?.name ?? 'this business'} ({matches.length})
            </h3>
            {matches.length === 0 ? (
              <p className="text-ink-soft">No exchanges yet.</p>
            ) : (
              matches
                .slice()
                .sort((a, b) => b.final_score - a.final_score)
                .map((m) => <MatchCard key={m.id} match={m} onStatusChange={handleStatusChange} />)
            )}
          </section>
        </>
      )}
    </div>
  )
}

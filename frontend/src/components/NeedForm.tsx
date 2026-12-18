import { useState } from 'react'
import { api, MATERIAL_CATEGORIES, type Business, type MatchDetail } from '../api'
import BusinessPicker from './BusinessPicker'
import MatchCard, { applyMatchUpdate } from './MatchCard'
import { UNITS } from './MaterialForm'
import ScreeningPanel from './ScreeningPanel'

interface Props {
  businesses: Business[]
  onBusinessCreated: (b: Business) => void
}

export default function NeedForm({ businesses, onBusinessCreated }: Props) {
  const [businessId, setBusinessId] = useState<number | null>(null)
  const [category, setCategory] = useState(MATERIAL_CATEGORIES[0].value)
  const [subcategory, setSubcategory] = useState('')
  const [description, setDescription] = useState('')
  const [quantityValue, setQuantityValue] = useState('')
  const [quantityUnit, setQuantityUnit] = useState('ton')
  const [maxDistance, setMaxDistance] = useState('100')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [results, setResults] = useState<MatchDetail[] | null>(null)
  const [postedNeedId, setPostedNeedId] = useState<number | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!businessId) return
    setSubmitting(true)
    setError(null)
    setResults(null)
    try {
      const need = await api.createNeed({
        business_id: businessId,
        category,
        subcategory: subcategory || null,
        description,
        quantity_value: parseFloat(quantityValue),
        quantity_unit: quantityUnit,
        max_distance_km: parseFloat(maxDistance),
      })
      await api.findMatches(need.id)
      setPostedNeedId(need.id)
      setResults(await api.listMatches({ need_id: need.id }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'unknown error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,30rem)_1fr]">
      <div>
        <h2 className="h-section">Post a need</h2>
        <p className="mt-1 text-ink-soft">
          Describe an input you buy today. Loopify looks for local surplus that could replace it.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <span className="label">Your business</span>
            <BusinessPicker
              businesses={businesses}
              value={businessId}
              onChange={setBusinessId}
              onCreated={onBusinessCreated}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="n-category">
                Material type
              </label>
              <select
                id="n-category"
                className="input"
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
              >
                {MATERIAL_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="n-distance">
                Furthest you would collect from (km)
              </label>
              <input
                id="n-distance"
                required
                type="number"
                min="1"
                className="input"
                value={maxDistance}
                onChange={(e) => setMaxDistance(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="label" htmlFor="n-sub">
              What exactly do you need <span className="font-normal text-ink-faint">(optional)</span>
            </label>
            <input
              id="n-sub"
              className="input"
              placeholder="Hardwood offcuts, cotton-rich textile"
              value={subcategory}
              onChange={(e) => setSubcategory(e.target.value)}
            />
          </div>

          <div>
            <label className="label" htmlFor="n-desc">
              Description
            </label>
            <textarea
              id="n-desc"
              required
              className="input"
              rows={4}
              placeholder="Type, condition and purity you can accept, and what you will use it for. Write in any language."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-[1fr_10rem] gap-3">
            <div>
              <label className="label" htmlFor="n-qty">
                Quantity needed
              </label>
              <input
                id="n-qty"
                required
                type="number"
                min="0"
                step="any"
                className="input"
                value={quantityValue}
                onChange={(e) => setQuantityValue(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="n-unit">
                Unit
              </label>
              <select id="n-unit" className="input" value={quantityUnit} onChange={(e) => setQuantityUnit(e.target.value)}>
                {UNITS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <p className="border-l-[3px] border-signal bg-signal-wash px-3 py-2 text-sm text-ink">
              The need was not posted ({error}).
            </p>
          )}

          <button type="submit" disabled={submitting || !businessId} className="btn-copper">
            {submitting ? 'Posting and matching' : 'Post need and find suppliers'}
          </button>
          {!businessId && <p className="text-sm text-ink-faint">Choose or add your business first.</p>}
        </form>
      </div>

      <div className="space-y-4 lg:border-l lg:border-rule lg:pl-10">
        {results === null ? (
          <div className="max-w-md text-[15px] leading-relaxed text-ink-soft">
            <h3 className="font-display text-xl font-semibold text-ink">What happens next</h3>
            <p className="mt-2">
              Every listed material in the region is checked against your need. You will see the proposals ranked by fit,
              and a report of everything that was ruled out and why.
            </p>
          </div>
        ) : (
          <>
            <h3 className="font-display text-xl font-semibold text-ink">
              {results.length > 0
                ? `${results.length} ${results.length === 1 ? 'supplier' : 'suppliers'} could fill this need`
                : 'Your need is posted'}
            </h3>
            {results.length === 0 && (
              <p className="max-w-md text-ink-soft">
                Nothing listed in range fits yet. The need stays open, and Loopify will propose suppliers as soon as a
                compatible material is listed.
              </p>
            )}
            {postedNeedId !== null && <ScreeningPanel needId={postedNeedId} />}
            {results
              .slice()
              .sort((a, b) => b.final_score - a.final_score)
              .map((m) => (
                <MatchCard
                  key={m.id}
                  match={m}
                  onStatusChange={(updated) =>
                    setResults((prev) => (prev ? applyMatchUpdate(prev, updated) : prev))
                  }
                />
              ))}
          </>
        )}
      </div>
    </div>
  )
}

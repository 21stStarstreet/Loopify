import { useState } from 'react'
import { api, MATERIAL_CATEGORIES, MATERIAL_CONDITIONS, type Business, type Material, type MatchDetail } from '../api'
import BusinessPicker from './BusinessPicker'
import MatchCard, { applyMatchUpdate } from './MatchCard'

interface Props {
  businesses: Business[]
  onBusinessCreated: (b: Business) => void
  onCreated: (m: Material) => void
}

export const UNITS = [
  { value: 'ton', label: 'tonnes' },
  { value: 'kg', label: 'kg' },
  { value: 'm3', label: 'cubic metres' },
  { value: 'piece', label: 'pieces' },
  { value: 'liter', label: 'litres' },
]

export default function MaterialForm({ businesses, onBusinessCreated, onCreated }: Props) {
  const [businessId, setBusinessId] = useState<number | null>(null)
  const [category, setCategory] = useState(MATERIAL_CATEGORIES[0].value)
  const [subcategory, setSubcategory] = useState('')
  const [description, setDescription] = useState('')
  const [quantityValue, setQuantityValue] = useState('')
  const [quantityUnit, setQuantityUnit] = useState('ton')
  const [condition, setCondition] = useState(MATERIAL_CONDITIONS[0].value)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [listed, setListed] = useState<string | null>(null)
  const [results, setResults] = useState<MatchDetail[] | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!businessId) return
    setSubmitting(true)
    setError(null)
    setListed(null)
    setResults(null)
    try {
      const material = await api.createMaterial({
        business_id: businessId,
        category,
        subcategory: subcategory || null,
        description,
        quantity_value: parseFloat(quantityValue),
        quantity_unit: quantityUnit,
        condition,
      })
      onCreated(material)
      // Supply-side matching: show right away which open needs this
      // material could fill, instead of waiting for a buyer to search.
      await api.findNeedsForMaterial(material.id)
      setResults(await api.listMatches({ material_id: material.id }))
      setListed(material.subcategory ?? material.category.replace('_', ' '))
      setSubcategory('')
      setDescription('')
      setQuantityValue('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'unknown error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,30rem)_1fr]">
      <div>
        <h2 className="h-section">List a material</h2>
        <p className="mt-1 text-ink-soft">
          Describe surplus you would otherwise pay to dispose of. Loopify checks it against every open need in range.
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
              <label className="label" htmlFor="m-category">
                Material type
              </label>
              <select
                id="m-category"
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
              <label className="label" htmlFor="m-condition">
                Condition
              </label>
              <select
                id="m-condition"
                className="input"
                value={condition}
                onChange={(e) => setCondition(e.target.value as typeof condition)}
              >
                {MATERIAL_CONDITIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="label" htmlFor="m-sub">
              What exactly is it <span className="font-normal text-ink-faint">(optional)</span>
            </label>
            <input
              id="m-sub"
              className="input"
              placeholder="Oak offcuts, stainless steel shavings"
              value={subcategory}
              onChange={(e) => setSubcategory(e.target.value)}
            />
          </div>

          <div>
            <label className="label" htmlFor="m-desc">
              Description
            </label>
            <textarea
              id="m-desc"
              required
              className="input"
              rows={4}
              placeholder="Size, moisture, purity, packaging, what it would be good for. Write in any language."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-[1fr_10rem] gap-3">
            <div>
              <label className="label" htmlFor="m-qty">
                Quantity available
              </label>
              <input
                id="m-qty"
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
              <label className="label" htmlFor="m-unit">
                Unit
              </label>
              <select id="m-unit" className="input" value={quantityUnit} onChange={(e) => setQuantityUnit(e.target.value)}>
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
              The material was not listed ({error}).
            </p>
          )}

          <button type="submit" disabled={submitting || !businessId} className="btn-copper">
            {submitting ? 'Listing and matching' : 'List material and find buyers'}
          </button>
          {!businessId && <p className="text-sm text-ink-faint">Choose or add your business first.</p>}
        </form>
      </div>

      <div className="space-y-4 lg:border-l lg:border-rule lg:pl-10">
        {results === null ? (
          <div className="max-w-md text-[15px] leading-relaxed text-ink-soft">
            <h3 className="font-display text-xl font-semibold text-ink">What happens next</h3>
            <p className="mt-2">
              Every open need is screened for a compatible material type, the buyer's distance limit and how well your
              description fits what they asked for. Matches appear here, ranked, with the tonnes and CO2e they would save.
            </p>
          </div>
        ) : (
          <>
            <h3 className="font-display text-xl font-semibold text-ink">
              {results.length > 0
                ? `${results.length} ${results.length === 1 ? 'business' : 'businesses'} could use your ${listed}`
                : `Your ${listed} is listed`}
            </h3>
            {results.length === 0 && (
              <p className="max-w-md text-ink-soft">
                No open need fits it yet. It stays listed, and Loopify will propose it as soon as a compatible business
                in range posts a need.
              </p>
            )}
            {results.map((m) => (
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

import { useState } from 'react'
import { api, MATERIAL_CATEGORIES, type Business, type MatchDetail } from '../api'
import BusinessPicker from './BusinessPicker'
import MatchCard from './MatchCard'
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
      setError(err instanceof Error ? err.message : 'Failed to find matches')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-xl space-y-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Your business</label>
          <BusinessPicker
            businesses={businesses}
            value={businessId}
            onChange={setBusinessId}
            onCreated={onBusinessCreated}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Category needed</label>
            <select className="input w-full" value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
              {MATERIAL_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Max distance (km)</label>
            <input
              required
              type="number"
              className="input w-full"
              value={maxDistance}
              onChange={(e) => setMaxDistance(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="label">Subcategory (optional)</label>
          <input
            className="input w-full"
            placeholder="e.g. hardwood offcuts, cotton-based textile"
            value={subcategory}
            onChange={(e) => setSubcategory(e.target.value)}
          />
        </div>

        <div>
          <label className="label">What are you looking for?</label>
          <textarea
            required
            className="input w-full"
            rows={3}
            placeholder="Describe what you need as an input: specific type, condition, intended use..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Quantity needed</label>
            <input
              required
              type="number"
              step="any"
              className="input w-full"
              value={quantityValue}
              onChange={(e) => setQuantityValue(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Unit</label>
            <select className="input w-full" value={quantityUnit} onChange={(e) => setQuantityUnit(e.target.value)}>
              <option value="ton">ton</option>
              <option value="kg">kg</option>
              <option value="m3">m³</option>
              <option value="piece">piece</option>
              <option value="liter">liter</option>
            </select>
          </div>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={submitting || !businessId}
          className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {submitting ? 'Finding matches...' : 'Post need & find matches'}
        </button>
      </form>

      {results !== null && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-700">
            {results.length > 0 ? `${results.length} match(es) found` : 'No matches found yet'}
          </h3>
          {results.length === 0 && (
            <p className="text-sm text-slate-500">
              No compatible, in-range material is listed yet for this need. As more businesses
              list materials, Loopify will find them automatically.
            </p>
          )}
          {postedNeedId !== null && <ScreeningPanel needId={postedNeedId} />}
          {results
            .sort((a, b) => b.final_score - a.final_score)
            .map((m) => (
              <MatchCard
                key={m.id}
                match={m}
                onStatusChange={(updated) =>
                  setResults((prev) => prev?.map((r) => (r.id === updated.id ? updated : r)) ?? prev)
                }
              />
            ))}
        </div>
      )}
    </div>
  )
}

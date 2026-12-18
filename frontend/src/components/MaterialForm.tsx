import { useState } from 'react'
import { api, MATERIAL_CATEGORIES, MATERIAL_CONDITIONS, type Business, type Material, type MatchDetail } from '../api'
import BusinessPicker from './BusinessPicker'
import MatchCard from './MatchCard'

interface Props {
  businesses: Business[]
  onBusinessCreated: (b: Business) => void
  onCreated: (m: Material) => void
}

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
  const [success, setSuccess] = useState(false)
  const [results, setResults] = useState<MatchDetail[] | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!businessId) return
    setSubmitting(true)
    setError(null)
    setSuccess(false)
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
      const forMaterial = await api.listMatches({ material_id: material.id })
      setResults(forMaterial)
      setSuccess(true)
      setSubcategory('')
      setDescription('')
      setQuantityValue('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to list material')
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
          <label className="label">Category</label>
          <select className="input w-full" value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
            {MATERIAL_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Condition</label>
          <select className="input w-full" value={condition} onChange={(e) => setCondition(e.target.value as typeof condition)}>
            {MATERIAL_CONDITIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="label">Subcategory (optional)</label>
        <input
          className="input w-full"
          placeholder="e.g. oak offcuts, stainless steel shavings"
          value={subcategory}
          onChange={(e) => setSubcategory(e.target.value)}
        />
      </div>

      <div>
        <label className="label">Description</label>
        <textarea
          required
          className="input w-full"
          rows={3}
          placeholder="Describe the material: condition, typical size, what it would be good for..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Quantity</label>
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
      {success && <p className="text-sm text-emerald-700">Material listed and matched against open needs.</p>}

      <button
        type="submit"
        disabled={submitting || !businessId}
        className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        {submitting ? 'Listing...' : 'List material'}
      </button>
    </form>

      {results !== null && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-700">
            {results.length > 0
              ? `${results.length} business(es) could use this material`
              : 'No open need fits this material yet'}
          </h3>
          {results.length === 0 && (
            <p className="text-sm text-slate-500">
              It stays listed: as soon as a compatible business within range posts a need,
              Loopify will propose this material to them.
            </p>
          )}
          {results.map((m) => (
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

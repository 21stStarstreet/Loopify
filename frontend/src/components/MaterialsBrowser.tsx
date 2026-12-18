import { useEffect, useState } from 'react'
import { api, MATERIAL_CATEGORIES, type Business, type Material, type MaterialCategory } from '../api'

interface Props {
  businesses: Business[]
}

const CONDITION_LABEL: Record<string, string> = {
  offcut: 'Offcut',
  scrap: 'Scrap',
  surplus_new: 'Surplus / new',
  used_functional: 'Used, functional',
}

export default function MaterialsBrowser({ businesses }: Props) {
  const [materials, setMaterials] = useState<Material[]>([])
  const [category, setCategory] = useState<MaterialCategory | ''>('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    const handle = setTimeout(() => {
      api
        .listMaterials({ status: 'listed', category: category || undefined, q: search || undefined })
        .then(setMaterials)
        .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load materials'))
        .finally(() => setLoading(false))
    }, 250) // debounce free-text search so every keystroke doesn't fire a request
    return () => clearTimeout(handle)
  }, [category, search])

  function businessFor(id: number) {
    return businesses.find((b) => b.id === id)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <select
          className="input"
          value={category}
          onChange={(e) => setCategory(e.target.value as MaterialCategory | '')}
        >
          <option value="">All categories</option>
          {MATERIAL_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <input
          className="input flex-1 min-w-[200px]"
          placeholder="Search description or subcategory..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading...</p>
      ) : materials.length === 0 ? (
        <p className="text-sm text-slate-500">
          No listed materials match this filter yet. Try a different category or clear the search.
        </p>
      ) : (
        <div className="space-y-2">
          {materials.map((m) => {
            const business = businessFor(m.business_id)
            return (
              <div key={m.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {business ? `${business.name} — ${business.city}` : `Business #${m.business_id}`}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {[m.category.replace('_', ' '), m.subcategory, CONDITION_LABEL[m.condition]]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-sm font-medium text-slate-700">
                    {m.quantity_value} {m.quantity_unit}
                  </div>
                </div>
                <p className="mt-2 text-sm text-slate-600">{m.description}</p>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

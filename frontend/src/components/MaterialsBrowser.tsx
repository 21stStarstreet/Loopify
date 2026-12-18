import { useEffect, useState } from 'react'
import { api, MATERIAL_CATEGORIES, type Business, type Material, type MaterialCategory } from '../api'

interface Props {
  businesses: Business[]
}

const CONDITION_LABEL: Record<string, string> = {
  offcut: 'Clean offcut',
  scrap: 'Process scrap',
  surplus_new: 'Unused surplus',
  used_functional: 'Used, still sound',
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
        .catch((err) => setError(err instanceof Error ? err.message : 'unknown error'))
        .finally(() => setLoading(false))
    }, 250) // debounce free-text search so every keystroke doesn't fire a request
    return () => clearTimeout(handle)
  }, [category, search])

  const byId = new Map(businesses.map((b) => [b.id, b]))

  return (
    <div className="space-y-6">
      <div className="max-w-2xl">
        <h2 className="h-section">Available materials</h2>
        <p className="mt-1 text-ink-soft">Surplus that businesses in the region have listed and not yet promised to anyone.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-[14rem_1fr]">
        <div>
          <label className="label" htmlFor="browse-category">
            Material type
          </label>
          <select
            id="browse-category"
            className="input"
            value={category}
            onChange={(e) => setCategory(e.target.value as MaterialCategory | '')}
          >
            <option value="">All types</option>
            {MATERIAL_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="browse-search">
            Search descriptions
          </label>
          <input
            id="browse-search"
            className="input"
            placeholder="For example: meşe, çelik, karton"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <p className="border-l-[3px] border-signal bg-signal-wash px-3 py-2 text-ink">
          Materials could not be loaded ({error}).
        </p>
      )}

      {loading ? (
        <p className="text-ink-soft">Loading listings.</p>
      ) : materials.length === 0 ? (
        <p className="text-ink-soft">No listed material matches this search. Try another type or clear the search.</p>
      ) : (
        <div className="panel">
          <p className="border-b border-rule px-5 py-2.5 text-sm text-ink-soft">
            {materials.length} {materials.length === 1 ? 'listing' : 'listings'}
          </p>
          <ul>
            {materials.map((m) => {
              const b = byId.get(m.business_id)
              return (
                <li
                  key={m.id}
                  className="grid gap-x-6 gap-y-1 border-b border-rule-soft px-5 py-4 last:border-b-0 sm:grid-cols-[1fr_auto]"
                >
                  <div className="min-w-0">
                    <p className="text-[17px] font-semibold first-letter:uppercase text-ink">
                      {m.subcategory ?? m.category.replace('_', ' ')}
                    </p>
                    <p className="text-sm text-ink-soft">
                      {b ? `${b.name}, ${b.region ?? b.city}` : `Business ${m.business_id}`}
                    </p>
                    <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-ink">{m.description}</p>
                  </div>
                  <div className="sm:text-right">
                    <p className="font-display text-2xl font-bold leading-none text-ink">
                      {m.quantity_value} {m.quantity_unit}
                    </p>
                    <p className="mt-1 text-sm text-ink-soft">{CONDITION_LABEL[m.condition]}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

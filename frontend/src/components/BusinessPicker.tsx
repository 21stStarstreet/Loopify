import { useState } from 'react'
import { api, type Business } from '../api'

interface Props {
  businesses: Business[]
  value: number | null
  onChange: (id: number) => void
  onCreated: (business: Business) => void
}

const emptyForm = {
  name: '',
  sector: '',
  city: '',
  region: '',
  latitude: '',
  longitude: '',
  contact_email: '',
}

export default function BusinessPicker({ businesses, value, onChange, onCreated }: Props) {
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const business = await api.createBusiness({
        name: form.name,
        sector: form.sector,
        city: form.city,
        region: form.region || null,
        latitude: parseFloat(form.latitude),
        longitude: parseFloat(form.longitude),
        contact_email: form.contact_email || null,
      })
      onCreated(business)
      onChange(business.id)
      setForm(emptyForm)
      setCreating(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create business')
    } finally {
      setSubmitting(false)
    }
  }

  if (creating) {
    return (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-emerald-900">New business</h4>
          <button
            type="button"
            onClick={() => setCreating(false)}
            className="text-xs text-slate-500 hover:text-slate-700"
          >
            Cancel
          </button>
        </div>
        <form onSubmit={handleCreate} className="grid grid-cols-2 gap-3">
          <input
            required
            placeholder="Business name"
            className="input col-span-2"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            required
            placeholder="Sector (e.g. sawmill, foundry)"
            className="input col-span-2"
            value={form.sector}
            onChange={(e) => setForm({ ...form, sector: e.target.value })}
          />
          <input
            required
            placeholder="City"
            className="input"
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
          />
          <input
            placeholder="Region (optional)"
            className="input"
            value={form.region}
            onChange={(e) => setForm({ ...form, region: e.target.value })}
          />
          <input
            required
            type="number"
            step="any"
            placeholder="Latitude"
            className="input"
            value={form.latitude}
            onChange={(e) => setForm({ ...form, latitude: e.target.value })}
          />
          <input
            required
            type="number"
            step="any"
            placeholder="Longitude"
            className="input"
            value={form.longitude}
            onChange={(e) => setForm({ ...form, longitude: e.target.value })}
          />
          <input
            type="email"
            placeholder="Contact email (optional)"
            className="input col-span-2"
            value={form.contact_email}
            onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
          />
          {error && <p className="col-span-2 text-xs text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="col-span-2 rounded-md bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save business'}
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="flex gap-2">
      <select
        required
        className="input flex-1"
        value={value ?? ''}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        <option value="" disabled>
          Select a business...
        </option>
        {businesses.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name} — {b.city}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => setCreating(true)}
        className="whitespace-nowrap rounded-md border border-emerald-300 px-3 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50"
      >
        + New
      </button>
    </div>
  )
}

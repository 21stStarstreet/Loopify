import { useState } from 'react'
import { api, type Business } from '../api'
import LocationPicker, { type PickedLocation } from './LocationPicker'

interface Props {
  businesses: Business[]
  value: number | null
  onChange: (id: number) => void
  onCreated: (business: Business) => void
}

const emptyForm = {
  name: '',
  sector: '',
  city: 'Malatya',
  region: '',
  contact_email: '',
}

export default function BusinessPicker({ businesses, value, onChange, onCreated }: Props) {
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [location, setLocation] = useState<PickedLocation | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleCreate() {
    if (!location) return
    setSubmitting(true)
    setError(null)
    try {
      const business = await api.createBusiness({
        name: form.name,
        sector: form.sector,
        city: form.city,
        region: form.region || null,
        latitude: location.latitude,
        longitude: location.longitude,
        contact_email: form.contact_email || null,
      })
      onCreated(business)
      onChange(business.id)
      setForm(emptyForm)
      setLocation(null)
      setCreating(false)
    } catch (err) {
      setError(`The business was not saved (${err instanceof Error ? err.message : 'unknown error'}).`)
    } finally {
      setSubmitting(false)
    }
  }

  const field = (key: keyof typeof form, label: string, opts: { type?: string; required?: boolean; wide?: boolean; placeholder?: string } = {}) => (
    <div className={opts.wide ? 'sm:col-span-2' : ''}>
      <label className="label" htmlFor={`new-business-${key}`}>
        {label}
        {!opts.required && <span className="font-normal text-ink-faint"> (optional)</span>}
      </label>
      <input
        id={`new-business-${key}`}
        type={opts.type ?? 'text'}
        step={opts.type === 'number' ? 'any' : undefined}
        placeholder={opts.placeholder}
        className="input"
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </div>
  )

  if (creating) {
    // Rendered inside the listing form, so this is a fieldset with its own
    // button rather than a nested <form> (which HTML does not allow).
    return (
      <fieldset className="border border-rule bg-concrete/40 p-4">
        <legend className="px-1 font-display text-lg font-semibold text-ink">New business</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {field('name', 'Business name', { required: true, wide: true })}
          {field('sector', 'What the business does', { required: true, wide: true, placeholder: 'Sawmill, foundry, bakery' })}
          {field('city', 'City', { required: true })}
          {field('region', 'District')}
          <div className="sm:col-span-2">
            <span className="label">Location</span>
            <LocationPicker
              value={location}
              onChange={(loc, district) => {
                setLocation(loc)
                if (district) setForm((f) => ({ ...f, region: district, city: 'Malatya' }))
              }}
            />
          </div>
          {field('contact_email', 'Contact email', { type: 'email', wide: true })}
        </div>
        {error && <p className="mt-3 text-sm text-signal">{error}</p>}
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            disabled={submitting || !form.name || !form.sector || !form.city || !location}
            onClick={handleCreate}
            className="btn-copper"
          >
            {submitting ? 'Saving business' : 'Save business'}
          </button>
          <button type="button" onClick={() => setCreating(false)} className="btn-quiet">
            Cancel
          </button>
        </div>
      </fieldset>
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
          Choose your business
        </option>
        {businesses.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}, {b.region ?? b.city}
          </option>
        ))}
      </select>
      <button type="button" onClick={() => setCreating(true)} className="btn-quiet whitespace-nowrap">
        Add a business
      </button>
    </div>
  )
}

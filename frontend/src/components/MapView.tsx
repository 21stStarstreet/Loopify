import { useEffect, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, Tooltip } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { api, type Business, type MatchDetail, type MatchStatus } from '../api'

interface Props {
  businesses: Business[]
}

const LINE_COLOR: Record<MatchStatus, string> = {
  proposed: '#94a3b8',
  accepted: '#0284c7',
  completed: '#059669',
  declined: '#fca5a5',
}

type Role = 'supplier' | 'consumer' | 'both' | 'idle'

const ROLE_COLOR: Record<Role, string> = {
  supplier: '#f59e0b',
  consumer: '#6366f1',
  both: '#10b981',
  idle: '#cbd5e1',
}

const ROLE_LABEL: Record<Role, string> = {
  supplier: 'Offers material',
  consumer: 'Needs material',
  both: 'Offers and needs',
  idle: 'No active match',
}

/**
 * Industrial symbiosis is geographic: short distances are what make an
 * exchange worth it. The map shows every business and every match as a
 * line, colored by lifecycle status and weighted by tons moved.
 */
export default function MapView({ businesses }: Props) {
  const [matches, setMatches] = useState<MatchDetail[]>([])
  const [error, setError] = useState<string | null>(null)
  const [showProposed, setShowProposed] = useState(true)

  useEffect(() => {
    api
      .listMatches()
      .then(setMatches)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load matches'))
  }, [])

  const roles = useMemo(() => {
    const r = new Map<number, Role>()
    for (const m of matches) {
      if (m.status === 'declined') continue
      const s = r.get(m.supplier.id)
      r.set(m.supplier.id, s === 'consumer' || s === 'both' ? 'both' : 'supplier')
      const c = r.get(m.consumer.id)
      r.set(m.consumer.id, c === 'supplier' || c === 'both' ? 'both' : 'consumer')
    }
    return r
  }, [matches])

  const visible = matches.filter(
    (m) => m.status !== 'declined' && (showProposed || m.status !== 'proposed'),
  )

  if (businesses.length === 0) {
    return <p className="text-sm text-slate-500">No businesses yet.</p>
  }

  const center: [number, number] = [
    businesses.reduce((s, b) => s + b.latitude, 0) / businesses.length,
    businesses.reduce((s, b) => s + b.longitude, 0) / businesses.length,
  ]

  return (
    <div className="space-y-3">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
        {(Object.keys(ROLE_LABEL) as Role[]).map((role) => (
          <span key={role} className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full" style={{ background: ROLE_COLOR[role] }} />
            {ROLE_LABEL[role]}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-5" style={{ background: LINE_COLOR.completed }} /> Completed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-5" style={{ background: LINE_COLOR.accepted }} /> Accepted
        </span>
        <label className="ml-auto flex items-center gap-1.5">
          <input type="checkbox" checked={showProposed} onChange={(e) => setShowProposed(e.target.checked)} />
          Show proposed matches
        </label>
      </div>

      <div className="h-[520px] overflow-hidden rounded-xl border border-slate-200 shadow-sm">
        <MapContainer center={center} zoom={10} scrollWheelZoom className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {visible.map((m) => (
            <Polyline
              key={m.id}
              positions={[
                [m.supplier.latitude, m.supplier.longitude],
                [m.consumer.latitude, m.consumer.longitude],
              ]}
              pathOptions={{
                color: LINE_COLOR[m.status],
                weight: Math.min(8, 2 + Math.log2(1 + m.tons_diverted)),
                opacity: m.status === 'proposed' ? 0.55 : 0.9,
                dashArray: m.status === 'proposed' ? '6 6' : undefined,
              }}
            >
              <Tooltip sticky>
                <div className="text-xs">
                  <strong>
                    {m.supplier.name} → {m.consumer.name}
                  </strong>
                  <br />
                  {m.material.subcategory ?? m.material.category} · {m.distance_km} km · fit{' '}
                  {Math.round(m.final_score * 100)}
                  <br />
                  {m.tons_diverted} t diverted · {Math.round(m.estimated_co2e_saved_kg).toLocaleString()} kg CO2e ·{' '}
                  {m.status}
                </div>
              </Tooltip>
            </Polyline>
          ))}

          {businesses.map((b) => {
            const role = roles.get(b.id) ?? 'idle'
            return (
              <CircleMarker
                key={b.id}
                center={[b.latitude, b.longitude]}
                radius={role === 'idle' ? 5 : 8}
                pathOptions={{ color: '#ffffff', weight: 2, fillColor: ROLE_COLOR[role], fillOpacity: 1 }}
              >
                <Popup>
                  <div className="text-xs">
                    <strong>{b.name}</strong>
                    <br />
                    {b.sector.replace(/_/g, ' ')} · {b.region ?? b.city}
                    <br />
                    {ROLE_LABEL[role]}
                  </div>
                </Popup>
              </CircleMarker>
            )
          })}
        </MapContainer>
      </div>
    </div>
  )
}

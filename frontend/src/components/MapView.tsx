import { useEffect, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, Tooltip } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { api, type Business, type MatchDetail, type MatchStatus } from '../api'
import { fmt } from '../format'

interface Props {
  businesses: Business[]
}

const LINE_COLOR: Record<MatchStatus, string> = {
  proposed: '#e8912d',
  accepted: '#1e3442',
  completed: '#2e7a68',
  declined: '#c4c8c1',
}

type Role = 'supplier' | 'consumer' | 'both' | 'idle'

const ROLE_STYLE: Record<Role, { fill: string; stroke: string }> = {
  supplier: { fill: '#e8912d', stroke: '#1e3442' },
  consumer: { fill: '#fafaf7', stroke: '#1e3442' },
  both: { fill: '#1e3442', stroke: '#1e3442' },
  idle: { fill: '#c4c8c1', stroke: '#7d8a91' },
}

const ROLE_LABEL: Record<Role, string> = {
  supplier: 'Sends material',
  consumer: 'Receives material',
  both: 'Sends and receives',
  idle: 'No exchange yet',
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
    return <p className="text-ink-soft">No businesses yet. Add one from List material or Post a need.</p>
  }

  const center: [number, number] = [
    businesses.reduce((s, b) => s + b.latitude, 0) / businesses.length,
    businesses.reduce((s, b) => s + b.longitude, 0) / businesses.length,
  ]

  return (
    <div className="space-y-5">
      <div className="max-w-2xl">
        <h2 className="h-section">Where material moves</h2>
        <p className="mt-1 text-ink-soft">
          Every business on Loopify and every exchange between them. Line weight grows with the tonnes moved.
        </p>
      </div>
      {error && <p className="text-signal">The exchanges could not be loaded ({error}).</p>}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink">
        {(Object.keys(ROLE_LABEL) as Role[]).map((role) => (
          <span key={role} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3 w-3 rounded-full border"
              style={{ background: ROLE_STYLE[role].fill, borderColor: ROLE_STYLE[role].stroke }}
            />
            {ROLE_LABEL[role]}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-6 border-t-2 border-dashed" style={{ borderColor: LINE_COLOR.proposed }} />
          Proposed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-6 border-t-2" style={{ borderColor: LINE_COLOR.accepted }} />
          Accepted
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-6 border-t-2" style={{ borderColor: LINE_COLOR.completed }} />
          Delivered
        </span>
        <label className="ml-auto inline-flex items-center gap-2 font-medium">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[#1e3442]"
            checked={showProposed}
            onChange={(e) => setShowProposed(e.target.checked)}
          />
          Show proposals
        </label>
      </div>

      <div className="h-[560px] overflow-hidden border border-rule">
        <MapContainer center={center} zoom={10} scrollWheelZoom className="h-full w-full">
          {/* A muted basemap so the exchange lines carry the color. */}
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
            url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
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
                opacity: m.status === 'proposed' ? 0.75 : 0.95,
                dashArray: m.status === 'proposed' ? '6 6' : undefined,
              }}
            >
              <Tooltip sticky>
                <div className="text-xs leading-relaxed">
                  <strong>{m.supplier.name}</strong> to <strong>{m.consumer.name}</strong>
                  <br />
                  {m.material.subcategory ?? m.material.category}, {m.tons_diverted} t over {m.distance_km} km
                  <br />
                  Fit {Math.round(m.final_score * 100)}, saves {fmt(m.estimated_co2e_saved_kg)} kg
                  CO2e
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
                pathOptions={{
                  color: ROLE_STYLE[role].stroke,
                  weight: 2,
                  fillColor: ROLE_STYLE[role].fill,
                  fillOpacity: 1,
                }}
              >
                <Popup>
                  <div className="text-xs">
                    <strong>{b.name}</strong>
                    <br />
                    {b.sector.replace(/_/g, ' ')}, {b.region ?? b.city}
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

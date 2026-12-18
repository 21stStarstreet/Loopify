import { useEffect, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, Tooltip } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { api, type Business, type MatchDetail, type MatchStatus } from '../api'
import { fmt } from '../format'

interface Props {
  businesses: Business[]
}

const LINE_COLOR: Record<MatchStatus, string> = {
  proposed: '#d2693c',
  accepted: '#3b1f0e',
  completed: '#2e7d5b',
  declined: '#e2c3a8',
}

type Role = 'supplier' | 'consumer' | 'both' | 'idle'

const ROLE_STYLE: Record<Role, { fill: string; stroke: string }> = {
  supplier: { fill: '#d2693c', stroke: '#3b1f0e' },
  consumer: { fill: '#fff8f2', stroke: '#3b1f0e' },
  both: { fill: '#3b1f0e', stroke: '#3b1f0e' },
  idle: { fill: '#e2c3a8', stroke: '#9a7b68' },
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
  const [showAllCandidates, setShowAllCandidates] = useState(false)

  useEffect(() => {
    api
      .listMatches()
      .then(setMatches)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load matches'))
  }, [])


  // By default draw every committed exchange plus only the best proposal per
  // need; drawing every candidate turns the map into a tangle.
  const bestProposalPerNeed = useMemo(() => {
    const best = new Map<number, MatchDetail>()
    for (const m of matches) {
      if (m.status !== 'proposed') continue
      const current = best.get(m.need_id)
      if (!current || m.final_score > current.final_score) best.set(m.need_id, m)
    }
    return new Set([...best.values()].map((m) => m.id))
  }, [matches])

  const committedNeeds = new Set(
    matches.filter((m) => m.status === 'accepted' || m.status === 'completed').map((m) => m.need_id),
  )

  const visible = matches.filter((m) => {
    if (m.status === 'declined') return false
    if (m.status !== 'proposed') return true
    if (showAllCandidates) return true
    return bestProposalPerNeed.has(m.id) && !committedNeeds.has(m.need_id)
  })

  // Roles follow what is drawn, so a marker's color always matches its lines.
  const roles = new Map<number, Role>()
  for (const m of visible) {
    const s = roles.get(m.supplier.id)
    roles.set(m.supplier.id, s === 'consumer' || s === 'both' ? 'both' : 'supplier')
    const c = roles.get(m.consumer.id)
    roles.set(m.consumer.id, c === 'supplier' || c === 'both' ? 'both' : 'consumer')
  }

  if (businesses.length === 0) {
    return <p className="text-ink-soft">No businesses yet. Add one from List material or Post a need.</p>
  }

  const bounds: [number, number][] = businesses.map((b) => [b.latitude, b.longitude])

  return (
    <div className="space-y-5">
      <div className="max-w-2xl">
        <h2 className="h-section">Where material moves</h2>
        <p className="mt-1 text-ink-soft">
          Agreed and delivered exchanges, plus the best proposal for each open need. Line weight grows with the
          tonnes moved.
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
          Best proposal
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
            className="h-4 w-4 accent-[#a14e22]"
            checked={showAllCandidates}
            onChange={(e) => setShowAllCandidates(e.target.checked)}
          />
          Show every candidate
        </label>
      </div>

      <div className="h-[560px] overflow-hidden border border-rule">
        <MapContainer bounds={bounds} boundsOptions={{ padding: [30, 30] }} scrollWheelZoom className="loopify-map h-full w-full">
          {/* Standard OSM tiles, desaturated in CSS (.loopify-map) so the
              exchange lines carry the only color on the map. */}
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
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

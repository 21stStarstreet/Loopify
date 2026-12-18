import { useEffect } from 'react'
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { fmt } from '../format'

export interface PickedLocation {
  latitude: number
  longitude: number
}

// Quick picks for the demo region; any other spot is one click on the map.
export const DISTRICTS: { name: string; latitude: number; longitude: number }[] = [
  { name: 'Merkez', latitude: 38.3554, longitude: 38.3095 },
  { name: 'Battalgazi', latitude: 38.4, longitude: 38.36 },
  { name: 'Yeşilyurt', latitude: 38.3, longitude: 38.25 },
  { name: 'Organize Sanayi Bölgesi', latitude: 38.408, longitude: 38.275 },
  { name: 'Akçadağ', latitude: 38.345, longitude: 37.97 },
  { name: 'Yazıhan', latitude: 38.596, longitude: 38.177 },
  { name: 'Doğanşehir', latitude: 38.093, longitude: 37.876 },
]

const MALATYA: [number, number] = [38.36, 38.25]

function ClickToPick({ onPick }: { onPick: (loc: PickedLocation) => void }) {
  useMapEvents({
    click(e) {
      onPick({ latitude: Number(e.latlng.lat.toFixed(5)), longitude: Number(e.latlng.lng.toFixed(5)) })
    },
  })
  return null
}

function FollowValue({ value }: { value: PickedLocation | null }) {
  const map = useMap()
  useEffect(() => {
    if (value) map.panTo([value.latitude, value.longitude])
  }, [map, value])
  return null
}

interface Props {
  value: PickedLocation | null
  onChange: (loc: PickedLocation, district?: string) => void
}

/** Pick where a business is: a district shortcut, or a click on the map. */
export default function LocationPicker({ value, onChange }: Props) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {DISTRICTS.map((d) => (
          <button
            key={d.name}
            type="button"
            onClick={() => onChange({ latitude: d.latitude, longitude: d.longitude }, d.name)}
            className="border border-rule bg-paper px-2.5 py-1 text-sm text-ink hover:border-ink"
            style={{ borderRadius: 2 }}
          >
            {d.name}
          </button>
        ))}
      </div>
      <div className="h-56 overflow-hidden border border-rule">
        <MapContainer center={MALATYA} zoom={9} scrollWheelZoom={false} className="loopify-map h-full w-full cursor-crosshair">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickToPick onPick={(loc) => onChange(loc)} />
          <FollowValue value={value} />
          {value && (
            <CircleMarker
              center={[value.latitude, value.longitude]}
              radius={8}
              pathOptions={{ color: '#3b1f0e', weight: 2, fillColor: '#d2693c', fillOpacity: 1 }}
            />
          )}
        </MapContainer>
      </div>
      <p className="text-sm text-ink-soft">
        {value
          ? `Location set: ${fmt(value.latitude, 4)}, ${fmt(value.longitude, 4)}. Click the map to move it.`
          : 'Choose a district or click the map where the business is.'}
      </p>
    </div>
  )
}

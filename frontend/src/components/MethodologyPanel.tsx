import { useEffect, useState } from 'react'
import { api, type ImpactMethodology } from '../api'

/** How the impact numbers are produced, shown next to the numbers themselves. */
export default function MethodologyPanel() {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<ImpactMethodology | null>(null)

  useEffect(() => {
    if (open && !data) api.methodology().then(setData).catch(() => {})
  }, [open, data])

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-slate-700"
      >
        How these numbers are calculated
        <span className="text-xs text-emerald-700">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && data && (
        <div className="space-y-4 border-t border-slate-100 px-4 py-4 text-sm text-slate-600">
          <p>{data.formula}</p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400">
                <tr>
                  <th className="py-1 pr-4 font-medium uppercase tracking-wide">Category</th>
                  <th className="py-1 pr-4 font-medium uppercase tracking-wide">Avoided kg CO2e / t</th>
                  <th className="py-1 font-medium uppercase tracking-wide">Disposal cost $ / t</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {Object.entries(data.avoided_emissions.factors_kg_co2e_per_ton).map(([cat, kg]) => (
                  <tr key={cat}>
                    <td className="py-1 pr-4 capitalize">{cat.replace('_', ' ')}</td>
                    <td className="py-1 pr-4">{kg}</td>
                    <td className="py-1">{data.disposal_cost.usd_per_ton[cat]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="list-disc space-y-1 pl-4 text-xs">
            <li>
              Transport: {data.transport.emissions_kg_co2e_per_ton_km} kg CO2e and $
              {data.transport.cost_usd_per_ton_km} per ton-km. {data.transport.source}
            </li>
            <li>{data.avoided_emissions.source}</li>
            <li>{data.disposal_cost.source}</li>
            <li>{data.unit_conversion.note}</li>
          </ul>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">How success is measured</p>
              <ul className="list-disc space-y-0.5 pl-4 text-xs">
                {data.success_metrics.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">Limitations</p>
              <ul className="list-disc space-y-0.5 pl-4 text-xs">
                {data.limitations.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

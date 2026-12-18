import { useEffect, useState } from 'react'
import { api, type ImpactMethodology } from '../api'
import { fmt } from '../format'

/** How the impact numbers are produced, shown next to the numbers themselves. */
export default function MethodologyPanel() {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<ImpactMethodology | null>(null)

  useEffect(() => {
    if (open && !data) api.methodology().then(setData).catch(() => {})
  }, [open, data])

  return (
    <div className="border-t border-rule pt-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="link text-[15px]">
        {open ? 'Hide how these numbers are calculated' : 'How these numbers are calculated'}
      </button>

      {open && data && (
        <div className="mt-5 grid gap-8 text-[15px] leading-relaxed text-ink lg:grid-cols-[1fr_minmax(0,22rem)]">
          <div className="space-y-4">
            <p className="max-w-prose">{data.formula}</p>
            <table className="w-full max-w-lg border-collapse text-sm">
              <thead>
                <tr className="border-b border-rule text-ink-soft">
                  <th className="py-1.5 pr-4 text-left font-medium">Material</th>
                  <th className="py-1.5 pr-4 text-right font-medium">Avoided kg CO2e per t</th>
                  <th className="py-1.5 text-right font-medium">Disposal $ per t</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(data.avoided_emissions.factors_kg_co2e_per_ton).map(([cat, kg]) => (
                  <tr key={cat} className="border-b border-rule-soft">
                    <td className="py-1.5 pr-4 capitalize">{cat.replace('_', ' ')}</td>
                    <td className="py-1.5 pr-4 text-right">{fmt(kg)}</td>
                    <td className="py-1.5 text-right">{data.disposal_cost.usd_per_ton[cat]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="max-w-prose text-sm text-ink-soft">
              Trucking: {data.transport.emissions_kg_co2e_per_ton_km} kg CO2e and ${data.transport.cost_usd_per_ton_km}{' '}
              per tonne-km. {data.transport.source} {data.avoided_emissions.source} {data.disposal_cost.source}{' '}
              {data.unit_conversion.note}
            </p>
          </div>

          <div className="space-y-6 lg:border-l lg:border-rule lg:pl-8">
            <div>
              <h3 className="font-display text-lg font-semibold">How success is measured</h3>
              <ul className="mt-2 space-y-1.5 text-sm">
                {data.success_metrics.map((m) => (
                  <li key={m} className="flex gap-2.5">
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 bg-oxide" aria-hidden="true" />
                    {m}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-display text-lg font-semibold">Limitations</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-ink-soft">
                {data.limitations.map((l) => (
                  <li key={l} className="flex gap-2.5">
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 bg-ink-faint" aria-hidden="true" />
                    {l}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

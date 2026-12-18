import { useEffect, useState } from 'react'
import { api, type ScreeningCode, type ScreeningReport } from '../api'

const CODE_LABEL: Record<ScreeningCode, string> = {
  match: 'Proposed',
  weak_fit: 'Weak overall fit',
  description_mismatch: 'Not what the buyer needs',
  out_of_range: 'Too far away',
  incompatible_category: 'Incompatible category',
}

const CODE_STYLE: Record<ScreeningCode, string> = {
  match: 'bg-emerald-100 text-emerald-700',
  weak_fit: 'bg-amber-100 text-amber-700',
  description_mismatch: 'bg-orange-100 text-orange-700',
  out_of_range: 'bg-sky-100 text-sky-700',
  incompatible_category: 'bg-slate-100 text-slate-500',
}

/**
 * Shows every listed material that was checked against a need and the
 * verdict for each: what was proposed and, just as important, what was
 * ruled out and why.
 */
export default function ScreeningPanel({ needId, refreshKey = 0 }: { needId: number; refreshKey?: number }) {
  const [report, setReport] = useState<ScreeningReport | null>(null)
  const [open, setOpen] = useState(false)
  const [showIncompatible, setShowIncompatible] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setError(null)
    api
      .screening(needId)
      .then(setReport)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load screening'))
  }, [needId, refreshKey])

  if (error) return <p className="text-xs text-red-600">{error}</p>
  if (!report) return null

  const ruledOut = report.screened - report.proposed
  const entries = report.entries.filter((e) => showIncompatible || e.code !== 'incompatible_category')

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <span className="text-sm text-slate-700">
          <span className="font-semibold">{report.screened}</span> listings screened:{' '}
          <span className="font-semibold text-emerald-700">{report.proposed} proposed</span>,{' '}
          <span className="font-semibold">{ruledOut} ruled out</span>
        </span>
        <span className="text-xs font-medium text-emerald-700">{open ? 'Hide' : 'Show why'}</span>
      </button>

      {open && (
        <div className="space-y-2 border-t border-slate-100 px-4 py-3">
          <div className="flex flex-wrap gap-2 text-[11px]">
            {(Object.keys(report.ruled_out) as ScreeningCode[]).map((code) => (
              <span key={code} className={`rounded-full px-2 py-0.5 font-medium ${CODE_STYLE[code]}`}>
                {CODE_LABEL[code]}: {report.ruled_out[code]}
              </span>
            ))}
          </div>
          <ul className="divide-y divide-slate-100">
            {entries.map((e) => (
              <li key={e.material.id} className="flex items-start justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">
                    {e.supplier.name}
                    <span className="font-normal text-slate-500">
                      {' '}
                      · {e.material.subcategory ?? e.material.category.replace('_', ' ')}
                      {e.distance_km !== null && ` · ${e.distance_km} km`}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">{e.reason}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${CODE_STYLE[e.code]}`}
                >
                  {CODE_LABEL[e.code]}
                  {e.final_score !== null && ` · ${Math.round(e.final_score * 100)}`}
                </span>
              </li>
            ))}
          </ul>
          {report.ruled_out.incompatible_category ? (
            <button
              type="button"
              onClick={() => setShowIncompatible((v) => !v)}
              className="text-xs font-medium text-slate-500 hover:text-slate-700"
            >
              {showIncompatible
                ? 'Hide incompatible categories'
                : `Show ${report.ruled_out.incompatible_category} listings in incompatible categories`}
            </button>
          ) : null}
        </div>
      )}
    </div>
  )
}

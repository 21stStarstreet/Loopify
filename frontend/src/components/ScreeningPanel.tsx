import { useEffect, useState } from 'react'
import { api, type ScreeningCode, type ScreeningReport } from '../api'

const CODE_LABEL: Record<ScreeningCode, string> = {
  match: 'Proposed',
  weak_fit: 'Weak overall fit',
  description_mismatch: 'Not what the buyer needs',
  out_of_range: 'Too far',
  incompatible_category: 'Incompatible category',
}

const CODE_SWATCH: Record<ScreeningCode, string> = {
  match: 'bg-apricot',
  weak_fit: 'bg-ink-faint',
  description_mismatch: 'bg-ink-soft',
  out_of_range: 'bg-ink',
  incompatible_category: 'bg-rule',
}

/**
 * Every listed material checked against a need and the verdict for each:
 * what was proposed and, just as important, what was ruled out and why.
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
      .catch((err) => setError(err instanceof Error ? err.message : 'unknown error'))
  }, [needId, refreshKey])

  if (error) return <p className="text-sm text-signal">The screening report could not be loaded ({error}).</p>
  if (!report) return null

  const ruledOut = report.screened - report.proposed
  const entries = report.entries.filter((e) => showIncompatible || e.code !== 'incompatible_category')

  return (
    <div className="border-t border-rule-soft pt-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="text-left text-sm">
        <span className="text-ink-soft">
          Checked {report.screened} listings: {report.proposed} proposed, {ruledOut} ruled out.{' '}
        </span>
        <span className="link">{open ? 'Hide' : 'See why'}</span>
      </button>

      {open && (
        <div className="mt-3">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-rule text-ink-soft">
                <th className="py-1.5 pr-3 text-left font-medium">Listing</th>
                <th className="hidden py-1.5 pr-3 text-right font-medium sm:table-cell">Distance</th>
                <th className="py-1.5 pr-3 text-left font-medium">Verdict</th>
                <th className="py-1.5 text-right font-medium">Fit</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.material.id} className="border-b border-rule-soft align-top">
                  <td className="py-2 pr-3">
                    <span className="block font-medium text-ink">{e.supplier.name}</span>
                    <span className="block first-letter:uppercase text-ink-soft">
                      {e.material.subcategory ?? e.material.category.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="hidden py-2 pr-3 text-right text-ink-soft sm:table-cell">
                    {e.distance_km !== null ? `${e.distance_km} km` : ''}
                  </td>
                  <td className="py-2 pr-3">
                    <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                      <span className={`inline-block h-2 w-2 shrink-0 ${CODE_SWATCH[e.code]}`} />
                      {CODE_LABEL[e.code]}
                    </span>
                    {e.code !== 'match' && <span className="block text-[13px] text-ink-soft">{e.reason}</span>}
                  </td>
                  <td className="py-2 text-right font-display text-base font-semibold text-ink">
                    {e.final_score !== null ? Math.round(e.final_score * 100) : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {report.ruled_out.incompatible_category ? (
            <button type="button" onClick={() => setShowIncompatible((v) => !v)} className="link mt-3 text-sm">
              {showIncompatible
                ? 'Hide listings in incompatible categories'
                : `Show ${report.ruled_out.incompatible_category} listings in incompatible categories`}
            </button>
          ) : null}
        </div>
      )}
    </div>
  )
}

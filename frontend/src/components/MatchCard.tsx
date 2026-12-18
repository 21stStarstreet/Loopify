import { useState } from 'react'
import { api, type MatchDetail, type MatchStatus } from '../api'
import ScoreBar from './ScoreBar'

const STATUS_STYLE: Record<MatchStatus, string> = {
  proposed: 'bg-slate-100 text-slate-600',
  accepted: 'bg-sky-100 text-sky-700',
  completed: 'bg-emerald-100 text-emerald-700',
  declined: 'bg-red-100 text-red-700',
}

const STATUS_LABEL: Record<MatchStatus, string> = {
  proposed: 'Proposed',
  accepted: 'Accepted',
  completed: 'Completed',
  declined: 'Declined',
}

interface Props {
  match: MatchDetail
  /** When provided, shows Accept/Decline/Complete controls and is called after a successful transition. */
  onStatusChange?: (updated: MatchDetail) => void
}

export default function MatchCard({ match, onStatusChange }: Props) {
  const [updating, setUpdating] = useState(false)
  const [showWhy, setShowWhy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function transition(status: MatchStatus) {
    setUpdating(true)
    setError(null)
    try {
      const updated = await api.updateMatchStatus(match.id, status)
      onStatusChange?.(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update match')
    } finally {
      setUpdating(false)
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            {match.supplier.name} <span className="text-slate-400">→</span> {match.consumer.name}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {[
              match.material.category.replace('_', ' '),
              match.material.subcategory,
              `${match.distance_km} km away`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <span
            className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${STATUS_STYLE[match.status]}`}
          >
            {STATUS_LABEL[match.status]}
          </span>
        </div>
        <div className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-center">
          <div className="text-lg font-bold text-emerald-700">{Math.round(match.final_score * 100)}</div>
          <div className="text-[10px] uppercase tracking-wide text-emerald-600">fit score</div>
        </div>
      </div>

      <div className="mt-3 space-y-1.5">
        <ScoreBar label="Category fit" value={match.rule_score} colorClass="bg-sky-500" />
        <ScoreBar label="Description fit" value={match.semantic_score} colorClass="bg-violet-500" />
        <ScoreBar label="Proximity" value={match.proximity_score} colorClass="bg-amber-500" />
        <ScoreBar label="Quantity fit" value={match.quantity_fit_score} colorClass="bg-emerald-500" />
      </div>

      {match.compliance_note && (
        <p className="mt-2 rounded-md bg-rose-50 px-2 py-1 text-xs text-rose-800">
          <span className="font-semibold">Licensed handling required.</span> {match.compliance_note}
        </p>
      )}

      {match.quality_note && (
        <p className="mt-2 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-800">{match.quality_note}</p>
      )}

      {match.reasons?.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setShowWhy((v) => !v)}
            className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
          >
            {showWhy ? 'Hide reasoning' : 'Why this match?'}
          </button>
          {showWhy && (
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-slate-600">
              {match.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center">
        <div>
          <div className="text-sm font-semibold text-slate-800">
            ${match.estimated_transport_cost_usd.toFixed(2)}
          </div>
          <div className="text-[10px] uppercase tracking-wide text-slate-400">transport cost</div>
        </div>
        <div>
          <div className="text-sm font-semibold text-slate-800">
            ${match.estimated_disposal_cost_avoided_usd.toFixed(2)}
          </div>
          <div className="text-[10px] uppercase tracking-wide text-slate-400">disposal saved</div>
        </div>
        <div>
          <div className="text-sm font-semibold text-emerald-700">
            {match.estimated_co2e_saved_kg.toFixed(1)} kg
          </div>
          <div className="text-[10px] uppercase tracking-wide text-slate-400">CO2e saved</div>
        </div>
      </div>

      {onStatusChange && (match.status === 'proposed' || match.status === 'accepted') && (
        <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
          {match.status === 'proposed' && (
            <>
              <button
                type="button"
                disabled={updating}
                onClick={() => transition('accepted')}
                className="rounded-md bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-50"
              >
                Accept
              </button>
              <button
                type="button"
                disabled={updating}
                onClick={() => transition('declined')}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Decline
              </button>
            </>
          )}
          {match.status === 'accepted' && (
            <>
              <button
                type="button"
                disabled={updating}
                onClick={() => transition('completed')}
                className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Mark completed
              </button>
              <button
                type="button"
                disabled={updating}
                onClick={() => transition('declined')}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel exchange
              </button>
            </>
          )}
        </div>
      )}
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  )
}

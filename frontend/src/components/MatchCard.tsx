import { useState } from 'react'
import { api, type MatchDetail, type MatchStatus } from '../api'
import { fmt, money } from '../format'
import ScoreBar from './ScoreBar'

export const STATUS_LABEL: Record<MatchStatus, string> = {
  proposed: 'Proposed',
  accepted: 'Accepted',
  completed: 'Delivered',
  declined: 'Declined',
}

export const STATUS_SWATCH: Record<MatchStatus, string> = {
  proposed: 'bg-copper',
  accepted: 'bg-ink',
  completed: 'bg-oxide',
  declined: 'bg-rule',
}

// The route line carries the status: dashed copper while it is only a
// proposal, solid ink once both sides commit, oxide once material has moved.
const ROUTE_STYLE: Record<MatchStatus, string> = {
  proposed: 'border-dashed border-copper',
  accepted: 'border-solid border-ink',
  completed: 'border-solid border-oxide',
  declined: 'border-dotted border-rule',
}

/**
 * Merge a status change into a list of matches. Accepting or delivering one
 * match changes its material's and need's status, which every other match
 * sharing that material or need must reflect too.
 */
export function applyMatchUpdate(list: MatchDetail[], updated: MatchDetail): MatchDetail[] {
  return list.map((m) => {
    if (m.id === updated.id) return updated
    let next = m
    if (m.need_id === updated.need_id) next = { ...next, need: updated.need }
    if (m.material_id === updated.material_id) next = { ...next, material: updated.material }
    return next
  })
}

function formatTons(t: number) {
  return `${fmt(t, 2)} t`
}

interface Props {
  match: MatchDetail
  /** When provided, shows lifecycle actions and is called after a successful change. */
  onStatusChange?: (updated: MatchDetail) => void
}

/**
 * A match as a transfer slip: who sends what to whom, over what distance,
 * how well it fits, and what it saves.
 */
export default function MatchCard({ match, onStatusChange }: Props) {
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showWhy, setShowWhy] = useState(false)

  async function transition(status: MatchStatus) {
    setUpdating(true)
    setError(null)
    try {
      const updated = await api.updateMatchStatus(match.id, status)
      onStatusChange?.(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The match could not be updated.')
    } finally {
      setUpdating(false)
    }
  }

  const material = match.material.subcategory ?? match.material.category.replace('_', ' ')
  // A proposal can only be acted on while both listings are still open;
  // otherwise one side is already promised to another exchange.
  const listingsOpen = match.material.status === 'listed' && match.need.status === 'listed'
  const unavailable =
    match.status === 'proposed' && !listingsOpen
      ? match.need.status !== 'listed'
        ? 'This need is already filled by another exchange.'
        : 'This material is already promised to another exchange.'
      : null
  const canAct =
    onStatusChange && ((match.status === 'proposed' && listingsOpen) || match.status === 'accepted')

  return (
    <article className={`panel ${match.status === 'declined' ? 'opacity-60' : ''}`}>
      {/* Route: stacked on phones, side by side from sm up */}
      <div className="grid gap-x-6 gap-y-4 px-5 pt-5 sm:grid-cols-[1fr_auto]">
        <div className="min-w-0">
          <div className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(64px,0.8fr)_minmax(0,1fr)] sm:items-center sm:gap-3">
            <div className="min-w-0">
              <p className="font-semibold leading-snug text-ink">{match.supplier.name}</p>
              <p className="text-[13px] text-ink-faint">{match.supplier.region ?? match.supplier.city}</p>
            </div>
            <div className="relative flex items-center py-5" aria-hidden="true">
              <span className="h-2 w-2 shrink-0 bg-ink" />
              <span className={`flex-1 border-t-2 ${ROUTE_STYLE[match.status]}`} />
              <span className="h-0 w-0 shrink-0 border-y-[5px] border-l-[7px] border-y-transparent border-l-ink" />
              <span className="absolute inset-x-0 top-0 text-center text-[13px] font-medium text-ink-soft">
                {fmt(match.distance_km, 1)} km
              </span>
              <span className="absolute inset-x-0 bottom-0 text-center text-[13px] font-medium text-ink-soft">
                {formatTons(match.tons_diverted)}
              </span>
            </div>
            <div className="min-w-0 sm:text-right">
              <p className="font-semibold leading-snug text-ink">{match.consumer.name}</p>
              <p className="text-[13px] text-ink-faint">{match.consumer.region ?? match.consumer.city}</p>
            </div>
          </div>
          <p className="mt-2 text-[15px] text-ink first-letter:uppercase">{material}</p>
        </div>

        <div className="flex items-baseline gap-3 border-t border-rule-soft pt-3 sm:block sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0 sm:text-right">
          <p className="font-display text-[40px] font-bold leading-none text-ink">
            {Math.round(match.final_score * 100)}
          </p>
          <p className="text-[13px] text-ink-soft">fit out of 100</p>
          <p className="ml-auto inline-flex items-center gap-1.5 text-[13px] font-medium text-ink sm:ml-0 sm:mt-2">
            <span className={`inline-block h-2.5 w-2.5 ${STATUS_SWATCH[match.status]}`} />
            {STATUS_LABEL[match.status]}
          </p>
        </div>
      </div>

      {/* Score ledger */}
      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-rule-soft px-5 py-3 sm:grid-cols-4">
        <ScoreBar label="Category" value={match.rule_score} />
        <ScoreBar label="Description" value={match.semantic_score} />
        <ScoreBar label="Distance" value={match.proximity_score} />
        <ScoreBar label="Quantity" value={match.quantity_fit_score} />
      </div>

      {match.compliance_note && (
        <p className="mx-5 mb-3 border-l-[3px] border-signal bg-signal-wash px-3 py-2 text-[13px] text-ink">
          <strong className="font-semibold text-signal">Licensed handling required.</strong> {match.compliance_note}
        </p>
      )}
      {match.quality_note && (
        <p className="mx-5 mb-3 border-l-[3px] border-copper-deep bg-copper-wash px-3 py-2 text-[13px] text-ink">
          Ranked down. {match.quality_note}.
        </p>
      )}

      {/* Impact */}
      <dl className="grid grid-cols-3 border-t border-rule-soft">
        <div className="px-5 py-3">
          <dt className="text-[13px] text-ink-soft">Net CO2e saved</dt>
          <dd className="font-display text-xl font-semibold text-oxide">
            {fmt(match.estimated_co2e_saved_kg)} kg
          </dd>
        </div>
        <div className="border-l border-rule-soft px-5 py-3">
          <dt className="text-[13px] text-ink-soft">Disposal avoided</dt>
          <dd className="font-display text-xl font-semibold text-ink">
            {money(match.estimated_disposal_cost_avoided_usd)}
          </dd>
        </div>
        <div className="border-l border-rule-soft px-5 py-3">
          <dt className="text-[13px] text-ink-soft">Transport</dt>
          <dd className="font-display text-xl font-semibold text-ink">
            {money(match.estimated_transport_cost_usd, 2)}
          </dd>
        </div>
      </dl>

      {/* Actions and reasoning */}
      {(canAct || unavailable || match.reasons?.length > 0) && (
        <div className="flex flex-wrap items-center gap-3 border-t border-rule-soft px-5 py-3">
          {unavailable && <p className="text-sm text-ink-soft">{unavailable}</p>}
          {canAct && match.status === 'proposed' && (
            <>
              <button type="button" disabled={updating} onClick={() => transition('accepted')} className="btn-copper px-3 py-1.5 text-sm">
                Accept exchange
              </button>
              <button type="button" disabled={updating} onClick={() => transition('declined')} className="btn-quiet px-3 py-1.5 text-sm">
                Decline
              </button>
            </>
          )}
          {canAct && match.status === 'accepted' && (
            <>
              <button type="button" disabled={updating} onClick={() => transition('completed')} className="btn-copper px-3 py-1.5 text-sm">
                Mark as delivered
              </button>
              <button type="button" disabled={updating} onClick={() => transition('declined')} className="btn-quiet px-3 py-1.5 text-sm">
                Cancel exchange
              </button>
            </>
          )}
          {match.reasons?.length > 0 && (
            <button
              type="button"
              aria-expanded={showWhy}
              onClick={() => setShowWhy((v) => !v)}
              className="link ml-auto text-sm"
            >
              {showWhy ? 'Hide reasoning' : 'Why this match'}
            </button>
          )}
        </div>
      )}

      {showWhy && (
        <ul className="space-y-1.5 border-t border-rule-soft bg-concrete/40 px-5 py-3 text-sm text-ink">
          {match.reasons.map((r) => (
            <li key={r} className="flex gap-2.5">
              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 bg-copper" aria-hidden="true" />
              <span>{r}</span>
            </li>
          ))}
        </ul>
      )}

      {error && <p className="border-t border-rule-soft px-5 py-2 text-sm text-signal">{error}</p>}
    </article>
  )
}

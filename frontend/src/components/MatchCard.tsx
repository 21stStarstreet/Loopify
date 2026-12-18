import type { MatchDetail } from '../api'
import ScoreBar from './ScoreBar'

export default function MatchCard({ match }: { match: MatchDetail }) {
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
    </div>
  )
}

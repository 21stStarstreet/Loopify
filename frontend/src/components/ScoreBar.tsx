interface Props {
  label: string
  value: number // 0..1
  colorClass?: string
}

export default function ScoreBar({ label, value, colorClass = 'bg-emerald-500' }: Props) {
  const pct = Math.round(value * 100)
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-24 shrink-0 text-slate-500">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${colorClass}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-9 shrink-0 text-right font-medium text-slate-700">{pct}%</span>
    </div>
  )
}

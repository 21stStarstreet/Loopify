interface Props {
  label: string
  value: number // 0..1
}

/** One column of a match's score ledger: label, value out of 100, and a hairline gauge. */
export default function ScoreBar({ label, value }: Props) {
  const pct = Math.round(value * 100)
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate text-[13px] text-ink-soft">{label}</span>
        <span className="font-display text-lg font-semibold leading-none text-ink">{pct}</span>
      </div>
      <div className="mt-1.5 h-[3px] bg-rule-soft">
        <div className="h-full bg-copper" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

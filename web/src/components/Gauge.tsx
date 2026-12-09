import { level, levelColor } from "@/lib/format"

/** A ring that fills with a percentage, as the gauges of Activity Monitor and iStat do. */
export function Gauge({ value, label, size = 64, sub }: { value?: number; label: string; size?: number; sub?: string }) {
  const stroke = size * 0.11
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(100, value ?? 0))
  const color = levelColor[level(value)]
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--fill-2)" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - v / 100)}
            style={{ transition: "stroke-dashoffset .6s ease, stroke .3s" }}
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <span className="font-semibold tabular-nums" style={{ fontSize: size * 0.22 }}>
            {value == null ? "–" : Math.round(v)}
            <span className="text-fg-2" style={{ fontSize: size * 0.14 }}>
              {value == null ? "" : "%"}
            </span>
          </span>
        </div>
      </div>
      <span className="text-[11px] font-medium text-fg-2">{label}</span>
      {sub && <span className="-mt-1 text-[10px] text-fg-3 tabular-nums">{sub}</span>}
    </div>
  )
}

/** A thin horizontal bar for a percentage, coloured by its level. */
export function Bar({ value, width = 64 }: { value?: number; width?: number }) {
  const v = Math.max(0, Math.min(100, value ?? 0))
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-fill-2" style={{ width }}>
      <div className="h-full rounded-full" style={{ width: `${v}%`, background: levelColor[level(value)], transition: "width .5s" }} />
    </div>
  )
}

/** A small line of recent values, for the menu bar and tiles. */
export function Sparkline({ values: raw, width = 60, height = 18, color = "var(--accent)" }: { values: number[]; width?: number; height?: number; color?: string }) {
  const values = raw.length < 2 ? [raw[0] ?? 0, raw[0] ?? 0] : raw
  const max = Math.max(100, ...values)
  const step = width / (values.length - 1)
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(height - (v / max) * (height - 2) - 1).toFixed(1)}`).join(" ")
  return (
    <svg width={width} height={height}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

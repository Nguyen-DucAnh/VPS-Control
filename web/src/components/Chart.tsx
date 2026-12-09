import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import type { Range } from "@/lib/stats"

export interface Series {
  key: string
  label: string
  color: string
}

function timeLabel(range: Range) {
  return (t: number) => {
    const d = new Date(t)
    if (range === "1w" || range === "30d") return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })
    if (range === "1m") return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
  }
}

/** An area chart in the look of a Mac app: no frame, light grid, a glass tooltip. */
export function AreaPanel<T extends { t: number }>({
  title,
  subtitle,
  data,
  series,
  format,
  range,
  domain,
  stacked = false,
  height = 180,
}: {
  title: string
  subtitle?: string
  data: T[]
  series: Series[]
  format: (v: number) => string
  range: Range
  domain?: [number | "auto", number | "auto"]
  stacked?: boolean
  height?: number
}) {
  const fmtTime = timeLabel(range)
  const id = title.replace(/\W/g, "")
  return (
    <section className="rounded-xl border border-line bg-fill p-3.5">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-[13px] font-semibold">{title}</h3>
        {subtitle && <span className="text-[11px] text-fg-2">{subtitle}</span>}
      </div>
      <div style={{ height }}>
        {data.length < 2 ? (
          <div className="grid h-full place-items-center text-[12px] text-fg-3">Chưa có đủ dữ liệu cho khoảng thời gian này</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <defs>
                {series.map((s) => (
                  <linearGradient key={s.key} id={`${id}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={s.color} stopOpacity={0.45} />
                    <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid vertical={false} stroke="var(--grid)" />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                tickFormatter={fmtTime}
                tick={{ fill: "var(--fg-3)", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                minTickGap={40}
              />
              <YAxis
                tickFormatter={(v: number) => format(v)}
                tick={{ fill: "var(--fg-3)", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                width={64}
                domain={domain ?? [0, "auto"]}
              />
              <Tooltip
                cursor={{ stroke: "var(--line-strong)" }}
                isAnimationActive={false}
                content={({ active, payload, label }) =>
                  active && payload?.length ? (
                    <div className="menu min-w-[150px] px-3 py-2 text-[12px] text-fg">
                      <div className="mb-1 text-[11px] text-fg-2">{fmtTime(label as number)}</div>
                      {payload.map((p) => (
                        <div key={String(p.dataKey)} className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
                          <span className="flex-1 text-fg-2">{series.find((s) => s.key === p.dataKey)?.label ?? p.dataKey}</span>
                          <span className="font-medium tabular-nums">{typeof p.value === "number" ? format(p.value) : "–"}</span>
                        </div>
                      ))}
                    </div>
                  ) : null
                }
              />
              {series.map((s) => (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  stroke={s.color}
                  strokeWidth={1.6}
                  fill={`url(#${id}-${s.key})`}
                  stackId={stacked ? "a" : undefined}
                  isAnimationActive={false}
                  dot={false}
                  connectNulls={false}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
      {series.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {series.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5 text-[11px] text-fg-2">
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      )}
    </section>
  )
}

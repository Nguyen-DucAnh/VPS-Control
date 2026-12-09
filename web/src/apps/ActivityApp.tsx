import { useMemo, useState } from "react"
import { ChevronDown, ChevronUp } from "lucide-react"
import { TitleBar } from "@/shell/Window"
import { Bar, Sparkline } from "@/components/Gauge"
import { SystemIcon, statusColor, statusLabel } from "@/components/SystemIcon"
import { infoBandwidth, pct, rate, uptime } from "@/lib/format"
import { useSystems } from "@/store/systems"
import { useWindows } from "@/store/windows"
import type { SystemRecord } from "@/lib/types"
import { systemContext } from "@/shell/Dialogs"

type Tab = "cpu" | "mem" | "disk" | "net"
type Col = "name" | "status" | "cpu" | "mem" | "disk" | "load" | "net" | "uptime" | "version"

const tabSort: Record<Tab, Col> = { cpu: "cpu", mem: "mem", disk: "disk", net: "net" }

const columns: { key: Col; label: string; align?: "right"; width?: string }[] = [
  { key: "name", label: "Tên máy", width: "minmax(160px,1fr)" },
  { key: "status", label: "Trạng thái", width: "110px" },
  { key: "cpu", label: "% CPU", align: "right", width: "112px" },
  { key: "mem", label: "% RAM", align: "right", width: "112px" },
  { key: "disk", label: "% Ổ đĩa", align: "right", width: "112px" },
  { key: "load", label: "Tải", align: "right", width: "60px" },
  { key: "net", label: "Mạng", align: "right", width: "92px" },
  { key: "uptime", label: "Hoạt động", align: "right", width: "104px" },
  { key: "version", label: "Agent", align: "right", width: "70px" },
]

function value(s: SystemRecord, c: Col): number | string {
  switch (c) {
    case "name":
      return s.name.toLowerCase()
    case "status":
      return s.status
    case "cpu":
      return s.info?.cpu ?? -1
    case "mem":
      return s.info?.mp ?? -1
    case "disk":
      return s.info?.dp ?? -1
    case "load":
      return s.info?.la?.[0] ?? -1
    case "net":
      return infoBandwidth(s.info ?? {})
    case "uptime":
      return s.info?.u ?? 0
    case "version":
      return s.info?.v ?? ""
  }
}

export function ActivityApp() {
  const systems = useSystems((s) => s.systems)
  const history = useSystems((s) => s.cpuHistory)
  const open = useWindows((w) => w.open)
  const [tab, setTab] = useState<Tab>("cpu")
  const [sort, setSort] = useState<{ col: Col; desc: boolean }>({ col: "cpu", desc: true })
  const [selected, setSelected] = useState<string>()

  const rows = useMemo(() => {
    const list = Object.values(systems)
    return list.sort((a, b) => {
      const va = value(a, sort.col)
      const vb = value(b, sort.col)
      const r = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb))
      return sort.desc ? -r : r
    })
  }, [systems, sort])

  const up = rows.filter((s) => s.status === "up")
  const sum = (f: (s: SystemRecord) => number) => up.reduce((a, s) => a + f(s), 0)
  const grid = columns.map((c) => c.width).join(" ")

  return (
    <>
      <TitleBar
        title="Activity Monitor"
        right={
          <div className="segmented text-[12px]">
            {(
              [
                ["cpu", "CPU"],
                ["mem", "Bộ nhớ"],
                ["disk", "Ổ đĩa"],
                ["net", "Mạng"],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                aria-pressed={tab === k}
                onClick={() => {
                  setTab(k)
                  setSort({ col: tabSort[k], desc: true })
                }}
              >
                {l}
              </button>
            ))}
          </div>
        }
      />
      <div className="scroll min-h-0 flex-1">
        <div className="min-w-[940px]">
          <div className="sticky top-0 z-10 grid border-b border-line text-[11px] font-medium text-fg-2" style={{ gridTemplateColumns: grid, background: "var(--win-solid)" }}>
            {columns.map((c) => (
              <button
                key={c.key}
                className={`flex items-center gap-1 border-r border-line px-3 py-1.5 last:border-r-0 hover:bg-fill ${c.align === "right" ? "justify-end" : ""}`}
                onClick={() => setSort((s) => ({ col: c.key, desc: s.col === c.key ? !s.desc : c.key !== "name" }))}
              >
                {c.label}
                {sort.col === c.key && (sort.desc ? <ChevronDown size={12} /> : <ChevronUp size={12} />)}
              </button>
            ))}
          </div>
          {rows.map((s, i) => {
            const live = s.status === "up"
            const isSel = selected === s.id
            return (
              <div
                key={s.id}
                className="grid cursor-default items-center text-[12px]"
                style={{
                  gridTemplateColumns: grid,
                  background: isSel ? "var(--select)" : i % 2 ? "var(--fill)" : "transparent",
                  color: isSel ? "white" : undefined,
                }}
                onClick={() => setSelected(s.id)}
                onDoubleClick={() => open("server", s.id)}
                {...systemContext(s)}
              >
                <div className="flex items-center gap-2 px-3 py-1.5">
                  <SystemIcon name={s.name} size={18} showDot={false} />
                  <span className="truncate font-medium">{s.name}</span>
                </div>
                <div className="flex items-center gap-1.5 px-3">
                  <span className="h-2 w-2 rounded-full" style={{ background: statusColor[s.status] }} />
                  {statusLabel[s.status]}
                </div>
                <Metric live={live} v={s.info?.cpu} />
                <Metric live={live} v={s.info?.mp} />
                <Metric live={live} v={s.info?.dp} />
                <div className="px-3 text-right tabular-nums">{live && s.info?.la ? s.info.la[0].toFixed(2) : "–"}</div>
                <div className="px-3 text-right tabular-nums">{live ? rate(infoBandwidth(s.info)) : "–"}</div>
                <div className="px-3 text-right tabular-nums">{live ? uptime(s.info?.u) : "–"}</div>
                <div className="px-3 text-right tabular-nums opacity-70">{s.info?.v || "–"}</div>
              </div>
            )
          })}
        </div>
      </div>
      <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-6 border-t border-line px-6 py-3" style={{ background: "var(--toolbar)" }}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-[11px]">
          <span className="text-fg-2">Máy đang chạy</span>
          <span className="text-right font-medium tabular-nums">
            {up.length}/{rows.length}
          </span>
          <span className="text-fg-2">CPU trung bình</span>
          <span className="text-right font-medium tabular-nums">{pct(up.length ? sum((s) => s.info?.cpu ?? 0) / up.length : undefined)}</span>
          <span className="text-fg-2">RAM trung bình</span>
          <span className="text-right font-medium tabular-nums">{pct(up.length ? sum((s) => s.info?.mp ?? 0) / up.length : undefined)}</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <span className="text-[10px] font-medium text-fg-2">TẢI CPU CHUNG</span>
          <div className="rounded-md border border-line bg-black/40 p-1">
            <Sparkline values={history} width={180} height={44} color="var(--ok)" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-[11px]">
          <span className="text-fg-2">Tổng băng thông</span>
          <span className="text-right font-medium tabular-nums">{rate(sum((s) => infoBandwidth(s.info ?? {})))}</span>
          <span className="text-fg-2">Ổ đĩa trung bình</span>
          <span className="text-right font-medium tabular-nums">{pct(up.length ? sum((s) => s.info?.dp ?? 0) / up.length : undefined)}</span>
          <span className="text-fg-2">Nhấp đúp một dòng</span>
          <span className="text-right text-fg-2">để mở chi tiết</span>
        </div>
      </div>
    </>
  )
}

function Metric({ v, live }: { v?: number; live: boolean }) {
  return (
    <div className="flex items-center justify-end gap-2 px-3 tabular-nums">
      {live ? (
        <>
          <Bar value={v} width={44} />
          <span className="w-12 text-right">{pct(v)}</span>
        </>
      ) : (
        "–"
      )}
    </div>
  )
}

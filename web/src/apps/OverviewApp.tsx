import { useMemo, useState } from "react"
import { Activity, AlertTriangle, Cpu, MemoryStick, Plus, Search, ServerCrash } from "lucide-react"
import { TitleBar } from "@/shell/Window"
import { Gauge } from "@/components/Gauge"
import { StatusPill, SystemIcon } from "@/components/SystemIcon"
import { infoBandwidth, osName, pct, rate, uptime } from "@/lib/format"
import { sortedSystems, useSystems } from "@/store/systems"
import { useWindows } from "@/store/windows"
import type { SystemRecord } from "@/lib/types"
import { useDialogs } from "@/store/dialogs"
import { systemContext } from "@/shell/Dialogs"
import { Button } from "@/components/ui"

type Filter = "all" | "up" | "down"

export function OverviewApp() {
  const systems = useSystems((s) => s.systems)
  const alerts = useSystems((s) => s.alerts)
  const loaded = useSystems((s) => s.loaded)
  const error = useSystems((s) => s.error)
  const [filter, setFilter] = useState<Filter>("all")
  const [q, setQ] = useState("")

  const list = useMemo(() => {
    const all = sortedSystems(systems)
    return all.filter((s) => {
      if (filter === "up" && s.status !== "up") return false
      if (filter === "down" && s.status === "up") return false
      if (q && !`${s.name} ${s.host} ${s.info?.h ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false
      return true
    })
  }, [systems, filter, q])

  const all = Object.values(systems)
  const up = all.filter((s) => s.status === "up")
  const avg = (f: (s: SystemRecord) => number) => (up.length ? up.reduce((a, s) => a + f(s), 0) / up.length : undefined)

  return (
    <>
      <TitleBar
        title="Tổng quan"
        right={
          <>
            <div className="segmented text-[12px]">
              {(
                [
                  ["all", "Tất cả"],
                  ["up", "Đang chạy"],
                  ["down", "Có vấn đề"],
                ] as const
              ).map(([k, l]) => (
                <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>
                  {l}
                </button>
              ))}
            </div>
            <button
              className="grid h-7 w-8 place-items-center rounded-md text-fg-2 hover:bg-fill-2"
              onClick={() => useDialogs.getState().show({ kind: "addSystem" })}
              aria-label="Thêm máy"
              title="Thêm máy"
            >
              <Plus size={17} />
            </button>
            <label className="flex h-7 w-44 items-center gap-1.5 rounded-md bg-fill px-2 text-fg-2">
              <Search size={13} />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Tìm máy"
                className="w-full bg-transparent text-[12px] text-fg outline-none placeholder:text-fg-3"
              />
            </label>
          </>
        }
      />
      <div className="scroll flex-1 p-5">
        <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat icon={<Activity size={16} />} label="Máy đang chạy" value={`${up.length}/${all.length}`} tone={up.length === all.length ? "ok" : "warn"} />
          <Stat icon={<Cpu size={16} />} label="CPU trung bình" value={pct(avg((s) => s.info?.cpu ?? 0))} />
          <Stat icon={<MemoryStick size={16} />} label="RAM trung bình" value={pct(avg((s) => s.info?.mp ?? 0))} />
          <Stat
            icon={<AlertTriangle size={16} />}
            label="Cảnh báo đang bật"
            value={String(Object.keys(alerts).length)}
            tone={Object.keys(alerts).length ? "crit" : "ok"}
          />
        </div>

        {error && <div className="mb-4 rounded-lg bg-[color-mix(in_srgb,var(--crit)_15%,transparent)] p-3 text-[12px]">Không tải được danh sách máy: {error}</div>}

        {loaded && list.length === 0 ? (
          <div className="grid place-items-center gap-2 py-20 text-center text-fg-2">
            <ServerCrash size={36} className="text-fg-3" />
            <div className="text-[14px] font-medium text-fg">{all.length ? "Không có máy nào khớp" : "Chưa có máy nào"}</div>
            {!all.length && (
              <Button kind="primary" className="mt-2" onClick={() => useDialogs.getState().show({ kind: "addSystem" })}>
                <Plus size={14} /> Thêm máy
              </Button>
            )}
          </div>
        ) : (
          <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
            {list.map((s) => (
              <SystemCard key={s.id} s={s} />
            ))}
          </div>
        )}
      </div>
    </>
  )
}

function Stat({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone?: "ok" | "warn" | "crit" }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-fill px-3.5 py-3">
      <div
        className="grid h-8 w-8 place-items-center rounded-lg"
        style={{ background: tone ? `color-mix(in srgb, var(--${tone}) 18%, transparent)` : "var(--fill-2)", color: tone ? `var(--${tone})` : "var(--fg-2)" }}
      >
        {icon}
      </div>
      <div>
        <div className="text-[11px] text-fg-2">{label}</div>
        <div className="text-[17px] font-semibold tabular-nums">{value}</div>
      </div>
    </div>
  )
}

function SystemCard({ s }: { s: SystemRecord }) {
  const open = useWindows((w) => w.open)
  const live = s.status === "up"
  return (
    <button
      onClick={() => open("server", s.id)}
      {...systemContext(s)}
      className="group flex flex-col gap-3 rounded-xl border border-line bg-fill p-4 text-left transition hover:border-line-strong hover:bg-fill-2"
    >
      <div className="flex items-center gap-3">
        <SystemIcon name={s.name} status={s.status} size={40} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold">{s.name}</div>
          <div className="truncate text-[11px] text-fg-2">
            {[s.info?.h || s.host, s.info?.os != null ? osName(s.info.os) : ""].filter(Boolean).join(" · ")}
          </div>
        </div>
        <StatusPill status={s.status} />
      </div>
      <div className={`flex justify-around ${live ? "" : "opacity-40"}`}>
        <Gauge value={live ? s.info?.cpu : undefined} label="CPU" size={60} />
        <Gauge value={live ? s.info?.mp : undefined} label="RAM" size={60} />
        <Gauge value={live ? s.info?.dp : undefined} label="Ổ đĩa" size={60} />
      </div>
      <div className="grid grid-cols-3 gap-2 border-t border-line pt-2.5 text-[11px]">
        <Mini label="Tải" value={live && s.info?.la ? s.info.la[0].toFixed(2) : "–"} />
        <Mini label="Mạng" value={live ? rate(infoBandwidth(s.info)) : "–"} />
        <Mini label="Hoạt động" value={live ? uptime(s.info?.u) : "–"} />
      </div>
    </button>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-fg-3">{label}</div>
      <div className="truncate font-medium tabular-nums">{value}</div>
    </div>
  )
}

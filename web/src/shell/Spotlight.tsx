import { useEffect, useMemo, useRef, useState } from "react"
import { Activity, LayoutGrid, Search, Settings } from "lucide-react"
import { SystemIcon, statusLabel } from "@/components/SystemIcon"
import { pct } from "@/lib/format"
import { sortedSystems, useSystems } from "@/store/systems"
import { useWindows } from "@/store/windows"

interface Result {
  id: string
  title: string
  sub: string
  icon: React.ReactNode
  run: () => void
}

/** A Spotlight-like search over servers and apps, opened with Ctrl/⌘ K. */
export function Spotlight({ onClose }: { onClose: () => void }) {
  const systems = useSystems((s) => s.systems)
  const open = useWindows((s) => s.open)
  const [q, setQ] = useState("")
  const [sel, setSel] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => input.current?.focus(), [])

  const results = useMemo<Result[]>(() => {
    const appIcon = (bg: string, icon: React.ReactNode) => (
      <div className="grid h-7 w-7 place-items-center rounded-[7px] text-white" style={{ background: bg }}>
        {icon}
      </div>
    )
    const all: Result[] = [
      ...sortedSystems(systems).map((s) => ({
        id: s.id,
        title: s.name,
        sub: s.status === "up" ? `${s.host} · CPU ${pct(s.info?.cpu)} · RAM ${pct(s.info?.mp)}` : `${s.host} · ${statusLabel[s.status]}`,
        icon: <SystemIcon name={s.name} status={s.status} size={28} />,
        run: () => open("server", s.id),
      })),
      { id: "overview", title: "Tổng quan", sub: "Ứng dụng", icon: appIcon("#3a5bd9", <LayoutGrid size={16} />), run: () => open("overview") },
      { id: "activity", title: "Activity Monitor", sub: "Ứng dụng", icon: appIcon("#1c1c1e", <Activity size={16} color="#30d158" />), run: () => open("activity") },
      { id: "settings", title: "Cài đặt", sub: "Ứng dụng", icon: appIcon("#636366", <Settings size={16} />), run: () => open("settings") },
    ]
    const needle = q.trim().toLowerCase()
    return needle ? all.filter((r) => `${r.title} ${r.sub}`.toLowerCase().includes(needle)) : all
  }, [systems, q, open])

  const choose = (r?: Result) => {
    if (!r) return
    r.run()
    onClose()
  }

  return (
    <div className="absolute inset-0 z-[95000] flex justify-center pt-[18vh]" onMouseDown={onClose}>
      <div className="menu fade-in h-fit w-[620px] max-w-[92vw] overflow-hidden p-0" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-4 py-3">
          <Search size={20} className="text-fg-2" />
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setSel(0)
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose()
              if (e.key === "ArrowDown") {
                e.preventDefault()
                setSel((s) => Math.min(results.length - 1, s + 1))
              }
              if (e.key === "ArrowUp") {
                e.preventDefault()
                setSel((s) => Math.max(0, s - 1))
              }
              if (e.key === "Enter") choose(results[sel])
            }}
            placeholder="Tìm máy chủ hoặc ứng dụng"
            className="flex-1 bg-transparent text-[20px] font-light text-fg outline-none placeholder:text-fg-3"
          />
        </div>
        {results.length > 0 && (
          <div className="scroll max-h-[340px] border-t border-line p-1.5">
            {results.map((r, i) => (
              <div
                key={r.id}
                className="flex cursor-default items-center gap-3 rounded-md px-2.5 py-1.5"
                style={{ background: i === sel ? "var(--select)" : undefined, color: i === sel ? "white" : undefined }}
                onMouseEnter={() => setSel(i)}
                onClick={() => choose(r)}
              >
                {r.icon}
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium">{r.title}</div>
                  <div className="truncate text-[11px] opacity-70">{r.sub}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

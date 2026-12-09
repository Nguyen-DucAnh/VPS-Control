import { useRef, useState, type ReactNode } from "react"
import { Activity, LayoutGrid, Plus, Settings } from "lucide-react"
import { SystemIcon } from "@/components/SystemIcon"
import { sortedSystems, useSystems } from "@/store/systems"
import { useWindows, type AppKind } from "@/store/windows"
import { useDialogs } from "@/store/dialogs"
import { systemMenu } from "@/shell/Dialogs"
import type { SystemRecord } from "@/lib/types"

const BASE = 50
const MAX_SCALE = 1.55
const REACH = 130

interface Item {
  key: string
  label: string
  icon: ReactNode
  running: boolean
  onClick: () => void
  system?: SystemRecord
}

function AppIcon({ bg, children }: { bg: string; children: ReactNode }) {
  return (
    <div
      className="grid h-full w-full place-items-center text-white"
      style={{
        background: bg,
        borderRadius: "22.5%",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,.35), inset 0 -1px 0 rgba(0,0,0,.15), 0 2px 6px rgba(0,0,0,.25)",
      }}
    >
      {children}
    </div>
  )
}

/** The dock: apps, then one icon per server, with the magnification of a Mac dock. */
export function Dock() {
  const systems = useSystems((s) => s.systems)
  const windows = useWindows((s) => s.windows)
  const open = useWindows((s) => s.open)
  const [mouseX, setMouseX] = useState<number | null>(null)
  const [hover, setHover] = useState<string>()
  const refs = useRef<Record<string, HTMLDivElement | null>>({})

  const isOpen = (id: string) => windows.some((w) => w.id === id)
  const app = (key: AppKind, label: string, icon: ReactNode): Item => ({ key, label, icon, running: isOpen(key), onClick: () => open(key) })

  const apps: Item[] = [
    app("overview", "Tổng quan", <AppIcon bg="linear-gradient(160deg,#5b8cff,#3a5bd9)"><LayoutGrid size={24} /></AppIcon>),
    app("activity", "Activity Monitor", <AppIcon bg="linear-gradient(160deg,#3a3a3c,#1c1c1e)"><Activity size={26} color="#30d158" /></AppIcon>),
  ]
  const servers: Item[] = sortedSystems(systems).map((s) => ({
    key: `server:${s.id}`,
    label: s.name,
    icon: <SystemIcon name={s.name} status={s.status} size={BASE} />,
    running: isOpen(`server:${s.id}`),
    onClick: () => open("server", s.id),
    system: s,
  }))
  const tools: Item[] = [
    app("settings", "Cài đặt", <AppIcon bg="linear-gradient(160deg,#8e8e93,#48484a)"><Settings size={26} /></AppIcon>),
    {
      key: "add",
      label: "Thêm máy",
      icon: <AppIcon bg="linear-gradient(160deg,#4cd964,#1f9d3a)"><Plus size={28} strokeWidth={2.4} /></AppIcon>,
      running: false,
      onClick: () => useDialogs.getState().show({ kind: "addSystem" }),
    },
  ]

  const scale = (key: string) => {
    const el = refs.current[key]
    if (mouseX == null || !el) return 1
    const r = el.getBoundingClientRect()
    const d = Math.abs(mouseX - (r.left + r.width / 2))
    return 1 + (MAX_SCALE - 1) * Math.max(0, 1 - d / REACH) ** 2
  }

  const render = (it: Item) => {
    const s = scale(it.key)
    return (
      <div
        key={it.key}
        ref={(el) => {
          refs.current[it.key] = el
        }}
        className="relative flex flex-col items-center"
        style={{ width: BASE * s, transition: mouseX == null ? "width .2s" : undefined }}
        onMouseEnter={() => setHover(it.key)}
        onMouseLeave={() => setHover(undefined)}
        onContextMenu={(e) => {
          if (!it.system) return
          e.preventDefault()
          setHover(undefined)
          useDialogs.getState().openMenu(e.clientX, e.clientY - 10, systemMenu(it.system))
        }}
      >
        {hover === it.key && <div className="dock-tip menu fade-in text-fg" style={{ bottom: BASE * s + 14 }}>{it.label}</div>}
        <button
          onClick={it.onClick}
          className="active:brightness-75"
          style={{ width: BASE * s, height: BASE * s, transition: mouseX == null ? "width .2s, height .2s" : undefined }}
          aria-label={it.label}
        >
          <div style={{ width: BASE, height: BASE, transform: `scale(${s})`, transformOrigin: "top left" }}>{it.icon}</div>
        </button>
        <span className="mt-[3px] h-1 w-1 rounded-full" style={{ background: it.running ? "rgba(255,255,255,.85)" : "transparent" }} />
      </div>
    )
  }

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-2 z-[80000] flex justify-center">
      <div
        className="glass pointer-events-auto flex items-end gap-[6px] rounded-[22px] px-[7px] pb-[3px] pt-[7px]"
        style={{ boxShadow: "0 0 0 0.5px rgba(255,255,255,.18) inset, 0 0 0 0.5px rgba(0,0,0,.4), 0 10px 40px rgba(0,0,0,.35)" }}
        onMouseMove={(e) => setMouseX(e.clientX)}
        onMouseLeave={() => setMouseX(null)}
      >
        {apps.map(render)}
        {servers.length > 0 && <div className="mx-1 mb-3 h-10 w-px self-end bg-white/25" />}
        {servers.map(render)}
        <div className="mx-1 mb-3 h-10 w-px self-end bg-white/25" />
        {tools.map(render)}
      </div>
    </div>
  )
}

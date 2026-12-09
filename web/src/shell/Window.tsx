import { createContext, useContext, useRef, useState, type ReactNode, type PointerEvent as RPointerEvent } from "react"
import { Minus, Plus, X } from "lucide-react"
import { MENUBAR_H, useWindows, workArea, type Win } from "@/store/windows"

const MIN_W = 460
const MIN_H = 320

interface Chrome {
  win: Win
  focused: boolean
  dragStart: (e: RPointerEvent) => void
}

const ChromeContext = createContext<Chrome | null>(null)

function useChrome() {
  const c = useContext(ChromeContext)
  if (!c) throw new Error("window chrome used outside a window")
  return c
}

/** Close, minimise and zoom, as on a Mac window. */
export function TrafficLights() {
  const { win } = useChrome()
  const { close, minimize, toggleMaximize } = useWindows.getState()
  return (
    <div className="traffic flex items-center gap-2" data-nodrag>
      <button className="close" aria-label="Đóng" onClick={() => close(win.id)}>
        <X strokeWidth={3} />
      </button>
      <button className="min" aria-label="Thu nhỏ" onClick={() => minimize(win.id)}>
        <Minus strokeWidth={3} />
      </button>
      <button className="max" aria-label="Phóng to" onClick={() => toggleMaximize(win.id)}>
        <Plus strokeWidth={3} />
      </button>
    </div>
  )
}

/** An area that moves the window when dragged and zooms it on a double click. */
export function DragRegion({ className = "", children, style }: { className?: string; children?: ReactNode; style?: React.CSSProperties }) {
  const { win, dragStart } = useChrome()
  return (
    <div
      className={className}
      style={style}
      onPointerDown={dragStart}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest("button,input,select,a,[data-nodrag]")) return
        useWindows.getState().toggleMaximize(win.id)
      }}
    >
      {children}
    </div>
  )
}

/** The plain title bar most windows use: the buttons, a centred title and optional controls on the right. */
export function TitleBar({ title, right, left }: { title: ReactNode; right?: ReactNode; left?: ReactNode }) {
  const { focused } = useChrome()
  return (
    <DragRegion className="relative flex h-[52px] shrink-0 items-center gap-3 border-b border-line px-4" style={{ background: "var(--toolbar)" }}>
      <TrafficLights />
      {left}
      <div className={`pointer-events-none absolute inset-x-0 text-center text-[13px] font-semibold ${focused ? "" : "text-fg-2"}`}>{title}</div>
      <div className="ml-auto flex items-center gap-2" data-nodrag>
        {right}
      </div>
    </DragRegion>
  )
}

export function useWindowFocused() {
  return useChrome().focused
}

type Edge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw"
const edges: { edge: Edge; className: string; cursor: string }[] = [
  { edge: "n", className: "top-[-3px] left-2 right-2 h-[6px]", cursor: "ns-resize" },
  { edge: "s", className: "bottom-[-3px] left-2 right-2 h-[6px]", cursor: "ns-resize" },
  { edge: "e", className: "right-[-3px] top-2 bottom-2 w-[6px]", cursor: "ew-resize" },
  { edge: "w", className: "left-[-3px] top-2 bottom-2 w-[6px]", cursor: "ew-resize" },
  { edge: "ne", className: "right-[-4px] top-[-4px] h-3 w-3", cursor: "nesw-resize" },
  { edge: "sw", className: "left-[-4px] bottom-[-4px] h-3 w-3", cursor: "nesw-resize" },
  { edge: "nw", className: "left-[-4px] top-[-4px] h-3 w-3", cursor: "nwse-resize" },
  { edge: "se", className: "right-[-4px] bottom-[-4px] h-3 w-3", cursor: "nwse-resize" },
]

/** Follows the pointer until it is released, as a drag that may leave the element. */
function track(e: RPointerEvent, onMove: (dx: number, dy: number, ev: PointerEvent) => void, onEnd: () => void) {
  const sx = e.clientX
  const sy = e.clientY
  const move = (ev: PointerEvent) => onMove(ev.clientX - sx, ev.clientY - sy, ev)
  const up = () => {
    window.removeEventListener("pointermove", move)
    window.removeEventListener("pointerup", up)
    onEnd()
  }
  window.addEventListener("pointermove", move)
  window.addEventListener("pointerup", up)
}

export function Window({ win, focused, children }: { win: Win; focused: boolean; children: ReactNode }) {
  const [interacting, setInteracting] = useState(false)
  const opened = useRef(false)
  const { focus, setRect } = useWindows.getState()

  const dragStart = (e: RPointerEvent) => {
    if (e.button !== 0) return
    if ((e.target as HTMLElement).closest("button,input,select,textarea,a,[data-nodrag]")) return
    e.preventDefault()
    focus(win.id)
    let start = { x: win.x, y: win.y }
    if (win.maximized && win.restore) {
      // leaving zoom by dragging: keep the window under the pointer at the same relative place
      const w = win.restore.w
      const x = e.clientX - ((e.clientX - win.x) / win.w) * w
      start = { x, y: win.y }
      setRect(win.id, { x, w, h: win.restore.h })
    }
    setInteracting(true)
    const area = workArea()
    track(
      e,
      (dx, dy) =>
        setRect(win.id, {
          x: Math.round(start.x + dx),
          y: Math.round(Math.min(Math.max(MENUBAR_H, start.y + dy), area.y + area.h - 40)),
        }),
      () => setInteracting(false),
    )
  }

  const resizeStart = (edge: Edge) => (e: RPointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    focus(win.id)
    setInteracting(true)
    const s = { x: win.x, y: win.y, w: win.w, h: win.h }
    track(
      e,
      (dx, dy) => {
        let { x, y, w, h } = s
        if (edge.includes("e")) w = Math.max(MIN_W, s.w + dx)
        if (edge.includes("s")) h = Math.max(MIN_H, s.h + dy)
        if (edge.includes("w")) {
          w = Math.max(MIN_W, s.w - dx)
          x = s.x + (s.w - w)
        }
        if (edge.includes("n")) {
          const ny = Math.max(MENUBAR_H, s.y + dy)
          h = Math.max(MIN_H, s.h - (ny - s.y))
          y = s.y + (s.h - h)
        }
        setRect(win.id, { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) })
      },
      () => setInteracting(false),
    )
  }

  const first = !opened.current
  opened.current = true

  return (
    <ChromeContext.Provider value={{ win, focused, dragStart }}>
      <div
        className={`window absolute flex flex-col overflow-visible ${focused ? "" : "inactive"} ${first ? "window-open" : ""} ${
          interacting ? "" : "window-animate"
        } ${win.minimized ? "window-minimized" : ""}`}
        style={{ left: win.x, top: win.y, width: win.w, height: win.h, zIndex: win.z }}
        onPointerDownCapture={() => focus(win.id)}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[12px]">{children}</div>
        {!win.maximized &&
          edges.map((ed) => (
            <div key={ed.edge} className={`absolute ${ed.className}`} style={{ cursor: ed.cursor }} onPointerDown={resizeStart(ed.edge)} />
          ))}
      </div>
    </ChromeContext.Provider>
  )
}

import { create } from "zustand"
import { persist } from "zustand/middleware"

export type AppKind = "overview" | "activity" | "server" | "settings" | "about"

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Win extends Rect {
  /** one window per app, and one per server: "overview", "server:<id>" */
  id: string
  app: AppKind
  systemId?: string
  /** the part of the app to show when it opens or comes forward, such as a server's "alerts" */
  section?: string
  /** when the section was last asked for, so asking again for the same one still switches to it */
  sectionAt?: number
  z: number
  minimized: boolean
  maximized: boolean
  /** the size and place before the window was zoomed, to return to */
  restore?: Rect
}

export const MENUBAR_H = 30
export const DOCK_SPACE = 92

const defaults: Record<AppKind, { w: number; h: number }> = {
  overview: { w: 980, h: 640 },
  activity: { w: 980, h: 560 },
  server: { w: 1040, h: 680 },
  settings: { w: 780, h: 560 },
  about: { w: 420, h: 340 },
}

interface WindowsState {
  windows: Win[]
  top: number
  open: (app: AppKind, systemId?: string, section?: string) => void
  close: (id: string) => void
  closeAll: () => void
  focus: (id: string) => void
  minimize: (id: string) => void
  toggleMaximize: (id: string) => void
  setRect: (id: string, rect: Partial<Rect>) => void
}

function viewport() {
  return { w: window.innerWidth, h: window.innerHeight }
}

/** The area a window may cover: below the menu bar and above the dock. */
export function workArea(): Rect {
  const v = viewport()
  return { x: 0, y: MENUBAR_H, w: v.w, h: v.h - MENUBAR_H - DOCK_SPACE }
}

function place(app: AppKind, count: number): Rect {
  const area = workArea()
  const d = defaults[app]
  const w = Math.min(d.w, area.w - 40)
  const h = Math.min(d.h, area.h - 20)
  const offset = (count % 6) * 28
  return {
    w,
    h,
    x: Math.max(10, Math.round((area.w - w) / 2) + offset - 60),
    y: Math.max(area.y + 8, Math.round(area.y + (area.h - h) / 2) + offset - 40),
  }
}

export const useWindows = create<WindowsState>()(
  persist(
    (set, get) => ({
      windows: [],
      top: 1,
      open: (app, systemId, section) => {
        const id = app === "server" ? `server:${systemId}` : app
        const top = get().top + 1
        const existing = get().windows.find((w) => w.id === id)
        if (existing) {
          set({
            top,
            windows: get().windows.map((w) => (w.id === id ? { ...w, minimized: false, z: top, ...(section ? { section, sectionAt: Date.now() } : {}) } : w)),
          })
          return
        }
        const win: Win = { id, app, systemId, section, sectionAt: section ? Date.now() : undefined, z: top, minimized: false, maximized: false, ...place(app, get().windows.length) }
        set({ top, windows: [...get().windows, win] })
      },
      close: (id) => set({ windows: get().windows.filter((w) => w.id !== id) }),
      closeAll: () => set({ windows: [] }),
      focus: (id) => {
        const w = get().windows.find((x) => x.id === id)
        if (!w || w.z === get().top) return
        const top = get().top + 1
        set({ top, windows: get().windows.map((x) => (x.id === id ? { ...x, z: top } : x)) })
      },
      minimize: (id) => set({ windows: get().windows.map((w) => (w.id === id ? { ...w, minimized: true } : w)) }),
      toggleMaximize: (id) =>
        set({
          windows: get().windows.map((w) => {
            if (w.id !== id) return w
            if (w.maximized) return { ...w, maximized: false, ...(w.restore ?? {}) }
            const area = workArea()
            return { ...w, maximized: true, restore: { x: w.x, y: w.y, w: w.w, h: w.h }, ...area }
          }),
        }),
      setRect: (id, rect) =>
        set({ windows: get().windows.map((w) => (w.id === id ? { ...w, ...rect, maximized: false } : w)) }),
    }),
    { name: "vpsc.windows", partialize: (s) => ({ windows: s.windows, top: s.top }) },
  ),
)

/** The window in front, which the menu bar names. */
export function frontWindow(windows: Win[]) {
  return windows.filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0]
}

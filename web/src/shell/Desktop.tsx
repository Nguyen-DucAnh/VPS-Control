import { useEffect, useState } from "react"
import { MenuBar } from "@/shell/MenuBar"
import { Dock } from "@/shell/Dock"
import { Spotlight } from "@/shell/Spotlight"
import { Window } from "@/shell/Window"
import { OverviewApp } from "@/apps/OverviewApp"
import { ActivityApp } from "@/apps/ActivityApp"
import { ServerApp } from "@/apps/ServerApp"
import { SettingsApp } from "@/apps/SettingsApp"
import { AboutApp } from "@/apps/AboutApp"
import { SystemIcon } from "@/components/SystemIcon"
import { wallpapers } from "@/lib/wallpapers"
import { sortedSystems, useSystems } from "@/store/systems"
import { frontWindow, useWindows, type Win } from "@/store/windows"
import { usePrefs } from "@/store/prefs"
import { useDialogs } from "@/store/dialogs"
import { ContextMenu, Dialogs, systemContext } from "@/shell/Dialogs"

function AppContent({ win }: { win: Win }) {
  switch (win.app) {
    case "overview":
      return <OverviewApp />
    case "activity":
      return <ActivityApp />
    case "server":
      return <ServerApp systemId={win.systemId ?? ""} section={win.section} sectionAt={win.sectionAt} />
    case "settings":
      return <SettingsApp section={win.section} sectionAt={win.sectionAt} />
    case "about":
      return <AboutApp />
  }
}

export function Desktop({ onLogout, dark }: { onLogout: () => void; dark: boolean }) {
  const windows = useWindows((s) => s.windows)
  const open = useWindows((s) => s.open)
  const systems = useSystems((s) => s.systems)
  const start = useSystems((s) => s.start)
  const wallpaper = usePrefs((s) => s.wallpaper)
  const [spotlight, setSpotlight] = useState(false)
  const [selected, setSelected] = useState<string>()

  useEffect(() => {
    let stop: (() => void) | undefined
    let cancelled = false
    start().then((s) => {
      if (cancelled) s()
      else stop = s
    })
    return () => {
      cancelled = true
      stop?.()
    }
  }, [start])

  // The first visit opens the overview, so the desktop is not empty.
  useEffect(() => {
    if (!localStorage.getItem("vpsc.seen")) {
      localStorage.setItem("vpsc.seen", "1")
      open("overview")
    }
  }, [open])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K" || e.key === " ")) {
        e.preventDefault()
        setSpotlight((s) => !s)
      }
      if ((e.ctrlKey || e.metaKey) && e.key === ",") {
        e.preventDefault()
        open("settings")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  const front = frontWindow(windows)
  const list = sortedSystems(systems)

  return (
    <div className="relative h-full w-full overflow-hidden" style={{ background: wallpapers[wallpaper]?.css ?? wallpapers[0].css }} onMouseDown={() => setSelected(undefined)}
      onContextMenu={(e) => {
        e.preventDefault()
        useDialogs.getState().openMenu(e.clientX, e.clientY, [
          { label: "Thêm máy…", onSelect: () => useDialogs.getState().show({ kind: "addSystem" }) },
          { label: "Mở Tổng quan", onSelect: () => open("overview") },
          { separator: true },
          { label: "Đổi hình nền…", onSelect: () => open("settings", undefined, "look") },
        ])
      }}>
      <MenuBar onSpotlight={() => setSpotlight(true)} onLogout={onLogout} dark={dark} />

      {/* Servers sit on the desktop's right edge, as drives do on a Mac. */}
      <div className="absolute right-4 top-[46px] flex max-h-[calc(100%-160px)] flex-col flex-wrap-reverse content-start gap-2">
        {list.map((s) => (
          <button
            key={s.id}
            className="flex w-[92px] flex-col items-center gap-1 rounded-md p-1.5"
            style={{ background: selected === s.id ? "rgba(255,255,255,.16)" : undefined }}
            onMouseDown={(e) => {
              e.stopPropagation()
              setSelected(s.id)
            }}
            onDoubleClick={() => open("server", s.id)}
            {...systemContext(s)}
          >
            <SystemIcon name={s.name} status={s.status} size={52} />
            <span
              className="max-w-full truncate rounded px-1 text-[12px] font-medium text-white"
              style={{ background: selected === s.id ? "var(--select)" : undefined, textShadow: "0 1px 3px rgba(0,0,0,.6)" }}
            >
              {s.name}
            </span>
          </button>
        ))}
      </div>

      {windows.map((w) => (
        <Window key={w.id} win={w} focused={front?.id === w.id}>
          <AppContent win={w} />
        </Window>
      ))}

      <Dock />
      {spotlight && <Spotlight onClose={() => setSpotlight(false)} />}
      <Dialogs />
      <ContextMenu />
    </div>
  )
}

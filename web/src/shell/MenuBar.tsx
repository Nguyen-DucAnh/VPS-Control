import { useEffect, useState } from "react"
import { AlertTriangle, Moon, Search, Sun } from "lucide-react"
import { MenuButton, type MenuEntry } from "@/components/Menu"
import { Sparkline } from "@/components/Gauge"
import { logOut } from "@/lib/pb"
import { sortedSystems, useSystems } from "@/store/systems"
import { frontWindow, useWindows, type Win } from "@/store/windows"
import { usePrefs } from "@/store/prefs"
import { useDialogs } from "@/store/dialogs"

export function appTitle(w: Win | undefined, names: Record<string, string>) {
  if (!w) return "Finder"
  switch (w.app) {
    case "overview":
      return "Tổng quan"
    case "activity":
      return "Activity Monitor"
    case "settings":
      return "Cài đặt"
    case "about":
      return "VPS Control"
    case "server":
      return names[w.systemId ?? ""] ?? "Máy chủ"
  }
}

export function MenuBar({ onSpotlight, onLogout, dark }: { onSpotlight: () => void; onLogout: () => void; dark: boolean }) {
  const systems = useSystems((s) => s.systems)
  const alerts = useSystems((s) => s.alerts)
  const history = useSystems((s) => s.cpuHistory)
  const windows = useWindows((s) => s.windows)
  const { open, close, closeAll, minimize, toggleMaximize } = useWindows.getState()
  const setAppearance = usePrefs((s) => s.setAppearance)
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 15_000)
    return () => window.clearInterval(t)
  }, [])

  const list = sortedSystems(systems)
  const names = Object.fromEntries(list.map((s) => [s.id, s.name]))
  const front = frontWindow(windows)
  const up = list.filter((s) => s.status === "up").length
  const alertList = Object.values(alerts)

  const appleMenu: MenuEntry[] = [
    { label: "Giới thiệu VPS Control", onSelect: () => open("about") },
    { separator: true },
    { label: "Cài đặt…", shortcut: "Ctrl ,", onSelect: () => open("settings") },
    { label: "Thông báo cảnh báo…", onSelect: () => open("settings", undefined, "notify") },
    { separator: true },
    { label: "Khoá màn hình và đăng xuất", onSelect: () => {
      logOut()
      onLogout()
    } },
  ]

  const fileMenu: MenuEntry[] = [
    { label: "Thêm máy…", onSelect: () => useDialogs.getState().show({ kind: "addSystem" }) },
    { label: "Mở Tổng quan", onSelect: () => open("overview") },
    { label: "Mở Activity Monitor", onSelect: () => open("activity") },
    { label: "Tìm máy…", shortcut: "Ctrl K", onSelect: onSpotlight },
    { separator: true },
    ...list.map((s) => ({ label: s.name, onSelect: () => open("server", s.id) })),
  ]

  const windowMenu: MenuEntry[] = [
    { label: "Thu nhỏ", disabled: !front, onSelect: () => front && minimize(front.id) },
    { label: "Phóng to", disabled: !front, onSelect: () => front && toggleMaximize(front.id) },
    { label: "Đóng cửa sổ", disabled: !front, onSelect: () => front && close(front.id) },
    { label: "Đóng tất cả", disabled: !windows.length, onSelect: closeAll },
    { separator: true },
    ...windows.map((w) => ({
      label: appTitle(w, names),
      checked: front?.id === w.id,
      onSelect: () => open(w.app, w.systemId),
    })),
  ]

  const alertMenu: MenuEntry[] = alertList.length
    ? alertList.map((a) => ({
        label: `${names[a.system] ?? "?"} · ${alertName(a.name)}`,
        onSelect: () => open("server", a.system),
      }))
    : [{ label: "Không có cảnh báo nào", disabled: true }]

  return (
    <div className="glass absolute inset-x-0 top-0 z-[90000] flex h-[30px] items-center gap-0.5 px-2 text-[13px] text-white" style={{ background: "var(--menubar)", textShadow: "0 0 8px rgba(0,0,0,.25)" }}>
      <MenuButton items={appleMenu} className="px-3">
        <img src="/favicon.svg" alt="VPS Control" className="h-[15px] w-[15px]" />
      </MenuButton>
      <MenuButton items={[{ label: "Giới thiệu", onSelect: () => open("about") }]} bold>
        {appTitle(front, names)}
      </MenuButton>
      <MenuButton items={fileMenu}>Tệp</MenuButton>
      <MenuButton items={windowMenu}>Cửa sổ</MenuButton>

      <div className="ml-auto flex items-center gap-1">
        <button className="flex h-[22px] items-center gap-2 rounded-[5px] px-2 hover:bg-white/10" onClick={() => open("activity")} title="CPU trung bình của các máy">
          <Sparkline values={history} width={44} height={14} color="#fff" />
          <span className="font-medium tabular-nums">
            {up}/{list.length}
          </span>
        </button>
        <MenuButton items={alertMenu} align="right">
          <span className="flex items-center gap-1">
            <AlertTriangle size={14} style={{ color: alertList.length ? "#ffd60a" : undefined }} />
            {alertList.length > 0 && <span className="font-semibold tabular-nums">{alertList.length}</span>}
          </span>
        </MenuButton>
        <button className="flex h-[22px] items-center rounded-[5px] px-2 hover:bg-white/10" onClick={onSpotlight} aria-label="Tìm">
          <Search size={14} />
        </button>
        <button className="flex h-[22px] items-center rounded-[5px] px-2 hover:bg-white/10" onClick={() => setAppearance(dark ? "light" : "dark")} aria-label="Đổi giao diện">
          {dark ? <Sun size={14} /> : <Moon size={14} />}
        </button>
        <span className="px-2 font-medium tabular-nums">
          {now.toLocaleDateString("vi-VN", { weekday: "short", day: "numeric", month: "short" })} {now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
        </span>
      </div>
    </div>
  )
}

const alertNames: Record<string, string> = {
  Status: "Mất kết nối",
  CPU: "CPU cao",
  CPUIOWait: "CPU chờ I/O cao",
  CPUSteal: "CPU bị chiếm (steal) cao",
  GPU: "GPU cao",
  NetworkMonitorLoss: "Mất gói khi kiểm tra mạng",
  NetworkMonitorCert: "Chứng chỉ sắp hết hạn",
  Memory: "RAM cao",
  Disk: "Ổ đĩa đầy",
  Bandwidth: "Băng thông cao",
  Temperature: "Nhiệt độ cao",
  LoadAvg1: "Tải cao (1 phút)",
  LoadAvg5: "Tải cao (5 phút)",
  LoadAvg15: "Tải cao (15 phút)",
}

function alertName(n: string) {
  return alertNames[n] ?? n
}

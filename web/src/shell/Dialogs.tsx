import { useEffect, useRef, useState, type ReactNode } from "react"
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react"
import { Button, CopyBlock, TextField } from "@/components/ui"
import { SystemIcon } from "@/components/SystemIcon"
import { createSystem, deleteSystem, firewallCommands, hubKey, installCommand, setPaused, systemToken, uninstallCommand, updateSystem } from "@/lib/manage"
import { useDialogs } from "@/store/dialogs"
import { useSystems } from "@/store/systems"
import { usePrefs } from "@/store/prefs"
import { useWindows } from "@/store/windows"
import type { MenuEntry } from "@/components/Menu"
import type { SystemRecord } from "@/lib/types"

/** A centred panel over a dimmed desktop, closed by Escape. */
function Panel({ children, onClose, width = 520 }: { children: ReactNode; onClose: () => void; width?: number }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])
  return (
    <div className="absolute inset-0 z-[96000] grid place-items-center bg-black/30" onMouseDown={onClose}>
      <div
        className="window window-open scroll max-h-[86vh] p-5 text-fg"
        style={{ width, maxWidth: "94vw", position: "relative" }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}

export function Dialogs() {
  const dialog = useDialogs((s) => s.dialog)
  const hide = useDialogs((s) => s.hide)
  const systems = useSystems((s) => s.systems)
  if (!dialog) return null
  if (dialog.kind === "addSystem") return <SystemForm onClose={hide} />
  const system = systems[dialog.systemId]
  if (!system) return null
  if (dialog.kind === "editSystem") return <SystemForm system={system} onClose={hide} />
  return <DeleteSystem system={system} onClose={hide} />
}

function SystemForm({ system, onClose }: { system?: SystemRecord; onClose: () => void }) {
  const agentHubUrl = usePrefs((s) => s.agentHubUrl)
  const ip = usePrefs((s) => s.hubIp)
  const setIp = usePrefs((s) => s.setHubIp)
  const [name, setName] = useState(system?.name ?? "")
  const [host, setHost] = useState(system?.host ?? "")
  const [port, setPort] = useState(system?.port || "45876")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [done, setDone] = useState<{ key: string; token: string; port: string; name: string }>()
  const [existing, setExisting] = useState<{ key: string; token: string }>()

  // editing shows the install command too, for reinstalling an agent
  useEffect(() => {
    if (!system) return
    Promise.all([hubKey(), systemToken(system.id).catch(() => "")])
      .then(([key, token]) => setExisting({ key, token }))
      .catch(() => {})
  }, [system])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !host.trim()) return
    setBusy(true)
    setError("")
    try {
      const input = { name: name.trim(), host: host.trim(), port: port.trim() || "45876" }
      if (system) {
        await updateSystem(system.id, input)
        onClose()
      } else {
        const [{ token }, key] = await Promise.all([createSystem(input), hubKey()])
        setDone({ key, token, port: input.port, name: input.name })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    const fw = firewallCommands(done.port, ip || "<IP server chính>")
    return (
      <Panel onClose={onClose} width={640}>
        <div className="mb-4 flex items-center gap-3">
          <CheckCircle2 size={28} className="text-ok" />
          <div>
            <div className="text-[15px] font-semibold">Đã thêm {done.name}</div>
            <div className="text-[12px] text-fg-2">Làm 2 bước dưới đây trên VPS đó. Máy sẽ có chấm xanh khoảng 1 phút sau.</div>
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <CopyBlock label="1. Cài agent (chạy trên VPS mới)" text={installCommand(done.port, done.key, done.token, agentHubUrl)} />
          <div className="flex flex-col gap-2">
            <span className="text-[12px] text-fg-2">2. Mở cổng {done.port}, chỉ cho server chính vào</span>
            <TextField label="IP của server chạy VPS Control" value={ip} onChange={setIp} placeholder="ví dụ 168.107.80.59" />
            <CopyBlock label="Ubuntu/Debian dùng ufw" text={fw.ufw} />
            <CopyBlock label="Hoặc iptables (thường gặp trên Oracle Cloud)" text={fw.iptables} />
            <p className="text-[11px] leading-relaxed text-fg-3">
              VPS ở nhà cung cấp cloud (Oracle, AWS, Google…) còn có tường lửa trên trang quản lý của họ: mở thêm cổng {done.port} cho IP trên ở đó.
            </p>
          </div>
        </div>
        <div className="mt-5 flex justify-end">
          <Button kind="primary" onClick={onClose}>
            Xong
          </Button>
        </div>
      </Panel>
    )
  }

  return (
    <Panel onClose={onClose} width={system ? 620 : 460}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="mb-1 flex items-center gap-3">
          <SystemIcon name={name || "?"} size={40} showDot={false} />
          <div>
            <div className="text-[15px] font-semibold">{system ? `Sửa ${system.name}` : "Thêm máy"}</div>
            <div className="text-[12px] text-fg-2">{system ? "Đổi tên, địa chỉ hoặc cổng của máy" : "Nhập tên và IP của VPS cần theo dõi"}</div>
          </div>
        </div>
        <TextField label="Tên" value={name} onChange={setName} placeholder="ví dụ web-prod" autoFocus />
        <TextField label="IP hoặc tên miền của VPS" value={host} onChange={setHost} placeholder="ví dụ 203.0.113.10" />
        <TextField label="Cổng agent" value={port} onChange={setPort} placeholder="45876" />
        {existing && system && (
          <CopyBlock label="Lệnh cài lại agent (nếu cần)" text={installCommand(system.port, existing.key, existing.token, agentHubUrl)} />
        )}
        {error && <div className="text-[12px] text-crit">{error}</div>}
        <div className="mt-2 flex justify-end gap-2">
          <Button onClick={onClose}>Huỷ</Button>
          <Button kind="primary" type="submit" disabled={busy || !name.trim() || !host.trim()}>
            {busy && <Loader2 size={13} className="animate-spin" />}
            {system ? "Lưu" : "Thêm máy"}
          </Button>
        </div>
      </form>
    </Panel>
  )
}

function DeleteSystem({ system, onClose }: { system: SystemRecord; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const ref = useRef<HTMLButtonElement>(null)
  const close = useWindows((s) => s.close)
  return (
    <Panel onClose={onClose} width={420}>
      <div className="flex flex-col items-center gap-3 text-center">
        <AlertTriangle size={40} className="text-warn" />
        <div className="text-[14px] font-semibold">Xoá {system.name}?</div>
        <p className="text-[12px] leading-relaxed text-fg-2">
          Toàn bộ lịch sử số liệu và cảnh báo của máy này sẽ bị xoá, không lấy lại được. Agent trên VPS vẫn còn; muốn gỡ thì chạy lệnh dưới trên VPS đó.
        </p>
        <div className="w-full text-left">
          <CopyBlock text={uninstallCommand} />
        </div>
        {error && <div className="text-[12px] text-crit">{error}</div>}
        <div className="mt-1 flex w-full gap-2">
          <Button className="flex-1" onClick={onClose}>
            Huỷ
          </Button>
          <button
            ref={ref}
            disabled={busy}
            className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md bg-crit px-3 text-[13px] font-medium text-white disabled:opacity-50"
            onClick={async () => {
              setBusy(true)
              try {
                await deleteSystem(system.id)
                close(`server:${system.id}`)
                onClose()
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e))
                setBusy(false)
              }
            }}
          >
            {busy && <Loader2 size={13} className="animate-spin" />}
            Xoá
          </button>
        </div>
      </div>
    </Panel>
  )
}

/** The menu of one server, used by its dock icon, desktop icon, card and window. */
export function systemMenu(system: SystemRecord): MenuEntry[] {
  const { open } = useWindows.getState()
  const { show } = useDialogs.getState()
  const paused = system.status === "paused"
  return [
    { label: "Mở", onSelect: () => open("server", system.id) },
    { label: "Cảnh báo…", onSelect: () => open("server", system.id, "alerts") },
    { separator: true },
    { label: "Sửa…", onSelect: () => show({ kind: "editSystem", systemId: system.id }) },
    {
      label: paused ? "Tiếp tục theo dõi" : "Tạm dừng theo dõi",
      onSelect: () => void setPaused(system, !paused).catch(() => {}),
    },
    { separator: true },
    { label: "Xoá…", onSelect: () => show({ kind: "deleteSystem", systemId: system.id }) },
  ]
}

/** The right-click menu, placed at the pointer and kept on screen. */
export function ContextMenu() {
  const menu = useDialogs((s) => s.menu)
  const closeMenu = useDialogs((s) => s.closeMenu)
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number }>()

  useEffect(() => {
    if (!menu) return
    setPos({ x: menu.x, y: menu.y })
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && closeMenu()
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeMenu()
    window.addEventListener("mousedown", onDown)
    window.addEventListener("keydown", onKey)
    window.addEventListener("blur", closeMenu)
    return () => {
      window.removeEventListener("mousedown", onDown)
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("blur", closeMenu)
    }
  }, [menu, closeMenu])

  useEffect(() => {
    const el = ref.current
    if (!el || !menu) return
    const r = el.getBoundingClientRect()
    const x = Math.min(menu.x, window.innerWidth - r.width - 6)
    const y = menu.y + r.height > window.innerHeight - 6 ? menu.y - r.height : menu.y
    if (x !== pos?.x || y !== pos?.y) setPos({ x, y })
  })

  if (!menu) return null
  return (
    <div ref={ref} className="menu fade-in fixed z-[99000] min-w-[200px] text-fg" style={{ left: pos?.x ?? menu.x, top: pos?.y ?? menu.y }}>
      {menu.items.map((it, i) =>
        it.separator ? (
          <div key={i} className="mx-2 my-1 h-px bg-line-strong" />
        ) : (
          <div
            key={i}
            role="menuitem"
            aria-disabled={it.disabled}
            className="menu-item"
            onMouseUp={() => {
              if (it.disabled) return
              closeMenu()
              it.onSelect?.()
            }}
          >
            {it.label}
          </div>
        ),
      )}
    </div>
  )
}

/** Props for an element whose right click opens a server's menu. */
export function systemContext(system: SystemRecord) {
  return {
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault()
      e.stopPropagation()
      useDialogs.getState().openMenu(e.clientX, e.clientY, systemMenu(system))
    },
  }
}

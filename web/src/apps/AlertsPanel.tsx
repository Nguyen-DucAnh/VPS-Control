import { useEffect, useRef, useState } from "react"
import { Bell, Loader2 } from "lucide-react"
import { Slider, Switch } from "@/components/ui"
import { alertKinds, removeAlert, systemAlerts, upsertAlert, type AlertKind } from "@/lib/manage"
import { pb } from "@/lib/pb"
import { useWindows } from "@/store/windows"
import type { AlertRecord, SystemRecord } from "@/lib/types"

interface Draft {
  on: boolean
  value: number
  min: number
}

/** A server's alerts: each kind on or off, with its threshold and how many minutes it must last. */
export function AlertsPanel({ system }: { system: SystemRecord }) {
  const [alerts, setAlerts] = useState<Record<string, AlertRecord>>({})
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    let cancelled = false
    let unsub: (() => Promise<void>) | undefined
    systemAlerts(system.id)
      .then((list) => {
        if (cancelled) return
        setAlerts(Object.fromEntries(list.map((a) => [a.name, a])))
        setLoaded(true)
      })
      .catch((e) => setError(String(e?.message ?? e)))
    pb.collection("alerts")
      .subscribe<AlertRecord>(
        "*",
        ({ action, record }) => {
          if (record.system !== system.id) return
          setAlerts((prev) => {
            const next = { ...prev }
            if (action === "delete") delete next[record.name]
            else next[record.name] = record
            return next
          })
        },
        { filter: pb.filter("system={:id}", { id: system.id }) },
      )
      .then((u) => (cancelled ? void u() : (unsub = u)))
      .catch(() => {})
    return () => {
      cancelled = true
      void unsub?.()
    }
  }, [system.id])

  const notifyOpen = () => useWindows.getState().open("settings", undefined, "notify")

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3 rounded-xl border border-line bg-fill p-3.5 text-[12px] text-fg-2">
        <Bell size={16} className="mt-0.5 shrink-0 text-warn" />
        <div>
          Bật một cảnh báo, đặt ngưỡng và số phút nó phải kéo dài. Cảnh báo gửi tới các kênh trong{" "}
          <button className="text-accent hover:underline" onClick={notifyOpen}>
            Cài đặt › Thông báo
          </button>{" "}
          (Telegram, Discord, email…).
        </div>
      </div>
      {error && <div className="text-[12px] text-crit">Không tải được cảnh báo: {error}</div>}
      {!loaded && !error && <div className="text-[12px] text-fg-3">Đang tải…</div>}
      {loaded &&
        alertKinds.map((k) => <AlertRow key={k.name} kind={k} systemId={system.id} alert={alerts[k.name]} />)}
    </div>
  )
}

function AlertRow({ kind, systemId, alert }: { kind: AlertKind; systemId: string; alert?: AlertRecord }) {
  const fromAlert = (): Draft => ({
    on: !!alert,
    value: alert?.value ?? kind.start,
    min: alert?.min || 10,
  })
  const [draft, setDraft] = useState<Draft>(fromAlert)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const latest = useRef(draft)
  latest.current = draft

  // follow changes saved elsewhere (another window, Beszel's own page)
  useEffect(() => {
    if (!saving) setDraft(fromAlert())
  }, [alert?.id, alert?.value, alert?.min])

  const save = async (d: Draft) => {
    setSaving(true)
    setError("")
    try {
      if (d.on) await upsertAlert(systemId, kind.name, kind.noValue ? 0 : d.value, d.min)
      else await removeAlert(systemId, kind.name)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const triggered = alert?.triggered
  return (
    <section className="rounded-xl border border-line bg-fill p-3.5" style={triggered ? { borderColor: "var(--crit)" } : undefined}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[13px] font-semibold">
            {kind.label}
            {triggered && <span className="rounded-full bg-crit px-1.5 text-[10px] font-semibold text-white">ĐANG BÁO</span>}
            {saving && <Loader2 size={12} className="animate-spin text-fg-3" />}
          </div>
          <div className="text-[11px] text-fg-2">{kind.desc}</div>
        </div>
        <Switch
          label={kind.label}
          checked={draft.on}
          onChange={(on) => {
            const d = { ...draft, on }
            setDraft(d)
            void save(d)
          }}
        />
      </div>
      {draft.on && (
        <div className="mt-3 flex flex-col gap-2.5 border-t border-line pt-3 text-[12px]">
          {!kind.noValue && (
            <div className="flex items-center gap-3">
              <span className="w-24 text-fg-2">Vượt ngưỡng</span>
              <Slider
                value={draft.value}
                min={kind.min}
                max={kind.max}
                step={kind.step}
                onChange={(value) => setDraft({ ...draft, value })}
                onCommit={() => void save(latest.current)}
              />
              <span className="w-20 text-right font-medium tabular-nums">
                {kind.step < 1 ? draft.value.toFixed(1) : draft.value}
                {kind.unit}
              </span>
            </div>
          )}
          <div className="flex items-center gap-3">
            <span className="w-24 text-fg-2">{kind.noValue ? "Mất kết nối quá" : "Kéo dài"}</span>
            <Slider value={draft.min} min={1} max={60} onChange={(min) => setDraft({ ...draft, min })} onCommit={() => void save(latest.current)} />
            <span className="w-20 text-right font-medium tabular-nums">{draft.min} phút</span>
          </div>
        </div>
      )}
      {error && <div className="mt-2 text-[11px] text-crit">{error}</div>}
    </section>
  )
}

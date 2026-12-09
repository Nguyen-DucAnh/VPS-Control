import { useEffect, useState } from "react"
import { Bell, Check, Loader2, Monitor, Moon, Plus, Send, Server, Sun, SunMoon, Trash2 } from "lucide-react"
import { DragRegion, TrafficLights, useWindowFocused } from "@/shell/Window"
import { Button, TextField } from "@/components/ui"
import { wallpapers } from "@/lib/wallpapers"
import { pb } from "@/lib/pb"
import { loadNotify, saveNotify, testNotification } from "@/lib/manage"
import { usePrefs, type Appearance } from "@/store/prefs"

type Pane = "look" | "notify" | "agents"

const panes: { key: Pane; label: string; icon: React.ReactNode; color: string }[] = [
  { key: "look", label: "Giao diện", icon: <Monitor size={13} />, color: "#0a84ff" },
  { key: "notify", label: "Thông báo", icon: <Bell size={13} />, color: "#ff453a" },
  { key: "agents", label: "Thêm máy", icon: <Server size={13} />, color: "#30d158" },
]

export function SettingsApp({ section, sectionAt }: { section?: string; sectionAt?: number }) {
  const [pane, setPane] = useState<Pane>((section as Pane) || "look")
  const focused = useWindowFocused()
  useEffect(() => {
    if (section && panes.some((p) => p.key === section)) setPane(section as Pane)
  }, [section, sectionAt])

  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-[190px] shrink-0 flex-col border-r border-line" style={{ background: "var(--sidebar)" }}>
        <DragRegion className="flex h-[52px] shrink-0 items-center px-4">
          <TrafficLights />
        </DragRegion>
        <nav className="flex flex-col gap-0.5 px-2.5">
          {panes.map((p) => (
            <button
              key={p.key}
              onClick={() => setPane(p.key)}
              className="flex items-center gap-2 rounded-md px-2 py-1 text-left text-[13px]"
              style={{ background: pane === p.key ? (focused ? "var(--select)" : "var(--fill-2)") : undefined, color: pane === p.key && focused ? "white" : undefined }}
            >
              <span className="grid h-5 w-5 place-items-center rounded-[5px] text-white" style={{ background: p.color }}>
                {p.icon}
              </span>
              {p.label}
            </button>
          ))}
        </nav>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col">
        <DragRegion className="flex h-[52px] shrink-0 items-center border-b border-line px-5" style={{ background: "var(--toolbar)" }}>
          <div className={`text-[14px] font-semibold ${focused ? "" : "text-fg-2"}`}>{panes.find((p) => p.key === pane)?.label}</div>
        </DragRegion>
        <div className="scroll min-h-0 flex-1 p-5">
          {pane === "look" && <LookPane />}
          {pane === "notify" && <NotifyPane />}
          {pane === "agents" && <AgentsPane />}
        </div>
      </main>
    </div>
  )
}

function Group({ title, children, note }: { title: string; children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <section className="mb-5">
      <h3 className="mb-2 text-[12px] font-semibold text-fg-2">{title}</h3>
      <div className="rounded-xl border border-line bg-fill p-4">{children}</div>
      {note && <p className="mt-1.5 px-1 text-[11px] leading-relaxed text-fg-3">{note}</p>}
    </section>
  )
}

function LookPane() {
  const { appearance, wallpaper, setAppearance, setWallpaper } = usePrefs()
  const email = (pb.authStore.record?.email as string | undefined) ?? ""
  const looks: { key: Appearance; label: string; icon: React.ReactNode }[] = [
    { key: "auto", label: "Tự động", icon: <SunMoon size={18} /> },
    { key: "light", label: "Sáng", icon: <Sun size={18} /> },
    { key: "dark", label: "Tối", icon: <Moon size={18} /> },
  ]
  return (
    <>
      <Group title="Giao diện">
        <div className="flex gap-3">
          {looks.map((l) => (
            <button
              key={l.key}
              onClick={() => setAppearance(l.key)}
              className="flex w-24 flex-col items-center gap-1.5 rounded-lg border p-3 text-[12px]"
              style={{ borderColor: appearance === l.key ? "var(--accent)" : "var(--line)", background: appearance === l.key ? "var(--fill-2)" : "transparent" }}
            >
              {l.icon}
              {l.label}
            </button>
          ))}
        </div>
      </Group>
      <Group title="Hình nền">
        <div className="grid grid-cols-5 gap-3">
          {wallpapers.map((w, i) => (
            <button key={w.name} onClick={() => setWallpaper(i)} className="flex flex-col items-center gap-1.5 text-[11px]">
              <div className="relative h-14 w-full rounded-lg" style={{ background: w.css, boxShadow: wallpaper === i ? "0 0 0 2px var(--accent)" : "0 0 0 1px var(--line)" }}>
                {wallpaper === i && (
                  <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-accent text-white">
                    <Check size={11} strokeWidth={3} />
                  </span>
                )}
              </div>
              {w.name}
            </button>
          ))}
        </div>
      </Group>
      <Group title="Tài khoản">
        <div className="text-[12px] text-fg-2">Đang đăng nhập: {email || "–"}</div>
      </Group>
    </>
  )
}

// Shoutrrr URLs, as Beszel's notification settings take them (https://beszel.dev/guide/notifications).
const templates: { label: string; url: string }[] = [
  { label: "Telegram", url: "telegram://BOT_TOKEN@telegram?chats=CHAT_ID" },
  { label: "Discord", url: "discord://TOKEN@WEBHOOK_ID" },
  { label: "ntfy", url: "ntfy://ntfy.sh/TEN_KENH" },
  { label: "Slack", url: "slack://hook:TOKEN@webhook" },
]

function NotifyPane() {
  const [webhooks, setWebhooks] = useState<string[]>([])
  const [emails, setEmails] = useState("")
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<{ ok: boolean; text: string }>()

  useEffect(() => {
    loadNotify()
      .then((n) => {
        setWebhooks(n.webhooks)
        setEmails(n.emails.join(", "))
        setLoaded(true)
      })
      .catch((e) => setStatus({ ok: false, text: `Không tải được: ${e?.message ?? e}` }))
  }, [])

  const save = async () => {
    setSaving(true)
    setStatus(undefined)
    try {
      const list = emails
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      await saveNotify({ emails: list, webhooks: webhooks.map((w) => w.trim()).filter(Boolean) })
      setStatus({ ok: true, text: "Đã lưu" })
    } catch (e) {
      const msg = (e as { data?: { message?: string } }).data?.message ?? (e instanceof Error ? e.message : String(e))
      setStatus({ ok: false, text: `Lưu không được: ${msg}` })
    } finally {
      setSaving(false)
    }
  }

  if (!loaded) return <div className="text-[12px] text-fg-3">{status?.text ?? "Đang tải…"}</div>

  return (
    <>
      <Group
        title="Kênh nhận cảnh báo"
        note={
          <>
            Mỗi dòng là một địa chỉ theo dạng Shoutrrr. Telegram: tạo bot với @BotFather để lấy BOT_TOKEN, nhắn cho bot một tin, rồi lấy CHAT_ID (ví dụ qua
            @userinfobot). Xem thêm các dịch vụ khác ở beszel.dev/guide/notifications.
          </>
        }
      >
        <div className="flex flex-col gap-2.5">
          {webhooks.length === 0 && <div className="text-[12px] text-fg-3">Chưa có kênh nào.</div>}
          {webhooks.map((w, i) => (
            <WebhookRow
              key={i}
              url={w}
              onChange={(v) => setWebhooks(webhooks.map((x, j) => (j === i ? v : x)))}
              onRemove={() => setWebhooks(webhooks.filter((_, j) => j !== i))}
            />
          ))}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[12px] text-fg-2">Thêm:</span>
            {templates.map((t) => (
              <Button key={t.label} onClick={() => setWebhooks([...webhooks, t.url])}>
                <Plus size={12} />
                {t.label}
              </Button>
            ))}
            <Button onClick={() => setWebhooks([...webhooks, ""])}>
              <Plus size={12} />
              Khác
            </Button>
          </div>
        </div>
      </Group>
      <Group title="Email" note="Email chỉ gửi được khi hub đã cấu hình máy chủ SMTP. Nếu chưa, dùng Telegram cho đơn giản.">
        <TextField value={emails} onChange={setEmails} placeholder="ban@vi-du.com, nguoi-khac@vi-du.com" />
      </Group>
      <div className="flex items-center justify-end gap-3">
        {status && <span className={`text-[12px] ${status.ok ? "text-ok" : "text-crit"}`}>{status.text}</span>}
        <Button kind="primary" onClick={save} disabled={saving}>
          {saving && <Loader2 size={13} className="animate-spin" />}
          Lưu
        </Button>
      </div>
    </>
  )
}

function WebhookRow({ url, onChange, onRemove }: { url: string; onChange: (v: string) => void; onRemove: () => void }) {
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string }>()
  const test = async () => {
    setTesting(true)
    setResult(undefined)
    try {
      const r = await testNotification(url.trim())
      setResult(!r.err ? { ok: true, text: "Đã gửi, hãy kiểm tra ứng dụng nhận" } : { ok: false, text: String(r.err) })
    } catch (e) {
      const msg = (e as { data?: { message?: string } }).data?.message ?? (e instanceof Error ? e.message : String(e))
      setResult({ ok: false, text: msg })
    } finally {
      setTesting(false)
    }
  }
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <TextField value={url} onChange={onChange} placeholder="telegram://BOT_TOKEN@telegram?chats=CHAT_ID" mono />
        </div>
        <Button onClick={test} disabled={testing || !url.trim()}>
          {testing ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
          Gửi thử
        </Button>
        <button className="grid h-7 w-7 place-items-center rounded-md text-fg-2 hover:bg-fill-2 hover:text-crit" onClick={onRemove} aria-label="Xoá kênh">
          <Trash2 size={14} />
        </button>
      </div>
      {result && <span className={`pl-1 text-[11px] ${result.ok ? "text-ok" : "text-crit"}`}>{result.text}</span>}
    </div>
  )
}

function AgentsPane() {
  const { hubIp, agentHubUrl, setHubIp, setAgentHubUrl } = usePrefs()
  return (
    <>
      <Group title="Server chính" note="IP công khai của server đang chạy Beszel và VPS Control. Dùng trong lệnh mở cổng hiện ra khi thêm máy.">
        <TextField value={hubIp} onChange={setHubIp} placeholder="ví dụ 168.107.80.59" />
      </Group>
      <Group
        title="Địa chỉ hub cho agent (không bắt buộc)"
        note="Để trống: server chính tự gọi tới agent qua cổng 45876 (hub vẫn kín). Chỉ điền khi hub có địa chỉ mà các VPS gọi tới được, ví dụ qua Tailscale."
      >
        <TextField value={agentHubUrl} onChange={setAgentHubUrl} placeholder="http://100.x.y.z:18091" />
      </Group>
    </>
  )
}

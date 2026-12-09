// Changes made through the hub's API, the same calls Beszel's own client makes:
// add-system.tsx, system-actions-button.tsx, alerts-sheet.tsx and settings/notifications.tsx.
import { pb } from "@/lib/pb"
import type { AlertRecord, SystemRecord } from "@/lib/types"

let keyCache: string | undefined

/** The hub's public SSH key, which every agent is installed with. */
export async function hubKey(): Promise<string> {
  if (keyCache) return keyCache
  const info = await pb.send<{ key: string }>("/api/beszel/info", {})
  keyCache = info.key
  return info.key
}

export interface SystemInput {
  name: string
  host: string
  port: string
}

/** Adds a system and its fingerprint token, as Beszel's Add System dialog does. Returns the token. */
export async function createSystem(input: SystemInput): Promise<{ system: SystemRecord; token: string }> {
  const userId = pb.authStore.record?.id
  if (!userId) throw new Error("chưa đăng nhập")
  const token = crypto.randomUUID()
  const system = await pb.collection("systems").create<SystemRecord>({ ...input, users: userId })
  await pb.collection("fingerprints").create({ system: system.id, token })
  return { system, token }
}

export async function updateSystem(id: string, input: SystemInput) {
  // users is not sent, so other users of a shared system keep it
  await pb.collection("systems").update(id, { ...input, status: "pending" })
}

export async function systemToken(id: string): Promise<string> {
  const r = await pb.collection("fingerprints").getFirstListItem<{ token: string }>(pb.filter("system={:id}", { id }), { fields: "token" })
  return r.token
}

export async function setPaused(system: SystemRecord, paused: boolean) {
  await pb.collection("systems").update(system.id, { status: paused ? "paused" : "pending" })
}

/** Removes the agent from a server; the install script re-runs itself with sudo, as its install does. */
export const uninstallCommand = "curl -sL https://get.beszel.dev -o /tmp/install-agent.sh && chmod +x /tmp/install-agent.sh && /tmp/install-agent.sh -u"

export async function deleteSystem(id: string) {
  await pb.collection("systems").delete(id)
}

/**
 * The command that installs the agent on a server. Beszel's own adds "-url" with the hub's address so the
 * agent can dial it; here the hub stays on 127.0.0.1, so the hub dials the agent instead, and "-url" is
 * added only when an address the agents can reach is set in Settings.
 */
export function installCommand(port: string, key: string, token: string, hubUrl?: string) {
  let cmd = `curl -sL https://get.beszel.dev -o /tmp/install-agent.sh && chmod +x /tmp/install-agent.sh && /tmp/install-agent.sh -p ${port || "45876"} -k "${key}"`
  if (token) cmd += ` -t "${token}"`
  if (hubUrl?.trim()) cmd += ` -url "${hubUrl.trim()}"`
  return cmd
}

/** Opens the agent's port to the hub's server only. */
export function firewallCommands(port: string, hubIp: string) {
  const p = port || "45876"
  return {
    ufw: `sudo ufw allow from ${hubIp} to any port ${p} proto tcp`,
    iptables: `sudo iptables -I INPUT -p tcp -s ${hubIp} --dport ${p} -j ACCEPT && sudo netfilter-persistent save`,
  }
}

// ---- alerts -------------------------------------------------------------------------------------

export interface AlertKind {
  name: string
  label: string
  desc: string
  unit: string
  min: number
  max: number
  step: number
  start: number
  /** the alert has no threshold, only a duration (Status) */
  noValue?: boolean
}

// The alerts Beszel offers for a system, with its ranges and defaults (alerts.ts, alerts-sheet.tsx).
export const alertKinds: AlertKind[] = [
  { name: "Status", label: "Mất kết nối", desc: "Báo khi máy chuyển giữa đang chạy và mất kết nối", unit: "", min: 0, max: 0, step: 1, start: 0, noValue: true },
  { name: "CPU", label: "CPU", desc: "Báo khi CPU vượt ngưỡng", unit: "%", min: 1, max: 99, step: 1, start: 80 },
  { name: "Memory", label: "RAM", desc: "Báo khi RAM vượt ngưỡng", unit: "%", min: 1, max: 99, step: 1, start: 80 },
  { name: "Disk", label: "Ổ đĩa", desc: "Báo khi một ổ đĩa đầy quá ngưỡng", unit: "%", min: 1, max: 99, step: 1, start: 80 },
  { name: "Bandwidth", label: "Băng thông", desc: "Báo khi tổng gửi và nhận vượt ngưỡng", unit: " MB/s", min: 1, max: 250, step: 1, start: 80 },
  { name: "Temperature", label: "Nhiệt độ", desc: "Báo khi một cảm biến vượt ngưỡng", unit: "°C", min: 1, max: 99, step: 1, start: 80 },
  { name: "LoadAvg5", label: "Tải trung bình 5 phút", desc: "Báo khi tải 5 phút vượt ngưỡng", unit: "", min: 0.1, max: 100, step: 0.1, start: 10 },
]

export async function systemAlerts(systemId: string): Promise<AlertRecord[]> {
  return pb.collection("alerts").getFullList<AlertRecord>({ filter: pb.filter("system={:id}", { id: systemId }) })
}

export async function upsertAlert(systemId: string, name: string, value: number, min: number) {
  await pb.send("/api/beszel/user-alerts", { method: "POST", body: { name, value, min, systems: [systemId], overwrite: true } })
}

export async function removeAlert(systemId: string, name: string) {
  await pb.send("/api/beszel/user-alerts", { method: "DELETE", body: { name, systems: [systemId] } })
}

// ---- notifications ------------------------------------------------------------------------------

export interface NotifySettings {
  emails: string[]
  webhooks: string[]
}

async function settingsRecord() {
  try {
    return await pb.collection("user_settings").getFirstListItem<{ id: string; settings: Record<string, unknown> }>("", { fields: "id,settings" })
  } catch {
    // a user who never opened Beszel's own page has no settings yet; Beszel creates them the same way
    return await pb.collection("user_settings").create<{ id: string; settings: Record<string, unknown> }>({ user: pb.authStore.record?.id })
  }
}

export async function loadNotify(): Promise<NotifySettings> {
  const r = await settingsRecord()
  const s = (r.settings ?? {}) as { emails?: string[]; webhooks?: string[] }
  return { emails: s.emails ?? [], webhooks: s.webhooks ?? [] }
}

export async function saveNotify(n: NotifySettings) {
  const r = await settingsRecord()
  await pb.collection("user_settings").update(r.id, { settings: { ...(r.settings ?? {}), emails: n.emails, webhooks: n.webhooks } })
}

export async function testNotification(url: string) {
  return pb.send<{ err?: string | boolean }>("/api/beszel/test-notification", { method: "POST", body: { url } })
}

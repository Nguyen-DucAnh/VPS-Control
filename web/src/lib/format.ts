const KiB = 1024
const MiB = KiB * 1024
const GiB = MiB * 1024
export const units = { KiB, MiB, GiB }

export function bytes(n: number | undefined | null, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return "–"
  const abs = Math.abs(n)
  if (abs >= 1024 * GiB) return `${(n / (1024 * GiB)).toFixed(digits)} TB`
  if (abs >= GiB) return `${(n / GiB).toFixed(digits)} GB`
  if (abs >= MiB) return `${(n / MiB).toFixed(digits)} MB`
  if (abs >= KiB) return `${(n / KiB).toFixed(0)} KB`
  return `${Math.round(n)} B`
}

export function rate(n: number | undefined | null): string {
  if (n == null || !Number.isFinite(n)) return "–"
  return `${bytes(n)}/s`
}

export function pct(n: number | undefined | null, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return "–"
  return `${n.toFixed(n >= 100 ? 0 : digits)}%`
}

export function uptime(seconds: number | undefined): string {
  if (!seconds) return "–"
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d} ngày ${h} giờ`
  if (h > 0) return `${h} giờ ${m} phút`
  return `${m} phút`
}

export function osName(os: number | undefined): string {
  switch (os) {
    case 0:
      return "Linux"
    case 1:
      return "macOS"
    case 2:
      return "Windows"
    case 3:
      return "FreeBSD"
    default:
      return "Không rõ"
  }
}

/** Bandwidth of a system's latest info, in bytes per second. */
export function infoBandwidth(info: { bb?: number; b?: number }): number {
  return info.bb ?? (info.b ?? 0) * MiB
}

/** A level for a usage percentage, used to colour gauges and bars. */
export function level(p: number | undefined): "ok" | "warn" | "crit" {
  if (p == null) return "ok"
  if (p >= 90) return "crit"
  if (p >= 70) return "warn"
  return "ok"
}

export const levelColor = { ok: "var(--accent)", warn: "var(--warn)", crit: "var(--crit)" } as const

/** A stable gradient for a system's icon, chosen from its name. */
export function iconGradient(name: string): string {
  const palettes = [
    ["#5b8cff", "#3a5bd9"],
    ["#34c3a0", "#1d8f7a"],
    ["#ff9f45", "#e0602b"],
    ["#c37bff", "#7b4bd6"],
    ["#ff6b8b", "#d23d63"],
    ["#4cc9f0", "#2a87c9"],
    ["#a3d65c", "#5d9b2d"],
    ["#f7c948", "#d99a1e"],
  ]
  // FNV-1a, so names that differ only near the end still spread over the palettes
  let h = 0x811c9dc5
  for (const ch of name) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0
  const [a, b] = palettes[h % palettes.length]
  return `linear-gradient(160deg, ${a}, ${b})`
}

export function initials(name: string): string {
  const parts = name.split(/[\s_\-.]+/).filter(Boolean)
  const s = parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)
  return s.toUpperCase()
}

export function clockTime(d: Date) {
  return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
}

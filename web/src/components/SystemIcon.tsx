import { Server } from "lucide-react"
import { iconGradient, initials } from "@/lib/format"
import type { SystemStatus } from "@/lib/types"

export const statusColor: Record<SystemStatus, string> = {
  up: "var(--ok)",
  down: "var(--crit)",
  paused: "var(--idle)",
  pending: "var(--warn)",
}

export const statusLabel: Record<SystemStatus, string> = {
  up: "Đang chạy",
  down: "Mất kết nối",
  paused: "Tạm dừng",
  pending: "Đang chờ",
}

/** A server's app icon: a rounded square in a colour taken from its name, with its status. */
export function SystemIcon({
  name,
  status,
  size = 48,
  showDot = true,
}: {
  name: string
  status?: SystemStatus
  size?: number
  showDot?: boolean
}) {
  const radius = size * 0.225
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div
        className="grid h-full w-full place-items-center text-white"
        style={{
          background: iconGradient(name),
          borderRadius: radius,
          boxShadow: "inset 0 1px 0 rgba(255,255,255,.35), inset 0 -1px 0 rgba(0,0,0,.15), 0 2px 6px rgba(0,0,0,.25)",
        }}
      >
        {size >= 36 ? (
          <div className="flex flex-col items-center leading-none" style={{ gap: size * 0.04 }}>
            <Server style={{ width: size * 0.36, height: size * 0.36 }} strokeWidth={2} />
            <span style={{ fontSize: size * 0.2, fontWeight: 700, letterSpacing: 0.3 }}>{initials(name)}</span>
          </div>
        ) : (
          <span style={{ fontSize: size * 0.4, fontWeight: 700 }}>{initials(name)}</span>
        )}
      </div>
      {showDot && status && (
        <span
          className="absolute rounded-full"
          style={{
            width: Math.max(8, size * 0.22),
            height: Math.max(8, size * 0.22),
            right: -size * 0.04,
            bottom: -size * 0.04,
            background: statusColor[status],
            boxShadow: "0 0 0 2px var(--win-solid)",
          }}
        />
      )}
    </div>
  )
}

export function StatusPill({ status }: { status: SystemStatus }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{ background: `color-mix(in srgb, ${statusColor[status]} 16%, transparent)`, color: statusColor[status] }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: statusColor[status] }} />
      {statusLabel[status]}
    </span>
  )
}

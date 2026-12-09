import { useEffect, useState } from "react"
import { pb, pbTime } from "@/lib/pb"
import { units } from "@/lib/format"
import type { ContainerStat, ContainerStatsRecord, RealtimeMetrics, SystemStats, SystemStatsRecord } from "@/lib/types"

export type Range = "1m" | "1h" | "12h" | "24h" | "1w" | "30d"

// Which of Beszel's stored averages serves each range, and how often a point is expected, as in
// Beszel's chartTimeData (internal/site/src/lib/utils.ts). "1m" is live, from the rt_metrics topic.
export const ranges: Record<Range, { label: string; type: string; interval: number; ms: number }> = {
  "1m": { label: "Trực tiếp", type: "1m", interval: 2_000, ms: 60_000 },
  "1h": { label: "1 giờ", type: "1m", interval: 60_000, ms: 3_600_000 },
  "12h": { label: "12 giờ", type: "10m", interval: 600_000, ms: 43_200_000 },
  "24h": { label: "24 giờ", type: "20m", interval: 1_200_000, ms: 86_400_000 },
  "1w": { label: "1 tuần", type: "120m", interval: 7_200_000, ms: 604_800_000 },
  "30d": { label: "30 ngày", type: "480m", interval: 28_800_000, ms: 2_592_000_000 },
}

/** One chart point. Every byte figure is in bytes, whatever the agent's version sent. */
export interface Point {
  t: number
  cpu?: number | null
  la1?: number | null
  la5?: number | null
  la15?: number | null
  memUsed?: number | null
  memCache?: number | null
  memTotal?: number | null
  mp?: number | null
  swapUsed?: number | null
  swapTotal?: number | null
  diskUsed?: number | null
  diskTotal?: number | null
  dp?: number | null
  read?: number | null
  write?: number | null
  up?: number | null
  down?: number | null
  temp?: number | null
}

export function toPoint(t: number, s: SystemStats): Point {
  const { GiB, MiB } = units
  const temps = s.t ? Object.values(s.t) : []
  return {
    t,
    cpu: s.cpu,
    la1: s.la?.[0],
    la5: s.la?.[1],
    la15: s.la?.[2],
    memTotal: s.mem?.[0] ?? (s.m ?? 0) * GiB,
    memUsed: s.mem?.[1] ?? (s.mu ?? 0) * GiB,
    memCache: s.mem?.[2] ?? (s.mb ?? 0) * GiB,
    mp: s.mp,
    swapTotal: s.swap?.[0] ?? (s.s ?? 0) * GiB,
    swapUsed: s.swap?.[1] ?? (s.su ?? 0) * GiB,
    diskTotal: (s.d ?? 0) * GiB,
    diskUsed: (s.du ?? 0) * GiB,
    dp: s.dp,
    read: s.dio?.[0],
    write: s.dio?.[1],
    up: s.b?.[0] ?? (s.ns ?? 0) * MiB,
    down: s.b?.[1] ?? (s.nr ?? 0) * MiB,
    temp: temps.length ? Math.max(...temps) : null,
  }
}

/** Puts an empty point where samples are missing, so a chart line breaks instead of bridging the gap. */
function withGaps<T extends { t: number }>(points: T[], interval: number): T[] {
  const out: T[] = []
  for (const p of points) {
    const prev = out.at(-1)
    if (prev && p.t - prev.t > interval * 1.5) out.push({ t: prev.t + interval } as T)
    out.push(p)
  }
  return out
}

export interface ContainerPoint {
  t: number
  [name: string]: number
}

export interface SystemSeries {
  points: Point[]
  containers: ContainerStat[]
  containerPoints: ContainerPoint[]
  containerNames: string[]
  loading: boolean
}

function containerPoint(t: number, stats: ContainerStat[]): ContainerPoint {
  const p: ContainerPoint = { t }
  for (const c of stats) p[c.n] = c.c
  return p
}

/** The history of one system for a range, kept live: polled for stored ranges, streamed for "1m". */
export function useSystemSeries(systemId: string, range: Range, live: boolean): SystemSeries {
  const [state, setState] = useState<SystemSeries>({ points: [], containers: [], containerPoints: [], containerNames: [], loading: true })

  useEffect(() => {
    let cancelled = false
    const cfg = ranges[range]
    setState((s) => ({ ...s, loading: true }))

    if (range === "1m") {
      if (!live) {
        setState({ points: [], containers: [], containerPoints: [], containerNames: [], loading: false })
        return
      }
      let unsub: (() => Promise<void>) | undefined
      const pts: Point[] = []
      const cpts: ContainerPoint[] = []
      pb.realtime
        .subscribe(
          "rt_metrics",
          (data: RealtimeMetrics) => {
            if (cancelled) return
            const now = Date.now()
            pts.push(toPoint(now, data.stats))
            if (pts.length > 60) pts.shift()
            const cs = data.container ?? []
            if (cs.length) {
              cpts.push(containerPoint(now, cs))
              if (cpts.length > 60) cpts.shift()
            }
            setState({
              points: [...pts],
              containers: cs,
              containerPoints: [...cpts],
              containerNames: topNames(cs),
              loading: false,
            })
          },
          { query: { system: systemId } },
        )
        .then((u) => {
          if (cancelled) void u()
          else unsub = u
        })
        .catch(() => setState((s) => ({ ...s, loading: false })))
      return () => {
        cancelled = true
        void unsub?.()
      }
    }

    const load = async () => {
      const filter = pb.filter("system={:id} && created > {:from} && type={:type}", {
        id: systemId,
        from: pbTime(new Date(Date.now() - cfg.ms)),
        type: cfg.type,
      })
      const [stats, containers] = await Promise.all([
        pb.collection("system_stats").getFullList<SystemStatsRecord>({ filter, fields: "created,stats", sort: "created" }),
        pb
          .collection("container_stats")
          .getFullList<ContainerStatsRecord>({ filter, fields: "created,stats", sort: "created" })
          .catch(() => [] as ContainerStatsRecord[]),
      ])
      if (cancelled) return
      const points = withGaps(
        stats.map((r) => toPoint(new Date(r.created).getTime(), r.stats)),
        cfg.interval,
      )
      const last = containers.at(-1)?.stats ?? []
      setState({
        points,
        containers: last,
        containerPoints: withGaps(
          containers.map((r) => containerPoint(new Date(r.created).getTime(), r.stats)),
          cfg.interval,
        ),
        containerNames: topNames(last),
        loading: false,
      })
    }
    load().catch(() => !cancelled && setState((s) => ({ ...s, loading: false })))
    const timer = window.setInterval(() => void load().catch(() => {}), Math.min(cfg.interval, 60_000))
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [systemId, range, live])

  return state
}

function topNames(cs: ContainerStat[], n = 6) {
  return [...cs]
    .sort((a, b) => b.c - a.c)
    .slice(0, n)
    .map((c) => c.n)
}

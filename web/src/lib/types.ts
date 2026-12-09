// The records this app reads from a Beszel hub. Field names and meanings follow Beszel's own client
// (internal/site/src/types.d.ts in henrygd/beszel); only the fields used here are listed.
import type { RecordModel } from "pocketbase"

export type SystemStatus = "up" | "down" | "paused" | "pending"

export interface SystemInfo {
  /** hostname */
  h?: string
  /** kernel */
  k?: string
  /** cpu percent */
  cpu: number
  /** cpu threads */
  t?: number
  /** cpu cores */
  c?: number
  /** cpu model (old agents) */
  m?: string
  /** load average */
  la?: [number, number, number]
  /** uptime in seconds */
  u: number
  /** memory percent */
  mp: number
  /** disk percent */
  dp: number
  /** bandwidth (MB/s, old agents) */
  b?: number
  /** bandwidth bytes per second */
  bb?: number
  /** agent version */
  v?: string
  /** highest gpu utilization */
  g?: number
  /** dashboard temperature */
  dt?: number
  /** operating system: 0 linux, 1 darwin, 2 windows, 3 freebsd */
  os?: number
  /** services [total, failed] */
  sv?: [number, number]
  /** pending package updates [total, security] */
  pu?: [number, number?]
}

export interface SystemRecord extends RecordModel {
  name: string
  host: string
  port: string
  status: SystemStatus
  info: SystemInfo
  updated: string
}

export interface SystemDetailsRecord extends RecordModel {
  hostname?: string
  kernel?: string
  cores?: number
  threads?: number
  cpu?: string
  os?: number
  os_name?: string
  arch?: string
  memory?: number
  podman?: boolean
}

export interface SystemStats {
  cpu: number
  /** load average */
  la?: [number, number, number]
  /** memory bytes [total, used, buffer + cache, zfs arc] (agents from 0.21.1) */
  mem?: [number, number, number, number]
  /** swap bytes [total, used] */
  swap?: [number, number]
  /** memory percent */
  mp: number
  /** deprecated memory figures in GB, before 0.21.1 */
  m?: number
  mu?: number
  mb?: number
  s?: number
  su?: number
  /** disk size and used (GB) */
  d: number
  du: number
  dp: number
  /** disk I/O bytes per second [read, write] */
  dio?: [number, number]
  /** network sent and received (MB/s, old agents) */
  ns?: number
  nr?: number
  /** bandwidth bytes per second [sent, recv] */
  b?: [number, number]
  /** temperatures */
  t?: Record<string, number>
}

export interface SystemStatsRecord extends RecordModel {
  system: string
  stats: SystemStats
  created: string
}

export interface ContainerStat {
  /** name */
  n: string
  /** cpu percent */
  c: number
  /** memory used (MB) */
  m: number
  /** network sent and received (MB/s, old agents) */
  ns?: number
  nr?: number
  /** bandwidth bytes per second [sent, recv] */
  b?: [number, number]
}

export interface ContainerStatsRecord extends RecordModel {
  system: string
  stats: ContainerStat[]
  created: string
}

export interface AlertRecord extends RecordModel {
  system: string
  name: string
  triggered: boolean
  value: number
  /** minutes the condition must last */
  min?: number
}

/** The realtime message Beszel sends on the rt_metrics topic, once a second. */
export interface RealtimeMetrics {
  info: SystemInfo
  stats: SystemStats
  container?: ContainerStat[]
}

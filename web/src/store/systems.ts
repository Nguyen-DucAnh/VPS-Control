import { create } from "zustand"
import { pb } from "@/lib/pb"
import type { AlertRecord, SystemRecord } from "@/lib/types"

interface SystemsState {
  systems: Record<string, SystemRecord>
  alerts: Record<string, AlertRecord>
  loaded: boolean
  error?: string
  /** average CPU of the systems that are up, sampled at each update, for the menu bar sparkline */
  cpuHistory: number[]
  start: () => Promise<() => void>
}

const fields = "id,name,host,port,status,info,updated"

function sample(systems: Record<string, SystemRecord>, prev: number[]) {
  const up = Object.values(systems).filter((s) => s.status === "up")
  if (!up.length) return prev
  const avg = up.reduce((a, s) => a + (s.info?.cpu ?? 0), 0) / up.length
  return [...prev.slice(-59), avg]
}

export const useSystems = create<SystemsState>()((set, get) => ({
  systems: {},
  alerts: {},
  loaded: false,
  cpuHistory: [],
  // Loads every system and triggered alert, then follows changes in realtime, as Beszel's own
  // dashboard does (systemsManager.ts, alerts.ts). Returns the function that stops following.
  start: async () => {
    try {
      const [list, alerts] = await Promise.all([
        pb.collection("systems").getFullList<SystemRecord>({ sort: "+name", fields }),
        pb.collection("alerts").getFullList<AlertRecord>({ filter: "triggered=true" }),
      ])
      const systems = Object.fromEntries(list.map((s) => [s.id, s]))
      set({
        systems,
        alerts: Object.fromEntries(alerts.map((a) => [a.id, a])),
        loaded: true,
        error: undefined,
        cpuHistory: sample(systems, []),
      })
    } catch (e) {
      set({ loaded: true, error: e instanceof Error ? e.message : String(e) })
    }

    const unsubSystems = await pb
      .collection("systems")
      .subscribe<SystemRecord>(
        "*",
        ({ action, record }) => {
          const systems = { ...get().systems }
          if (action === "delete") delete systems[record.id]
          else systems[record.id] = { ...systems[record.id], ...record }
          set({ systems, cpuHistory: sample(systems, get().cpuHistory) })
        },
        { fields },
      )
      .catch(() => () => Promise.resolve())

    const unsubAlerts = await pb
      .collection("alerts")
      .subscribe<AlertRecord>("*", ({ action, record }) => {
        const alerts = { ...get().alerts }
        if (action === "delete" || !record.triggered) delete alerts[record.id]
        else alerts[record.id] = record
        set({ alerts })
      })
      .catch(() => () => Promise.resolve())

    return () => {
      void unsubSystems()
      void unsubAlerts()
    }
  },
}))

export function sortedSystems(systems: Record<string, SystemRecord>) {
  return Object.values(systems).sort((a, b) => a.name.localeCompare(b.name))
}

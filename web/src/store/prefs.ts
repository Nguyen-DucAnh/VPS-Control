import { create } from "zustand"
import { persist } from "zustand/middleware"

export type Appearance = "auto" | "dark" | "light"

interface Prefs {
  appearance: Appearance
  wallpaper: number
  /** the public IP of the server the hub runs on, put in the firewall commands shown for a new VPS */
  hubIp: string
  /** an address of the hub that agents can reach; when set, install commands include it (-url) */
  agentHubUrl: string
  setAppearance: (a: Appearance) => void
  setWallpaper: (w: number) => void
  setHubIp: (v: string) => void
  setAgentHubUrl: (v: string) => void
}

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      appearance: "auto",
      wallpaper: 0,
      hubIp: "",
      agentHubUrl: "",
      setAppearance: (appearance) => set({ appearance }),
      setWallpaper: (wallpaper) => set({ wallpaper }),
      setHubIp: (hubIp) => set({ hubIp: hubIp.trim() }),
      setAgentHubUrl: (agentHubUrl) => set({ agentHubUrl: agentHubUrl.trim() }),
    }),
    { name: "vpsc.prefs", version: 1, migrate: (s) => ({ ...(s as object), hubIp: "", agentHubUrl: "" }) as Prefs },
  ),
)

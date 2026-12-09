import { create } from "zustand"
import { persist } from "zustand/middleware"

export type Appearance = "auto" | "dark" | "light"

interface Prefs {
  appearance: Appearance
  wallpaper: number
  /** where the Beszel hub's own page opens from the dock, for settings this app does not cover */
  beszelUrl: string
  setAppearance: (a: Appearance) => void
  setWallpaper: (w: number) => void
  setBeszelUrl: (u: string) => void
}

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      appearance: "auto",
      wallpaper: 0,
      beszelUrl: "http://127.0.0.1:18091",
      setAppearance: (appearance) => set({ appearance }),
      setWallpaper: (wallpaper) => set({ wallpaper }),
      setBeszelUrl: (beszelUrl) => set({ beszelUrl }),
    }),
    { name: "vpsc.prefs" },
  ),
)

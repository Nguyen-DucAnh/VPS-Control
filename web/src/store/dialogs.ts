import { create } from "zustand"
import type { MenuEntry } from "@/components/Menu"

export type Dialog = { kind: "addSystem" } | { kind: "editSystem"; systemId: string } | { kind: "deleteSystem"; systemId: string }

interface DialogsState {
  dialog?: Dialog
  menu?: { x: number; y: number; items: MenuEntry[] }
  show: (d: Dialog) => void
  hide: () => void
  openMenu: (x: number, y: number, items: MenuEntry[]) => void
  closeMenu: () => void
}

export const useDialogs = create<DialogsState>()((set) => ({
  show: (dialog) => set({ dialog, menu: undefined }),
  hide: () => set({ dialog: undefined }),
  openMenu: (x, y, items) => set({ menu: { x, y, items } }),
  closeMenu: () => set({ menu: undefined }),
}))

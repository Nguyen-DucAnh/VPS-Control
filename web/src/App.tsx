import { useEffect, useState } from "react"
import { pb } from "@/lib/pb"
import { Desktop } from "@/shell/Desktop"
import { LoginScreen } from "@/shell/LoginScreen"
import { usePrefs } from "@/store/prefs"

function useDark() {
  const appearance = usePrefs((s) => s.appearance)
  const [systemDark, setSystemDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches)
  useEffect(() => {
    const m = window.matchMedia("(prefers-color-scheme: dark)")
    const on = () => setSystemDark(m.matches)
    m.addEventListener("change", on)
    return () => m.removeEventListener("change", on)
  }, [])
  const dark = appearance === "auto" ? systemDark : appearance === "dark"
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light"
  }, [dark])
  return dark
}

export default function App() {
  const dark = useDark()
  const [authed, setAuthed] = useState(() => pb.authStore.isValid)

  // A saved session is checked once at start; an expired one returns to the lock screen.
  useEffect(() => {
    if (!pb.authStore.isValid) return
    pb.collection("users")
      .authRefresh()
      .catch((e: { status?: number }) => {
        if (e.status === 401 || e.status === 403 || e.status === 404) {
          pb.authStore.clear()
          setAuthed(false)
        }
      })
  }, [])

  useEffect(() => pb.authStore.onChange(() => setAuthed(pb.authStore.isValid)), [])

  return authed ? <Desktop dark={dark} onLogout={() => setAuthed(false)} /> : <LoginScreen onLogin={() => setAuthed(true)} />
}

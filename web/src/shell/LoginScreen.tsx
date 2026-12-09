import { useEffect, useState } from "react"
import { ArrowRight, Loader2, User } from "lucide-react"
import { logIn } from "@/lib/pb"
import { wallpapers } from "@/lib/wallpapers"
import { usePrefs } from "@/store/prefs"

/** A lock screen in the manner of macOS: the time, an avatar and one field at a time. */
export function LoginScreen({ onLogin }: { onLogin: () => void }) {
  const wallpaper = usePrefs((s) => s.wallpaper)
  const [email, setEmail] = useState(() => localStorage.getItem("vpsc.email") ?? "")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [shake, setShake] = useState(false)
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 10_000)
    return () => window.clearInterval(t)
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !password) return
    setBusy(true)
    setError("")
    try {
      await logIn(email.trim(), password)
      localStorage.setItem("vpsc.email", email.trim())
      onLogin()
    } catch (err) {
      const status = (err as { status?: number }).status
      setError(status === 400 ? "Email hoặc mật khẩu không đúng" : status === 0 ? "Không kết nối được tới Beszel hub" : "Đăng nhập không được, hãy thử lại")
      setShake(true)
      window.setTimeout(() => setShake(false), 450)
      setPassword("")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative grid h-full w-full place-items-center overflow-hidden text-white" style={{ background: wallpapers[wallpaper]?.css ?? wallpapers[0].css }}>
      <div className="absolute inset-0 backdrop-blur-2xl" style={{ background: "rgba(0,0,0,.18)" }} />
      <div className="absolute top-[9vh] flex flex-col items-center" style={{ textShadow: "0 2px 20px rgba(0,0,0,.3)" }}>
        <div className="text-[20px] font-semibold opacity-90">{now.toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "long" })}</div>
        <div className="text-[96px] font-bold leading-none tracking-tight tabular-nums">
          {now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
        </div>
      </div>
      <form onSubmit={submit} className="relative mt-[22vh] flex flex-col items-center gap-3">
        <div className="grid h-24 w-24 place-items-center rounded-full bg-white/25 shadow-xl backdrop-blur-md">
          <User size={52} strokeWidth={1.4} />
        </div>
        <div className="text-[17px] font-semibold">VPS Control</div>
        <div className={`flex flex-col items-center gap-2 ${shake ? "shake" : ""}`}>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email Beszel"
            type="email"
            autoComplete="username"
            className="h-8 w-60 rounded-full border border-white/25 bg-white/20 px-4 text-[13px] text-white outline-none backdrop-blur-md placeholder:text-white/60 focus:border-white/50"
          />
          <div className="relative">
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu"
              type="password"
              autoComplete="current-password"
              autoFocus={!!email}
              className="h-8 w-60 rounded-full border border-white/25 bg-white/20 pl-4 pr-9 text-[13px] text-white outline-none backdrop-blur-md placeholder:text-white/60 focus:border-white/50"
            />
            <button type="submit" disabled={busy} className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-white/30 hover:bg-white/45" aria-label="Đăng nhập">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <ArrowRight size={14} />}
            </button>
          </div>
        </div>
        <div className="h-5 text-[12px] font-medium" style={{ textShadow: "0 1px 4px rgba(0,0,0,.5)" }}>{error}</div>
        <div className="text-[11px] opacity-70">Dùng tài khoản bạn đã tạo trên Beszel</div>
      </form>
    </div>
  )
}

import { Check, Moon, Sun, SunMoon } from "lucide-react"
import { TitleBar } from "@/shell/Window"
import { wallpapers } from "@/lib/wallpapers"
import { pb } from "@/lib/pb"
import { usePrefs, type Appearance } from "@/store/prefs"

export function SettingsApp() {
  const { appearance, wallpaper, beszelUrl, setAppearance, setWallpaper, setBeszelUrl } = usePrefs()
  const email = (pb.authStore.record?.email as string | undefined) ?? ""

  const looks: { key: Appearance; label: string; icon: React.ReactNode }[] = [
    { key: "auto", label: "Tự động", icon: <SunMoon size={18} /> },
    { key: "light", label: "Sáng", icon: <Sun size={18} /> },
    { key: "dark", label: "Tối", icon: <Moon size={18} /> },
  ]

  return (
    <>
      <TitleBar title="Cài đặt" />
      <div className="scroll flex-1 p-5">
        <Group title="Giao diện">
          <div className="flex gap-3">
            {looks.map((l) => (
              <button
                key={l.key}
                onClick={() => setAppearance(l.key)}
                className="flex w-24 flex-col items-center gap-1.5 rounded-lg border p-3 text-[12px]"
                style={{ borderColor: appearance === l.key ? "var(--accent)" : "var(--line)", background: appearance === l.key ? "var(--fill-2)" : "transparent" }}
              >
                {l.icon}
                {l.label}
              </button>
            ))}
          </div>
        </Group>

        <Group title="Hình nền">
          <div className="grid grid-cols-5 gap-3">
            {wallpapers.map((w, i) => (
              <button key={w.name} onClick={() => setWallpaper(i)} className="flex flex-col items-center gap-1.5 text-[11px]">
                <div
                  className="relative h-14 w-full rounded-lg"
                  style={{ background: w.css, boxShadow: wallpaper === i ? "0 0 0 2px var(--accent)" : "0 0 0 1px var(--line)" }}
                >
                  {wallpaper === i && (
                    <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-accent text-white">
                      <Check size={11} strokeWidth={3} />
                    </span>
                  )}
                </div>
                {w.name}
              </button>
            ))}
          </div>
        </Group>

        <Group title="Beszel">
          <label className="flex flex-col gap-1 text-[12px]">
            <span className="text-fg-2">Địa chỉ trang Beszel gốc (mở từ Dock, để thêm máy và cài cảnh báo)</span>
            <input
              value={beszelUrl}
              onChange={(e) => setBeszelUrl(e.target.value)}
              className="h-8 rounded-md border border-line bg-fill px-2.5 text-[13px] outline-none focus:border-accent"
            />
          </label>
          <p className="mt-3 text-[12px] text-fg-2">Đang đăng nhập: {email || "–"}</p>
        </Group>
      </div>
    </>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-5">
      <h3 className="mb-2 text-[12px] font-semibold text-fg-2">{title}</h3>
      <div className="rounded-xl border border-line bg-fill p-4">{children}</div>
    </section>
  )
}

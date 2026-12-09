import { TitleBar } from "@/shell/Window"
import { useSystems } from "@/store/systems"

export function AboutApp() {
  const count = useSystems((s) => Object.keys(s.systems).length)
  return (
    <>
      <TitleBar title="" />
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 pb-6 text-center">
        <img src="/favicon.svg" alt="" className="h-20 w-20 drop-shadow-lg" />
        <div className="text-[20px] font-bold">VPS Control</div>
        <div className="text-[12px] text-fg-2">Phiên bản {__APP_VERSION__}</div>
        <p className="text-[12px] leading-relaxed text-fg-2">
          Bảng điều khiển kiểu macOS để theo dõi các VPS. Số liệu lấy từ Beszel hub; đang theo dõi {count} máy.
        </p>
      </div>
    </>
  )
}

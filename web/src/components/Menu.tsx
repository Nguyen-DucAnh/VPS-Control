import { useEffect, useRef, useState, type ReactNode } from "react"

export interface MenuEntry {
  label?: string
  icon?: ReactNode
  shortcut?: string
  disabled?: boolean
  checked?: boolean
  onSelect?: () => void
  separator?: boolean
}

/** A menu bar title that opens a dropdown, closed by a click outside or Escape. */
export function MenuButton({
  children,
  items,
  className = "",
  align = "left",
  bold = false,
}: {
  children: ReactNode
  items: MenuEntry[]
  className?: string
  align?: "left" | "right"
  bold?: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    window.addEventListener("mousedown", onDown)
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("mousedown", onDown)
      window.removeEventListener("keydown", onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        className={`flex h-[22px] items-center rounded-[5px] px-2.5 ${bold ? "font-bold" : "font-medium"} ${open ? "bg-white/20" : "hover:bg-white/10"} ${className}`}
        onMouseDown={(e) => {
          e.preventDefault()
          setOpen((o) => !o)
        }}
      >
        {children}
      </button>
      {open && (
        <div className={`menu fade-in absolute top-[26px] z-[100000] min-w-[220px] text-fg ${align === "right" ? "right-0" : "left-0"}`}>
          {items.map((it, i) =>
            it.separator ? (
              <div key={i} className="mx-2 my-1 h-px bg-line-strong" />
            ) : (
              <div
                key={i}
                role="menuitem"
                aria-disabled={it.disabled}
                className="menu-item"
                onMouseUp={() => {
                  if (it.disabled) return
                  setOpen(false)
                  it.onSelect?.()
                }}
              >
                <span className="w-3 text-center">{it.checked ? "✓" : ""}</span>
                {it.icon}
                <span className="flex-1">{it.label}</span>
                {it.shortcut && <span className="opacity-60">{it.shortcut}</span>}
              </div>
            ),
          )}
        </div>
      )}
    </div>
  )
}

import { useEffect, useState, type ReactNode } from "react"
import { Check, Copy } from "lucide-react"

export function Button({
  children,
  onClick,
  kind = "secondary",
  type = "button",
  disabled,
  className = "",
}: {
  children: ReactNode
  onClick?: () => void
  kind?: "primary" | "secondary" | "danger"
  type?: "button" | "submit"
  disabled?: boolean
  className?: string
}) {
  const styles = {
    primary: "bg-accent text-white shadow-[0_1px_1px_rgba(0,0,0,.2)] hover:brightness-110",
    secondary: "bg-fill-2 text-fg shadow-[0_0_0_0.5px_var(--line-strong)] hover:bg-[var(--line-strong)]",
    danger: "bg-crit text-white hover:brightness-110",
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-7 items-center justify-center gap-1.5 rounded-md px-3 text-[13px] font-medium disabled:opacity-50 ${styles[kind]} ${className}`}
    >
      {children}
    </button>
  )
}

/** A Mac switch. */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors"
      style={{ background: checked ? "var(--ok)" : "var(--fill-2)", boxShadow: "inset 0 0 0 0.5px var(--line-strong)" }}
    >
      <span
        className="absolute top-[2px] h-[18px] w-[18px] rounded-full bg-white shadow transition-[left]"
        style={{ left: checked ? 18 : 2 }}
      />
    </button>
  )
}

export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  onCommit,
}: {
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  onCommit?: () => void
}) {
  const pct = ((value - min) / (max - min)) * 100
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      onPointerUp={onCommit}
      onKeyUp={onCommit}
      className="h-1 flex-1 cursor-pointer appearance-none rounded-full accent-[var(--accent)]"
      style={{ background: `linear-gradient(to right, var(--accent) ${pct}%, var(--fill-2) ${pct}%)` }}
    />
  )
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  autoFocus,
  mono,
}: {
  label?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  autoFocus?: boolean
  mono?: boolean
}) {
  return (
    <label className="flex flex-col gap-1 text-[12px]">
      {label && <span className="text-fg-2">{label}</span>}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        spellCheck={false}
        className={`h-7 rounded-md border border-line bg-fill px-2 text-[13px] text-fg outline-none placeholder:text-fg-3 focus:border-accent focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_30%,transparent)] ${mono ? "font-mono text-[12px]" : ""}`}
      />
    </label>
  )
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // http on a non-localhost address has no clipboard API: fall back to a hidden field
    const ta = document.createElement("textarea")
    ta.value = text
    ta.style.position = "fixed"
    ta.style.opacity = "0"
    document.body.appendChild(ta)
    ta.select()
    document.execCommand("copy")
    ta.remove()
  }
}

/** A read-only block of text, such as a command, with a copy button. */
export function CopyBlock({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = window.setTimeout(() => setCopied(false), 1500)
    return () => window.clearTimeout(t)
  }, [copied])
  return (
    <div className="flex flex-col gap-1">
      {label && <span className="text-[12px] text-fg-2">{label}</span>}
      <div className="group relative rounded-lg border border-line bg-black/25 p-2.5 pr-10">
        <code className="block select-text break-all font-mono text-[11.5px] leading-relaxed">{text}</code>
        <button
          className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-md bg-fill-2 hover:bg-[var(--line-strong)]"
          onClick={() => {
            void copyText(text)
            setCopied(true)
          }}
          aria-label="Sao chép"
          title="Sao chép"
        >
          {copied ? <Check size={14} className="text-ok" /> : <Copy size={14} />}
        </button>
      </div>
    </div>
  )
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  File,
  FileCode,
  FileText,
  Folder,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  RotateCw,
  Search,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react"
import { Button, CopyBlock, TextField } from "@/components/ui"
import { bytes } from "@/lib/format"
import { authorizeCommand, FilesError, filesApi, joinPath, parentPath, type FileEntry, type Listing, type SshTarget } from "@/lib/files"
import type { SystemRecord } from "@/lib/types"

const VIEW_LIMIT = 2 << 20

export function FilesPanel({ system }: { system: SystemRecord }) {
  const [target, setTarget] = useState<SshTarget>()
  const [error, setError] = useState<string>()
  const [setup, setSetup] = useState(false)

  useEffect(() => {
    setTarget(undefined)
    setError(undefined)
    filesApi
      .target(system.id)
      .then((t) => {
        setTarget(t)
        setSetup(!t.configured)
      })
      .catch((e: Error) => setError(e.message))
  }, [system.id])

  if (error) return <Notice icon={<TriangleAlert size={30} />} title="Không mở được trình xem tệp" text={error} />
  if (!target) return <div className="grid flex-1 place-items-center text-[12px] text-fg-3">Đang tải…</div>
  if (setup)
    return (
      <SshSetup
        system={system}
        target={target}
        onCancel={target.configured ? () => setSetup(false) : undefined}
        onDone={(t) => {
          setTarget(t)
          setSetup(false)
        }}
      />
    )
  return <Browser key={`${target.user}:${target.port}`} system={system} target={target} onSetup={() => setSetup(true)} />
}

function Notice({ icon, title, text, children }: { icon: React.ReactNode; title: string; text?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="grid flex-1 place-items-center p-8">
      <div className="flex max-w-[420px] flex-col items-center gap-2 text-center">
        <div className="text-fg-3">{icon}</div>
        <div className="text-[14px] font-semibold">{title}</div>
        {text && <div className="text-[12px] leading-relaxed text-fg-2">{text}</div>}
        {children && <div className="mt-2 flex gap-2">{children}</div>}
      </div>
    </div>
  )
}

function SshSetup({ system, target, onDone, onCancel }: { system: SystemRecord; target: SshTarget; onDone: (t: SshTarget) => void; onCancel?: () => void }) {
  const [key, setKey] = useState<string>()
  const [user, setUser] = useState(target.user)
  const [port, setPort] = useState(String(target.port || 22))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    filesApi.publicKey().then(setKey, (e: Error) => setError(e.message))
  }, [])

  const connect = async () => {
    setBusy(true)
    setError(undefined)
    try {
      const t = await filesApi.saveTarget(system.id, user.trim(), Number(port) || 22)
      await filesApi.list(system.id)
      onDone(t)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="scroll min-h-0 flex-1 p-5">
      <div className="mx-auto flex max-w-[640px] flex-col gap-4">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-white">
            <KeyRound size={20} />
          </span>
          <div>
            <div className="text-[14px] font-semibold">Cho VPS Control xem tệp trên {system.name}</div>
            <div className="mt-0.5 text-[12px] leading-relaxed text-fg-2">
              VPS Control đọc tệp qua SSH bằng khoá riêng của nó, giống Termius. Nó chỉ xem được những gì user bạn chọn xem được, và chỉ đọc, không sửa hay xoá.
            </div>
          </div>
        </div>

        <section className="flex flex-col gap-2 rounded-xl border border-line bg-fill p-4">
          <div className="text-[12px] font-semibold">1. Trên {system.name}, đăng nhập bằng user muốn dùng rồi chạy</div>
          {key ? <CopyBlock text={authorizeCommand(key)} /> : <div className="text-[12px] text-fg-3">Đang lấy khoá…</div>}
          <div className="text-[11px] leading-relaxed text-fg-3">
            Lệnh này thêm khoá công khai của VPS Control vào ~/.ssh/authorized_keys của user đó. Muốn thu hồi, xoá dòng kết thúc bằng "vps-control" trong file ấy.
          </div>
        </section>

        <section className="flex flex-col gap-3 rounded-xl border border-line bg-fill p-4">
          <div className="text-[12px] font-semibold">2. Điền user đó và cổng SSH</div>
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <TextField label="User" value={user} onChange={setUser} placeholder="ví dụ ubuntu" autoFocus />
            <TextField label="Cổng SSH" value={port} onChange={setPort} placeholder="22" />
          </div>
          <div className="text-[11px] leading-relaxed text-fg-3">
            Kết nối tới {system.host}. Server chạy VPS Control phải vào được cổng này của máy (thường cổng 22 đã mở sẵn).
          </div>
          {error && <div className="text-[12px] text-crit">{error}</div>}
          <div className="flex justify-end gap-2">
            {onCancel && <Button onClick={onCancel}>Huỷ</Button>}
            <Button kind="primary" onClick={connect} disabled={busy || !user.trim()}>
              {busy && <Loader2 size={13} className="animate-spin" />}
              Kết nối
            </Button>
          </div>
        </section>
      </div>
    </div>
  )
}

type SortKey = "name" | "modTime" | "size" | "kind"

function kindOf(e: FileEntry) {
  if (e.dir) return e.link ? "Liên kết thư mục" : "Thư mục"
  if (e.link) return "Liên kết"
  const dot = e.name.lastIndexOf(".")
  return dot > 0 ? `Tệp ${e.name.slice(dot + 1).toUpperCase()}` : "Tệp"
}

const codeExt = /\.(js|ts|tsx|jsx|go|py|rs|java|c|h|cpp|sh|bash|zsh|json|ya?ml|toml|ini|conf|env|sql|html|css|xml|php|rb|lua|service)$/i
const textExt = /\.(txt|md|log|csv)$/i

function EntryIcon({ e, size = 18 }: { e: FileEntry; size?: number }) {
  const icon = e.dir ? (
    <Folder size={size} fill="#3b9cff" color="#3b9cff" />
  ) : codeExt.test(e.name) ? (
    <FileCode size={size} className="text-fg-2" />
  ) : textExt.test(e.name) || e.name.startsWith(".") ? (
    <FileText size={size} className="text-fg-2" />
  ) : (
    <File size={size} className="text-fg-2" />
  )
  return (
    <span className="relative inline-grid shrink-0 place-items-center">
      {icon}
      {e.link && (
        <span className="absolute -bottom-0.5 -left-0.5 grid h-2.5 w-2.5 place-items-center rounded-sm bg-[var(--win-solid)]">
          <Link2 size={8} />
        </span>
      )}
    </span>
  )
}

const dateFmt = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
const shortDateFmt = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })

function Browser({ system, target, onSetup }: { system: SystemRecord; target: SshTarget; onSetup: () => void }) {
  const [hist, setHist] = useState<{ stack: string[]; i: number }>({ stack: [""], i: 0 })
  const [listing, setListing] = useState<Listing>()
  const [error, setError] = useState<FilesError | Error>()
  // a folder that could not be opened from another one: say why and stay where we were
  const [notice, setNotice] = useState<string>()
  const [loading, setLoading] = useState(false)
  const [reload, setReload] = useState(0)
  const [selected, setSelected] = useState<string>()
  const [filter, setFilter] = useState("")
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: "name", asc: true })
  const current = hist.stack[hist.i]

  useEffect(() => {
    let live = true
    setLoading(true)
    setError(undefined)
    filesApi
      .list(system.id, current || undefined)
      .then((l) => {
        if (!live) return
        setListing(l)
        setSelected(undefined)
        // the home folder is asked for as "", and answered with its real path
        if (!current) setHist((h) => ({ ...h, stack: h.stack.map((p, j) => (j === h.i ? l.path : p)) }))
      })
      .catch((e: Error) => {
        if (!live) return
        if (hasListing.current && hist.i > 0) {
          setNotice(e.message)
          setHist((h) => ({ stack: h.stack.slice(0, h.i), i: h.i - 1 }))
        } else setError(e)
      })
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [system.id, current, reload])
  const hasListing = useRef(false)
  hasListing.current = !!listing

  const go = useCallback((p: string) => {
    setFilter("")
    setNotice(undefined)
    setHist((h) => (h.stack[h.i] === p ? h : { stack: [...h.stack.slice(0, h.i + 1), p], i: h.i + 1 }))
  }, [])

  const shown = useMemo(() => {
    const list = (listing?.entries ?? []).filter((e) => !filter || e.name.toLowerCase().includes(filter.toLowerCase()))
    const dir = sort.asc ? 1 : -1
    return [...list].sort((a, b) => {
      if (a.dir !== b.dir) return a.dir ? -1 : 1
      let c = 0
      if (sort.key === "modTime") c = a.modTime - b.modTime
      else if (sort.key === "size") c = a.size - b.size
      else if (sort.key === "kind") c = kindOf(a).localeCompare(kindOf(b))
      if (c === 0) c = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" })
      return c * dir
    })
  }, [listing, filter, sort])

  const sel = shown.find((e) => e.name === selected)
  const path = listing?.path ?? current
  const open = (e: FileEntry) => (e.dir ? go(joinPath(path, e.name)) : setSelected(e.name))
  const crumbs = path ? path.split("/").filter(Boolean) : []

  const header = (key: SortKey, label: string, cls = "") => (
    <button className={`flex items-center gap-1 truncate whitespace-nowrap px-2 text-left hover:text-fg ${cls}`} onClick={() => setSort((s) => ({ key, asc: s.key === key ? !s.asc : true }))}>
      {label}
      {sort.key === key && <ChevronUp size={12} className={sort.asc ? "" : "rotate-180"} />}
    </button>
  )

  const code = error instanceof FilesError ? error.code : undefined
  const narrow = !!sel && !sel.dir
  const cols = narrow ? "grid-cols-[minmax(0,1fr)_112px_64px_84px]" : "grid-cols-[minmax(0,1fr)_150px_90px_130px]"

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-line px-3">
        <IconButton label="Lùi" disabled={hist.i === 0} onClick={() => setHist((h) => ({ ...h, i: h.i - 1 }))}>
          <ChevronLeft size={17} />
        </IconButton>
        <IconButton label="Tiến" disabled={hist.i >= hist.stack.length - 1} onClick={() => setHist((h) => ({ ...h, i: h.i + 1 }))}>
          <ChevronRight size={17} />
        </IconButton>
        <IconButton label="Lên thư mục cha" disabled={!path || path === "/"} onClick={() => go(parentPath(path))}>
          <ArrowUp size={15} />
        </IconButton>
        <nav className="ml-1 flex min-w-0 flex-1 items-center overflow-hidden text-[12px]">
          <button className="shrink-0 rounded px-1 py-0.5 text-fg-2 hover:bg-fill-2 hover:text-fg" onClick={() => go("/")}>
            /
          </button>
          {crumbs.map((c, i) => (
            <span key={i} className="flex min-w-0 items-center">
              {i > 0 && <ChevronRight size={12} className="shrink-0 text-fg-3" />}
              <button
                className={`truncate rounded px-1 py-0.5 hover:bg-fill-2 ${i === crumbs.length - 1 ? "font-semibold" : "text-fg-2 hover:text-fg"}`}
                onClick={() => go("/" + crumbs.slice(0, i + 1).join("/"))}
              >
                {c}
              </button>
            </span>
          ))}
        </nav>
        <label className="flex h-7 w-40 items-center gap-1.5 rounded-md bg-fill px-2 text-fg-2">
          <Search size={13} />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Lọc" className="min-w-0 flex-1 bg-transparent text-[12px] text-fg outline-none placeholder:text-fg-3" />
        </label>
        <IconButton label="Tải lại" onClick={() => setReload((n) => n + 1)}>
          {loading ? <Loader2 size={14} className="animate-spin" /> : <RotateCw size={14} />}
        </IconButton>
        <button className="ml-1 flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] text-fg-2 hover:bg-fill-2" title="Đổi user hoặc cổng SSH" onClick={onSetup}>
          <KeyRound size={13} />
          {target.user}@{system.host}
        </button>
      </div>

      {error && !listing ? (
        <ErrorView error={error} system={system} onSetup={onSetup} onRetry={() => setReload((n) => n + 1)} onHome={() => go("")} />
      ) : (
        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            {(notice || error) && (
              <div className="flex items-center gap-2 border-b border-line bg-[color-mix(in_srgb,var(--crit)_12%,transparent)] px-4 py-1.5 text-[12px]">
                <Lock size={13} className="text-crit" />
                <span className="flex-1">{notice ?? error?.message}</span>
                <button className="text-fg-2 hover:text-fg" onClick={() => setNotice(undefined)} aria-label="Đóng">
                  ✕
                </button>
              </div>
            )}
            <div className={`grid shrink-0 ${cols} border-b border-line py-1.5 pl-2 pr-3 text-[11px] font-medium text-fg-2`}>
              {header("name", "Tên")}
              {header("modTime", "Ngày sửa")}
              {header("size", "Kích thước", "justify-end")}
              {header("kind", "Loại")}
            </div>
            <div className="scroll min-h-0 flex-1 py-1" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && sel && open(sel)}>
              {shown.length === 0 && !loading && <div className="py-10 text-center text-[12px] text-fg-3">{filter ? "Không có tên nào khớp" : "Thư mục trống"}</div>}
              {shown.map((e, i) => (
                <div
                  key={e.name}
                  onClick={() => setSelected(e.name)}
                  onDoubleClick={() => open(e)}
                  className={`mx-1.5 grid cursor-default ${cols} items-center rounded-md py-1 pl-0.5 pr-1.5 text-[12.5px]`}
                  style={{
                    background: selected === e.name ? "var(--select)" : i % 2 ? "var(--fill)" : undefined,
                    color: selected === e.name ? "white" : undefined,
                  }}
                >
                  <span className="flex min-w-0 items-center gap-2 px-2">
                    <EntryIcon e={e} />
                    <span className={`truncate ${e.name.startsWith(".") && selected !== e.name ? "text-fg-2" : ""}`}>{e.name}</span>
                  </span>
                  <span className={`truncate whitespace-nowrap px-2 tabular-nums ${selected === e.name ? "" : "text-fg-2"}`}>{(narrow ? shortDateFmt : dateFmt).format(e.modTime)}</span>
                  <span className={`whitespace-nowrap px-2 text-right tabular-nums ${selected === e.name ? "" : "text-fg-2"}`}>{e.dir ? "––" : bytes(e.size)}</span>
                  <span className={`truncate px-2 ${selected === e.name ? "" : "text-fg-2"}`}>{kindOf(e)}</span>
                </div>
              ))}
            </div>
            <div className="shrink-0 border-t border-line px-4 py-1 text-[11px] text-fg-3">
              {listing ? `${listing.entries.length} mục` : ""}
              {code === undefined && listing && filter && ` · đang hiện ${shown.length}`}
            </div>
          </div>
          {sel && !sel.dir && <Preview key={joinPath(path, sel.name)} system={system} dir={path} entry={sel} />}
        </div>
      )}
    </div>
  )
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-7 w-7 place-items-center rounded-md text-fg-2 hover:bg-fill-2 hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  )
}

function ErrorView({ error, system, onSetup, onRetry, onHome }: { error: Error; system: SystemRecord; onSetup: () => void; onRetry: () => void; onHome: () => void }) {
  const code = error instanceof FilesError ? error.code : ""
  const [busy, setBusy] = useState(false)
  if (code === "host_key")
    return (
      <Notice
        icon={<ShieldAlert size={34} className="text-crit" />}
        title="Khoá SSH của máy đã thay đổi"
        text="Máy trả lời bằng một khoá khác lần trước. Nếu bạn vừa cài lại hệ điều hành của máy thì đây là bình thường. Nếu không, có thể có ai đó đang giả máy này: đừng tin khoá mới."
      >
        <Button onClick={onSetup}>Cài đặt SSH</Button>
        <Button
          kind="danger"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            await filesApi.forgetHostKey(system.id).catch(() => {})
            setBusy(false)
            onRetry()
          }}
        >
          Tôi vừa cài lại máy, tin khoá mới
        </Button>
      </Notice>
    )
  if (code === "auth" || code === "not_configured")
    return (
      <Notice icon={<KeyRound size={34} />} title="Máy chưa nhận khoá của VPS Control" text={error.message}>
        <Button kind="primary" onClick={onSetup}>
          Xem lại hướng dẫn
        </Button>
        <Button onClick={onRetry}>Thử lại</Button>
      </Notice>
    )
  if (code === "not_found" || code === "permission")
    return (
      <Notice icon={<Lock size={34} />} title={error.message}>
        <Button onClick={onHome}>Về thư mục nhà</Button>
      </Notice>
    )
  return (
    <Notice icon={<TriangleAlert size={34} />} title="Không kết nối được" text={error.message}>
      <Button onClick={onSetup}>Cài đặt SSH</Button>
      <Button kind="primary" onClick={onRetry}>
        Thử lại
      </Button>
    </Notice>
  )
}

function Preview({ system, dir, entry }: { system: SystemRecord; dir: string; entry: FileEntry }) {
  const p = joinPath(dir, entry.name)
  const [text, setText] = useState<string>()
  const [note, setNote] = useState<string>()
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    if (entry.size > VIEW_LIMIT) {
      setNote("Tệp lớn quá để xem ở đây, hãy tải về.")
      return
    }
    filesApi
      .read(system.id, p)
      .then((b) => {
        if (b.subarray(0, 8000).includes(0)) setNote("Tệp nhị phân, không xem được dạng chữ.")
        else setText(new TextDecoder().decode(b))
      })
      .catch((e: Error) => setNote(e.message))
  }, [system.id, p, entry.size])

  return (
    <aside className="flex w-[340px] shrink-0 flex-col border-l border-line">
      <div className="flex flex-col items-center gap-1.5 border-b border-line px-4 py-4 text-center">
        <EntryIcon e={entry} size={34} />
        <div className="w-full break-all text-[13px] font-semibold">{entry.name}</div>
        <div className="text-[11px] text-fg-2">
          {kindOf(entry)} · {bytes(entry.size)}
        </div>
        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-left text-[11px]">
          <dt className="text-right text-fg-3">Sửa lúc</dt>
          <dd>{dateFmt.format(entry.modTime)}</dd>
          <dt className="text-right text-fg-3">Quyền</dt>
          <dd className="font-mono">{entry.mode}</dd>
        </dl>
        <Button
          className="mt-2"
          disabled={downloading}
          onClick={async () => {
            setDownloading(true)
            setError(undefined)
            try {
              await filesApi.download(system.id, p, entry.name)
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e))
            } finally {
              setDownloading(false)
            }
          }}
        >
          {downloading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
          Tải về
        </Button>
        {error && <div className="text-[11px] text-crit">{error}</div>}
      </div>
      <div className="scroll min-h-0 flex-1">
        {text !== undefined ? (
          <pre className="select-text whitespace-pre-wrap break-all p-3 font-mono text-[11px] leading-relaxed">{text || "(tệp rỗng)"}</pre>
        ) : (
          <div className="p-4 text-center text-[12px] text-fg-3">{note ?? "Đang đọc…"}</div>
        )}
      </div>
    </aside>
  )
}

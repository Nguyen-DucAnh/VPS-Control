import { useEffect, useState } from "react"
import { Bell, Box, Cpu, Ellipsis, FolderOpen, Gauge as GaugeIcon, HardDrive, LayoutDashboard, MemoryStick, Network, Thermometer } from "lucide-react"
import { DragRegion, TrafficLights, useWindowFocused } from "@/shell/Window"
import { AreaPanel } from "@/components/Chart"
import { Bar, Gauge } from "@/components/Gauge"
import { StatusPill, SystemIcon } from "@/components/SystemIcon"
import { bytes, infoBandwidth, osName, pct, rate, uptime } from "@/lib/format"
import { pb } from "@/lib/pb"
import { ranges, useSystemSeries, type Range } from "@/lib/stats"
import { useSystems } from "@/store/systems"
import { useDialogs } from "@/store/dialogs"
import { systemMenu } from "@/shell/Dialogs"
import { AlertsPanel } from "@/apps/AlertsPanel"
import { FilesPanel } from "@/apps/FilesPanel"
import type { SystemDetailsRecord, SystemRecord } from "@/lib/types"

type Section = "overview" | "cpu" | "memory" | "disk" | "network" | "docker" | "files" | "alerts"

const sections: { key: Section; label: string; icon: React.ReactNode; color: string }[] = [
  { key: "overview", label: "Tổng quan", icon: <LayoutDashboard size={13} />, color: "#0a84ff" },
  { key: "cpu", label: "CPU", icon: <Cpu size={13} />, color: "#ff9f0a" },
  { key: "memory", label: "Bộ nhớ", icon: <MemoryStick size={13} />, color: "#30d158" },
  { key: "disk", label: "Ổ đĩa", icon: <HardDrive size={13} />, color: "#bf5af2" },
  { key: "network", label: "Mạng", icon: <Network size={13} />, color: "#64d2ff" },
  { key: "docker", label: "Docker", icon: <Box size={13} />, color: "#0a84ff" },
  { key: "files", label: "Tệp", icon: <FolderOpen size={13} />, color: "#5e5ce6" },
  { key: "alerts", label: "Cảnh báo", icon: <Bell size={13} />, color: "#ff453a" },
]

const C = { cpu: "#ff9f0a", mem: "#30d158", cache: "#64d2ff", swap: "#ff375f", disk: "#bf5af2", read: "#64d2ff", write: "#ff9f0a", up: "#0a84ff", down: "#30d158", la1: "#ff9f0a", la5: "#bf5af2", la15: "#64d2ff", temp: "#ff453a" }
const containerColors = ["#0a84ff", "#30d158", "#ff9f0a", "#bf5af2", "#ff375f", "#64d2ff"]

export function ServerApp({ systemId, section: asked, sectionAt }: { systemId: string; section?: string; sectionAt?: number }) {
  const system = useSystems((s) => s.systems[systemId])
  const [section, setSection] = useState<Section>((asked as Section) || "overview")
  const alertCount = useSystems((s) => Object.values(s.alerts).filter((a) => a.system === systemId).length)

  // a request from a menu ("Cảnh báo…") switches to its section, even when the window is already open
  useEffect(() => {
    if (asked && sections.some((s) => s.key === asked)) setSection(asked as Section)
  }, [asked, sectionAt])
  const [range, setRange] = useState<Range>("1h")
  const focused = useWindowFocused()

  if (!system) {
    return (
      <div className="flex h-full flex-col">
        <DragRegion className="flex h-[52px] items-center px-4">
          <TrafficLights />
        </DragRegion>
        <div className="grid flex-1 place-items-center text-fg-2">Máy này không còn trong Beszel.</div>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-[200px] shrink-0 flex-col border-r border-line" style={{ background: "var(--sidebar)" }}>
        <DragRegion className="flex h-[52px] shrink-0 items-center px-4">
          <TrafficLights />
        </DragRegion>
        <div className="flex flex-col items-center gap-2 px-3 pb-4 pt-1 text-center">
          <SystemIcon name={system.name} status={system.status} size={56} />
          <div className="w-full truncate text-[13px] font-semibold">{system.name}</div>
          <StatusPill status={system.status} />
        </div>
        <nav className="flex flex-col gap-0.5 px-2.5">
          {sections.map((s) => (
            <button
              key={s.key}
              onClick={() => setSection(s.key)}
              className="flex items-center gap-2 rounded-md px-2 py-1 text-left text-[13px]"
              style={{ background: section === s.key ? (focused ? "var(--select)" : "var(--fill-2)") : undefined, color: section === s.key && focused ? "white" : undefined }}
            >
              <span className="grid h-5 w-5 place-items-center rounded-[5px] text-white" style={{ background: s.color }}>
                {s.icon}
              </span>
              <span className="flex-1">{s.label}</span>
              {s.key === "alerts" && alertCount > 0 && (
                <span className="rounded-full bg-crit px-1.5 text-[10px] font-semibold text-white">{alertCount}</span>
              )}
            </button>
          ))}
        </nav>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col">
        <DragRegion className="flex h-[52px] shrink-0 items-center gap-3 border-b border-line px-5" style={{ background: "var(--toolbar)" }}>
          <div className={`text-[14px] font-semibold ${focused ? "" : "text-fg-2"}`}>{sections.find((s) => s.key === section)?.label}</div>
          {section !== "alerts" && section !== "files" && (
            <div className="ml-auto segmented text-[12px]" data-nodrag>
              {(Object.keys(ranges) as Range[]).map((r) => (
                <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>
                  {ranges[r].label}
                </button>
              ))}
            </div>
          )}
          <button
            data-nodrag
            className={`${section === "alerts" || section === "files" ? "ml-auto" : ""} grid h-7 w-8 place-items-center rounded-md text-fg-2 hover:bg-fill-2`}
            aria-label="Thao tác với máy"
            title="Sửa, tạm dừng, xoá"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              useDialogs.getState().openMenu(r.right - 200, r.bottom + 4, systemMenu(system))
            }}
          >
            <Ellipsis size={16} />
          </button>
        </DragRegion>
        {section === "files" ? (
          <FilesPanel system={system} />
        ) : section === "alerts" ? (
          <div className="scroll min-h-0 flex-1 p-5">
            <AlertsPanel system={system} />
          </div>
        ) : (
          <Content system={system} section={section} range={range} />
        )}
      </main>
    </div>
  )
}

function Content({ system, section, range }: { system: SystemRecord; section: Exclude<Section, "alerts" | "files">; range: Range }) {
  const live = system.status === "up"
  const series = useSystemSeries(system.id, range, live)
  const { points } = series
  const latest = points.filter((p) => p.cpu != null).at(-1)
  const pctFmt = (v: number) => `${Math.round(v)}%`

  if (range === "1m" && !live) {
    return <div className="grid flex-1 place-items-center text-fg-2">Máy đang không kết nối, nên không có số liệu trực tiếp.</div>
  }

  return (
    <div className="scroll min-h-0 flex-1 p-5">
      {series.loading && points.length === 0 && <div className="mb-3 text-[12px] text-fg-3">Đang tải số liệu…</div>}

      {section === "overview" && (
        <div className="flex flex-col gap-4">
          <Details system={system} />
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-2">
            <AreaPanel title="CPU" subtitle={pct(latest?.cpu ?? system.info?.cpu)} data={points} range={range} format={pctFmt} domain={[0, 100]} series={[{ key: "cpu", label: "CPU", color: C.cpu }]} />
            <AreaPanel title="Bộ nhớ" subtitle={`${bytes(latest?.memUsed)} / ${bytes(latest?.memTotal)}`} data={points} range={range} format={(v) => bytes(v, 0)} domain={[0, latest?.memTotal || "auto"]} series={[{ key: "memUsed", label: "Đang dùng", color: C.mem }]} />
            <AreaPanel title="Mạng" subtitle={`↑ ${rate(latest?.up)}  ↓ ${rate(latest?.down)}`} data={points} range={range} format={(v) => rate(v)} series={[{ key: "up", label: "Gửi đi", color: C.up }, { key: "down", label: "Nhận về", color: C.down }]} />
            <AreaPanel title="Ổ đĩa" subtitle={`${bytes(latest?.diskUsed)} / ${bytes(latest?.diskTotal)}`} data={points} range={range} format={(v) => bytes(v, 0)} series={[{ key: "diskUsed", label: "Đã dùng", color: C.disk }]} />
          </div>
        </div>
      )}

      {section === "cpu" && (
        <div className="flex flex-col gap-4">
          <AreaPanel title="Mức dùng CPU" subtitle={pct(latest?.cpu)} data={points} range={range} format={pctFmt} domain={[0, 100]} height={240} series={[{ key: "cpu", label: "CPU", color: C.cpu }]} />
          <AreaPanel
            title="Tải trung bình"
            subtitle="1, 5 và 15 phút"
            data={points}
            range={range}
            format={(v) => v.toFixed(2)}
            series={[
              { key: "la1", label: "1 phút", color: C.la1 },
              { key: "la5", label: "5 phút", color: C.la5 },
              { key: "la15", label: "15 phút", color: C.la15 },
            ]}
          />
          {points.some((p) => p.temp != null) && (
            <AreaPanel title="Nhiệt độ cao nhất" data={points} range={range} format={(v) => `${Math.round(v)}°C`} series={[{ key: "temp", label: "Nhiệt độ", color: C.temp }]} />
          )}
        </div>
      )}

      {section === "memory" && (
        <div className="flex flex-col gap-4">
          <AreaPanel
            title="Bộ nhớ"
            subtitle={`${bytes(latest?.memUsed)} đang dùng / ${bytes(latest?.memTotal)}`}
            data={points}
            range={range}
            stacked
            height={240}
            domain={[0, latest?.memTotal || "auto"]}
            format={(v) => bytes(v, 0)}
            series={[
              { key: "memUsed", label: "Đang dùng", color: C.mem },
              { key: "memCache", label: "Bộ đệm và cache", color: C.cache },
            ]}
          />
          <AreaPanel title="Swap" subtitle={`${bytes(latest?.swapUsed)} / ${bytes(latest?.swapTotal)}`} data={points} range={range} format={(v) => bytes(v, 0)} series={[{ key: "swapUsed", label: "Swap", color: C.swap }]} />
        </div>
      )}

      {section === "disk" && (
        <div className="flex flex-col gap-4">
          <AreaPanel title="Dung lượng đã dùng" subtitle={`${bytes(latest?.diskUsed)} / ${bytes(latest?.diskTotal)} (${pct(latest?.dp)})`} data={points} range={range} height={220} format={(v) => bytes(v, 0)} series={[{ key: "diskUsed", label: "Đã dùng", color: C.disk }]} />
          <AreaPanel
            title="Đọc / ghi"
            data={points}
            range={range}
            format={(v) => rate(v)}
            series={[
              { key: "read", label: "Đọc", color: C.read },
              { key: "write", label: "Ghi", color: C.write },
            ]}
          />
        </div>
      )}

      {section === "network" && (
        <AreaPanel
          title="Băng thông"
          subtitle={`↑ ${rate(latest?.up)}  ↓ ${rate(latest?.down)}`}
          data={points}
          range={range}
          height={280}
          format={(v) => rate(v)}
          series={[
            { key: "up", label: "Gửi đi", color: C.up },
            { key: "down", label: "Nhận về", color: C.down },
          ]}
        />
      )}

      {section === "docker" &&
        (series.containers.length === 0 ? (
          <div className="grid place-items-center gap-2 py-20 text-center text-fg-2">
            <Box size={34} className="text-fg-3" />
            <div className="text-[14px] font-medium text-fg">Không thấy container nào</div>
            <div className="text-[12px]">Máy không chạy Docker, hoặc agent chưa được quyền đọc Docker.</div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <AreaPanel
              title="CPU theo container"
              subtitle="6 container dùng nhiều nhất"
              data={series.containerPoints}
              range={range}
              format={(v) => `${v.toFixed(1)}%`}
              series={series.containerNames.map((n, i) => ({ key: n, label: n, color: containerColors[i % containerColors.length] }))}
            />
            <section className="overflow-hidden rounded-xl border border-line">
              <div className="grid grid-cols-[1fr_140px_120px_140px] bg-fill px-3.5 py-2 text-[11px] font-medium text-fg-2">
                <span>Container</span>
                <span className="text-right">CPU</span>
                <span className="text-right">RAM</span>
                <span className="text-right">Mạng</span>
              </div>
              {[...series.containers]
                .sort((a, b) => b.c - a.c)
                .map((c, i) => (
                  <div key={c.n} className="grid grid-cols-[1fr_140px_120px_140px] items-center px-3.5 py-1.5 text-[12px]" style={{ background: i % 2 ? "var(--fill)" : undefined }}>
                    <span className="truncate font-medium">{c.n}</span>
                    <span className="flex items-center justify-end gap-2 tabular-nums">
                      <Bar value={c.c} width={40} />
                      {c.c.toFixed(1)}%
                    </span>
                    <span className="text-right tabular-nums">{bytes(c.m * 1024 * 1024)}</span>
                    <span className="text-right tabular-nums">{rate(c.b ? c.b[0] + c.b[1] : ((c.ns ?? 0) + (c.nr ?? 0)) * 1024 * 1024)}</span>
                  </div>
                ))}
            </section>
          </div>
        ))}
    </div>
  )
}

function Details({ system }: { system: SystemRecord }) {
  const [details, setDetails] = useState<SystemDetailsRecord>()
  useEffect(() => {
    pb.collection("system_details")
      .getOne<SystemDetailsRecord>(system.id)
      .then(setDetails)
      .catch(() => setDetails(undefined))
  }, [system.id])

  const info = system.info ?? ({} as SystemRecord["info"])
  const live = system.status === "up"
  const rows: [string, string][] = [
    ["Tên máy", details?.hostname || info.h || "–"],
    ["Địa chỉ", `${system.host}:${system.port}`],
    ["Hệ điều hành", details?.os_name || osName(details?.os ?? info.os)],
    ["Kernel", details?.kernel || info.k || "–"],
    ["CPU", details?.cpu || info.m || "–"],
    ["Nhân / luồng", details?.cores ? `${details.cores} / ${details.threads ?? "–"}` : info.c ? `${info.c} / ${info.t ?? "–"}` : "–"],
    ["RAM", details?.memory ? bytes(details.memory) : "–"],
    ["Kiến trúc", details?.arch || "–"],
    ["Hoạt động", uptime(info.u)],
    ["Agent", info.v || "–"],
  ]
  return (
    <section className="grid grid-cols-[auto_1fr] gap-6 rounded-xl border border-line bg-fill p-4">
      <div className={`flex items-center gap-5 ${live ? "" : "opacity-40"}`}>
        <Gauge value={live ? info.cpu : undefined} label="CPU" size={74} />
        <Gauge value={live ? info.mp : undefined} label="RAM" size={74} />
        <Gauge value={live ? info.dp : undefined} label="Ổ đĩa" size={74} />
        <div className="flex flex-col gap-2 text-[11px]">
          <span className="flex items-center gap-1.5 text-fg-2">
            <GaugeIcon size={12} /> Tải {info.la ? info.la.map((x) => x.toFixed(2)).join(" · ") : "–"}
          </span>
          <span className="flex items-center gap-1.5 text-fg-2">
            <Network size={12} /> {live ? rate(infoBandwidth(info)) : "–"}
          </span>
          {info.dt != null && (
            <span className="flex items-center gap-1.5 text-fg-2">
              <Thermometer size={12} /> {Math.round(info.dt)}°C
            </span>
          )}
        </div>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 self-center text-[12px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-right text-fg-2">{k}</dt>
            <dd className="truncate">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

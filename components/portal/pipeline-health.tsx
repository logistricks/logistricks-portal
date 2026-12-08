"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ListChecks, Loader2, TrendingDown, TrendingUp } from "lucide-react"
import type { DashRange } from "@/lib/dashboard-range"

type Part = { key: string; label: string; hint: string; weight: number; ok: number; total: number; pct: number | null }
type Health = {
  score: number | null; prevScore: number | null; target: number; parts: Part[]
  trend: { from: number; to: number; count: number; score: number | null }[]
  requests: number; weakest: { key: string; label: string; pct: number } | null
  rightNow: { open: number; overdue: number }
}

const GOOD = "#15803d", OK = "#b45309", BAD = "#b3262b"
const tone = (v: number | null, target: number) => (v === null ? "var(--text-muted)" : v >= target ? GOOD : v >= target - 20 ? OK : BAD)
const fmt = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" })

function Trend({ points, target }: { points: Health["trend"]; target: number }) {
  const W = 560, Hh = 150, padX = 14, padY = 14
  const xs = (i: number) => padX + (i / Math.max(1, points.length - 1)) * (W - padX * 2)
  const ys = (v: number) => padY + (1 - v / 100) * (Hh - padY * 2)
  const pts = points.map((p, i) => (p.score === null ? null : { x: xs(i), y: ys(p.score), p }))
  const line = pts.filter(Boolean) as { x: number; y: number; p: Health["trend"][number] }[]
  const path = line.map((q, i) => `${i ? "L" : "M"}${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ")
  const [hover, setHover] = useState<number | null>(null)
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${Hh}`} className="h-[150px] w-full" role="img" aria-label="Pipeline Health over the period">
        {[0, 50, 100].map((g) => <line key={g} x1={padX} x2={W - padX} y1={ys(g)} y2={ys(g)} stroke="var(--card-border)" strokeWidth="1" />)}
        <line x1={padX} x2={W - padX} y1={ys(target)} y2={ys(target)} stroke="var(--text-muted)" strokeWidth="1.5" strokeDasharray="5 5" />
        <text x={W - padX} y={ys(target) - 5} textAnchor="end" fontSize="11" fontWeight="600" fill="var(--text-muted)">target {target}</text>
        {line.length > 1 && <path d={path} fill="none" stroke="var(--brand-accent)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
        {line.map((q, i) => (
          <circle key={i} cx={q.x} cy={q.y} r={hover === points.indexOf(q.p) ? 6 : 4.5} fill="var(--card-bg)" stroke="var(--brand-accent)" strokeWidth="2.5"
            onMouseEnter={() => setHover(points.indexOf(q.p))} onMouseLeave={() => setHover(null)} />
        ))}
      </svg>
      <div className="mt-1 h-5 text-center text-[12.5px] font-semibold" style={{ color: "var(--text-secondary)" }}>
        {hover !== null && points[hover]?.score !== null
          ? <>{fmt(points[hover].from)} – {fmt(points[hover].to - 1)} · <b style={{ color: "var(--text-primary)" }}>{points[hover].score}</b> · {points[hover].count} request{points[hover].count === 1 ? "" : "s"}</>
          : <span style={{ color: "var(--text-muted)" }}>{fmt(points[0].from)} → {fmt(points[points.length - 1].to - 1)}</span>}
      </div>
    </div>
  )
}

export function PipelineHealth({ range }: { range: DashRange }) {
  const [data, setData] = useState<Health | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(true)
  const cache = useRef(new Map<string, Health>())
  const seq = useRef(0)

  useEffect(() => {
    const id = ++seq.current
    const key = `${range.from}-${range.to}`
    const hit = cache.current.get(key)
    if (hit) setData(hit)
    setBusy(true)
    const qs = new URLSearchParams({ from: new Date(range.from).toISOString(), to: new Date(range.to).toISOString() })
    fetch(`/api/pipeline-health?${qs}`, { cache: "no-store" }).then(async (r) => {
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || `Failed (${r.status})`)
      if (id !== seq.current) return
      cache.current.set(key, j); setData(j); setErr(null)
    }).catch((e) => { if (id === seq.current) setErr(e.message) }).finally(() => { if (id === seq.current) setBusy(false) })
  }, [range.from, range.to])

  const delta = data && data.score !== null && data.prevScore !== null ? data.score - data.prevScore : null
  const empty = !!data && data.score === null && data.parts.every((p) => p.pct === null)
  const hatch = "repeating-linear-gradient(135deg, var(--card-border) 0, var(--card-border) 2px, transparent 2px, transparent 8px)"

  return (
    <section aria-label="Pipeline Health" className="flex flex-wrap gap-x-16 gap-y-8 pt-9" style={{ borderTop: "2px solid var(--text-primary)" }}>
      {/* title in a left rail */}
      <div className="min-w-0 lg:basis-[280px] lg:shrink-0">
        <h2 className="m-0 flex items-center gap-2.5 text-[30px] font-bold leading-[1.1]" style={{ color: "var(--text-primary)" }}>
          Pipeline Health
          {busy && data && <Loader2 className="h-4 w-4 animate-spin" style={{ color: "var(--text-muted)" }} />}
        </h2>
        <p className="mt-3.5 text-[15px] leading-[1.55]" style={{ color: "var(--text-secondary)" }}>
          How many steps were done within the time limits in Task Setup · {range.label}
        </p>
        {data && !empty && (
          <div className="mt-6">
            <div className="flex items-end gap-2">
              <span className="font-display text-[64px] font-extrabold leading-none tabular-nums" style={{ color: tone(data.score, data.target), fontStretch: "125%" }}>{data.score ?? "–"}</span>
              <span className="pb-1.5 text-[14px] font-medium" style={{ color: "var(--text-secondary)" }}>out of 100</span>
            </div>
            <div className="mt-2 text-[14px] font-semibold" style={{ color: "var(--text-secondary)" }}>
              {data.score === null ? "Nothing to measure in this period yet" : data.score >= data.target ? `On target (${data.target})` : `${data.target - data.score} below the ${data.target} target`}
            </div>
            {delta !== null && (
              <div className="mt-1 inline-flex items-center gap-1 text-[13.5px] font-semibold" style={{ color: delta >= 0 ? GOOD : BAD }}>
                {delta >= 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                {delta === 0 ? "Same as" : `${delta > 0 ? "+" : ""}${delta} vs`} the previous period
              </div>
            )}
          </div>
        )}
      </div>

      {/* ruled ledger: one row per step */}
      <div className="min-w-0 flex-[1_1_520px] rounded-[4px]" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
        {!data && busy && <div className="flex justify-center py-14"><Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--text-muted)" }} /></div>}
        {!data && !busy && err && <p className="m-0 px-[22px] py-10 text-[14.5px]" style={{ color: "var(--alert)" }}>Could not work out the score: {err}</p>}

        {data && data.parts.map((p, i) => (
          <div key={p.key} title={p.hint} className="grid h-[46px] grid-cols-[minmax(0,130px)_minmax(0,1fr)_auto] items-center gap-x-5 px-[22px] sm:grid-cols-[190px_minmax(0,1fr)_150px]" style={{ borderBottom: i < data.parts.length - 1 || true ? "1px solid var(--divider)" : "none" }}>
            <span className="truncate text-[15px] font-medium" style={{ color: "var(--text-primary)" }}>{p.label}</span>
            <span className="h-2.5 overflow-hidden rounded-[2px]" style={p.pct === null ? { backgroundImage: hatch } : { background: "var(--divider)" }}>
              {p.pct !== null && <span className="block h-full" style={{ width: `${p.pct}%`, background: tone(p.pct, data.target), transition: "width .5s ease" }} />}
            </span>
            <span className="text-right text-[15px] tabular-nums" style={{ color: "var(--text-secondary)" }}>
              {p.pct === null ? "—" : <><b style={{ color: "var(--text-primary)" }}>{p.pct}%</b><span className="hidden sm:inline text-[13px]"> · {p.ok} of {p.total}</span></>}
            </span>
          </div>
        ))}

        {data && empty && (
          <p className="m-0 px-[22px] py-4 text-[14.5px]" style={{ color: "var(--text-secondary)" }}>Nothing to measure in this period yet. Scores appear once tasks fall due.</p>
        )}

        {data && !empty && (
          <>
            <div className="px-[22px] pb-1 pt-4">
              <div className="mb-1 text-[14px] font-semibold" style={{ color: "var(--text-secondary)" }}>Trend</div>
              <Trend points={data.trend} target={data.target} />
            </div>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-2 px-[22px] py-4 text-[14px]" style={{ borderTop: "1px solid var(--card-border)", color: "var(--text-secondary)" }}>
              {data.weakest && data.weakest.pct < data.target && (
                <span>Biggest chance to improve: <b style={{ color: "var(--text-primary)" }}>{data.weakest.label.toLowerCase()}</b> ({data.weakest.pct}%)</span>
              )}
              <Link href="/tasks" className="inline-flex items-center gap-1.5 font-semibold" style={{ color: data.rightNow.overdue ? "var(--alert)" : "var(--text-secondary)" }}>
                <ListChecks className="h-4 w-4" />
                Right now: {data.rightNow.overdue} overdue of {data.rightNow.open} open tasks
              </Link>
              <span style={{ color: "var(--text-muted)" }}>{data.requests} request{data.requests === 1 ? "" : "s"} received in this period</span>
            </div>
          </>
        )}
      </div>
    </section>
  )
}

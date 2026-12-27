"use client"

import { BandLink, PageBand } from "@/components/portal/page-band"
import { CountryTag } from "@/components/portal/country-tag"
import { TYPE_LABEL } from "@/lib/shipment-types"
import { EmailDropZone } from "@/components/portal/email-drop-zone"
import { IntakeLogButton } from "@/components/portal/intake-log-button"
import { isSeaOnly, exwNeedsAddress } from "@/lib/shipment-labels"
import { regionOf, toCountryCode } from "@/lib/countries"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { ChevronDown, ExternalLink, Eye, FileText, Inbox, LayoutGrid, List as ListIcon, Loader2, Mail, MessageCircle, PenLine, RefreshCw, Search, SlidersHorizontal, X } from "lucide-react"
import { useRouter } from "next/navigation"
import { useToast } from "@/components/ui/toast"
import { SpecialRequestsDialog } from "@/components/portal/special-requests"
import { RequestDetailModal } from "@/components/portal/request-detail-modal"
import { SendToCarriersModal } from "@/components/portal/send-to-carriers-modal"
import { type FreightRequest, type RequestStatus } from "@/lib/portal-data"

type Stage = "Pending" | "Waiting" | "Approved" | "Rejected" | "Sent to Carrier" | "Quoted" | "Closed"
const STAGES: Stage[] = ["Pending", "Waiting", "Approved", "Rejected", "Sent to Carrier", "Quoted", "Closed"]
type Target = "Carrier" | "Reply"
type Delivery = "Pending send" | "Sent"

/** "Approved - Carrier, Pending Send" → stage Approved + target Carrier + delivery Pending send. */
function parseStatus(st: RequestStatus): { stage: Stage; target?: Target; delivery?: Delivery } {
  if (st.startsWith("Approved")) {
    return { stage: "Approved", target: /Reply/.test(st) ? "Reply" : "Carrier", delivery: /Pending/.test(st) ? "Pending send" : "Sent" }
  }
  if (st === "Waiting for Approval") return { stage: "Waiting" }
  return { stage: st as Stage }
}

const SOURCES = ["Email", "WhatsApp"] as const
type SourceKey = (typeof SOURCES)[number]

const POLL_INTERVAL = 30_000
const PREFS_KEY = "lt_requests_filters_v2"
/** Won deals show how far they are: to book → booked → invoiced → paid. Closed is only "dismissed" and never a result. */
const outcomeLabel = (r: FreightRequest) => r.outcome === "won" ? `won · ${r.paidAt ? "paid" : r.invoicedAt ? "invoiced" : r.bookedAt ? "booked" : "to book"}` : r.outcome ?? ""

function parseArrayField(value: string | null | undefined): string {
  if (!value) return ""
  try {
    const parsed = JSON.parse(value)
    if (Array.isArray(parsed)) return parsed.join(", ")
  } catch { /* not JSON */ }
  return value
}

const STATUS_MARK: Record<Stage, { fill: boolean; c: string }> = {
  Pending: { fill: false, c: "var(--text-primary)" }, Waiting: { fill: false, c: "#b45309" }, Approved: { fill: true, c: "#15803d" }, Rejected: { fill: true, c: "var(--alert)" },
  "Sent to Carrier": { fill: true, c: "var(--text-primary)" }, Quoted: { fill: true, c: "var(--text-primary)" }, Closed: { fill: false, c: "var(--text-muted)" },
}

/** Status as a small square marker and plain words (outlined = still open, filled = moved on). */
function StatusMark({ status, quoteCount, outcome, wonLost }: { status: RequestStatus; quoteCount?: number; outcome?: string; wonLost?: string | null }) {
  const { stage, target, delivery } = parseStatus(status)
  const m = STATUS_MARK[stage]
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span className="flex items-center gap-2 text-[15px]" style={{ color: "var(--text-primary)" }}>
        <span aria-hidden className="h-[9px] w-[9px] shrink-0 rounded-[1px]" style={{ border: `2px solid ${m.c}`, background: m.fill ? m.c : "transparent", boxSizing: "border-box" }} />
        {stage === "Waiting" ? "Waiting for approval" : stage}{stage === "Quoted" && quoteCount ? ` · ${quoteCount}` : ""}
      </span>
      {(target || delivery) && <span className="text-[13.5px]" style={{ color: "var(--text-secondary)" }}>{[target === "Reply" ? "Reply" : target ? "To carrier" : null, delivery].filter(Boolean).join(" · ")}</span>}
      {outcome && <span className="text-[13px] font-semibold uppercase tracking-wide" style={{ color: wonLost === "won" ? "#15803d" : wonLost === "lost" ? "var(--alert)" : "var(--text-secondary)" }}>{outcome}</span>}
    </span>
  )
}

/** Origin above destination on one route line: solid first half, dashed second half, a dot at each end. */
function RouteLine({ origin, originFlag, destination, destinationFlag }: { origin: string; originFlag?: string; destination: string; destinationFlag?: string; stacked?: boolean }) {
  const line = (flag: string | undefined, name: string) => (
    <div className="flex h-4 min-w-0 items-center gap-2">
      <CountryTag flag={flag} />
      <span className="truncate text-[15px] font-semibold leading-none" title={name}>{name}</span>
    </div>
  )
  return (
    <div className="flex min-w-0 items-stretch gap-3">
      <svg width="12" height="52" viewBox="0 0 12 52" aria-hidden className="shrink-0">
        <circle cx="6" cy="8" r="4" fill="var(--brand-accent)" />
        <path d="M6 12V26" stroke="var(--brand-accent)" strokeWidth="2" />
        <path d="M6 26V40" stroke="var(--brand-accent)" strokeWidth="2" strokeDasharray="3 3" />
        <circle cx="6" cy="44" r="4" fill="var(--brand-accent)" />
      </svg>
      <div className="flex h-[52px] min-w-0 flex-col justify-between">{line(originFlag, origin)}{line(destinationFlag, destination)}</div>
    </div>
  )
}

const LIST_COLS = "grid grid-cols-[24px_minmax(0,1.2fr)_minmax(0,1.75fr)_96px_132px_132px_84px] items-center gap-x-4 px-2.5"


/** A compact filter box: shows what is selected from the outside; hover or click opens the choices. */
function FilterBox({ label, summary, active, children }: { label: string; summary: string; active: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!open) return
    const out = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false) }
    document.addEventListener("mousedown", out); document.addEventListener("keydown", esc)
    return () => { document.removeEventListener("mousedown", out); document.removeEventListener("keydown", esc) }
  }, [open])
  const enter = () => { if (timer.current) clearTimeout(timer.current); if (window.matchMedia("(hover: hover)").matches) setOpen(true) }
  const leave = () => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(false), 160) }
  return (
    <div ref={ref} className="relative w-[calc(50%-5px)] lg:w-full" onMouseEnter={enter} onMouseLeave={leave}>
      <button type="button" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}
        className="flex h-[52px] w-full flex-col items-start justify-center rounded-[6px] px-3.5 text-left transition-colors"
        style={active
          ? { background: "var(--seg-on-bg)", color: "var(--seg-on-fg)", border: "1px solid var(--seg-on-bg)" }
          : { background: "var(--card-bg)", color: "var(--text-primary)", border: "1px solid var(--input-border)" }}>
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em]" style={{ opacity: 0.7 }}>{label}</span>
        <span className="flex max-w-[200px] items-center gap-1.5 text-[14.5px] font-semibold">
          <span className="truncate">{summary}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 transition-transform" style={{ transform: open ? "rotate(180deg)" : "none", opacity: 0.7 }} />
        </span>
      </button>
      {open && (
        <div className="absolute left-0 top-full z-30 pt-1.5 lg:left-full lg:top-0 lg:pl-1.5 lg:pt-0">
          <div className="min-w-[220px] rounded-[6px] p-1.5" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", boxShadow: "0 16px 36px -10px rgba(8,16,32,.35)" }}>
            {children}
          </div>
        </div>
      )}
    </div>
  )
}

export default function RequestsPage() {
  const router = useRouter()
  const [requests, setRequests]         = useState<FreightRequest[]>([])
  const [loading, setLoading]           = useState(true)
  const [lastUpdated, setLastUpdated]   = useState<Date | null>(null)

  const [stages, setStages]     = useState<Stage[]>(["Pending"])
  const [targets, setTargets]   = useState<Target[]>([])
  const [deliveries, setDeliveries] = useState<Delivery[]>([])
  const [sources, setSources]   = useState<SourceKey[]>([])
  const [onlyFlagged, setOnlyFlagged] = useState(false)
  const [directions, setDirections] = useState<("Export" | "Import" | "Cross-trade")[]>([])
  const [regions, setRegions] = useState<string[]>([])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [dropOpen, setDropOpen] = useState(false)
  const [manualSignal, setManualSignal] = useState(0)
  const [home, setHome] = useState<{ port: string | null; airport: string | null }>({ port: null, airport: null })
  const homeCodes = useMemo(() => Array.from(new Set([home.port, home.airport].filter(Boolean) as string[])), [home])
  const [onlyOverdue, setOnlyOverdue] = useState(false)
  const [lateMap, setLateMap] = useState<Record<string, { lateH: number; title: string; stuck: boolean }>>({})
  const [results, setResults] = useState<("won" | "lost")[]>([])
  const searchRef = useRef<HTMLInputElement>(null)
  const [search, setSearch]             = useState("")
  const [selected, setSelected]         = useState<string[]>([])
  const [showRfqModal, setShowRfqModal] = useState(false)
  const [active, setActive]             = useState<FreightRequest | null>(null)
  const [specialFor, setSpecialFor]       = useState<FreightRequest | null>(null)
  const [bulkBusy, setBulkBusy]         = useState(false)
  const { success, error: toastError }  = useToast()
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const res = await fetch("/api/requests")
      if (!res.ok) throw new Error("fetch failed")
      const data: FreightRequest[] = await res.json()
      setRequests(data)
      setLastUpdated(new Date())
      setActive((prev) => {
        if (!prev) return prev
        const updated = data.find((r) => r.id === prev.id)
        return updated ?? prev
      })
    } catch {
      // keep stale data on poll failure
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  // Remember the filters between visits; "/" jumps to search.
  const [prefsReady, setPrefsReady] = useState(false)
  const [view, setView] = useState<"cards" | "table">("cards")
  const [sortBy, setSortBy] = useState<"priority" | "newest" | "oldest">("newest")
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(PREFS_KEY) || "null")
      if (v) { setStages(v.stages ?? ["Pending"]); setTargets(v.targets ?? []); setDeliveries(v.deliveries ?? []); setSources(v.sources ?? []); setOnlyFlagged(!!v.onlyFlagged); setDirections(v.directions ?? []); setRegions(v.regions ?? []); setFiltersOpen(!!v.filtersOpen) }
    } catch { /* ignore */ }
    try { const v = localStorage.getItem("lt_requests_view"); if (v === "table" || v === "cards") setView(v) } catch { /* ignore */ }
    try { const v = localStorage.getItem("lt_requests_sort"); if (v === "priority" || v === "newest" || v === "oldest") setSortBy(v) } catch { /* ignore */ }
    // Links from the dashboard: ?stage=Quoted&q=Amman&attention=1
    try {
      const p = new URLSearchParams(window.location.search)
      const st = p.get("stage")
      if (st) { const hit = STAGES.find((x) => x.toLowerCase() === st.toLowerCase()); setStages(hit ? [hit] : []); setTargets([]); setDeliveries([]) }
      if (p.get("attention")) setOnlyFlagged(true)
      const oc = p.get("outcome"); if (oc === "won" || oc === "lost") { setResults([oc]); setStages([]); setTargets([]); setDeliveries([]) }
      const qq = p.get("q"); if (qq) setSearch(qq)
    } catch { /* ignore */ }
    setPrefsReady(true)
  }, [])
  useEffect(() => { try { localStorage.setItem("lt_requests_view", view) } catch { /* ignore */ } }, [view])
  useEffect(() => { try { localStorage.setItem("lt_requests_sort", sortBy) } catch { /* ignore */ } }, [sortBy])
  useEffect(() => {
    if (!prefsReady) return
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ stages, targets, deliveries, sources, onlyFlagged, directions, regions, filtersOpen })) } catch { /* ignore */ }
  }, [prefsReady, stages, targets, deliveries, sources, onlyFlagged, directions, regions, filtersOpen])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (e.key === "/" && !(t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable))) { e.preventDefault(); searchRef.current?.focus() }
    }
    window.addEventListener("keydown", k)
    return () => window.removeEventListener("keydown", k)
  }, [])

  useEffect(() => {
    const loadHome = () => fetch("/api/default-locations", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (j?.value) setHome({ port: toCountryCode(j.value.port?.country), airport: toCountryCode(j.value.airport?.country) })
    }).catch(() => { /* filters just won't offer export / import */ })
    loadHome()
    const onShow = () => { if (document.visibilityState === "visible") void loadHome() }
    document.addEventListener("visibilitychange", onShow)
    window.addEventListener("focus", onShow)
    return () => { document.removeEventListener("visibilitychange", onShow); window.removeEventListener("focus", onShow) }
  }, [])

  useEffect(() => {
    const loadLate = () => fetch("/api/tasks?map=1", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j?.map) setLateMap(j.map) }).catch(() => { /* tags are optional */ })
    loadLate()
    const lateTimer = setInterval(loadLate, 120_000)
    return () => clearInterval(lateTimer)
  }, [])

  useEffect(() => {
    load()
    pollRef.current = setInterval(() => load(true), POLL_INTERVAL)
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
  }, [load])

  const flagsOf = useCallback((r: FreightRequest) => ({
    exw: exwNeedsAddress(r.incoterm, r.pickupAddress),
    missing: r.missingFields?.length ?? 0,
    low: r.confidence === "Low",
    urgent: r.urgency === "Urgent",
  }), [])
  const isFlagged = useCallback((r: FreightRequest) => {
    const f = flagsOf(r)
    return r.aog || r.dgr || f.exw || f.missing > 0 || f.low || f.urgent
  }, [flagsOf])

  /** Export = leaves the home country, import = arrives in it, cross-trade = neither. Region = where the other end is. */
  const geoOf = useCallback((r: FreightRequest) => {
    const o = toCountryCode(r.originCountry), d = toCountryCode(r.destinationCountry)
    // sea shipments follow the default port's country, air the default airport's, anything else either one
    const modes = (r.modes ?? []).map((m) => String(m).toLowerCase())
    const homes = modes.includes("sea") && home.port ? [home.port] : modes.includes("air") && home.airport ? [home.airport] : homeCodes
    const isHome = (c: string | null) => !!c && homes.includes(c)
    const direction = homes.length ? (isHome(o) && !isHome(d) ? "Export" : isHome(d) && !isHome(o) ? "Import" : "Cross-trade") : null
    const far = direction === "Export" ? d : direction === "Import" ? o : null
    const set = new Set<string>()
    for (const c of far ? [far] : [o, d]) { const g = regionOf(c); if (g && !isHome(c)) set.add(g) }
    return { direction, regions: Array.from(set) }
  }, [home, homeCodes])
  const regionOptions = useMemo(() => Array.from(new Set(requests.flatMap((r) => geoOf(r).regions))).sort((a, b) => a.localeCompare(b)), [requests, geoOf])

  // requests approved through an approval workflow stay under "Approved" even after they were sent or quoted
  const [approvedIds, setApprovedIds] = useState<Set<string>>(new Set())
  useEffect(() => {
    const load = () => fetch("/api/approval-requests?view=approved_ids").then((r) => (r.ok ? r.json() : [])).then((a: string[]) => setApprovedIds(new Set(a))).catch(() => {})
    load()
    const t = setInterval(load, POLL_INTERVAL)
    return () => clearInterval(t)
  }, [])
  const stagesOf = useCallback((r: FreightRequest): Stage[] => {
    const st = parseStatus(r.status).stage
    return st !== "Approved" && approvedIds.has(String(r.id)) ? [st, "Approved"] : [st]
  }, [approvedIds])

  const stageCounts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const r of requests) for (const k of stagesOf(r)) c[k] = (c[k] ?? 0) + 1
    return c
  }, [requests, stagesOf])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base = requests.filter((r) => {
      const p = parseStatus(r.status)
      if (stages.length && !stagesOf(r).some((x) => stages.includes(x))) return false
      if (p.stage === "Approved" && stages.includes("Approved")) {
        if (targets.length && !(p.target && targets.includes(p.target))) return false
        if (deliveries.length && !(p.delivery && deliveries.includes(p.delivery))) return false
      }
      if (results.length && !(r.outcome && (results as string[]).includes(r.outcome))) return false
      if (sources.length && !sources.includes(r.source as SourceKey)) return false
      if (onlyFlagged && !isFlagged(r)) return false
      if (directions.length || regions.length) {
        const g = geoOf(r)
        if (directions.length && !(g.direction && (directions as string[]).includes(g.direction))) return false
        if (regions.length && !g.regions.some((x) => regions.includes(x))) return false
      }
      if (onlyOverdue && !lateMap[String(r.id)]) return false
      if (q) {
        const hay = `${r.requestRef ?? ""} ${r.senderName} ${r.senderEmail} ${r.cargoType} ${r.originCity} ${r.destinationCity} ${r.incoterm}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    return base.sort((a, b) => {
      if (sortBy === "priority") {
        const sa = (a.aog ? 2 : 0) + (a.dgr ? 1 : 0)
        const sb = (b.aog ? 2 : 0) + (b.dgr ? 1 : 0)
        if (sb !== sa) return sb - sa
      }
      // Newest first. Compare real times (not text), and fall back to the id so equal times never shuffle between refreshes.
      const ta = Date.parse(a.receivedIso ?? ""), tb = Date.parse(b.receivedIso ?? "")
      const na = Number.isNaN(ta) ? 0 : ta, nb = Number.isNaN(tb) ? 0 : tb
      if (nb !== na) return sortBy === "oldest" ? na - nb : nb - na
      return String(a.id).localeCompare(String(b.id))
    })
  }, [requests, stagesOf, stages, targets, deliveries, sources, onlyFlagged, onlyOverdue, lateMap, results, search, isFlagged, sortBy, directions, regions, geoOf])

  const flip = <T,>(set: React.Dispatch<React.SetStateAction<T[]>>, v: NoInfer<T>) => set((a) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]))
  function clearFilters() { setOnlyOverdue(false); setResults([]); setStages(["Pending"]); setTargets([]); setDeliveries([]); setSources([]); setOnlyFlagged(false); setDirections([]); setRegions([]); setSearch("") }
  function showAll() { setStages([]); setTargets([]); setDeliveries([]); setResults([]) }
  // Picking a status leaves the Won/Lost result filter, and dropping Approved drops its sub-filters, so no filter stays on out of sight.
  function flipStage(st: Stage) {
    setResults([])
    if (st === "Approved" && stages.includes("Approved")) { setTargets([]); setDeliveries([]) }
    flip(setStages, st)
  }

  // Rows that a filter has hidden must not stay selected for bulk actions.
  useEffect(() => {
    setSelected((s) => { const ids = new Set(filtered.map((r) => r.id)); const next = s.filter((x) => ids.has(x)); return next.length === s.length ? s : next })
  }, [filtered])

  function toggle(id: string, e: React.MouseEvent) {
    e.stopPropagation()
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  }
  function toggleAll() {
    setSelected((s) => (s.length === filtered.length ? [] : filtered.map((r) => r.id)))
  }

  const hasActiveFilters = !(stages.length === 1 && stages[0] === "Pending") || results.length > 0 || targets.length > 0 || deliveries.length > 0 || sources.length > 0 || onlyFlagged || onlyOverdue || directions.length > 0 || regions.length > 0 || search !== ""

  async function bulkUpdateStatus(newStatus: string) {
    if (bulkBusy || selected.length === 0) return
    setBulkBusy(true)
    try {
      const results = await Promise.all(
        selected.map((id) =>
          fetch("/api/requests", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id, status: newStatus }),
          }).then((r) => r.ok),
        ),
      )
      const failed = results.filter((ok) => !ok).length
      if (failed > 0) {
        toastError(`${failed} update(s) failed`, "Some requests could not be updated.")
      } else {
        success(
          `${selected.length} request${selected.length > 1 ? "s" : ""} updated`,
          `Marked as "${newStatus}"`,
        )
      }
      setSelected([])
      await load(true)
    } catch {
      toastError("Update failed", "Could not reach the server.")
    } finally {
      setBulkBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="portal-page">
        <PageBand title="Requests" />
        <div className="flex items-center justify-center gap-2 py-24" style={{ color: "var(--text-muted)" }}>
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="text-sm">Loading requests…</span>
        </div>
      </div>
    )
  }

  // ---- shared pieces for the list and the cards ----
  type FlagItem = { k: string; text: string; critical?: boolean; tone?: string; title?: string; onClick?: () => void }
  const flagsFor = (r: FreightRequest): FlagItem[] => {
    const f = flagsOf(r)
    const late = lateMap[String(r.id)]
    const lateTxt = late ? (late.lateH < 48 ? `${Math.max(1, Math.floor(late.lateH))}h` : `${Math.floor(late.lateH / 24)}d`) : ""
    const out: FlagItem[] = []
    if (r.aog) out.push({ k: "aog", text: "AOG", critical: true })
    if (late?.stuck) out.push({ k: "late", text: `Stuck ${lateTxt}`, critical: true, title: late.title })
    if (f.exw) out.push({ k: "exw", text: "EXW address", critical: true, title: "EXW: pickup address missing" })
    if (f.missing > 0) out.push({ k: "miss", text: `Missing ${f.missing}`, critical: true, title: `Missing: ${r.missingFields.join(", ")}` })
    if (late && !late.stuck) out.push({ k: "late", text: `Overdue ${lateTxt}`, tone: "#b45309", title: late.title })
    if (r.dgr) out.push({ k: "dgr", text: "DGR", critical: true })
    if (f.urgent) out.push({ k: "urg", text: "Urgent", tone: "#b45309" })
    if ((r.specialRequirements?.length ?? 0) > 0) out.push({ k: "sp", text: `Special · ${r.specialRequirements.length}`, title: "Show the special requests", onClick: () => setSpecialFor(r) })
    if (f.low) out.push({ k: "low", text: "Low conf.", title: "The AI was not confident reading this request" })
    return out
  }
  const FlagList = ({ items, inline }: { items: FlagItem[]; inline?: boolean }) => (
    items.length ? (
      <div className={inline ? "flex flex-wrap items-center gap-x-3 gap-y-1" : "flex flex-col items-start gap-1.5"}>
        {items.map((fl) => {
          const st = { color: fl.critical ? "var(--alert)" : fl.tone ?? "var(--text-primary)" }
          return fl.onClick
            ? <button key={fl.k} type="button" title={fl.title} onClick={(e) => { e.stopPropagation(); fl.onClick!() }} className="text-[14.5px] font-semibold underline decoration-dotted underline-offset-4" style={st}>{fl.text}</button>
            : <span key={fl.k} title={fl.title} className="text-[14.5px] font-semibold" style={st}>{fl.text}</span>
        })}
      </div>
    ) : <span className="text-[14.5px]" style={{ color: "var(--text-muted)" }}>None</span>
  )
  const stageName = (st: Stage) => (st === "Waiting" ? "Waiting for approval" : st)
  const heading = stages.length === 1 && results.length === 0 ? stageName(stages[0]) : results.length ? "Results" : "Requests"
  const sortLabel = sortBy === "priority" ? "AOG / DGR first" : sortBy === "oldest" ? "oldest first" : "newest first"
  const needAttention = requests.filter((r) => isFlagged(r)).length
  const overdueCount = Object.keys(lateMap).length

  // ---- left rail ----
  const railBtn = (label: React.ReactNode, on: boolean, onClick: () => void, count?: number) => (
    <button type="button" aria-pressed={on} onClick={onClick}
      className="flex h-9 w-full items-center justify-between gap-6 rounded-[4px] px-2.5 text-left text-[14.5px] transition-colors hover:bg-[var(--hover-bg)]"
      style={on ? { background: "var(--seg-on-bg)", color: "var(--seg-on-fg)", fontWeight: 600 } : { color: "var(--text-primary)", fontWeight: 500 }}>
      <span>{label}</span>
      {count !== undefined && <span className="text-[13px] font-medium tabular-nums" style={{ color: on ? "var(--seg-on-fg)" : "var(--text-secondary)", opacity: on ? 0.8 : 1 }}>{count}</span>}
    </button>
  )
  const railCheck = (label: React.ReactNode, on: boolean, onClick: () => void, count?: number) => railBtn(label, on, onClick, count)
  const names = (xs: string[], none = "All") => (xs.length === 0 ? none : xs.length <= 2 ? xs.join(", ") : `${xs.length} selected`)
  const statusSummary = results.length ? names(results.map((r) => (r === "won" ? "Won" : "Lost"))) : names(stages.map((st) => stageName(st)))

  return (
    <div className="portal-page pb-4">
      <PageBand
        title="Requests"
        extra={
          <BandLink onClick={() => load()} title={lastUpdated ? `Last synced ${lastUpdated.toLocaleTimeString()}` : "Refresh"}>
            <RefreshCw className="h-3.5 w-3.5" />Refresh
          </BandLink>
        }
        stats={[
          { n: requests.length, label: "REQUESTS" },
          { n: needAttention, label: "NEED ATTENTION" },
          ...(overdueCount > 0 ? [{ n: overdueCount, label: "OVERDUE" }] : []),
        ]}
      />

      <div className="grid grid-cols-1 gap-x-8 pt-6 lg:grid-cols-[184px_minmax(0,1fr)]">
        {/* Filter boxes: the value shows on the outside, hover or click to change it */}
        <aside aria-label="Filters" className="mb-6 flex flex-wrap content-start gap-2.5 self-start lg:mb-0 lg:flex-col lg:flex-nowrap lg:gap-2">
          <FilterBox label="Status" summary={statusSummary} active={stages.length > 0 || results.length > 0}>
            {railBtn("All", stages.length === 0 && results.length === 0, showAll, requests.length)}
            {STAGES.map((st) => <div key={st}>{railBtn(stageName(st), stages.includes(st), () => flipStage(st), stageCounts[st] ?? 0)}</div>)}
          </FilterBox>
          {stages.includes("Approved") && (
            <FilterBox label="Approved" summary={names([...targets.map((t) => (t === "Carrier" ? "To carrier" : "Reply")), ...deliveries])} active={targets.length + deliveries.length > 0}>
              {railBtn("To carrier", targets.includes("Carrier"), () => flip(setTargets, "Carrier"))}
              {railBtn("Reply", targets.includes("Reply"), () => flip(setTargets, "Reply"))}
              {railBtn("Pending send", deliveries.includes("Pending send"), () => flip(setDeliveries, "Pending send"))}
              {railBtn("Sent", deliveries.includes("Sent"), () => flip(setDeliveries, "Sent"))}
            </FilterBox>
          )}
          <FilterBox label="Result" summary={names(results.map((r) => (r === "won" ? "Won" : "Lost")), "Any")} active={results.length > 0}>
            {railBtn("Won", results.includes("won"), () => { flip(setResults, "won"); setStages([]) }, requests.filter((r) => r.outcome === "won").length)}
            {railBtn("Lost", results.includes("lost"), () => { flip(setResults, "lost"); setStages([]) }, requests.filter((r) => r.outcome === "lost").length)}
          </FilterBox>
          <FilterBox label="Source" summary={names(sources, "Any")} active={sources.length > 0}>
            {railBtn(<span className="flex items-center gap-2"><Mail className="h-3.5 w-3.5" />Email</span>, sources.includes("Email"), () => flip(setSources, "Email"))}
            {railBtn(<span className="flex items-center gap-2"><MessageCircle className="h-3.5 w-3.5" />WhatsApp</span>, sources.includes("WhatsApp"), () => flip(setSources, "WhatsApp"))}
          </FilterBox>
          <FilterBox label="Flags" summary={names([...(onlyFlagged ? ["Attention"] : []), ...(onlyOverdue ? ["Overdue"] : [])], "Any")} active={onlyFlagged || onlyOverdue}>
            {railBtn("Needs attention", onlyFlagged, () => setOnlyFlagged((v) => !v), needAttention)}
            {railBtn("Overdue", onlyOverdue, () => setOnlyOverdue((v) => !v), overdueCount)}
          </FilterBox>
          {homeCodes.length > 0 && (
            <FilterBox label="Direction" summary={names(directions, "Any")} active={directions.length > 0}>
              {(["Export", "Import", "Cross-trade"] as const).map((d) => <div key={d}>{railBtn(d, directions.includes(d), () => flip(setDirections, d), requests.filter((r) => geoOf(r).direction === d).length)}</div>)}
            </FilterBox>
          )}
          {regionOptions.length > 0 && (
            <FilterBox label="Region" summary={names(regions, "Any")} active={regions.length > 0}>
              {regionOptions.map((g) => <div key={g}>{railBtn(g, regions.includes(g), () => flip(setRegions, g), requests.filter((r) => geoOf(r).regions.includes(g)).length)}</div>)}
            </FilterBox>
          )}
          {hasActiveFilters && (
            <button type="button" onClick={clearFilters} className="h-9 px-1 text-left text-[14px] underline underline-offset-[3px]" style={{ color: "var(--text-secondary)" }}>Reset</button>
          )}
        </aside>

        <div className="min-w-0">
          {/* Heading and the two actions */}
          <div className="flex flex-wrap items-end justify-between gap-3.5">
            <div>
              <h2 className="m-0 text-[30px] font-extrabold leading-[1.1]" style={{ color: "var(--text-primary)" }}>{heading}</h2>
              <div className="mt-1.5 text-[14.5px]" style={{ color: "var(--text-secondary)" }}>{filtered.length} shown · {sortLabel}</div>
            </div>
            <div className="flex items-center gap-2.5">
              <IntakeLogButton />
              <button type="button" onClick={() => { setDropOpen(true); setManualSignal((n) => n + 1) }}
                className="inline-flex h-10 items-center gap-2 rounded-[6px] px-[18px] text-[14.5px] font-semibold transition-colors hover:brightness-95"
                style={{ background: "var(--brand-accent)", color: "var(--brand-navy)" }}>
                <PenLine className="h-4 w-4" /> Enter manually
              </button>
            </div>
          </div>

          {/* The manual-entry panel opens here; dropping an email anywhere on the page also opens it */}
          <div className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: dropOpen ? "1fr" : "0fr" }}>
            <div className="overflow-hidden">
              <div className="relative mt-5 rounded-[6px] p-3" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
                <button type="button" onClick={() => setDropOpen(false)} aria-label="Hide" title="Hide" className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-[4px] transition-colors hover:brightness-95" style={{ background: "var(--table-header-bg)", color: "var(--text-secondary)" }}>
                  <ChevronDown className="h-4 w-4 rotate-180" />
                </button>
                <EmailDropZone kind="request" slim manualSignal={manualSignal} onActive={(a) => { if (a) setDropOpen(true) }} onDone={() => load(true)} />
              </div>
            </div>
          </div>

          {/* Search, sort, view */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative min-w-[240px] max-w-[380px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-[17px] w-[17px] -translate-y-1/2" style={{ color: "var(--text-secondary)" }} />
              <input ref={searchRef} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ref, sender, cargo or route  ( / )" aria-label="Search requests"
                className="h-10 w-full rounded-[6px] pl-[38px] pr-8 text-[14.5px] outline-none"
                style={{ border: "1px solid var(--input-border)", background: "var(--input-bg)", color: "var(--text-primary)" }} />
              {search && (
                <button onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }} aria-label="Clear search"><X className="h-3.5 w-3.5" /></button>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <label className="relative inline-flex">
                <span className="sr-only">Sort order</span>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="h-10 appearance-none rounded-[6px] pl-3.5 pr-9 text-[14px] font-medium outline-none"
                  style={{ border: "1px solid var(--input-border)", background: "transparent", color: "var(--text-primary)" }}>
                  <option value="newest">Sort: Newest first</option>
                  <option value="oldest">Sort: Oldest first</option>
                  <option value="priority">Sort: AOG / DGR first</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-[15px] w-[15px] -translate-y-1/2" style={{ color: "var(--text-secondary)" }} />
              </label>
              <div role="group" aria-label="View" className="inline-flex overflow-hidden rounded-[6px]" style={{ border: "1px solid var(--input-border)" }}>
                {([["cards", LayoutGrid, "Cards"], ["table", ListIcon, "List"]] as const).map(([k, Ic, l]) => (
                  <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}
                    className="flex h-[38px] items-center gap-2 px-3.5 text-[14px]"
                    style={view === k ? { background: "var(--seg-on-bg)", color: "var(--seg-on-fg)", fontWeight: 600 } : { color: "var(--text-secondary)", fontWeight: 500 }}>
                    <Ic className="h-4 w-4" />{l}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Bulk action bar */}
          {selected.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[6px] px-4 py-3" style={{ background: "var(--table-header-bg)", border: "1px solid var(--card-border)" }}>
              <span className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{selected.length} selected</span>
              <button onClick={() => setShowRfqModal(true)} disabled={bulkBusy}
                className="rounded-[6px] px-3.5 py-1.5 text-sm font-semibold transition-colors disabled:opacity-50"
                style={{ background: "var(--brand-accent)", color: "var(--brand-navy)" }}>
                Send to Carriers
              </button>
              <button onClick={() => bulkUpdateStatus("Closed")} disabled={bulkBusy}
                className="flex items-center gap-1.5 rounded-[6px] px-3.5 py-1.5 text-sm font-medium transition-colors disabled:opacity-50"
                style={{ border: "1px solid var(--input-border)", color: "var(--text-primary)" }}>
                {bulkBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Mark as Closed
              </button>
              <button onClick={() => setSelected([])} className="ml-auto text-sm underline underline-offset-[3px]" style={{ color: "var(--text-secondary)" }}>Clear</button>
            </div>
          )}

          {/* The requests */}
          <section id="requests-table" aria-label={`${heading} requests`} className="mt-5 scroll-mt-24">
            {view === "cards" ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {filtered.map((r) => {
                  const flags = flagsFor(r)
                  const ref = r.requestRef ?? (r.id ? `LT-${r.id}` : "")
                  return (
                    <div key={r.id} onClick={() => router.push(`/requests/${r.id}`)} title="Click to open the request"
                      className="ds-card relative flex cursor-pointer flex-col overflow-hidden transition-colors hover:bg-[var(--hover-bg)]"
                      style={r.aog || r.dgr ? { boxShadow: "inset 3px 0 0 var(--alert)" } : undefined}>
                      <div className="flex items-start gap-3 px-4 pb-3 pt-4" style={{ borderBottom: "1px solid var(--card-border)" }}>
                        <input type="checkbox" aria-label={`Select ${r.senderName}`} checked={selected.includes(r.id)} onChange={() => {}} onClick={(e) => toggle(r.id, e)}
                          className="mt-1 h-[18px] w-[18px]" style={{ accentColor: "var(--seg-on-bg)" }} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2.5"><span className="font-display text-[16px] font-extrabold tabular-nums">{ref}</span><span className="text-[13.5px]" style={{ color: "var(--text-secondary)" }} title={r.receivedExact}>{r.receivedRelative}</span></div>
                          <div className="mt-1.5 flex min-w-0 items-center gap-2" style={{ color: "var(--text-secondary)" }}>
                            {r.source === "WhatsApp" ? <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-label="WhatsApp" /> : <Mail className="h-3.5 w-3.5 shrink-0" aria-label="Email" />}
                            <span className="truncate text-[14.5px]" style={{ color: "var(--text-primary)" }}>{r.senderName}</span>
                          </div>
                        </div>
                        <StatusMark status={r.status} quoteCount={r.activeQuoteCount} outcome={r.outcome ? outcomeLabel(r) : undefined} wonLost={r.outcome} />
                      </div>
                      <div className="flex flex-1 flex-col gap-3 px-4 py-3.5">
                        <RouteLine origin={r.originCity} originFlag={r.originFlag} destination={r.destinationCity} destinationFlag={r.destinationFlag} />
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px]" style={{ color: "var(--text-secondary)" }}>
                          <span className="font-semibold" style={{ color: "var(--text-primary)" }}>{r.shipmentType ? TYPE_LABEL[r.shipmentType] : "—"}</span>
                          {r.incoterm && <span className="lt-caps rounded-[3px] px-[7px] py-0.5 text-[12.5px]" style={{ background: "var(--table-header-bg)" }}>{r.incoterm}</span>}
                          <span className="truncate">{r.cargoType}{r.equipment ? ` · ${parseArrayField(r.equipment)}` : ""}</span>
                        </div>
                        <FlagList items={flags} inline />
                      </div>
                      <div className="flex items-center gap-2 px-4 py-3" style={{ borderTop: "1px solid var(--card-border)" }} onClick={(e) => e.stopPropagation()}>
                        <button onClick={() => setActive(r)} title="Quick preview" aria-label={`Quick preview of ${ref || r.senderName}`}
                          className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-[6px] text-[14px] font-semibold" style={{ background: "var(--seg-on-bg)", color: "var(--seg-on-fg)" }}>
                          <Eye className="h-4 w-4" /> Preview
                        </button>
                        <a href={`/requests/${r.id}`} target="_blank" rel="noopener" title="Open full page in a new tab" aria-label="Open full page in a new tab"
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px]" style={{ border: "1px solid var(--input-border)", color: "var(--text-primary)" }}>
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <div role="table" aria-label="Requests" className="min-w-[860px]">
                  <div role="row" className={`${LIST_COLS} h-11`} style={{ borderBottom: "2px solid var(--text-primary)" }}>
                    <span role="columnheader"><input type="checkbox" aria-label="Select all" checked={filtered.length > 0 && selected.length === filtered.length} onChange={toggleAll} className="h-[18px] w-[18px]" style={{ accentColor: "var(--seg-on-bg)" }} /></span>
                    {["REQUEST", "ROUTE", "TYPE", "STATUS", "FLAGS"].map((h) => <span key={h} role="columnheader" className="lt-caps text-[13px]" style={{ color: "var(--text-secondary)" }}>{h}</span>)}
                    <span role="columnheader" className="sr-only">Open</span>
                  </div>
                  {filtered.map((r) => {
                    const ref = r.requestRef ?? (r.id ? `LT-${r.id}` : "")
                    return (
                      <div key={r.id} role="row" onClick={() => router.push(`/requests/${r.id}`)} title="Click to open the request"
                        className={`${LIST_COLS} lt-row min-h-[92px] cursor-pointer py-3.5`}
                        style={{ borderBottom: "1px solid var(--divider)", ...(r.aog || r.dgr ? { boxShadow: "inset 3px 0 0 var(--alert)" } : {}) }}>
                        <span role="cell" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" aria-label={`Select ${r.senderName}`} checked={selected.includes(r.id)} onChange={() => {}} onClick={(e) => toggle(r.id, e)} className="h-[18px] w-[18px]" style={{ accentColor: "var(--seg-on-bg)" }} />
                        </span>
                        <div role="cell" className="flex min-w-0 flex-col gap-2">
                          <div className="flex items-baseline gap-2.5"><span className="font-display text-[16px] font-extrabold tabular-nums">{ref}</span><span className="text-[13.5px]" style={{ color: "var(--text-secondary)" }} title={r.receivedExact}>{r.receivedRelative}</span></div>
                          <div className="flex min-w-0 items-center gap-2" style={{ color: "var(--text-secondary)" }}>
                            {r.source === "WhatsApp" ? <MessageCircle className="h-[15px] w-[15px] shrink-0" aria-label="WhatsApp" /> : <Mail className="h-[15px] w-[15px] shrink-0" aria-label="Email" />}
                            <span className="truncate text-[14.5px]" style={{ color: "var(--text-primary)" }}>{r.source === "WhatsApp" ? (r.senderPhone || r.senderName) : (r.senderEmail || r.senderName)}</span>
                          </div>
                        </div>
                        <div role="cell" className="min-w-0"><RouteLine stacked origin={r.originCity} originFlag={r.originFlag} destination={r.destinationCity} destinationFlag={r.destinationFlag} /></div>
                        <div role="cell" className="flex flex-col items-start gap-2">
                          <span className="text-[15px] font-semibold">{r.shipmentType ? TYPE_LABEL[r.shipmentType] : "—"}</span>
                          {r.incoterm && <span className="lt-caps rounded-[3px] px-[7px] py-0.5 text-[12.5px]" style={{ background: "var(--table-header-bg)" }}>{r.incoterm}</span>}
                        </div>
                        <div role="cell" className="flex flex-col items-start gap-1.5">
                          <StatusMark status={r.status} quoteCount={r.activeQuoteCount} outcome={r.outcome ? outcomeLabel(r) : undefined} wonLost={r.outcome} />
                          {(() => {
                            const l = lateMap[String(r.id)]
                            if (!l) return null
                            const t = l.lateH < 48 ? `${Math.max(1, Math.floor(l.lateH))}h` : `${Math.floor(l.lateH / 24)}d`
                            return <span title={l.title} className="text-[13.5px] font-semibold" style={{ color: l.stuck ? "var(--alert)" : "#b45309" }}>{l.stuck ? "Stuck" : "Overdue"} {t}</span>
                          })()}
                        </div>
                        <div role="cell"><FlagList items={flagsFor(r).filter((x) => x.k !== "late")} /></div>
                        <div role="cell" className="flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                          <button onClick={() => setActive(r)} title="Quick preview" aria-label={`Quick preview of ${ref || r.senderName}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-[6px]" style={{ background: "var(--seg-on-bg)", color: "var(--seg-on-fg)" }}>
                            <Eye className="h-[18px] w-[18px]" />
                          </button>
                          <a href={`/requests/${r.id}`} target="_blank" rel="noopener" title="Open full page in a new tab" aria-label="Open full page in a new tab"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-[6px]" style={{ border: "1px solid var(--input-border)", color: "var(--text-primary)" }}>
                            <ExternalLink className="h-[17px] w-[17px]" />
                          </a>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {filtered.length === 0 && (
              <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
                <FileText className="h-9 w-9" style={{ color: "var(--card-border)" }} />
                <p className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
                  {requests.length === 0 ? "No requests yet — send a test email to see one appear here." : "No requests match your filters."}
                </p>
                {hasActiveFilters && <button onClick={clearFilters} className="text-sm font-medium underline underline-offset-[3px]" style={{ color: "var(--text-primary)" }}>Reset filters</button>}
              </div>
            )}

            {filtered.length > 0 && (
              <div className="flex items-center justify-between px-2.5 py-3.5 text-sm" style={{ color: "var(--text-secondary)" }}>
                <span>Showing {filtered.length} of {requests.length} requests</span>
              </div>
            )}

            <button type="button" onClick={() => { setDropOpen(true); setManualSignal((n) => n + 1) }}
              className="mt-3 flex w-full items-center justify-center gap-2.5 rounded-[6px] px-5 py-5 text-[14.5px]"
              style={{ border: "1px solid var(--input-border)", color: "var(--text-secondary)" }}>
              <Inbox className="h-[18px] w-[18px]" />Drop an email anywhere on this page to start a request
            </button>
          </section>
        </div>
      </div>

      {showRfqModal && selected.length > 0 && (
        <SendToCarriersModal
          freightRequestId={selected[0]}
          modes={requests.find(r => r.id === selected[0])?.modes ?? []}
          originCountry={requests.find(r => r.id === selected[0])?.originCountry}
          destinationCountry={requests.find(r => r.id === selected[0])?.destinationCountry}
          onClose={() => setShowRfqModal(false)}
          onSent={() => {
            setShowRfqModal(false)
            setSelected([])
          }}
        />
      )}
      {specialFor && (
        <SpecialRequestsDialog requirements={specialFor.specialRequirements ?? []} questions={specialFor.availabilityQuestions ?? []} reference={specialFor.requestRef} onClose={() => setSpecialFor(null)} />
      )}
      {active && (
        <RequestDetailModal
          request={active}
          onClose={() => setActive(null)}
          onFlagChange={(id, aog, dgr) => {
            setRequests((prev) => prev.map((r) => r.id === id ? { ...r, aog, dgr } : r))
            setActive((prev) => prev && prev.id === id ? { ...prev, aog, dgr } : prev)
          }}
        />
      )}
    </div>
  )
}

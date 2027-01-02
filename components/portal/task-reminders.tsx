"use client"

import { usePortalTheme } from "@/components/portal/portal-theme-provider"
import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useToast } from "@/components/ui/toast"
import { X } from "lucide-react"

type Top = { key: string; ref: string; title: string; sender: string; overdue: boolean; urgent: boolean }
type Summary = {
  counts: { overdue: number; actionable: number; waiting: number; snoozed: number; dueToday: number }
  doneToday: number; goal: number; top: Top[]; overdueKeys: string[]
  reminders: { popups: boolean; interval_min: number; daily_window: boolean; browser: boolean; quiet_from: string; quiet_to: string }
}

export const TASK_COUNTS_EVENT = "lt-task-counts"
const mins = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m }
function inQuietHours(from: string, to: string) {
  const d = new Date(), now = d.getHours() * 60 + d.getMinutes(), a = mins(from), b = mins(to)
  if (a === b) return false
  return a < b ? now >= a && now < b : now >= a || now < b   // e.g. 20:00 → 07:00 wraps past midnight
}
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }

/**
 * Reminders, in the portal: keeps the Tasks count fresh, puts the overdue count in the browser tab's title, pops up when
 * tasks go overdue (and now and then while they stay overdue), and shows "Here's your day" the first time each day.
 * Everything honours the Admin → Task Setup settings and each person's quiet hours.
 */
export function TaskReminders() {
  const { theme } = usePortalTheme()
  const { toast } = useToast()
  const router = useRouter()
  const pathname = usePathname() ?? ""
  const pathRef = useRef(pathname)
  useEffect(() => { pathRef.current = pathname }, [pathname])
  const seen = useRef<Set<string> | null>(null)
  const [day, setDay] = useState<Summary | null>(null)

  // title prefix "(3) …" while something is overdue
  const overdueRef = useRef(0)
  useEffect(() => {
    const strip = (t: string) => t.replace(/^\(\d+\)\s/, "")
    const apply = () => {
      const want = overdueRef.current > 0 ? `(${overdueRef.current}) ${strip(document.title)}` : strip(document.title)
      if (document.title !== want) document.title = want
    }
    const titleEl = document.querySelector("title")
    const mo = new MutationObserver(apply)
    if (titleEl) mo.observe(titleEl, { childList: true, characterData: true, subtree: true })
    const t = setInterval(apply, 5000)
    ;(window as any).__ltApplyTitle = apply
    return () => { mo.disconnect(); clearInterval(t) }
  }, [])

  useEffect(() => {
    let stopped = false
    const notify = (title: string, body: string) => {
      try {
        if (document.hidden && "Notification" in window && Notification.permission === "granted") {
          const n = new Notification(title, { body, tag: "lt-tasks" })
          n.onclick = () => { window.focus(); router.push("/tasks"); n.close() }
        }
      } catch { /* */ }
    }
    async function poll() {
      if (document.hidden && seen.current) return
      try {
        const r = await fetch(`/api/tasks?summary=1&tz=${new Date().getTimezoneOffset()}`, { cache: "no-store" })
        if (!r.ok || stopped) return
        const s: Summary = await r.json()
        overdueRef.current = s.counts.overdue
        ;(window as any).__ltTaskCounts = s.counts
        window.dispatchEvent(new CustomEvent(TASK_COUNTS_EVENT, { detail: s.counts }))
        ;(window as any).__ltApplyTitle?.()

        const rem = s.reminders
        const quiet = inQuietHours(rem.quiet_from, rem.quiet_to)
        const onTasks = pathRef.current === "/tasks"
        const keys = new Set(s.overdueKeys)
        const first = seen.current === null

        // "Here's your day": once per calendar day per browser, on the first look
        let shownDay = false
        if (first && rem.daily_window && s.counts.actionable > 0 && !quiet) {
          try { if (localStorage.getItem("lt_day_window") !== dayKey()) { localStorage.setItem("lt_day_window", dayKey()); setDay(s); shownDay = true } } catch { /* */ }
        }
        // newly overdue since the last look → popup
        const fresh = first ? [] : s.overdueKeys.filter((k) => !seen.current!.has(k))
        seen.current = keys
        if (rem.popups && !quiet && !onTasks) {
          let nag = false
          if (fresh.length === 0 && s.counts.overdue > 0) {
            try { nag = Date.now() - Number(localStorage.getItem("lt_task_nag") || 0) > rem.interval_min * 60_000 } catch { /* */ }
            if (shownDay) nag = false   // the daily window just said it
          }
          if (fresh.length > 0 || nag) {
            try { localStorage.setItem("lt_task_nag", String(Date.now())) } catch { /* */ }
            const n = fresh.length || s.counts.overdue
            const title = fresh.length ? `${n} task${n > 1 ? "s" : ""} just went overdue` : `You have ${n} overdue task${n > 1 ? "s" : ""}`
            toast({ variant: "warning", title, duration: 10_000, action: { label: "Open tasks", onClick: () => router.push("/tasks") } })
            if (rem.browser) notify("Logistricks", title)
          }
        }
      } catch { /* try again next time */ }
    }
    void poll()
    const t = setInterval(poll, 60_000)
    const v = () => { if (!document.hidden) void poll() }
    document.addEventListener("visibilitychange", v)
    return () => { stopped = true; clearInterval(t); document.removeEventListener("visibilitychange", v) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!day) return null
  const c = day.counts
  const chip = "rounded-[6px] px-3 py-1.5 text-[13px] font-semibold"
  const chipStyle = { background: "var(--hover-bg)", border: "1px solid var(--card-border)", color: "var(--text-primary)" }
  return (
    <div className={`fixed inset-0 z-[120] flex items-center justify-center p-4 ${theme}`} style={{ background: "rgba(8,15,30,0.6)" }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) setDay(null) }}>
      <div className="lt-modal relative w-full max-w-[480px] overflow-hidden" style={{ background: "var(--card-bg)", color: "var(--text-primary)" }}>
        <div className="lt-modal-head px-6 pb-5 pt-5 text-white">
          <button type="button" aria-label="Close" onClick={() => setDay(null)} className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center text-white/70 hover:text-white"><X className="h-4 w-4" /></button>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: "var(--brand-accent-light, #ffa04a)" }}>Here&apos;s your day</p>
          <h2 className="mt-1.5 pr-8 text-[26px] font-extrabold leading-tight">
            {c.overdue > 0 ? `${c.overdue} thing${c.overdue > 1 ? "s" : ""} waiting on you` : `${c.actionable} task${c.actionable > 1 ? "s" : ""} for today`}
          </h2>
        </div>
        <div className="px-6 pb-6 pt-5">
          <div className="flex flex-wrap gap-2">
            <span className={chip} style={c.overdue ? { background: "var(--alert)", color: "#fff", border: "1px solid var(--alert)" } : chipStyle}>{c.overdue} overdue</span>
            <span className={chip} style={chipStyle}>{c.dueToday} due today</span>
            <span className={chip} style={chipStyle}>{c.waiting} waiting on others</span>
          </div>
          {day.top.length > 0 && (
            <div className="mt-5 space-y-1.5">
              <p className="text-[11.5px] font-bold uppercase tracking-wide" style={{ color: "var(--text-secondary)" }}>Start with</p>
              {day.top.map((t) => (
                <div key={t.key} className="flex items-center justify-between gap-3 rounded-[6px] px-3.5 py-2.5" style={{ background: "var(--hover-bg)", border: "1px solid var(--card-border)", borderLeft: "3px solid var(--brand-accent)" }}>
                  <span className="min-w-0 truncate text-[13.5px] font-semibold">{t.title}</span>
                  <span className="shrink-0 font-mono text-[12px]" style={{ color: "var(--text-secondary)" }}>{t.ref}</span>
                </div>
              ))}
            </div>
          )}
          <div className="mt-6 flex items-center gap-2.5">
            <Link href="/tasks" onClick={() => setDay(null)} className="rounded-[6px] px-6 py-2.5 text-[15px] font-bold text-white" style={{ background: "var(--brand-accent)" }}>Open my tasks</Link>
            <button type="button" onClick={() => setDay(null)} className="rounded-[6px] px-5 py-2.5 text-[14px] font-semibold" style={{ color: "var(--text-secondary)", border: "1px solid var(--card-border)" }}>Later</button>
          </div>
        </div>
      </div>
    </div>
  )
}

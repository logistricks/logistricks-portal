"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ListChecks, LogOut } from "lucide-react"
import { Suspense, useEffect, useRef, useState } from "react"
import { ThemeToggle } from "@/components/portal/theme-toggle"
import { useBranding } from "@/lib/use-branding"
import { NotificationBell } from "@/components/portal/notification-bell"
import { PortalNav, SUBBAR_HEIGHT } from "@/components/portal/portal-nav"
import { HOME_HREF } from "@/lib/portal-nav"

function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

export function PortalTopbar() {
  const router   = useRouter()

  const [pendingCount, setPendingCount]   = useState<number>(0)
  const [approvalCount, setApprovalCount] = useState<number>(0)
  const [unlinkedCount, setUnlinkedCount] = useState<number>(0)
  const [taskCount, setTaskCount]         = useState<{ overdue: number; actionable: number }>({ overdue: 0, actionable: 0 })
  const [displayName, setDisplayName]     = useState<string>("")
  const [pinned, setPinned]               = useState(false)
  const branding = useBranding()
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    try { setDisplayName(sessionStorage.getItem("portal_username") ?? "") } catch { /* */ }
  }, [])

  useEffect(() => {
    async function fetchCounts() {
      try {
        const res = await fetch("/api/stats")
        if (!res.ok) return
        const data = await res.json()
        setPendingCount(data.pending ?? 0)
        fetch("/api/carrier-quotes/unlinked?count=1")
          .then((r) => (r.ok ? r.json() : { count: 0 }))
          .then((d: { count?: number }) => setUnlinkedCount(d.count ?? 0))
          .catch(() => {})
        fetch("/api/approval-requests?view=mine")
          .then((r) => (r.ok ? r.json() : []))
          .then((rows: unknown[]) => setApprovalCount(rows.length))
          .catch(() => {})
      } catch { /* keep stale */ }
    }
    fetchCounts()
    pollRef.current = setInterval(fetchCounts, 30_000)
    // the Tasks count is kept fresh by <TaskReminders/>, which announces it here
    const onCounts = (e: Event) => { const d = (e as CustomEvent).detail; if (d) setTaskCount({ overdue: d.overdue ?? 0, actionable: d.actionable ?? 0 }) }
    window.addEventListener("lt-task-counts", onCounts)
    const cached = (window as any).__ltTaskCounts; if (cached) setTaskCount({ overdue: cached.overdue ?? 0, actionable: cached.actionable ?? 0 })
    return () => { if (pollRef.current) clearInterval(pollRef.current); window.removeEventListener("lt-task-counts", onCounts) }
  }, [])

  async function handleLogout() {
    try { await fetch("/api/auth/logout", { method: "POST" }); sessionStorage.clear() } catch { /* */ }
    router.push("/login")
  }

  const avatarInitials = displayName ? initials(displayName) : "—"

  return (
    <>
      <header className="sticky top-0 z-40" style={{ background: "var(--ink-shell)", color: "#eef3fa", fontFamily: "var(--font-sans), system-ui, sans-serif" }}>
        <div className="mx-auto grid h-[68px] max-w-[1304px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-3 sm:grid-cols-[1fr_auto_1fr] md:px-8">
          {/* Logo + client name (left) */}
          <Link
            href={HOME_HREF}
            onClick={() => { try { sessionStorage.removeItem("portal_nav_pin") } catch { /* */ } }}
            aria-label="Home"
            title="Home"
            className="flex min-w-0 shrink-0 items-center gap-3.5 select-none justify-self-start"
          >
            {branding.logo && (
              <span className="flex h-9 shrink-0 items-center rounded-[5px] bg-white px-2.5">
                <img src={branding.logo} alt={branding.displayName || ""} className="max-h-6 max-w-[120px] object-contain" />
              </span>
            )}
            <span className="flex sm:hidden"><img src="/logistricks-mark-v4.svg" alt="Logistricks" style={{ display: "block", height: 34, width: "auto" }} /></span>
            <img className="hidden sm:block" src="/logistricks-wordmark-dark-v5.svg" alt="Logistricks" style={{ height: 30, width: "auto" }} />
            {branding.displayName && (
              <span className="lt-caps hidden max-w-[180px] truncate rounded-[3px] px-[7px] py-0.5 text-[12.5px] sm:inline" style={{ color: "#9fb2cc", border: "1px solid #3a5073" }}>
                {branding.displayName}
              </span>
            )}
          </Link>

          <Suspense fallback={<div className="flex-1" />}>
            <PortalNav counts={{ pending: pendingCount, unlinked: unlinkedCount, approvals: approvalCount }} onPinned={setPinned} />
          </Suspense>

          {/* Right tools: plain, no pills */}
          <div className="flex shrink-0 items-center gap-1.5 justify-self-end">
            <Link href="/tasks" className="flex h-9 items-center gap-[9px] rounded-[6px] px-2.5 text-[15px] font-medium transition-colors hover:bg-white/10" style={{ color: "#eef3fa" }}>
              <ListChecks className="h-[18px] w-[18px] sm:hidden" aria-hidden />
              <span className="max-sm:sr-only">Tasks</span>
              {taskCount.actionable > 0 && (
                <span className="rounded-[3px] px-1.5 text-[12.5px] font-semibold tabular-nums" style={{ background: taskCount.overdue > 0 ? "var(--alert-bright)" : "#3a5073", color: "#fff", lineHeight: "18px" }}>
                  {taskCount.overdue > 0 ? taskCount.overdue : taskCount.actionable}
                </span>
              )}
            </Link>
            <ThemeToggle />
            <NotificationBell />
            <span aria-hidden className="mx-1.5 hidden h-[22px] w-px sm:block" style={{ background: "#2c4166" }} />
            <button onClick={handleLogout} title={`${displayName} — Log out`} className="flex h-11 items-center gap-2.5 rounded-[6px] pl-1.5 pr-2 transition-colors hover:bg-white/10">
              <span className="font-display flex h-8 w-8 items-center justify-center rounded-[5px] text-[13px] font-bold text-white" style={{ background: "var(--brand-navy-light)" }}>{avatarInitials}</span>
              {displayName && <span className="hidden text-[15px] font-medium lg:block">{displayName}</span>}
            </button>
            <button onClick={handleLogout} aria-label="Sign out" className="hidden h-9 w-9 items-center justify-center rounded-[6px] transition-colors hover:bg-white/10 sm:flex" style={{ color: "#9fb2cc" }}>
              <LogOut className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>
      </header>
      {/* keeps page content below the sub bar while a page is pinned */}
      <div aria-hidden style={{ height: pinned ? SUBBAR_HEIGHT : 0, transition: "height .16s ease" }} />
    </>
  )
}

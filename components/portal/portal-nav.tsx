"use client"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"
import { HOME_HREF, NAV as ALL_NAV, sectionFor, type BadgeKey, type SectionKey } from "@/lib/portal-nav"

const PIN_KEY = "portal_nav_pin"
const NAV = ALL_NAV

export type NavCounts = Partial<Record<BadgeKey, number>>

/**
 * Top bar navigation with a hover sub bar.
 *
 *  - hover a section  → its sub bar appears; it goes away when the pointer leaves
 *  - click a section  → opens the section's main page
 *  - choose a page    → the sub bar stays put until you move to another section
 *  - Home (logo)      → clears the pin; the dashboard shows with no sub bar
 */
export function PortalNav({ counts, onPinned }: { counts: NavCounts; onPinned?: (pinned: boolean) => void }) {
  const pathname = usePathname() ?? ""
  const tab = useSearchParams()?.get("tab") ?? ""

  const router = useRouter()
  const [role, setRole] = useState<string | null>(null)
  useEffect(() => {
    fetch("/api/me").then((r) => (r.ok ? r.json() : null)).then((m) => setRole(m?.role ?? "viewer")).catch(() => setRole("viewer"))
  }, [])
  // The Admin section (setup, users, logs) is for admins only.
  const NAV = role === "admin" ? ALL_NAV : ALL_NAV.filter((s) => s.key !== "admin")

  const current = sectionFor(pathname, tab)
  useEffect(() => {
    if (role && role !== "admin" && current?.key === "admin") router.replace("/requests")
  }, [role, current?.key, router])
  const [pinFlag, setPinFlag] = useState(false)
  const [hover, setHover] = useState<SectionKey | null>(null)
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // The dashboard doubles as "Home": it only pins the Work bar if the user got there from the bar.
  useEffect(() => {
    try { setPinFlag(sessionStorage.getItem(PIN_KEY) === "1") } catch { /* */ }
  }, [pathname, tab])

  const pinned = current && (pathname !== HOME_HREF || pinFlag) ? current.key : null

  useEffect(() => { onPinned?.(!!pinned) }, [pinned, onPinned])

  const setPin = useCallback((on: boolean) => {
    try { on ? sessionStorage.setItem(PIN_KEY, "1") : sessionStorage.removeItem(PIN_KEY) } catch { /* */ }
    setPinFlag(on)
  }, [])

  const enter = useCallback((k: SectionKey) => {
    if (leaveTimer.current) clearTimeout(leaveTimer.current)
    setHover(k)
  }, [])
  const leave = useCallback(() => {
    if (leaveTimer.current) clearTimeout(leaveTimer.current)
    leaveTimer.current = setTimeout(() => setHover(null), 180)
  }, [])
  useEffect(() => () => { if (leaveTimer.current) clearTimeout(leaveTimer.current) }, [])

  // Close the hover bar after any navigation
  useEffect(() => { setHover(null) }, [pathname, tab])

  const shownKey = hover ?? pinned
  const shown = NAV.find((s) => s.key === shownKey) ?? null
  const sectionTotal = (k: SectionKey) =>
    NAV.find((s) => s.key === k)!.items.reduce((n, i) => n + (i.badge ? counts[i.badge] ?? 0 : 0), 0)

  return (
    <div onMouseLeave={leave} className="contents">
      {/* ── Section tabs: plain text, a bar under the current one ── */}
      <nav aria-label="Main" className="relative flex min-w-0 items-stretch justify-center max-sm:justify-start max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden">
        <Link
          href={HOME_HREF}
          onClick={() => setPin(false)}
          aria-current={pathname === HOME_HREF && !pinned ? "page" : undefined}
          className="relative flex h-[68px] shrink-0 items-center px-3 text-[15px] sm:px-[18px] sm:text-[15.5px]"
          style={{ color: pathname === HOME_HREF && !pinned ? "#ffffff" : "#9fb2cc", fontWeight: pathname === HOME_HREF && !pinned ? 600 : 500 }}
        >
          Home
          {pathname === HOME_HREF && !pinned && <span aria-hidden className="absolute bottom-0 left-3 right-3 h-[3px] bg-white sm:left-[18px] sm:right-[18px]" />}
        </Link>
        {NAV.map((s) => {
          const isCurrent = pinned === s.key
          const isShown = shownKey === s.key
          const total = sectionTotal(s.key)
          return (
            <Link
              key={s.key}
              href={s.main}
              onClick={() => setPin(true)}
              onMouseEnter={() => enter(s.key)}
              onFocus={() => enter(s.key)}
              aria-current={isCurrent ? "page" : undefined}
              className="relative flex h-[68px] shrink-0 items-center gap-[7px] px-3 text-[15px] sm:px-[18px] sm:text-[15.5px]"
              style={{ color: isCurrent || isShown ? "#ffffff" : "#9fb2cc", fontWeight: isCurrent ? 600 : 500 }}
            >
              {s.label}
              {total > 0 && (
                <>
                  <span className="hidden text-[13px] font-medium tabular-nums sm:inline" style={{ color: "#9fb2cc" }}>{total > 99 ? "99+" : total}</span>
                  {/* phones: a dot instead of the number, so the bell and avatar still fit */}
                  <span aria-hidden className="absolute right-1.5 top-4 h-2 w-2 rounded-[2px] sm:hidden" style={{ background: "var(--alert-bright)" }} />
                </>
              )}
              {isCurrent && <span aria-hidden className="absolute bottom-0 left-3 right-3 h-[3px] bg-white sm:left-[18px] sm:right-[18px]" />}
            </Link>
          )
        })}
      </nav>

      {/* ── Sub bar: the second row of the header; the top bar reserves its height while a page is pinned ── */}
      <SubBar
        key={shown?.key ?? "none"}
        shown={shown}
        pathname={pathname}
        tab={tab}
        counts={counts}
        onEnter={() => { if (shown) enter(shown.key) }}
        onPick={() => setPin(true)}
      />
    </div>
  )
}

export const SUBBAR_HEIGHT = 48

function SubBar({
  shown, pathname, tab, counts, onEnter, onPick,
}: {
  shown: (typeof NAV)[number] | null
  pathname: string
  tab: string
  counts: NavCounts
  onEnter: () => void
  onPick: () => void
}) {
  if (!shown) return null
  return (
    <div
      data-subbar
      onMouseEnter={onEnter}
      className="nav-sub-in absolute left-0 right-0 top-full z-40"
      style={{ background: "var(--ink-shell)", borderTop: "1px solid #213656" }}
    >
      <div className="mx-auto flex items-stretch overflow-x-auto overflow-y-hidden px-3 [&::-webkit-scrollbar]:hidden sm:justify-center md:px-6" style={{ height: SUBBAR_HEIGHT, scrollbarWidth: "none" }} role="menu" aria-label={`${shown.label} pages`}>
        {shown.items.map((i) => {
          const active = i.match(pathname, tab)
          const n = i.badge ? counts[i.badge] ?? 0 : 0
          return (
            <Link
              key={i.href}
              href={i.href}
              onClick={onPick}
              role="menuitem"
              aria-current={active ? "page" : undefined}
              className="relative flex shrink-0 items-center gap-[7px] whitespace-nowrap px-3.5 text-[14.5px] transition-colors hover:text-white sm:px-[18px]"
              style={{ color: active ? "#ffffff" : "#9fb2cc", fontWeight: active ? 600 : 500 }}
            >
              {i.label}
              {n > 0 && <span className="text-[12.5px] font-medium tabular-nums" style={{ color: "#9fb2cc" }}>{n > 99 ? "99+" : n}</span>}
              {active && <span aria-hidden className="absolute bottom-0 left-3.5 right-3.5 h-[3px] bg-white sm:left-[18px] sm:right-[18px]" />}
            </Link>
          )
        })}
      </div>
    </div>
  )
}

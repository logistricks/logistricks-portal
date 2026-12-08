"use client"

import { Check, ChevronDown } from "lucide-react"
import type { ReactNode } from "react"

/** Container-wall lining: smooth corrugation with a lit crest and a shaded valley, plus a soft top-light. The one texture on every navy band. */
export const BAND_BG = {
  backgroundColor: "var(--brand-navy)",
  backgroundImage: [
    "linear-gradient(180deg, rgba(255,255,255,.07) 0%, rgba(255,255,255,0) 38%, rgba(0,0,0,.30) 100%)",
    "repeating-linear-gradient(90deg, rgba(0,0,0,.34) 0px, rgba(255,255,255,.03) 5px, rgba(255,255,255,.11) 9px, rgba(255,255,255,.03) 13px, rgba(0,0,0,.34) 18px)",
  ].join(", "),
} as const

/**
 * Navy header band with an orange glow — the same look as the trial page's hero.
 * Colours come from the brand variables, so each client's theme still applies.
 * Every portal page starts with one.
 */
export function PageHero({ eyebrow, title, chips, aside, floatAside, actions, left, right, onDown, titleExtra, below, belowOpen }: {
  eyebrow?: ReactNode
  title: ReactNode
  chips?: ReactNode
  aside?: ReactNode
  /** keep the title exactly centred: the aside floats at the right edge instead of taking room beside it (wide screens) */
  floatAside?: boolean
  actions?: ReactNode
  /** compact layout: `left` and `right` sit either side of the title; `onDown` shows a jump arrow under it */
  left?: ReactNode
  right?: ReactNode
  onDown?: () => void
  /** shown under the title in the compact layout (instead of the jump arrow) */
  titleExtra?: ReactNode
  /** content that slides out from the bottom of the compact band (kept mounted while closed) */
  below?: ReactNode
  belowOpen?: boolean
}) {
  if (left || right) {
    return (
      <section
        className="relative mb-5 overflow-hidden rounded-[6px] px-6 py-4 sm:px-8"
        style={{
          ...BAND_BG,
        }}
      >
        <div className="relative grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
          <div className="flex flex-wrap items-center justify-center gap-2.5 md:justify-start">{left}</div>
          <div className="text-center">
            {eyebrow && <div className="mb-1 font-mono text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color: "var(--brand-accent)" }}>{eyebrow}</div>}
            <h1 className="text-[32px] font-extrabold leading-[1.05] text-white sm:text-[40px]">{title}</h1>
            {titleExtra && <div className="mt-2 flex justify-center">{titleExtra}</div>}
            {onDown && (
              <button type="button" onClick={onDown} aria-label="Jump to the list"
                className="mx-auto mt-1 flex h-9 w-9 items-center justify-center rounded-full transition"
                style={{ background: "var(--brand-accent)", color: "var(--brand-navy)", boxShadow: "0 8px 18px -8px rgb(var(--brand-accent-rgb) / 0.9)", animation: "hero-bob 1.8s ease-in-out infinite" }}>
                <ChevronDown className="h-5 w-5" strokeWidth={3} />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 md:justify-end">{right}</div>
        </div>
        {below && (
          <div className="relative grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: belowOpen ? "1fr" : "0fr" }}>
            <div className="overflow-hidden"><div className="pt-4">{below}</div></div>
          </div>
        )}
      </section>
    )
  }
  return (
    <section
      className="relative mb-5 overflow-hidden rounded-[6px] px-6 py-5 sm:px-9 sm:py-6"
      style={{
        ...BAND_BG,
      }}
    >
      <div className="relative flex flex-wrap items-center justify-center gap-6 text-center">
        <div className="min-w-0 flex-1" style={{ flexBasis: 320 }}>
          {eyebrow && (
            <div className="mb-2 flex items-center justify-center gap-2 font-mono text-[11.5px] font-semibold uppercase tracking-[0.14em]" style={{ color: "var(--brand-accent)" }}>
              {eyebrow}
            </div>
          )}
          <h1 className="text-[30px] font-extrabold leading-[1.08] text-white sm:text-[36px]">{title}</h1>
          {chips && <div className="mt-3 flex flex-wrap items-center justify-center gap-2">{chips}</div>}
          {actions && <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">{actions}</div>}
        </div>
        {floatAside ? <div className="md:absolute md:right-9 md:top-1/2 md:-translate-y-1/2">{aside}</div> : aside}
      </div>
    </section>
  )
}

export function HeroChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center justify-center gap-1.5 rounded-[4px] px-3 py-1.5 text-[13px] font-semibold text-white"
      style={{ background: "rgba(255,255,255,0.10)", border: "1px solid rgba(255,255,255,0.16)" }}>
      {children}
    </span>
  )
}

/** Buttons that sit on the navy band. */
export function HeroButton({ children, onClick, href, primary }: { children: ReactNode; onClick?: () => void; href?: string; primary?: boolean }) {
  const cls = "inline-flex items-center gap-2 rounded-[6px] px-5 py-2.5 text-[14px] font-semibold transition-colors"
  const style = primary
    ? { background: "var(--brand-accent)", color: "var(--brand-navy)" }
    : { background: "transparent", color: "#fff", border: "1px solid rgba(255,255,255,0.32)" }
  if (href) return <a href={href} className={cls} style={style}>{children}</a>
  return <button type="button" onClick={onClick} className={cls} style={style}>{children}</button>
}

/** Frosted box with orange check marks. */
export function HeroChecklist({ title, items }: { title: string; items: ReactNode[] }) {
  return (
    <div className="w-full max-w-[360px] rounded-2xl p-5 sm:w-[360px]"
      style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.16)", backdropFilter: "blur(6px)" }}>
      <p className="mb-3 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em]" style={{ color: "rgba(255,255,255,0.62)" }}>{title}</p>
      <ul className="space-y-2.5">
        {items.map((it, i) => (
          <li key={i} className="flex items-start gap-2.5 text-[14px] text-white">
            <span className="mt-[2px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full" style={{ background: "var(--brand-accent)" }}>
              <Check className="h-3 w-3" style={{ color: "var(--brand-navy)" }} strokeWidth={3.2} />
            </span>
            <span className="leading-snug">{it}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

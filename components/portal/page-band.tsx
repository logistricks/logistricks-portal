"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import { BAND_BG } from "@/components/portal/page-hero"

/**
 * The page header band: container-wall ribs on the brand navy, the page title on the left and a few big numbers
 * on the right, like a departures board. It runs edge to edge and sits straight under the top bar; the page content
 * below stays inside the normal page width. Colours come from the brand variables.
 */
export type BandStat = { n: ReactNode; label: string; href?: string; alert?: boolean }

export function PageBand({ title, extra, summary, stats, actions, className = "" }: { title: ReactNode; extra?: ReactNode; summary?: ReactNode; stats?: BandStat[]; /** buttons and links that belong to the page; they sit at the right of the band (add className="band-primary" to the main one) */ actions?: ReactNode; className?: string }) {
  return (
    <section className={`band-full band-cargo ${className}`} style={BAND_BG}>
      <div className="flex flex-wrap items-end justify-between gap-x-7 gap-y-6 py-8 sm:pb-[38px] sm:pt-10">
        <div className="min-w-0">
          <h1 className="m-0 text-[40px] font-extrabold leading-[1.04] tracking-[-0.015em] text-white sm:text-[54px]" style={{ fontStretch: "112%" }}>{title}</h1>
          {summary && <div className="mt-3.5 text-[20px] font-semibold leading-snug text-white sm:text-[28px]" style={{ fontStretch: "100%" }}>{summary}</div>}
          {extra && <div className="mt-3.5 text-[14.5px]" style={{ color: "#b4c3d8" }}>{extra}</div>}
        </div>
        {((stats && stats.length > 0) || actions) && (
          <div className="flex flex-wrap items-end gap-x-9 gap-y-5">
            {stats && stats.length > 0 && (
              <dl className="m-0 flex items-end">
                {stats.map((s, i) => {
                  const body = (
                    <>
                      <dd className="font-display m-0 text-[34px] font-extrabold leading-none tabular-nums text-white sm:text-[48px]" style={{ fontStretch: "125%" }}>{s.n}</dd>
                      <dt className="lt-caps mt-2 text-[12.5px] sm:text-[13.5px]" style={{ color: "#b4c3d8" }}>{s.label}</dt>
                    </>
                  )
                  const cls = `block ${i === 0 ? "pr-5 sm:pr-[30px]" : "border-l px-5 sm:px-[30px]"} ${i === stats.length - 1 && i !== 0 ? "pr-0 sm:pr-0" : ""}`
                  return s.href
                    ? <Link key={s.label} href={s.href} className={`${cls} transition-opacity hover:opacity-85`} style={{ borderColor: "#3a5073" }}>{body}</Link>
                    : <div key={s.label} className={cls} style={{ borderColor: "#3a5073" }}>{body}</div>
                })}
              </dl>
            )}
            {actions && <div className="band-actions flex flex-wrap items-center gap-2.5">{actions}</div>}
          </div>
        )}
      </div>
    </section>
  )
}

/** A lighter strip of the same deck, for the controls that belong to the band (range, export, create). */
export function PageStrip({ children }: { children: ReactNode }) {
  return (
    <div className="band-full" style={{ background: "color-mix(in srgb, var(--brand-navy-mid) 100%, transparent)", borderTop: "1px solid #213656", marginTop: 0 }}>
      <div className="flex flex-wrap items-center justify-between gap-3 py-3">{children}</div>
    </div>
  )
}

/** Plain text link used on the dark band (Refresh and similar). */
export function BandLink({ children, onClick, title }: { children: ReactNode; onClick?: () => void; title?: string }) {
  return (
    <button type="button" onClick={onClick} title={title} className="flex items-center gap-1.5 rounded-[4px] px-1.5 py-0.5 -mx-1.5 transition-colors hover:bg-white/10" style={{ color: "#b4c3d8" }}>
      {children}
    </button>
  )
}

"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Check, Copy, RefreshCw, RotateCcw } from "lucide-react"
import { BrandingCard } from "@/components/portal/branding-card"
import { PageBand } from "@/components/portal/page-band"

// ─── Types ─────────────────────────────────────────────────────────────────────
interface ThemeColors {
  primaryDark:  string  // --brand-navy
  primaryMid:   string  // --brand-navy-mid
  primaryLight: string  // --brand-navy-light
  accent:       string  // --brand-accent
}

const DEFAULT_COLORS: ThemeColors = {
  primaryDark:  "#0f1e36",
  primaryMid:   "#1a2d4a",
  primaryLight: "#243d61",
  accent:       "#E8821A",
}

const PRESETS: { name: string; colors: ThemeColors }[] = [
  { name: "Navy & Orange",         colors: { primaryDark: "#0f1e36", primaryMid: "#1a2d4a", primaryLight: "#243d61", accent: "#E8821A" } },
  { name: "Midnight & Emerald",    colors: { primaryDark: "#0a1628", primaryMid: "#122035", primaryLight: "#1a2d4a", accent: "#10b981" } },
  { name: "Slate & Cobalt",        colors: { primaryDark: "#1e293b", primaryMid: "#27374d", primaryLight: "#334155", accent: "#3b82f6" } },
  { name: "Deep Forest & Amber",   colors: { primaryDark: "#14291a", primaryMid: "#1a3320", primaryLight: "#234228", accent: "#f59e0b" } },
  { name: "Charcoal & Crimson",    colors: { primaryDark: "#1c1c1e", primaryMid: "#2c2c2e", primaryLight: "#3a3a3c", accent: "#ef4444" } },
  { name: "Corporate Grey & Teal", colors: { primaryDark: "#243447", primaryMid: "#2f4155", primaryLight: "#3a5068", accent: "#14b8a6" } },
]

// ─── Helpers ──────────────────────────────────────────────────────────────────
function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace("#", "")
  const n = parseInt(c, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function contrastColor(hex: string): string {
  const [r, g, b] = hexToRgb(hex)
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b
  return luminance > 160 ? "#1a2535" : "#ffffff"
}

function lighten(hex: string, pct: number): string {
  const [r, g, b] = hexToRgb(hex)
  const f = (c: number) => Math.min(255, Math.round(c + (255 - c) * pct))
  return `#${f(r).toString(16).padStart(2,"0")}${f(g).toString(16).padStart(2,"0")}${f(b).toString(16).padStart(2,"0")}`
}

// ─── Color Field ──────────────────────────────────────────────────────────────
function ColorField({
  label, varName, value, onChange,
}: {
  label: string; varName: string; value: string; onChange: (v: string) => void
}) {
  const [hex, setHex] = useState(value)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { setHex(value) }, [value])

  function handleHexInput(e: React.ChangeEvent<HTMLInputElement>) {
    let v = e.target.value.replace(/[^0-9a-fA-F#]/g, "")
    if (!v.startsWith("#")) v = "#" + v
    setHex(v)
    if (/^#[0-9a-fA-F]{6}$/.test(v)) onChange(v)
  }

  return (
    <div className="flex items-center gap-3 py-3" style={{ borderBottom: "1px solid var(--divider)" }}>
      {/* Color swatch / native picker */}
      <div className="relative shrink-0">
        <div
          className="h-10 w-10 cursor-pointer rounded-lg border-2 transition-transform"
          style={{ background: value, borderColor: "var(--card-border)" }}
          onClick={() => inputRef.current?.click()}
          title="Pick colour"
        />
        <input
          ref={inputRef}
          type="color"
          value={value}
          onChange={(e) => { setHex(e.target.value); onChange(e.target.value) }}
          className="absolute inset-0 cursor-pointer opacity-0"
          style={{ width: "100%", height: "100%" }}
        />
      </div>
      {/* Labels + hex input */}
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)", letterSpacing: "0.08em" }}>{label}</p>
        <p className="text-[10px] font-mono mt-0.5" style={{ color: "var(--text-muted)" }}>{varName}</p>
      </div>
      <div
        className="flex items-center rounded-lg px-2 py-1.5"
        style={{ background: "var(--table-header-bg)", border: "1px solid var(--card-border)" }}
      >
        <span className="text-xs font-mono" style={{ color: "var(--text-muted)" }}>#</span>
        <input
          type="text"
          value={hex.replace("#", "")}
          onChange={handleHexInput}
          maxLength={6}
          className="w-16 bg-transparent text-xs font-mono outline-none"
          style={{ color: "var(--text-primary)" }}
        />
      </div>
    </div>
  )
}

// ─── Mini Preview ─────────────────────────────────────────────────────────────
function MiniPreview({ colors }: { colors: ThemeColors }) {
  const accent       = colors.accent
  const textContrast = contrastColor(colors.primaryDark)
  const ribbed = {
    backgroundColor: colors.primaryDark,
    backgroundImage: [
      "linear-gradient(180deg, rgba(255,255,255,.04) 0%, rgba(255,255,255,0) 45%, rgba(0,0,0,.14) 100%)",
      "repeating-linear-gradient(90deg, rgba(255,255,255,.05) 0 3px, rgba(0,0,0,.2) 3px 6px)",
    ].join(", "),
  }

  return (
    <div className="overflow-hidden" style={{ border: "1px solid var(--card-border)", background: "#eceff4", borderRadius: 6 }}>
      {/* top bar */}
      <div className="flex items-center justify-between px-4 py-2.5" style={{ background: colors.primaryDark }}>
        <span className="text-xs font-black tracking-tight" style={{ color: textContrast }}>
          Logis<span style={{ color: accent }}>tricks</span>
        </span>
        <div className="flex items-center gap-3">
          {["Home", "Work", "Builder", "Admin"].map((l, i) => (
            <span key={l} className="relative pb-0.5 text-[9px] font-medium" style={{ color: i === 1 ? textContrast : textContrast + "99" }}>
              {l}
              {i === 1 && <span className="absolute inset-x-0 -bottom-1.5 h-[2px]" style={{ background: accent }} />}
            </span>
          ))}
        </div>
        <div className="h-4 w-4" style={{ background: colors.primaryLight, borderRadius: 4 }} />
      </div>
      {/* cargo band with route line */}
      <div className="relative px-4 pb-4 pt-3" style={ribbed}>
        <p className="text-base font-black leading-none" style={{ color: textContrast }}>Requests</p>
        <p className="mt-1 text-[8px] font-semibold uppercase tracking-wider" style={{ color: textContrast + "99" }}>4 requests · 1 need attention</p>
        <div className="absolute inset-x-4 bottom-1.5 flex items-center">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} />
          <span className="h-px flex-1" style={{ background: accent }} />
          <span className="h-px flex-1" style={{ backgroundImage: `repeating-linear-gradient(90deg, ${accent} 0 4px, transparent 4px 7px)` }} />
          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} />
        </div>
      </div>
      {/* stat tiles */}
      <div className="grid grid-cols-3 gap-2 p-3">
        {[
          { label: "Total", value: "142", color: accent },
          { label: "Pending", value: "38", color: colors.primaryLight },
          { label: "Quoted", value: "27", color: colors.primaryMid },
        ].map((t) => (
          <div key={t.label} className="bg-white p-2.5" style={{ border: "1px solid #d8dde6", borderRadius: 4, borderTop: `3px solid ${t.color}` }}>
            <p className="text-[8px] font-semibold uppercase tracking-wide" style={{ color: "#5a6a7e" }}>{t.label}</p>
            <p className="text-sm font-black leading-tight tabular-nums" style={{ color: "#1a2535" }}>{t.value}</p>
          </div>
        ))}
      </div>
      {/* list rows with alternating tones */}
      <div className="mx-3 mb-3 overflow-hidden bg-white" style={{ border: "1px solid #d8dde6", borderRadius: 4 }}>
        <div className="px-3 py-1.5" style={{ background: colors.primaryDark }}>
          <span className="text-[9px] font-semibold" style={{ color: textContrast }}>Recent requests</span>
        </div>
        {[
          { ref: "LTX-2609-001", route: "Shanghai → Dubai", status: "Pending" },
          { ref: "LTX-2609-002", route: "Rotterdam → NYC",  status: "Quoted"  },
          { ref: "LTX-2609-003", route: "Hamburg → Aqaba",  status: "Pending" },
        ].map((row, i) => (
          <div key={row.ref} className="flex items-center justify-between px-3 py-1.5"
            style={{ borderTop: "1px solid #e3e7ee", background: i % 2 === 0 ? `linear-gradient(90deg, ${colors.primaryDark}14, ${colors.primaryDark}05)` : `linear-gradient(90deg, #ffffff, ${colors.primaryDark}0a)` }}>
            <span className="text-[8px] font-mono" style={{ color: "#1a2535" }}>{row.ref}</span>
            <span className="text-[8px]" style={{ color: "#5a6a7e" }}>{row.route}</span>
            <span className="px-1.5 py-0.5 text-[7px] font-semibold" style={{ background: accent + "1f", color: accent, borderRadius: 3 }}>{row.status}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between px-3 pb-3">
        <span className="inline-flex h-4 w-7 items-center justify-end px-0.5" style={{ background: colors.primaryDark, borderRadius: 4 }}>
          <span className="h-2.5 w-2.5 bg-white" style={{ borderRadius: 2 }} />
        </span>
        <div className="px-3 py-1.5 text-[9px] font-semibold text-white" style={{ background: accent, borderRadius: 4 }}>Send RFQ →</div>
      </div>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function ThemeSettingsPage() {
  const [colors, setColors] = useState<ThemeColors>(DEFAULT_COLORS)
  // Don't push the default colours onto the page before the saved theme has loaded (that flashed the default theme).
  const [ready, setReady] = useState(false)
  const [copied, setCopied] = useState(false)
  const [toast, setToast]   = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [activePreset, setActivePreset] = useState<string>("Navy & Orange")

  function applyLoaded(parsed: Record<string, string>) {
    setColors((prev) => ({ ...prev, ...parsed } as ThemeColors))
    const match = PRESETS.find(p =>
      Object.entries(p.colors).every(([k, v]) => parsed[k]?.toLowerCase() === v.toLowerCase())
    )
    setActivePreset(match?.name ?? "")
  }

  // Load saved theme on mount — DB is the source of truth (shared across
  // every browser/device for this client); localStorage is only an instant
  // fallback while the DB request is in flight.
  useEffect(() => {
    try {
      const saved = localStorage.getItem("portal-theme-colors")
      if (saved) applyLoaded(JSON.parse(saved))
    } catch {}

    fetch("/api/client-settings?key=theme")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.value?.primaryDark) {
          applyLoaded(data.value as Record<string, string>)
          try { localStorage.setItem("portal-theme-colors", JSON.stringify(data.value)) } catch {}
        }
      })
      .catch(() => { /* keep localStorage / default values */ })
      .finally(() => setReady(true))
  }, [])

  // Apply colors to document root for live preview of the whole portal
  useEffect(() => {
    if (!ready) return
    const root = document.documentElement
    root.style.setProperty("--brand-navy",       colors.primaryDark)
    root.style.setProperty("--brand-navy-mid",   colors.primaryMid)
    root.style.setProperty("--brand-navy-light",  colors.primaryLight)
    root.style.setProperty("--brand-accent",      colors.accent)
    root.style.setProperty("--brand-accent-hover", lighten(colors.accent, -0.1))
  }, [colors, ready])

  function updateColor(key: keyof ThemeColors, value: string) {
    setColors((prev) => {
      const next = { ...prev, [key]: value }
      return next
    })
    setActivePreset("")
  }

  function applyPreset(preset: typeof PRESETS[0]) {
    setColors(preset.colors)
    setActivePreset(preset.name)
    showToast(`Applied "${preset.name}"`)
  }

  async function persist(next: ThemeColors, successMsg: string) {
    setSaving(true)
    try {
      const res = await fetch("/api/client-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "theme", value: next }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        if (res.status === 403) {
          showToast("Only admins can save the theme")
        } else if (res.status === 401) {
          showToast("Session expired — please log in again")
        } else {
          showToast(body?.error ?? "Failed to save theme")
        }
        return
      }
      try { localStorage.setItem("portal-theme-colors", JSON.stringify(next)) } catch {}
      showToast(successMsg)
    } catch {
      showToast("Failed to save theme — check your connection")
    } finally {
      setSaving(false)
    }
  }

  function reset() {
    setColors(DEFAULT_COLORS)
    setActivePreset("Navy & Orange")
    // Remove CSS overrides
    const root = document.documentElement
    ;["--brand-navy","--brand-navy-mid","--brand-navy-light","--brand-accent","--brand-accent-hover"].forEach(v => root.style.removeProperty(v))
    persist(DEFAULT_COLORS, "Reset to default theme")
  }

  function save() {
    persist(colors, "Theme saved!")
  }

  function copyCss() {
    const css = `/* Logistricks Brand Tokens */
--brand-navy:        ${colors.primaryDark};
--brand-navy-mid:    ${colors.primaryMid};
--brand-navy-light:  ${colors.primaryLight};
--brand-accent:      ${colors.accent};
--brand-accent-hover:${lighten(colors.accent, -0.1)};`
    navigator.clipboard.writeText(css).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(null), 2500)
  }

  const cssVars: { name: string; var: string; value: string }[] = [
    { name: "Primary Dark",  var: "--brand-navy",        value: colors.primaryDark },
    { name: "Primary Mid",   var: "--brand-navy-mid",    value: colors.primaryMid },
    { name: "Primary Light", var: "--brand-navy-light",  value: colors.primaryLight },
    { name: "Accent",        var: "--brand-accent",      value: colors.accent },
  ]

  return (
    <div className="portal-page min-h-full pb-6">
      {/* Toast */}
      {toast && (
        <div
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-lg px-4 py-3 text-sm font-medium text-white shadow-xl"
          style={{ background: "var(--brand-navy)", animation: "fadeIn 0.2s ease" }}
        >
          <Check className="h-4 w-4" style={{ color: "var(--brand-accent)" }} />
          {toast}
        </div>
      )}

      {/* Page header */}
      <PageBand className="mb-6" title="Brand & Colours" />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* ── Left: Controls ── */}
        <div className="space-y-5 lg:col-span-2">
          <BrandingCard />

          {/* Color variables */}
          <div className="ds-card p-5">
            <h2 className="mb-0 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Color Variables</h2>
            <p className="mb-4 text-xs" style={{ color: "var(--text-secondary)" }}>Click a swatch or enter a hex value</p>
            {cssVars.map((cv, i) => (
              <ColorField
                key={cv.var}
                label={cv.name}
                varName={cv.var}
                value={cv.value}
                onChange={(v) => {
                  const keys: (keyof ThemeColors)[] = ["primaryDark","primaryMid","primaryLight","accent"]
                  updateColor(keys[i], v)
                }}
              />
            ))}
            <div className="mt-4 flex gap-2">
              <button
                onClick={copyCss}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-semibold text-white transition-all"
                style={{ background: "var(--brand-accent)" }}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied!" : "Copy CSS Variables"}
              </button>
              <button
                onClick={reset}
                className="flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition-all"
                style={{ background: "var(--table-header-bg)", color: "var(--text-secondary)", border: "1px solid var(--card-border)" }}
                title="Reset to defaults"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>

          {/* Client Presets */}
          <div className="ds-card p-5">
            <h2 className="mb-1 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Client Presets</h2>
            <p className="mb-4 text-xs" style={{ color: "var(--text-secondary)" }}>One-click brand configurations</p>
            <div className="space-y-2">
              {PRESETS.map((preset) => {
                const isActive = activePreset === preset.name
                return (
                  <button
                    key={preset.name}
                    onClick={() => applyPreset(preset)}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-all"
                    style={{
                      background: isActive ? "var(--brand-accent)10" : "var(--table-header-bg)",
                      border: `1px solid ${isActive ? "var(--brand-accent)" : "var(--card-border)"}`,
                      color: "var(--text-primary)",
                    }}
                  >
                    {/* Color swatches */}
                    <div className="flex shrink-0 gap-0.5">
                      {Object.values(preset.colors).map((c, i) => (
                        <div key={i} className="h-4 w-4 rounded-full first:rounded-l-full last:rounded-r-full" style={{ background: c, marginLeft: i > 0 ? -4 : 0, zIndex: 4 - i }} />
                      ))}
                    </div>
                    <span className="flex-1 text-xs font-medium">{preset.name}</span>
                    {isActive && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--brand-accent)" }} />}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Save */}
          <button
            onClick={save}
            disabled={saving}
            className="w-full rounded-lg py-3 text-sm font-semibold text-white transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-60"
            style={{ background: `linear-gradient(135deg, ${colors.primaryDark} 0%, ${colors.primaryMid} 100%)` }}
          >
            {saving ? "Saving…" : "Save Theme"}
          </button>
        </div>

        {/* ── Right: Live Preview ── */}
        <div className="lg:col-span-3">
          <div className="ds-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Live Preview</h2>
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>How the portal looks with your chosen colours</p>
              </div>
              <button onClick={() => setColors({ ...colors })} className="rounded-md p-1.5 transition-colors" style={{ color: "var(--text-muted)" }}>
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
            <MiniPreview colors={colors} />
          </div>

          {/* Current Values */}
          <div className="ds-card mt-5 p-5">
            <h2 className="mb-3 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Current Values</h2>
            <div className="grid grid-cols-2 gap-3">
              {cssVars.map((cv) => (
                <div key={cv.var} className="flex items-center gap-2.5 rounded-lg p-3" style={{ background: "var(--table-header-bg)", border: "1px solid var(--card-border)" }}>
                  <div className="h-8 w-8 shrink-0 rounded" style={{ background: cv.value }} />
                  <div className="min-w-0">
                    <p className="truncate text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>{cv.var}</p>
                    <p className="font-mono text-xs font-semibold" style={{ color: "var(--text-primary)" }}>{cv.value.toUpperCase()}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
    </div>
  )
}

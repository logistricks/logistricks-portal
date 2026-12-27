"use client"

import { BrandingCard } from "@/components/portal/branding-card"
import Link from "next/link"
import { Suspense, useCallback, useEffect, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { createClient } from "@/lib/supabase"
import {
  AlertTriangle, Check, CheckSquare, ChevronRight, Copy, FileText, GitBranch, Loader2,
  Bell, Mail, MessageCircle, Palette, Plus, RefreshCw, RotateCcw, Server, Settings2,
  Square, Trash2, Truck, X, Zap,
} from "lucide-react"
import { TemplatesPanel } from "@/components/portal/templates-panel"
import { CarriersPanel } from "@/components/portal/carriers-panel"
import { SHIPMENT_TYPES, TYPE_LABEL, criticalFor, criticalOptions, defaultCritical, type CriticalConfig, type ShipmentType } from "@/lib/shipment-types"
import { SmtpPanel } from "@/components/portal/smtp-panel"
import { EmailSourcesPanel } from "@/components/portal/email-sources-panel"
import { QuoteRulesPanel } from "@/components/portal/quote-rules-panel"
import { CarrierRemindersPanel } from "@/components/portal/carrier-reminders-panel"
import { QuotationCheckSettingsPanel } from "@/components/portal/quotation-check-settings-panel"
import { NotificationTemplatesPanel } from "@/components/portal/notification-templates-panel"
import { PageBand } from "@/components/portal/page-band"
import { Switch } from "@/components/ui/switch"

// ── Types ─────────────────────────────────────────────────────────────────────
type ReceiverEmail  = { id: string; r_mail: string; active: boolean; label: string | null }
type WhatsappNumber = { id: string; number: string; active: boolean; label: string | null }
type UserRole       = "admin" | "operator" | "viewer"

type SectionKey = "emails" | "smtp" | "whatsapp" | "automation" | "approval" | "theme"

// ── Theme types & helpers ─────────────────────────────────────────────────────
interface ThemeColors {
  primaryDark:  string
  primaryMid:   string
  primaryLight: string
  accent:       string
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

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace("#", "")
  const n = parseInt(c, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function contrastColor(hex: string): string {
  const [r, g, b] = hexToRgb(hex)
  return (0.299 * r + 0.587 * g + 0.114 * b) > 160 ? "#1a2535" : "#ffffff"
}

function lighten(hex: string, pct: number): string {
  const [r, g, b] = hexToRgb(hex)
  const f = (c: number) => Math.min(255, Math.round(c + (255 - c) * pct))
  return `#${f(r).toString(16).padStart(2,"0")}${f(g).toString(16).padStart(2,"0")}${f(b).toString(16).padStart(2,"0")}`
}

// ── ColorField ────────────────────────────────────────────────────────────────
function ColorField({ label, varName, value, onChange }: {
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
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>{label}</p>
        <p className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>{varName}</p>
      </div>
      <div className="flex items-center rounded-lg px-2 py-1.5" style={{ background: "var(--table-header-bg)", border: "1px solid var(--card-border)" }}>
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

// ── MiniPreview ───────────────────────────────────────────────────────────────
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

// ── Shared input style ────────────────────────────────────────────────────────
const inputCls   = "w-full rounded-lg border px-3 py-2.5 text-sm outline-none transition-all placeholder:text-[var(--text-muted)]"
const inputStyle = { borderColor: "var(--card-border)", background: "var(--input-bg, var(--card-bg))", color: "var(--text-primary)" }
const inputFocusStyle = { borderColor: "var(--brand-accent)", boxShadow: "0 0 0 3px rgb(var(--brand-accent-rgb) / 0.12)" }

function Input({ value, onChange, onKeyDown, type = "text", placeholder, className = "" }: {
  value: string; onChange: (v: string) => void; onKeyDown?: (e: React.KeyboardEvent) => void
  type?: string; placeholder?: string; className?: string
}) {
  const [focused, setFocused] = useState(false)
  return (
    <input
      type={type} value={value} placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      className={`${inputCls} ${className}`}
      style={{ ...inputStyle, ...(focused ? inputFocusStyle : {}) }}
    />
  )
}

// ── Toggle ─────────────────────────────────────────────────────────────────────
function Toggle({ checked, busy, onChange, label }: { checked: boolean; busy: boolean; onChange: () => void; label?: string }) {
  return <Switch checked={checked} busy={busy} onChange={() => onChange()} label={label} />
}

// ── Setting card ──────────────────────────────────────────────────────────────
function SettingCard({ label, description, checked, busy, onToggle, children }: {
  label: string; description: string; checked: boolean; busy: boolean; onToggle: () => void; children?: React.ReactNode
}) {
  return (
    <div className="rounded-xl border p-4" style={{ borderColor: "var(--card-border)", background: "var(--card-bg)" }}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{label}</p>
          <p className="mt-0.5 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{description}</p>
        </div>
        <Toggle checked={checked} busy={busy} onChange={onToggle} label={label} />
      </div>
      {children}
    </div>
  )
}

// ── Channel row ────────────────────────────────────────────────────────────────
function ChannelRow({ primary, secondary, active, busy, onToggle, onDelete }: {
  primary: string; secondary?: string | null; active: boolean; busy: boolean; onToggle: () => void; onDelete: () => void
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3" style={{ borderBottom: "1px solid var(--divider)" }}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${active ? "bg-emerald-400" : "bg-[var(--text-muted)]"}`} />
      <div className="flex-1 min-w-0">
        <p className="truncate text-sm font-medium" style={{ color: "var(--text-primary)" }}>{primary}</p>
        {secondary && <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{secondary}</p>}
      </div>
      <Toggle checked={active} busy={busy} onChange={onToggle} label={`Toggle ${primary}`} />
      <button
        onClick={onDelete} disabled={busy} title="Remove"
        className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors disabled:opacity-40"
        style={{ color: "var(--text-muted)" }}
        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "rgba(239,68,68,0.1)"; (e.currentTarget as HTMLElement).style.color = "#ef4444" }}
        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = ""; (e.currentTarget as HTMLElement).style.color = "var(--text-muted)" }}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

// ── Critical fields picker (per shipment type) ─────────────────────────────────
function CriticalFieldsPicker({ initial, onSave, onCancel }: {
  initial: CriticalConfig | null; onSave: (c: CriticalConfig) => void; onCancel: () => void
}) {
  const [type, setType] = useState<ShipmentType>("air")
  const [cfg, setCfg] = useState<CriticalConfig>(() => Object.fromEntries(SHIPMENT_TYPES.map((t) => [t, criticalFor(t, initial).filter((k) => !["origin", "destination"].includes(k))])) as CriticalConfig)
  const selected = cfg[type] ?? []
  function toggle(key: string) {
    setCfg((c) => { const cur = c[type] ?? []; return { ...c, [type]: cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key] } })
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md lt-modal" style={{ background: "var(--card-bg)" }}>
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: "1px solid var(--divider)" }}>
          <div>
            <h3 className="font-bold" style={{ color: "var(--text-primary)" }}>Critical fields by type</h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>What must be known before a request of that type can be quoted</p>
          </div>
          <button onClick={onCancel} className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors" style={{ color: "var(--text-muted)" }}>
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex flex-wrap justify-center gap-1.5 px-4 pt-4">
          {SHIPMENT_TYPES.map((t) => (
            <button key={t} type="button" onClick={() => setType(t)} className="rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors"
              style={{ borderColor: type === t ? "var(--brand-accent)" : "var(--card-border)", background: type === t ? "var(--brand-accent)" : "transparent", color: type === t ? "#fff" : "var(--text-primary)" }}>
              {TYPE_LABEL[t]}
            </button>
          ))}
        </div>
        <div className="p-4 space-y-1.5">
          <div className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm opacity-70" style={{ color: "var(--text-primary)" }}>
            <CheckSquare className="h-4 w-4 shrink-0" style={{ color: "var(--text-muted)" }} />
            <span>{type === "land" ? "From and To" : type === "air" ? "Airport of loading and destination" : "Port of loading and discharge"} <span className="text-xs" style={{ color: "var(--text-muted)" }}>— always required</span></span>
          </div>
          {criticalOptions(type).map((opt) => (
            <button key={opt.key} type="button" onClick={() => toggle(opt.key)}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors"
              style={{ color: "var(--text-primary)" }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "var(--hover-bg)" }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = "" }}
            >
              {selected.includes(opt.key)
                ? <CheckSquare className="h-4 w-4 shrink-0" style={{ color: "var(--brand-accent)" }} />
                : <Square className="h-4 w-4 shrink-0" style={{ color: "var(--text-muted)" }} />
              }
              <span className={selected.includes(opt.key) ? "font-semibold" : ""}>{opt.label}{opt.hint && <span className="text-xs font-normal" style={{ color: "var(--text-muted)" }}> — {opt.hint}</span>}</span>
            </button>
          ))}
          <button type="button" onClick={() => setCfg((c) => ({ ...c, [type]: defaultCritical(type).filter((k) => !["origin", "destination"].includes(k)) }))} className="pt-1 text-xs font-semibold hover:underline" style={{ color: "var(--brand-accent)" }}>Reset {TYPE_LABEL[type]} to the standard fields</button>
        </div>
        <div className="flex gap-3 px-5 py-4" style={{ borderTop: "1px solid var(--divider)" }}>
          <button onClick={onCancel} className="flex-1 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors"
            style={{ borderColor: "var(--card-border)", color: "var(--text-primary)", background: "transparent" }}
          >Cancel</button>
          <button onClick={() => onSave(cfg)}
            className="flex-1 rounded-lg px-4 py-2 text-sm font-semibold text-white transition-colors"
            style={{ background: "var(--brand-accent)" }}
          >Save</button>
        </div>
      </div>
    </div>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────────
function SettingsInner() {
  const [clientCode, setClientCode] = useState<string>("")
  const [role, setRole]           = useState<UserRole>("operator")
  const router = useRouter()
  const sp = useSearchParams()
  // The top bar's sub menu picks the page: /settings?tab=rules|receivers|emails|templates|carriers|notifications|theme
  const tab = sp.get("tab") ?? "rules"
  const topTab: "setup" | "theme" | "templates" | "notifications" | "carriers" =
    tab === "templates" || tab === "carriers" || tab === "notifications" || tab === "theme" ? tab : "setup"
  const active: SectionKey | "receivers" =
    tab === "receivers" ? "receivers" : tab === "emails" ? "smtp" : tab === "theme" ? "theme" : "automation"
  const supabase = createClient()

  // Email state
  const [emails, setEmails]               = useState<ReceiverEmail[]>([])
  const [emailsLoading, setEmailsLoading] = useState(true)
  const [emailBusy, setEmailBusy]         = useState<string | null>(null)
  const [newMail, setNewMail]             = useState("")
  const [newMailLabel, setNewMailLabel]   = useState("")
  const [addingMail, setAddingMail]       = useState(false)
  const [addMailOpen, setAddMailOpen]     = useState(false)
  const [mailCheck, setMailCheck]         = useState<{ state: "idle" | "checking" | "ok" | "bad"; msg?: string }>({ state: "idle" })

  // WhatsApp state
  const [numbers, setNumbers]         = useState<WhatsappNumber[]>([])
  const [numsLoading, setNumsLoading] = useState(true)
  const [numBusy, setNumBusy]         = useState<string | null>(null)
  const [newNum, setNewNum]           = useState("")
  const [newNumLabel, setNewNumLabel] = useState("")
  const [addingNum, setAddingNum]     = useState(false)

  // Automation state
  const [autoSend, setAutoSend]                           = useState(false)
  const [requireCritical, setRequireCritical]             = useState(false)
  const [criticalByType, setCriticalByType]               = useState<CriticalConfig | null>(null)
  const [autoReply, setAutoReply]                         = useState(false)
  const [flagsLoading, setFlagsLoading]                   = useState(true)
  const [autoSendBusy, setAutoSendBusy]                   = useState(false)
  const [optionsMode, setOptionsMode]                     = useState<"separate" | "one">("separate")
  const [requireCritBusy, setRequireCritBusy]             = useState(false)
  const [autoReplyBusy, setAutoReplyBusy]                 = useState(false)
  const [autoReplyMissing, setAutoReplyMissing]           = useState(false)
  const [autoReplyMissingBusy, setAutoReplyMissingBusy]   = useState(false)
  const [autoReplyComplete, setAutoReplyComplete]         = useState(false)
  const [autoReplyCompleteBusy, setAutoReplyCompleteBusy] = useState(false)
  const [showPicker, setShowPicker]                       = useState(false)
  const [error, setError]                                 = useState<string | null>(null)

  // Theme state
  const [themeColors, setThemeColors]   = useState<ThemeColors>(DEFAULT_COLORS)
  const [activePreset, setActivePreset] = useState<string>("Navy & Orange")
  const [copied, setCopied]             = useState(false)
  const [themeToast, setThemeToast]     = useState<string | null>(null)
  // Brand colours are only written to the page once the saved theme has loaded; applying the defaults first made the whole portal flash to the default theme.
  const [themeReady, setThemeReady]     = useState(false)

  useEffect(() => {
    const cc = sessionStorage.getItem("portal_client_code") ?? ""
    setClientCode(cc)

    // Fetch user role
    fetch("/api/me").then(r => r.json()).then(data => {
      if (data?.role) setRole(data.role as UserRole)
    }).catch(() => {})

    fetch("/api/settings/emails")
      .then(async (r) => {
        const d = await r.json().catch(() => null)
        if (!r.ok) throw new Error(d?.error ?? "Could not load receiver emails")
        setEmails(Array.isArray(d) ? d : [])
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setEmailsLoading(false))

    supabase.from("client_whatsapp_numbers").select("id, number, active, label").eq("client_code", cc).order("created_at")
      .then(({ data }) => { setNumbers(data ?? []); setNumsLoading(false) })

    fetch("/api/settings").then((r) => r.json()).then((data) => {
      if (data && !data.error) {
        setAutoSend(data.allow_auto_send_to_carrier ?? false)
        setOptionsMode(data.rfq_options_mode === "one" ? "one" : "separate")
        setRequireCritical(data.require_critical_data ?? false)
        setCriticalByType((data.critical_fields_by_type as CriticalConfig | null) ?? null)
        setAutoReply(data.auto_reply_enabled ?? false)
        setAutoReplyMissing(data.auto_reply_missing_enabled ?? false)
        setAutoReplyComplete(data.auto_reply_complete_enabled ?? false)
      }
      setFlagsLoading(false)
    }).catch(() => setFlagsLoading(false))

    // Load saved theme — DB first (shared across browsers/devices), localStorage as fallback
    fetch("/api/client-settings?key=theme")
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        const parsed = data?.value ?? null
        if (parsed && parsed.primaryDark) {
          setThemeColors(parsed)
          const match = PRESETS.find(p =>
            Object.entries(p.colors).every(([k, v]) => (parsed as Record<string,string>)[k]?.toLowerCase() === v.toLowerCase())
          )
          setActivePreset(match?.name ?? "")
          try { localStorage.setItem("portal-theme-colors", JSON.stringify(parsed)) } catch {}
        } else {
          try {
            const saved = localStorage.getItem("portal-theme-colors")
            if (saved) {
              const lsParsed = JSON.parse(saved)
              setThemeColors(lsParsed)
              const match = PRESETS.find(p =>
                Object.entries(p.colors).every(([k, v]) => (lsParsed as Record<string,string>)[k]?.toLowerCase() === v.toLowerCase())
              )
              setActivePreset(match?.name ?? "")
            }
          } catch {}
        }
        setThemeReady(true)
      })
      .catch(() => {
        try {
          const saved = localStorage.getItem("portal-theme-colors")
          if (saved) {
            const lsParsed = JSON.parse(saved)
            setThemeColors(lsParsed)
          }
        } catch {}
        setThemeReady(true)
      })
  }, [])

  // Apply theme colors to document root whenever they change
  useEffect(() => {
    if (!themeReady) return
    const root = document.documentElement
    root.style.setProperty("--brand-navy",        themeColors.primaryDark)
    root.style.setProperty("--brand-navy-mid",    themeColors.primaryMid)
    root.style.setProperty("--brand-navy-light",  themeColors.primaryLight)
    root.style.setProperty("--brand-accent",      themeColors.accent)
    root.style.setProperty("--brand-accent-hover", lighten(themeColors.accent, -0.1))
  }, [themeColors, themeReady])

  // Email actions
  async function emailApi(method: "POST" | "PATCH" | "DELETE", body: object) {
    const res = await fetch("/api/settings/emails", {
      method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.error ?? "Request failed")
    return data
  }
  async function toggleEmail(row: ReceiverEmail) {
    setEmailBusy(row.id); const next = !row.active
    try {
      await emailApi("PATCH", { id: row.id, active: next })
      setEmails((p) => p.map((e) => e.id === row.id ? { ...e, active: next } : e))
    } catch (e) { setError((e as Error).message) }
    setEmailBusy(null)
  }
  async function deleteEmail(id: string) {
    setEmailBusy(id)
    try {
      await emailApi("DELETE", { id })
      setEmails((p) => p.filter((e) => e.id !== id))
    } catch (e) { setError((e as Error).message) }
    setEmailBusy(null)
  }
  function closeAddMail() { setAddMailOpen(false); setNewMail(""); setNewMailLabel(""); setMailCheck({ state: "idle" }) }
  useEffect(() => {
    const v = newMail.trim()
    if (!addMailOpen || !v) { setMailCheck({ state: "idle" }); return }
    setMailCheck({ state: "checking" })
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/settings/emails?check=${encodeURIComponent(v)}`)
        const d = await r.json()
        setMailCheck(d.valid && d.available ? { state: "ok" } : { state: "bad", msg: d.reason ?? d.error ?? "Cannot use this address." })
      } catch { setMailCheck({ state: "bad", msg: "Could not verify this address. Try again." }) }
    }, 400)
    return () => clearTimeout(t)
  }, [newMail, addMailOpen])
  async function addEmail() {
    if (!newMail.trim() || mailCheck.state !== "ok") return; setAddingMail(true)
    try {
      const row = await emailApi("POST", { r_mail: newMail.trim(), label: newMailLabel.trim() || null })
      setEmails((p) => [...p, row]); closeAddMail()
    } catch (e) { setMailCheck({ state: "bad", msg: (e as Error).message }) }
    setAddingMail(false)
  }

  // WhatsApp actions
  async function toggleNumber(row: WhatsappNumber) {
    setNumBusy(row.id); const next = !row.active
    const { error } = await supabase.from("client_whatsapp_numbers").update({ active: next }).eq("id", row.id)
    if (error) setError(error.message)
    else setNumbers((p) => p.map((n) => n.id === row.id ? { ...n, active: next } : n))
    setNumBusy(null)
  }
  async function deleteNumber(id: string) {
    setNumBusy(id)
    const { error } = await supabase.from("client_whatsapp_numbers").delete().eq("id", id)
    if (error) setError(error.message)
    else setNumbers((p) => p.filter((n) => n.id !== id))
    setNumBusy(null)
  }
  async function addNumber() {
    if (!newNum.trim()) return; setAddingNum(true)
    const { data, error } = await supabase.from("client_whatsapp_numbers")
      .insert({ client_code: clientCode, number: newNum.trim(), label: newNumLabel.trim() || null, active: true })
      .select("id, number, active, label").single()
    if (error) setError(error.message)
    else { setNumbers((p) => [...p, data]); setNewNum(""); setNewNumLabel("") }
    setAddingNum(false)
  }

  // Automation helpers
  async function patchSettings(fields: Record<string, unknown>): Promise<string | null> {
    const res = await fetch("/api/settings", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields),
    })
    const json = await res.json()
    if (!res.ok || json.error) return json.error ?? "Save failed"
    return null
  }

  async function toggleAutoReply() {
    setAutoReplyBusy(true)
    const err = await patchSettings({ auto_reply_enabled: !autoReply })
    if (err) setError(err); else setAutoReply((v) => !v)
    setAutoReplyBusy(false)
  }
  async function toggleAutoReplyMissing() {
    setAutoReplyMissingBusy(true)
    const err = await patchSettings({ auto_reply_missing_enabled: !autoReplyMissing })
    if (err) setError(err); else setAutoReplyMissing((v) => !v)
    setAutoReplyMissingBusy(false)
  }
  async function toggleAutoReplyComplete() {
    setAutoReplyCompleteBusy(true)
    const err = await patchSettings({ auto_reply_complete_enabled: !autoReplyComplete })
    if (err) setError(err); else setAutoReplyComplete((v) => !v)
    setAutoReplyCompleteBusy(false)
  }
  async function toggleAutoSend() {
    setAutoSendBusy(true)
    const err = await patchSettings({ allow_auto_send_to_carrier: !autoSend })
    if (err) setError(err); else setAutoSend((v) => !v)
    setAutoSendBusy(false)
  }
  async function changeOptionsMode(v: "separate" | "one") {
    const prev = optionsMode
    setOptionsMode(v)
    const err = await patchSettings({ rfq_options_mode: v })
    if (err) { setOptionsMode(prev); setError(/rfq_options_mode/.test(err) ? "Run migration 079 in Supabase first." : err) }
  }
  async function toggleRequireCritical() {
    const next = !requireCritical
    setRequireCritBusy(true)
    const patch: Record<string, unknown> = { require_critical_data: next }
    if (!next) { patch.auto_reply_missing_enabled = false; patch.auto_reply_complete_enabled = false }
    const err = await patchSettings(patch)
    if (err) { setError(err) } else {
      setRequireCritical(next)
      if (!next) { setAutoReplyMissing(false); setAutoReplyComplete(false) }
    }
    setRequireCritBusy(false)
  }
  async function saveCriticalFields(cfg: CriticalConfig) {
    setRequireCritBusy(true)
    const err = await patchSettings({ critical_fields_by_type: cfg })
    if (err) setError(/critical_fields_by_type/.test(err) ? "Run migration 077 in Supabase first." : err)
    else setCriticalByType(cfg)
    setShowPicker(false); setRequireCritBusy(false)
  }

  // Theme actions
  function updateThemeColor(key: keyof ThemeColors, value: string) {
    setThemeColors((prev) => ({ ...prev, [key]: value }))
    setActivePreset("")
  }
  function applyPreset(preset: typeof PRESETS[0]) {
    setThemeColors(preset.colors)
    setActivePreset(preset.name)
    showThemeToast(`Applied "${preset.name}"`)
  }
  function resetTheme() {
    setThemeColors(DEFAULT_COLORS)
    setActivePreset("Navy & Orange")
    const root = document.documentElement
    ;["--brand-navy","--brand-navy-mid","--brand-navy-light","--brand-accent","--brand-accent-hover"].forEach(v => root.style.removeProperty(v))
    try { localStorage.removeItem("portal-theme-colors") } catch {}
    fetch("/api/client-settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: "theme", value: DEFAULT_COLORS }) }).catch(() => {})
    showThemeToast("Reset to default theme")
  }
  async function saveTheme() {
    try { localStorage.setItem("portal-theme-colors", JSON.stringify(themeColors)) } catch {}
    try {
      const res = await fetch("/api/client-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "theme", value: themeColors }),
      })
      if (!res.ok) { const e = await res.json().catch(() => ({})); showThemeToast(`Save failed: ${e.error ?? res.status}`); return }
    } catch { showThemeToast("Save failed — network error"); return }
    showThemeToast("Theme saved!")
  }
  function copyCss() {
    const css = `/* Logistricks Brand Tokens */\n--brand-navy:        ${themeColors.primaryDark};\n--brand-navy-mid:    ${themeColors.primaryMid};\n--brand-navy-light:  ${themeColors.primaryLight};\n--brand-accent:      ${themeColors.accent};\n--brand-accent-hover:${lighten(themeColors.accent, -0.1)};`
    navigator.clipboard.writeText(css).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }
  function showThemeToast(msg: string) {
    setThemeToast(msg)
    setTimeout(() => setThemeToast(null), 2500)
  }

  const cssVars = [
    { name: "Primary Dark",  var: "--brand-navy",       key: "primaryDark"  as keyof ThemeColors, value: themeColors.primaryDark  },
    { name: "Primary Mid",   var: "--brand-navy-mid",   key: "primaryMid"   as keyof ThemeColors, value: themeColors.primaryMid   },
    { name: "Primary Light", var: "--brand-navy-light", key: "primaryLight" as keyof ThemeColors, value: themeColors.primaryLight },
    { name: "Accent",        var: "--brand-accent",     key: "accent"       as keyof ThemeColors, value: themeColors.accent       },
  ]

  // Sections — theme only shown to admins
  const SECTIONS: { key: SectionKey; label: string; icon: React.ElementType; desc: string }[] = [
    { key: "emails",     label: "Receiver Emails",  icon: Mail,          desc: "Inbound email addresses"        },
    { key: "smtp",       label: "Email Server (SMTP)", icon: Server,      desc: "Outgoing notification mailbox"  },
    { key: "whatsapp",   label: "WhatsApp Numbers", icon: MessageCircle, desc: "Inbound WhatsApp sources"       },
    { key: "automation", label: "Automation",        icon: Zap,           desc: "Auto-send & auto-reply rules"   },
    { key: "approval",   label: "Approval Workflow", icon: GitBranch,     desc: "Approval cycles & chains"      },
  ]

  // ── Render sections ──────────────────────────────────────────────────────────
  function renderSection(which: string = active) {
    if (which === "emails") return (
      <div>
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>Receiver Emails</h2>
          </div>
          {role !== "viewer" && (
            <button onClick={() => setAddMailOpen(true)} aria-label="Add receiver email" title="Add receiver email"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white transition-all hover:opacity-90"
              style={{ background: "var(--brand-accent)" }}>
              <Plus className="h-5 w-5" />
            </button>
          )}
        </div>
        {addMailOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={closeAddMail}>
            <div className="w-full max-w-sm rounded-xl border p-5 shadow-xl" onClick={(e) => e.stopPropagation()}
              style={{ background: "var(--card-bg)", borderColor: "var(--card-border)" }}>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>Add receiver email</h3>
                <button onClick={closeAddMail} aria-label="Close" style={{ color: "var(--text-muted)" }}><X className="h-4 w-4" /></button>
              </div>
              <label className="mb-1 block text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>Email address</label>
              <Input type="email" placeholder="" value={newMail} onChange={setNewMail}
                onKeyDown={(e) => e.key === "Enter" && addEmail()} className="w-full" />
              <div className="mt-1.5 min-h-[18px] text-xs">
                {mailCheck.state === "checking" && <span style={{ color: "var(--text-muted)" }}>Checking…</span>}
                {mailCheck.state === "ok" && <span className="text-green-600">Available</span>}
                {mailCheck.state === "bad" && <span className="text-red-600">{mailCheck.msg}</span>}
              </div>
              <label className="mb-1 mt-3 block text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>Label (optional)</label>
              <Input value={newMailLabel} onChange={setNewMailLabel} onKeyDown={(e) => e.key === "Enter" && addEmail()} className="w-full" />
              <div className="mt-5 flex justify-end gap-2">
                <button onClick={closeAddMail} className="rounded-lg border px-3 py-2 text-xs font-semibold"
                  style={{ borderColor: "var(--card-border)", color: "var(--text-secondary)" }}>Cancel</button>
                <button onClick={addEmail} disabled={addingMail || mailCheck.state !== "ok"}
                  className="flex items-center gap-1 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-all disabled:opacity-40"
                  style={{ background: "var(--brand-accent)" }}>
                  {addingMail ? <Loader2 className="h-3 w-3 animate-spin" /> : "Add"}
                </button>
              </div>
            </div>
          </div>
        )}
        {emailsLoading
          ? <div className="flex items-center gap-2 py-6 text-sm" style={{ color: "var(--text-secondary)" }}><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
          : (
            <div className="rounded-xl border overflow-hidden" style={{ borderColor: "var(--card-border)", background: "var(--card-bg)" }}>
              {emails.length === 0 && (
                <p className="px-4 py-6 text-center text-sm" style={{ color: "var(--text-muted)" }}>No email addresses configured.</p>
              )}
              {emails.map((row) => (
                <ChannelRow key={row.id} primary={row.r_mail} secondary={row.label} active={row.active}
                  busy={emailBusy === row.id} onToggle={() => toggleEmail(row)} onDelete={() => deleteEmail(row.id)} />
              ))}
            </div>
          )
        }
      </div>
    )

    if (which === "receivers") return (
      <div className="space-y-12">
        {renderSection("emails")}
        {renderSection("whatsapp")}
      </div>
    )

    if (which === "smtp") return (
      <div className="space-y-12">
        <SmtpPanel canEdit={role === "admin"} />
        <EmailSourcesPanel />
      </div>
    )

    if (which === "whatsapp") return (
      <div>
        <div className="mb-5">
          <h2 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>WhatsApp Numbers</h2>
        </div>
        {numsLoading
          ? <div className="flex items-center gap-2 py-6 text-sm" style={{ color: "var(--text-secondary)" }}><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
          : (
            <div className="rounded-xl border overflow-hidden" style={{ borderColor: "var(--card-border)", background: "var(--card-bg)" }}>
              {numbers.length === 0 && (
                <p className="px-4 py-6 text-center text-sm" style={{ color: "var(--text-muted)" }}>No WhatsApp numbers configured.</p>
              )}
              {numbers.map((row) => (
                <ChannelRow key={row.id} primary={row.number} secondary={row.label} active={row.active}
                  busy={numBusy === row.id} onToggle={() => toggleNumber(row)} onDelete={() => deleteNumber(row.id)} />
              ))}
              <div className="flex items-center gap-2 px-4 py-3" style={{ background: "var(--table-header-bg)" }}>
                <Plus className="h-4 w-4 shrink-0" style={{ color: "var(--text-muted)" }} />
                <Input type="tel" placeholder="+96612345678" value={newNum} onChange={setNewNum}
                  onKeyDown={(e) => e.key === "Enter" && addNumber()} className="flex-1" />
                <Input placeholder="Label (optional)" value={newNumLabel} onChange={setNewNumLabel}
                  onKeyDown={(e) => e.key === "Enter" && addNumber()} className="w-32" />
                <button onClick={addNumber} disabled={addingNum || !newNum.trim()}
                  className="flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-white transition-all disabled:opacity-40"
                  style={{ background: "var(--brand-accent)" }}>
                  {addingNum ? <Loader2 className="h-3 w-3 animate-spin" /> : "Add"}
                </button>
              </div>
            </div>
          )
        }
      </div>
    )

    if (which === "automation") return (
      <div>
        {flagsLoading
          ? <div className="flex items-center gap-2 py-6 text-sm" style={{ color: "var(--text-secondary)" }}><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
          : (
            <div className="space-y-3">
              <SettingCard
                label="Send auto-reply to sender"
                description="An acknowledgement email is automatically sent after a freight request is received and parsed. Requires an Auto-Reply template."
                checked={autoReply} busy={autoReplyBusy} onToggle={toggleAutoReply}
              />
              <SettingCard
                label="Allow auto send to carrier"
                description="The system can automatically send rate requests to carriers without requiring manual confirmation."
                checked={autoSend} busy={autoSendBusy} onToggle={toggleAutoSend}
              />
              <div className="rounded-xl border p-4" style={{ borderColor: "var(--card-border)", background: "var(--card-bg)" }}>
                <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Requests with several destinations</p>
                    <p className="mt-0.5 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>When a request asks for a price to more than one destination, send the carrier a separate email for each destination, or a single email that lists them all. Separate emails keep each carrier reply tied to its destination.</p>
                  </div>
                  <select className="lt-select w-full sm:w-auto sm:shrink-0" value={optionsMode} onChange={(e) => void changeOptionsMode(e.target.value === "one" ? "one" : "separate")} aria-label="Emails for several destinations">
                    <option value="separate">Separate emails (one per destination)</option>
                    <option value="one">One email for all destinations</option>
                  </select>
                </div>
              </div>
              <SettingCard
                label="Block sending if critical data is missing"
                description="The Send to Carrier button is disabled until all critical fields are present in the freight request."
                checked={requireCritical} busy={requireCritBusy} onToggle={toggleRequireCritical}
              >
                {requireCritical && (
                  <div className="mt-3 rounded-lg border p-3" style={{ borderColor: "var(--divider)", background: "var(--table-header-bg)" }}>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: "var(--text-muted)" }}>Critical fields by type</p>
                      <button onClick={() => setShowPicker(true)} className="text-xs font-semibold hover:underline" style={{ color: "var(--brand-accent)" }}>Edit</button>
                    </div>
                    <div className="space-y-2">
                      {SHIPMENT_TYPES.map((t) => (
                        <div key={t}>
                          <p className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>{TYPE_LABEL[t]}</p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {criticalOptions(t).filter((o) => criticalFor(t, criticalByType).includes(o.key)).map((o) => (
                              <span key={o.key} className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold" style={{ background: "rgb(var(--brand-accent-rgb) / 0.12)", color: "var(--brand-accent)", border: "1px solid rgb(var(--brand-accent-rgb) / 0.25)" }}>
                                <AlertTriangle className="h-3 w-3" />{o.label}
                              </span>
                            ))}
                            {criticalOptions(t).every((o) => !criticalFor(t, criticalByType).includes(o.key)) && <span className="text-xs" style={{ color: "var(--text-muted)" }}>Only the route</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex items-start justify-between gap-4 pt-3" style={{ borderTop: "1px solid var(--divider)" }}>
                      <div>
                        <p className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Auto-reply when critical data is missing</p>
                        <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>Sends the missing-data template. Requires a Missing Data template.</p>
                      </div>
                      <Toggle checked={autoReplyMissing} busy={autoReplyMissingBusy} onChange={toggleAutoReplyMissing} label="Auto-reply missing" />
                    </div>
                    <div className="mt-3 flex items-start justify-between gap-4 pt-3" style={{ borderTop: "1px solid var(--divider)" }}>
                      <div>
                        <p className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Auto-reply when all data is complete</p>
                        <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>Sends the complete-data template when all required fields are present.</p>
                      </div>
                      <Toggle checked={autoReplyComplete} busy={autoReplyCompleteBusy} onChange={toggleAutoReplyComplete} label="Auto-reply complete" />
                    </div>
                  </div>
                )}
              </SettingCard>
            </div>
          )
        }
        {!flagsLoading && <QuoteRulesPanel />}
        {!flagsLoading && <CarrierRemindersPanel />}
        {!flagsLoading && <QuotationCheckSettingsPanel />}
      </div>
    )

    if (which === "theme" && role === "admin") return (
      <div>
        {/* Toast */}
        {themeToast && (
          <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-lg px-4 py-3 text-sm font-medium text-white shadow-xl"
            style={{ background: "var(--brand-navy)", animation: "fadeIn 0.2s ease" }}>
            <Check className="h-4 w-4" style={{ color: "var(--brand-accent)" }} />
            {themeToast}
          </div>
        )}


        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          {/* Controls */}
          <div className="space-y-4 lg:col-span-2">
            <BrandingCard />

            {/* Color variables */}
            <div className="rounded-xl border p-5" style={{ borderColor: "var(--card-border)", background: "var(--card-bg)" }}>
              <h3 className="mb-0.5 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Color Variables</h3>
              <p className="mb-4 text-xs" style={{ color: "var(--text-secondary)" }}>Click a swatch or enter a hex value</p>
              {cssVars.map((cv) => (
                <ColorField
                  key={cv.var}
                  label={cv.name}
                  varName={cv.var}
                  value={cv.value}
                  onChange={(v) => updateThemeColor(cv.key, v)}
                />
              ))}
              <div className="mt-4 flex gap-2">
                <button onClick={copyCss}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-semibold text-white transition-all"
                  style={{ background: "var(--brand-accent)" }}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied!" : "Copy CSS Vars"}
                </button>
                <button onClick={resetTheme}
                  className="flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition-all"
                  style={{ background: "var(--table-header-bg)", color: "var(--text-secondary)", border: "1px solid var(--card-border)" }}
                  title="Reset to defaults">
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              </div>
            </div>

            {/* Presets */}
            <div className="rounded-xl border p-5" style={{ borderColor: "var(--card-border)", background: "var(--card-bg)" }}>
              <h3 className="mb-0.5 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Client Presets</h3>
              <p className="mb-4 text-xs" style={{ color: "var(--text-secondary)" }}>One-click brand configurations</p>
              <div className="space-y-2">
                {PRESETS.map((preset) => {
                  const isActive = activePreset === preset.name
                  return (
                    <button key={preset.name} onClick={() => applyPreset(preset)}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-all"
                      style={{
                        background: isActive ? "rgb(var(--brand-accent-rgb) / 0.08)" : "var(--table-header-bg)",
                        border: `1px solid ${isActive ? "var(--brand-accent)" : "var(--card-border)"}`,
                        color: "var(--text-primary)",
                      }}>
                      <div className="flex shrink-0 gap-0.5">
                        {Object.values(preset.colors).map((c, i) => (
                          <div key={i} className="h-4 w-4 rounded-full" style={{ background: c, marginLeft: i > 0 ? -4 : 0 }} />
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
            <button onClick={saveTheme}
              className="w-full rounded-lg py-3 text-sm font-semibold text-white transition-all hover:opacity-90"
              style={{ background: `linear-gradient(135deg, ${themeColors.primaryDark} 0%, ${themeColors.primaryMid} 100%)` }}>
              Save Theme
            </button>
          </div>

          {/* Preview */}
          <div className="lg:col-span-3 space-y-4">
            <div className="rounded-xl border p-5" style={{ borderColor: "var(--card-border)", background: "var(--card-bg)" }}>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Live Preview</h3>
                  <p className="text-xs" style={{ color: "var(--text-secondary)" }}>How the portal looks with your chosen colours</p>
                </div>
                <button onClick={() => setThemeColors({ ...themeColors })} className="rounded-md p-1.5 transition-colors" style={{ color: "var(--text-muted)" }}>
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
              <MiniPreview colors={themeColors} />
            </div>

            {/* Current values */}
            <div className="rounded-xl border p-5" style={{ borderColor: "var(--card-border)", background: "var(--card-bg)" }}>
              <h3 className="mb-3 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Current Values</h3>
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

  const TITLES: Record<string, string> = { rules: "Rules", receivers: "Receivers", emails: "Emails", templates: "Templates", carriers: "Carriers", notifications: "Notification Templates", theme: "Brand & Colours" }

  return (
    <div className="portal-page pb-6">
      {topTab !== "templates" && topTab !== "carriers" && topTab !== "notifications" && (
        <PageBand className="mb-6" title={TITLES[tab] ?? "Rules"} />
      )}

      {error && (
        <p className="mb-5 rounded-lg px-4 py-3 text-sm" style={{ color: "#ef4444", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)" }}>{error}</p>
      )}

      {topTab === "setup" && (
        <div className="min-w-0 max-w-3xl">
          {renderSection()}
        </div>
      )}

      {topTab === "theme" && (role === "admin"
        ? renderSection()
        : <p className="rounded-xl border px-5 py-4 text-sm" style={{ borderColor: "var(--card-border)", color: "var(--text-secondary)", background: "var(--card-bg)" }}>Only admins can change the brand colours.</p>)}

      {topTab === "templates" && <TemplatesPanel />}

      {topTab === "notifications" && <NotificationTemplatesPanel onOpenSmtp={() => router.push("/settings?tab=emails")} />}

      {topTab === "carriers" && <CarriersPanel />}

      {showPicker && (
        <CriticalFieldsPicker
          initial={criticalByType}
          onSave={saveCriticalFields}
          onCancel={() => setShowPicker(false)}
        />
      )}
    </div>
  )
}

export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <SettingsInner />
    </Suspense>
  )
}

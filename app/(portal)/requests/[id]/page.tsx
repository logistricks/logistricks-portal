"use client"

import { FieldConfirmation } from "@/components/portal/field-confirmation"
import { SpecialRequestsCard } from "@/components/portal/special-requests"
import { RequestNotesCard } from "@/components/portal/request-notes"
import { SendRfqDialog } from "@/components/portal/send-rfq-dialog"
import { RequestOutcomePanel } from "@/components/portal/request-outcome-panel"
import { RequestTimeline } from "@/components/portal/request-timeline"
import { useCallback, useEffect, useRef, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import { CountryTag } from "@/components/portal/country-tag"
import { BAND_BG } from "@/components/portal/page-hero"
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  CheckCircle2,
  Trophy,
  ChevronUp,
  Copy,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Reply,
  Send,
  AlertTriangle,
  Check,
  CheckSquare,
} from "lucide-react"
import { useToast } from "@/components/ui/toast"
import { isSeaOnly, exwNeedsAddress, isExw, POL_LABEL, POD_LABEL, EXW_ALERT } from "@/lib/shipment-labels"
import { applyTemplate } from "@/lib/template-render"
import {
  AogBadge,
  ConfidenceBadge,
  DgrBadge,
  ModeBadge,
  SourceBadge,
  StatusBadge,
  UrgencyBadge,
} from "@/components/portal/badges"
import { IntakeBadge } from "@/components/portal/intake-badge"
import { ShipmentTypeChip, TypedCargoDetails, TagTable } from "@/components/portal/cargo-details"
import { RequestAttachments } from "@/components/portal/request-attachments"
import { EmailDropZone } from "@/components/portal/email-drop-zone"
import { QuoteComparisonPanel, optionLabels } from "@/components/portal/quote-comparison-panel"
import { ForwardQuotationDialog } from "@/components/portal/forward-quotation-dialog"
import type { CarrierQuote } from "@/lib/carrier-quotes-queries"
import { QuotationBuilder } from "@/components/portal/quotation-builder"
import {
  type Carrier,
  type CarrierRow,
  type ConversationMessage,
  type FreightRequest,
  type Template,
  type TemplateRow,
  templateVariables,
} from "@/lib/portal-data"

// ── helpers ──────────────────────────────────────────────────────────────────

function groupCarrierRows(rows: CarrierRow[]): Carrier[] {
  const map = new Map<number, Carrier>()
  for (const row of rows) {
    if (!map.has(row.carrier_id)) {
      map.set(row.carrier_id, { carrier_id: row.carrier_id, name: row.name, contacts: [] })
    }
    map.get(row.carrier_id)!.contacts.push({ contact_id: row.contact_id, name: row.contact_name, email: row.email, phone: row.phone ?? "" })
  }
  return Array.from(map.values())
}

function rowToTemplate(row: TemplateRow): Template {
  return {
    row_id: row.id, template_id: row.template_id, template_name: row.template_name, type: row.type,
    subject: row.subject, body: row.body, linked_carrier_ids: row.linked_carrier_ids, is_default: row.is_default, default_sea: row.default_sea, default_air: row.default_air, default_land: row.default_land,
    is_reply_template: row.is_reply_template, is_missing_reply_template: row.is_missing_reply_template,
    is_complete_reply_template: row.is_complete_reply_template, active: row.active, updated_at: row.updated_at,
  }
}

function parseArrayField(value: string | null | undefined): string {
  if (!value) return ""
  try { const p = JSON.parse(value); if (Array.isArray(p)) return p.join("\n") } catch { /**/ }
  return value
}

function stripHtml(html: string): string {
  if (!html) return ""
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/\n{3,}/g, "\n\n").trim()
}

function renderTemplateBody(tId: string, req: FreightRequest, carrier: Carrier | undefined, templates: Template[]): string {
  const t = templates.find((x) => String(x.template_id) === tId)
  if (!t) return ""
  const list = (a?: string[]) => (a ?? []).filter(Boolean).join("\n")
  const map: Record<string, string> = {
    sender_name: req.senderName ?? "", sender_email: req.senderEmail ?? "",
    origin_city: req.originCity ?? "", origin_country: req.originCountry ?? "",
    destination_city: req.destinationCity ?? "", destination_country: req.destinationCountry ?? "",
    origin: `${req.originCity}, ${req.originCountry}`, destination: `${req.destinationCity}, ${req.destinationCountry}`,
    cargo_type: req.cargoType ?? "", quantity: req.quantity ?? "", weight: req.weight ?? "", dimensions: req.dimensions ?? "",
    equipment: parseArrayField(req.equipment), incoterm: req.incoterm ?? "", pickup_address: req.pickupAddress ?? "",
    bl_type: req.blType ?? "", preferred_carrier: req.preferredCarrier ?? "", request_ref: req.requestRef ?? "", dgr: req.dgr ? "Yes" : "", aog: req.aog ? "Yes" : "",
    special_requirements: list(req.specialRequirements), availability_questions: list(req.availabilityQuestions),
    carrier_name: carrier?.name ?? "", contact_name: carrier?.name ? "" : (req.senderName ?? ""),
    missing_fields: (req.missingFields ?? []).join(", ") || (req.suggestedReply ?? ""),
  }
  return applyTemplate(t.body, map, { keepUnknown: true })
}

const FIELD_MAP: Record<string, { getValue: (r: FreightRequest) => string | null; label: string }> = {
  cargoType:     { label: "Cargo Type",         getValue: (r) => r.cargoType },
  weight:        { label: "Weight",              getValue: (r) => r.weight },
  quantity:      { label: "Quantity",            getValue: (r) => r.quantity },
  dimensions:    { label: "Dimensions",          getValue: (r) => r.dimensions },
  equipment:     { label: "Equipment / Container", getValue: (r) => parseArrayField(r.equipment) },
  incoterm:      { label: "Incoterm",            getValue: (r) => r.incoterm },
  blType:        { label: "BL Type",             getValue: (r) => r.blType },
  preferredCarrier: { label: "Preferred Carrier", getValue: (r) => r.preferredCarrier },
}

function FieldRow({ label, value }: { label: string; value: string | null }) {
  const display = value && value !== "—" ? value : null
  return (
    <div className="flex items-start gap-3 py-2.5" style={{ borderBottom: "1px solid var(--divider)" }}>
      <span className="shrink-0 text-[13.5px] font-medium pt-0.5" style={{ color: "var(--text-muted)", minWidth: 140 }}>{label}</span>
      <span className="text-[15.5px] font-semibold whitespace-pre-line flex-1 text-right" style={{ color: display ? "var(--text-primary)" : "#ef4444" }}>
        {display ?? "— Missing"}
      </span>
    </div>
  )
}

// Map from display label to DB field key
const LABEL_TO_FIELD: Record<string, string> = {
  "Cargo Type":          "cargo_type",
  "Weight":              "weight",
  "Quantity":            "quantity",
  "Dimensions":          "dimensions",
  "Equipment / Container": "equipment",
  "Incoterm":            "incoterm",
  "Pickup Address (EXW)": "pickup_address",
  [POL_LABEL]:           "origin_city",
  [POD_LABEL]:           "destination_city",
  "BL Type":             "bl_type",
  "Preferred Carrier":   "preferred_carrier",
}

function EditableFieldRow({
  requestId,
  label,
  value,
  lockReason,
  onSaved,
  optional,
}: {
  requestId: string
  label: string
  value: string | null
  lockReason: string | null
  onSaved: (field: string, newVal: string) => void
  optional?: boolean | string
}) {
  const display = value && value !== "—" ? value : null
  const [editing, setEditing]   = useState(false)
  const [draft, setDraft]       = useState("")
  const [saving, setSaving]     = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function startEdit() {
    setDraft(display ?? "")
    setEditing(true)
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  async function save() {
    const field = LABEL_TO_FIELD[label]
    if (!field) { setEditing(false); return }
    setSaving(true)
    try {
      const res = await fetch("/api/requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: requestId, fields: { [field]: draft } }),
      })
      if (!res.ok) throw new Error("Save failed")
      onSaved(field, draft)
      setEditing(false)
    } catch {
      /* keep editing open so user can retry */
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex items-start gap-3 py-2.5" style={{ borderBottom: "1px solid var(--divider)" }}>
      <span className="shrink-0 text-[13.5px] font-medium pt-0.5" style={{ color: "var(--text-muted)", minWidth: 140 }}>{label}</span>
      {editing ? (
        <div className="flex flex-1 items-center gap-1.5">
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false) }}
            className="flex-1 rounded border px-2 py-1 text-sm"
            style={{ borderColor: "var(--brand-accent)", background: "var(--card-bg)", color: "var(--text-primary)", outline: "none" }}
          />
          <button
            onClick={save}
            disabled={saving}
            className="flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-white disabled:opacity-50"
            style={{ background: "var(--brand-accent)" }}
          >
            {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
          </button>
          <button
            onClick={() => setEditing(false)}
            className="rounded px-2 py-1 text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            ✕
          </button>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-end gap-1.5">
          <span className="text-[15.5px] font-semibold whitespace-pre-line text-right" style={{ color: display ? "var(--text-primary)" : optional ? "var(--text-muted)" : "#ef4444" }}>
            {display ?? (optional ? (typeof optional === "string" ? optional : "— only needed for EXW") : "— Missing")}
          </span>
          {LABEL_TO_FIELD[label] && (
            lockReason ? (
              <span title={lockReason} className="cursor-not-allowed opacity-40">
                <Lock className="h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} />
              </span>
            ) : (
              <button
                onClick={startEdit}
                title="Edit field"
                className="opacity-0 group-hover:opacity-100 transition-opacity rounded p-0.5"
                style={{ color: "var(--text-muted)" }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--brand-accent)" }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-muted)" }}
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )
          )}
        </div>
      )}
    </div>
  )
}

function CopyRow({ icon: Icon, value }: { icon: typeof Mail; value: string }) {
  const [copied, setCopied] = useState(false)
  if (!value) return null
  function doCopy() {
    navigator.clipboard.writeText(value).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <button onClick={doCopy} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors" style={{ color: "var(--text-secondary)" }}
      onMouseEnter={(e) => (e.currentTarget.style.background = "var(--hover-bg)")}
      onMouseLeave={(e) => (e.currentTarget.style.background = "")}>
      <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
      <span className="flex-1 truncate">{value}</span>
      {copied ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5 opacity-40" />}
    </button>
  )
}

/** Contact detail on the dark header: click to copy. */
function CopyInline({ value, plain }: { value: string; plain?: boolean }) {
  const [copied, setCopied] = useState(false)
  if (!value) return null
  function doCopy() {
    navigator.clipboard.writeText(value).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <button type="button" onClick={doCopy} title={copied ? "Copied" : `Copy ${value}`} aria-label={`Copy ${value}`}
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12.5px] font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white">
      {!plain && <span className="truncate">{value}</span>}
      {copied ? <Check className="h-3.5 w-3.5 text-green-400" /> : <Copy className="h-3.5 w-3.5 opacity-70" />}
      {copied && <span className="text-[11px] text-green-300">Copied</span>}
    </button>
  )
}

// ── page ─────────────────────────────────────────────────────────────────────

export default function RequestDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { success, error: toastError } = useToast()

  const [request, setRequest]       = useState<FreightRequest | null>(null)
  const [loading, setLoading]       = useState(true)
  const [showTimeline, setShowTimeline] = useState(true)
  const [showThread, setShowThread]     = useState(true)
  const [carriers, setCarriers]     = useState<Carrier[]>([])
  const [templates, setTemplates]   = useState<Template[]>([])
  const [sendMethod, setSendMethod] = useState<"Email" | "Reply" | null>(null)
  const [selectedCarrierIds, setSelectedCarrierIds] = useState<string[]>([])
  const [templateId, setTemplateId] = useState("")
  const [replyTo, setReplyTo]       = useState("")
  const [messageBody, setMessageBody] = useState("")
  const [activeTab, setActiveTab]   = useState<"details" | "quotes">("details")
  const [outcomeOpen, setOutcomeOpen] = useState(false)
  /** From the missing-fields pop-up: close the carrier dialog and open the reply to the sender. */
  const replyToSender = () => {
    if (!request) return
    setRfqOpen(false)
    if (request.source === "WhatsApp") { window.open(`https://wa.me/${request.senderPhone}`, "_blank"); return }
    setTemplateId(""); setMessageBody(request.suggestedReply ?? ""); setSendMethod("Reply"); setActiveTab("details")
  }
  const [rawOpen, setRawOpen]       = useState(false)
  const [specialOpen, setSpecialOpen] = useState(false)
  const [rfqRefreshSignal, setRfqRefreshSignal] = useState(0)
  const [sending, setSending]       = useState(false)
  const [rfqOpen, setRfqOpen]       = useState(false)
  const [fwdOpen, setFwdOpen]       = useState(false)
  const [activeQuotes, setActiveQuotes] = useState<CarrierQuote[]>([])
  // quotations that still need approval before they can be sent (Forward is held back when that is true for every active quote)
  const [approvalHold, setApprovalHold] = useState<{ quotation_id: number; carrier_quote_id: number | null; needed: boolean; status: string | null }[]>([])
  const reqId = request?.id
  useEffect(() => {
    if (!reqId) return
    let stop = false
    const read = () => fetch(`/api/quotation-approvals?freight_request_id=${reqId}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : [])).then((d) => { if (!stop && Array.isArray(d)) setApprovalHold(d) }).catch(() => {})
    void read()
    const t = setInterval(read, 20000)
    return () => { stop = true; clearInterval(t) }
  }, [reqId, activeQuotes, fwdOpen, rfqRefreshSignal])
  const [aog, setAog]               = useState(false)
  const [dgr, setDgr]               = useState(false)
  const [fieldValues, setFieldValues] = useState<Record<string, string | null>>({})
  const [fcKey, setFcKey] = useState(0)

  function handleFieldSaved(field: string, newVal: string) {
    const DB_TO_CAMEL: Record<string, string> = {
      cargo_type: "cargoType", equipment: "equipment", weight: "weight",
      quantity: "quantity", dimensions: "dimensions", incoterm: "incoterm",
      bl_type: "blType", preferred_carrier: "preferredCarrier",
      pickup_address: "pickupAddress", origin_city: "originCity", destination_city: "destinationCity",
    }
    const camel = DB_TO_CAMEL[field] ?? field
    setFieldValues((prev) => ({ ...prev, [camel]: newVal }))
    setFcKey((n) => n + 1)
  }

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/requests/${id}`)
      if (!res.ok) throw new Error("Not found")
      const data: FreightRequest = await res.json()
      setRequest(data)
      setAog(data.aog)
      setDgr(data.dgr)
      setFieldValues({
        cargoType:        data.cargoType,
        equipment:        data.equipment,
        weight:           data.weight,
        quantity:         data.quantity,
        dimensions:       data.dimensions,
        incoterm:         data.incoterm,
        blType:           data.blType,
        preferredCarrier: data.preferredCarrier,
        pickupAddress:    data.pickupAddress ?? "",
        originCity:       data.originCity,
        destinationCity:  data.destinationCity,
      })
    } catch {
      toastError("Failed to load", "Request not found or not accessible.")
    } finally {
      setLoading(false)
    }
  }, [id, toastError])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    fetch("/api/carriers").then((r) => r.json()).then((rows: CarrierRow[]) => setCarriers(groupCarrierRows(rows))).catch(() => {})
    fetch("/api/templates").then((r) => r.json()).then((rows: TemplateRow[]) => setTemplates(rows.map(rowToTemplate))).catch(() => {})
  }, [])

  async function toggleFlag(flag: "aog" | "dgr") {
    if (!request) return
    const newAog = flag === "aog" ? !aog : aog
    const newDgr = flag === "dgr" ? !dgr : dgr
    setAog(newAog); setDgr(newDgr)
    try {
      await fetch("/api/requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: request.id, ...(flag === "aog" ? { aog: newAog } : { dgr: newDgr }) }),
      })
    } catch {
      setAog(aog); setDgr(dgr)
    }
  }

  useEffect(() => {
    if (!sendMethod) return
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") { setSendMethod(null); setMessageBody("") } }
    window.addEventListener("keydown", h)
    return () => window.removeEventListener("keydown", h)
  }, [sendMethod])

  async function handleSend() {
    if (!request || sending) return
    setSending(true)
    try {
      const selectedCarriers = carriers.filter((c) => selectedCarrierIds.includes(String(c.carrier_id)))
      const emailPayload = (sendMethod === "Email" && messageBody)
        ? { email_subject: templates.find((t) => String(t.template_id) === templateId)?.subject ?? null, email_body: messageBody }
        : sendMethod === "Reply" && messageBody
        ? { email_body: messageBody.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").split(/\n/).join("<br>") }
        : {}
      const res = await fetch("/api/requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: request.id,
          status: sendMethod === "Email" ? "Sent to Carrier" : "Approved - Reply, Sent",
          carrier_ids: sendMethod === "Email" ? selectedCarrierIds : [],
          ...emailPayload,
        }),
      })
      if (!res.ok) throw new Error("Failed")
      success("Sent!", sendMethod === "Email" ? "Carrier outreach initiated." : "Reply sent.")
      setSendMethod(null)
      setMessageBody("")
      load()
    } catch (e) {
      toastError("Failed to Send", e instanceof Error ? e.message : "Failed to send")
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <div className="portal-page flex items-center justify-center p-12">
        <Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--brand-accent)" }} />
      </div>
    )
  }

  if (!request) {
    return (
      <div className="portal-page p-6">
        <p style={{ color: "var(--text-secondary)" }}>Request not found.</p>
        <Link href="/requests" className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium" style={{ color: "var(--brand-accent)" }}>
          <ArrowLeft className="h-4 w-4" /> Back to Requests
        </Link>
      </div>
    )
  }

  const hasSea = (request.modes ?? []).some((m) => String(m).toLowerCase() === "sea")
  // Container and BL type only apply to sea shipments; the carrier is optional.
  const notNeeded = (f: string) => !hasSea && /equipment|container|bl[ _]?type/i.test(f)
  const missingCount = (request.missingFields ?? []).filter((f) => !notNeeded(String(f))).length
  const seaOnly = isSeaOnly(request.modes)
  const curIncoterm = fieldValues.incoterm ?? request.incoterm
  // with several legs each leg has its own incoterm: the missing items are listed under the leg tabs instead
  const exwMissing = !(request.legs?.length) && exwNeedsAddress(curIncoterm, fieldValues.pickupAddress ?? request.pickupAddress)
  const replyThread: ConversationMessage[] = Array.isArray(request.conversation) ? (request.conversation as ConversationMessage[]) : []
  const emailTemplates  = templates.filter((t) => t.type === "Email"    && t.active)
  const whatsappTemplates = templates.filter((t) => t.type === "WhatsApp" && t.active)

  const fwdHeld = activeQuotes.length > 0 && activeQuotes.every((q) => approvalHold.some((h) => h.needed && Number(h.carrier_quote_id) === Number(q.id)))
  return (
    <div className="portal-page flex flex-col" style={{ minHeight: "calc(100vh - 68px)" }}>

      {/* ── Request band: route readout | reference and sender | facts ledger ── */}
      <section className="band-full band-cargo" style={BAND_BG}>
        <span aria-hidden className="band-stencil">{request.requestRef ?? (request.id ? `LT-${request.id}` : "")}</span>
        <div className="grid grid-cols-1 items-center gap-x-11 gap-y-7 py-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.05fr)] lg:py-[38px]">
          {/* route readout */}
          <div className="flex items-start gap-5">
            <Link href="/requests" aria-label="Back to requests" title="Back to requests"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] text-[#eef3fa] transition-colors hover:bg-white/10" style={{ border: "1px solid #3a5073" }}>
              <ArrowLeft className="h-[19px] w-[19px]" />
            </Link>
            <div className="flex gap-4 self-stretch">
              <div className="flex flex-col items-center py-1.5" aria-hidden>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: "var(--brand-accent)" }} />
                <span className="min-h-[24px] flex-1" style={{ borderLeft: "2px solid var(--brand-accent)" }} />
                <span className="min-h-[24px] flex-1" style={{ borderLeft: "2px dashed var(--brand-accent)" }} />
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: "var(--brand-accent)" }} />
              </div>
              <div className="flex min-w-0 flex-col gap-5">
                <div>
                  <div className="lt-caps text-[13px]" style={{ color: "#9fb2cc" }}>{seaOnly ? "Origin · POL" : "Origin"}</div>
                  <div className="font-display mt-1.5 flex items-center gap-2.5 text-[22px] font-bold leading-[1.1] text-white"><CountryTag dark flag={request.originFlag} /><span className="min-w-0 break-words">{fieldValues.originCity ?? request.originCity}</span></div>
                </div>
                <div>
                  <div className="lt-caps text-[13px]" style={{ color: "#9fb2cc" }}>{(request.legs ?? []).some((l) => (l as Record<string, unknown>).alt === true) ? (seaOnly ? "Destinations · POD" : "Destinations") : seaOnly ? "Destination · POD" : "Destination"}</div>
                  <div className="font-display mt-1.5 flex items-center gap-2.5 text-[22px] font-bold leading-[1.1] text-white"><CountryTag dark flag={request.destinationFlag} /><span className="min-w-0 break-words">{fieldValues.destinationCity ?? request.destinationCity}</span></div>
                  {(request.legs ?? []).filter((l) => (l as Record<string, unknown>).alt === true && l.destination_city).map((l, i) => (
                    <div key={i} className="font-display mt-1.5 text-[22px] font-bold leading-[1.1] text-white"><span className="lt-caps mr-2 text-[13px]" style={{ color: "#9fb2cc" }}>or</span>{String(l.destination_city)}</div>
                  ))}
                  {exwMissing && (
                    <span className="mt-3 inline-flex items-center gap-1.5 rounded-[3px] px-2 py-0.5 text-[13px] font-semibold" style={{ background: "var(--alert-bright)", color: "#fff" }}>
                      <AlertTriangle className="h-3.5 w-3.5" /> {EXW_ALERT}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* reference above the sender */}
          <div className="min-w-0">
            <div className="lt-caps text-[15px]" style={{ color: "#9fb2cc", letterSpacing: ".08em" }}>{request.requestRef ?? (request.id ? `LT-${request.id}` : "")}</div>
            {(() => {
              const contacts = [request.senderEmail, request.senderPhone].filter((c): c is string => !!c)
              const same = contacts.includes(request.senderName)
              return (
                <>
                  <div className="mt-1.5 flex items-center gap-2.5">
                    <h1 className="m-0 min-w-0 truncate text-[30px] font-extrabold leading-[1.05] tracking-[-0.01em] text-white sm:text-[34px]" title={request.senderName}>{request.senderName}</h1>
                    {same && <CopyInline value={request.senderName} plain />}
                  </div>
                  {contacts.filter((c) => c !== request.senderName).length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-1 gap-y-0.5">
                      {contacts.filter((c) => c !== request.senderName).map((c) => <CopyInline key={c} value={c} />)}
                    </div>
                  )}
                </>
              )
            })()}
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              {aog && <AogBadge />}
              {dgr && <DgrBadge />}
              <StatusBadge status={request.status} quoteCount={request.activeQuoteCount} />
              {request.receivedRelative && <span className="ml-1.5 text-[14.5px] tabular-nums" style={{ color: "#b4c3d8" }} title={request.receivedExact}>Received {request.receivedRelative}</span>}
            </div>
          </div>

          {/* facts ledger */}
          <dl className="m-0 grid w-full grid-cols-3 rounded-[4px]" style={{ border: "1px solid #3a5073" }}>
            {([
              ["Mode", request.modes.join(" · ") || "—"],
              ["Urgency", request.urgency],
              ["Confidence", request.confidence],
              ["Source", request.source],
              ["Intake", request.intakeSource === "manual" ? "Manual" : "Automatic"],
              ["File", request.intakeFilename || "—"],
            ] as [string, string][]).map(([k, v], i) => (
              <div key={k} className="min-w-0 px-3.5 py-3" style={{ borderRight: i % 3 !== 2 ? "1px solid #2c4166" : "none", borderBottom: i < 3 ? "1px solid #2c4166" : "none" }}>
                <dt className="lt-caps text-[12.5px]" style={{ color: "#9fb2cc" }}>{k}</dt>
                <dd className="m-0 mt-1.5 truncate text-[16px] font-semibold text-white" title={v}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Outcome & Booking: a lighter strip under the band, opens downwards */}
      <div className="band-full" style={{ background: "var(--brand-navy-mid)", borderTop: "1px solid #213656", marginTop: 0 }}>
        <button type="button" onClick={() => setOutcomeOpen((o) => !o)} aria-expanded={outcomeOpen}
          className="flex h-[50px] items-center gap-2.5 text-[15px] font-semibold text-[#eef3fa]">
          <Trophy className="h-[18px] w-[18px]" /> Outcome &amp; Booking
          <ChevronDown className="h-[17px] w-[17px] transition-transform duration-300" style={{ transform: outcomeOpen ? "rotate(180deg)" : "none" }} />
        </button>
        <div className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: outcomeOpen ? "1fr" : "0fr" }}>
          <div className="overflow-hidden">
            <div className="on-navy pb-4 pt-1">
              <RequestOutcomePanel requestId={request.id} refreshSignal={rfqRefreshSignal} status={request.status} />
            </div>
          </div>
        </div>
      </div>

      {/* tabs: underlined, under the band */}
      <div role="tablist" aria-label="Request sections" className="mt-7 flex w-full gap-1.5" style={{ borderBottom: "1px solid var(--card-border)" }}>
        {(["details", "quotes"] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={activeTab === t} onClick={() => setActiveTab(t)}
            className="relative h-[50px] px-[22px] text-[16px]"
            style={{ color: activeTab === t ? "var(--text-primary)" : "var(--text-secondary)", fontWeight: activeTab === t ? 600 : 500 }}>
            {t === "details" ? "Shipment Details" : "Carrier Quotes"}
            {activeTab === t && <span aria-hidden className="absolute -bottom-px left-[22px] right-[22px] h-[3px]" style={{ background: "var(--text-primary)" }} />}
          </button>
        ))}
      </div>

      {/* ── Body ─────────────────────────────────────────────────────────── */}
      <div className={`w-full flex-1 pb-8 ${activeTab === "quotes" ? "pt-3" : "pt-8"}`}>
        {activeTab === "quotes" ? (
          <div>
            <div className="mb-3 -mt-2">
              <EmailDropZone kind="carrier_reply" freightRequestId={request.id} options={optionLabels(request as any)} slim onReplyToSender={replyToSender} onDone={() => setRfqRefreshSignal((n) => n + 1)} />
            </div>
            <QuoteComparisonPanel
                options={optionLabels(request as any)}
              key={rfqRefreshSignal}
              freightRequestId={request.id}
              requestReceivedAt={request.receivedIso}
              locked={request.status === "Closed"}
              onChanged={() => { setRfqRefreshSignal((n) => n + 1); void load() }}
              onActiveQuotes={setActiveQuotes}
            />
            <QuotationBuilder request={request} refreshSignal={rfqRefreshSignal} />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">

            {/* Left — cargo + actions */}
            <div className="space-y-4 lg:col-span-3">

              {/* Cargo Details */}
              {(() => {
                const lastMsg = replyThread[replyThread.length - 1]
                const awaitingSenderReply = lastMsg?.role === "system"
                const carrierRfqSent = ["Sent to Carrier", "Quoted", "Closed"].includes(request.status)
                const fieldLockReason: string | null = carrierRfqSent
                  ? "Locked — carrier RFQ already sent"
                  : awaitingSenderReply
                  ? "Waiting for reply from sender"
                  : null

                const displayFields = [
                  ...(seaOnly ? [
                    { label: POL_LABEL, camel: "originCity" },
                    { label: POD_LABEL, camel: "destinationCity" },
                  ] : []),
                  { label: "Cargo Type",           camel: "cargoType" },
                  { label: "Weight",                camel: "weight" },
                  { label: "Quantity",              camel: "quantity" },
                  { label: "Dimensions",            camel: "dimensions" },
                  { label: "Equipment / Container", camel: "equipment" },
                  { label: "Incoterm",              camel: "incoterm" },
                  { label: "Pickup Address (EXW)", camel: "pickupAddress" },
                  { label: "BL Type",               camel: "blType" },
                  { label: "Preferred Carrier",     camel: "preferredCarrier" },
                ]

                const lockBadge = fieldLockReason ? (
                  <span className="flex items-center gap-1">
                    <Lock className="h-3 w-3" />
                    {carrierRfqSent ? "Locked" : "Awaiting reply"}
                  </span>
                ) : null
                const exwBanner = exwMissing ? (
                  <div className="mx-5 mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-xs font-semibold" style={{ background: "rgba(239,68,68,0.1)", color: "#ef4444", border: "1px solid rgba(239,68,68,0.3)" }}>
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>Needs attention: incoterm is EXW but there is no pickup address from the requester or a carrier quote. Add one below or ask the requester.</span>
                  </div>
                ) : null

                // Typed request (Air / Sea FCL / Sea LCL / Land): grouped, type-specific fields
                if (request.shipmentType) {
                  return (
                    <TypedCargoDetails request={request} type={request.shipmentType} lockReason={fieldLockReason} lockBadge={lockBadge}
                      confirmation={<FieldConfirmation requestId={request.id} refreshKey={fcKey} />} banner={exwBanner}
                      onChanged={load} onFieldSaved={() => setFcKey((n) => n + 1)} />
                  )
                }

                return (
                  <div className="ds-card">
                    <div className="px-5 pt-1">
                      <TagTable title="Cargo Details" rows={[
                        ["Type", <ShipmentTypeChip key="t" requestId={request.id} type={null} locked={carrierRfqSent} onChanged={load} />],
                        ["Quote status", missingCount > 0
                          ? <span key="q" className="inline-flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" /> {missingCount} missing</span>
                          : <span key="q" className="inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Ready to quote</span>],
                        ["Access", fieldLockReason ? <span key="a" className="inline-flex items-center gap-1"><Lock className="h-3.5 w-3.5" /> {carrierRfqSent ? "Locked" : "Awaiting reply"}</span> : null],
                        ["Fields", <FieldConfirmation key="f" requestId={request.id} refreshKey={fcKey} />],
                      ]} />
                    </div>
                    {exwMissing && (
                      <div className="mx-5 mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-xs font-semibold" style={{ background: "rgba(239,68,68,0.1)", color: "#ef4444", border: "1px solid rgba(239,68,68,0.3)" }}>
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>Needs attention: incoterm is EXW but there is no pickup address from the requester or a carrier quote. Add one below or ask the requester.</span>
                      </div>
                    )}
                    <div className="group px-5 pb-4">
                      {displayFields.map(({ label, camel }) => (
                        <EditableFieldRow
                          key={label}
                          requestId={request.id}
                          label={label}
                          value={fieldValues[camel] ?? null}
                          lockReason={fieldLockReason}
                          onSaved={handleFieldSaved}
                          optional={camel === "pickupAddress" && !isExw(curIncoterm) ? true
                            : (camel === "equipment" || camel === "blType") && !hasSea ? "— not needed for air or land"
                            : camel === "preferredCarrier" ? "— none specified" : false}
                        />
                      ))}
                    </div>
                  </div>
                )
              })()}

              {/* Special requests (preview + pop-up) */}
              <SpecialRequestsCard
                requirements={request.specialRequirements ?? []}
                questions={request.availabilityQuestions ?? []}
                reference={request.requestRef}
                openState={[specialOpen, setSpecialOpen]}
              />

              {/* Notes: only the team sees these */}
              <RequestNotesCard requestId={request.id} notes={request.notes ?? []} onChanged={load} />

              {/* Files that came with the email */}
              <RequestAttachments requestId={request.id} files={request.attachments ?? []} />

              {/* Raw message */}
              {request.rawMessage && (
                <div className="ds-card overflow-hidden">
                  <button onClick={() => setRawOpen((v) => !v)}
                    className="flex w-full items-center justify-between px-5 py-3.5 text-left transition-colors"
                    style={{ color: "var(--text-secondary)" }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "var(--hover-bg)")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "")}>
                    <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>Raw Message</span>
                    {rawOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                  {rawOpen && (
                    <div className="border-t px-5 py-4" style={{ borderColor: "var(--divider)" }}>
                      <pre className="whitespace-pre-wrap text-xs leading-relaxed" style={{ color: "var(--text-secondary)", fontFamily: "var(--font-mono), monospace" }}>
                        {request.rawMessage}
                      </pre>
                    </div>
                  )}
                </div>
              )}

              {/* Suggested reply (AI) */}
              {request.suggestedReply && sendMethod !== "Reply" && (
                <div className="ds-card p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Suggested reply</h4>
                    <button type="button" onClick={() => { setTemplateId(""); setMessageBody(request.suggestedReply ?? ""); setSendMethod("Reply") }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-white" style={{ background: "var(--brand-accent)" }}>
                      <Reply className="h-3.5 w-3.5" /> Use this reply
                    </button>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-[14px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{request.suggestedReply}</p>
                </div>
              )}

              {/* Reply pop-up */}
              {sendMethod && (
                <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" style={{ background: "rgba(8,15,30,0.55)", backdropFilter: "blur(3px)" }}
                  onMouseDown={(e) => { if (e.target === e.currentTarget) { setSendMethod(null); setMessageBody("") } }}>
                <div className="ds-card w-full max-w-[640px] space-y-3 p-6" style={{ maxHeight: "90vh", overflowY: "auto" }}>
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                      {`Reply to ${request.senderName}`}
                    </h4>
                    <button onClick={() => { setSendMethod(null); setMessageBody("") }} style={{ color: "var(--text-muted)" }}>
                      ✕
                    </button>
                  </div>
                  {sendMethod === "Reply" && (
                    <div>
                      <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>Template</label>
                      <select value={templateId} onChange={(e) => {
                        setTemplateId(e.target.value)
                        setMessageBody(stripHtml(renderTemplateBody(e.target.value, request, undefined, templates)))
                      }}
                        className="h-9 w-full rounded-lg px-3 text-sm outline-none"
                        style={{ border: "1px solid var(--card-border)", background: "var(--card-bg)", color: "var(--text-primary)" }}>
                        <option value="">— Select a template —</option>
                        {(request.source === "WhatsApp" ? whatsappTemplates : emailTemplates).map((t) => (
                          <option key={t.template_id} value={String(t.template_id)}>{t.template_name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <textarea rows={10} value={messageBody} onChange={(e) => setMessageBody(e.target.value)}
                    placeholder="Type your message…"
                    className="w-full rounded-lg p-3 text-sm resize-none outline-none"
                    style={{ border: "1px solid var(--card-border)", background: "var(--card-bg)", color: "var(--text-primary)" }} />
                  <div className="flex justify-end gap-2">
                    <button onClick={() => { setSendMethod(null); setMessageBody("") }}
                      className="rounded-lg px-4 py-2 text-sm font-medium"
                      style={{ border: "1px solid var(--card-border)", color: "var(--text-secondary)" }}>
                      Cancel
                    </button>
                    <button onClick={handleSend} disabled={sending || !messageBody.trim()}
                      className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                      style={{ background: "var(--brand-accent)" }}>
                      {sending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Send
                    </button>
                  </div>
                </div>
                </div>
              )}
            </div>

            {/* Right — sidebar */}
            <div className="space-y-4 lg:col-span-2">

              {/* Special flags */}
              <section aria-label="Special Flags" className="pt-5" style={{ borderTop: "2px solid var(--text-primary)" }}>
                <h4 className="mb-5 mt-0 text-[26px] font-bold leading-[1.1]" style={{ color: "var(--text-primary)" }}>Special Flags</h4>
                <div className="rounded-[4px]" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
                  {[
                    { key: "aog" as const, label: "AOG — Aircraft on Ground", state: aog },
                    { key: "dgr" as const, label: "DGR — Dangerous Goods", state: dgr },
                  ].map(({ key, label, state }, i) => (
                    <div key={key} className="flex min-h-[64px] items-center justify-between gap-4 px-5" style={{ borderTop: i ? "1px solid var(--divider)" : "none", boxShadow: state ? "inset 3px 0 0 var(--alert)" : "none" }}>
                      <span className="text-[16px]" style={{ color: state ? "var(--alert)" : "var(--text-primary)", fontWeight: state ? 700 : 500 }}>{label}</span>
                      <button type="button" onClick={() => toggleFlag(key)} role="switch" aria-checked={state} aria-label={`${label.split(" ")[0]}, ${state ? "on" : "off"}`}
                        className="relative h-7 w-12 shrink-0 rounded-[4px]" style={state ? { background: "var(--seg-on-bg)", border: "2px solid var(--seg-on-bg)" } : { border: "2px solid #8a93a3" }}>
                        <span className="absolute top-[3px] h-[18px] w-[18px] rounded-[2px] transition-all" style={state ? { right: 3, background: "var(--seg-on-fg)" } : { left: 3, background: "#8a93a3" }} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              {/* Timeline */}
              <div className="ds-card p-6">
                <button type="button" onClick={() => setShowTimeline((v) => !v)} aria-expanded={showTimeline}
                  className="flex w-full items-center justify-between gap-3 text-left">
                  <h4 className="font-display text-[20px] font-extrabold" style={{ color: "var(--text-primary)" }}>Timeline</h4>
                  <span className="flex items-center gap-3">
                    <StatusBadge status={request.status} quoteCount={request.activeQuoteCount} />
                    <ChevronDown className="h-5 w-5 transition-transform" style={{ color: "var(--text-muted)", transform: !showTimeline ? "rotate(180deg)" : "none" }} />
                  </span>
                </button>
                {showTimeline && <div className="mt-3"><RequestTimeline requestId={request.id} refreshKey={request.status} /></div>}
              </div>

              {/* Reply thread */}
              <div className="ds-card p-6">
                <button type="button" onClick={() => setShowThread((v) => !v)} aria-expanded={showThread}
                  className="flex w-full items-center justify-between gap-3 text-left">
                  <h4 className="font-display text-[20px] font-extrabold" style={{ color: "var(--text-primary)" }}>Reply Thread{replyThread.length ? ` (${replyThread.length})` : ""}</h4>
                  <ChevronDown className="h-5 w-5 transition-transform" style={{ color: "var(--text-muted)", transform: !showThread ? "rotate(180deg)" : "none" }} />
                </button>
                {showThread && <div className="mt-4">{replyThread.length > 0 ? (
                  <div className="space-y-2">
                    {replyThread.map((msg, i) => (
                      <div key={i} className="rounded-2xl p-4 text-[13.5px] leading-relaxed"
                        style={{
                          border: msg.role === "system" ? "1px solid rgba(59,130,246,0.2)" : "1px solid var(--card-border)",
                          background: msg.role === "system" ? "rgba(59,130,246,0.06)" : "var(--table-header-bg)",
                        }}>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="font-semibold" style={{ color: msg.role === "system" ? "#3b82f6" : "var(--text-primary)" }}>
                            {msg.role === "system" ? "System" : request.senderName}
                          </span>
                          <span className="shrink-0 text-[10px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                            {new Date(msg.sent_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap" style={{ color: "var(--text-secondary)" }}>{stripHtml(msg.body)}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg px-4 py-3 text-center text-xs" style={{ border: "1px solid var(--card-border)", color: "var(--text-muted)" }}>
                    No replies sent yet.
                  </p>
                )}</div>}
              </div>
            </div>

          </div>
        )}
      </div>

      {/* ── Docked actions: stay at the bottom of the screen while the page scrolls ── */}
      <div className="band-full sticky bottom-0 z-30 shrink-0" style={{ background: "var(--card-bg)", borderTop: "2px solid var(--text-primary)", marginTop: 0 }}>
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex min-w-0 items-center gap-3.5 text-[15px]" style={{ color: "var(--text-secondary)" }}>
            <span className="font-display text-[17px] font-extrabold" style={{ color: "var(--text-primary)" }}>{request.requestRef ?? (request.id ? `LT-${request.id}` : "")}</span>
            <span className="truncate">{fieldValues.originCity ?? request.originCity} to {fieldValues.destinationCity ?? request.destinationCity}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {activeTab === "quotes" ? (
              <button
                onClick={() => setFwdOpen(true)}
                disabled={activeQuotes.length === 0 || request.status === "Closed" || fwdHeld}
                title={activeQuotes.length === 0 ? "Needs at least one active quote" : fwdHeld ? "The quotation needs approval first. Send it for approval from the quotation above." : "Send a quotation to the original sender"}
                className="inline-flex h-[42px] items-center gap-2 rounded-[6px] px-5 text-[15px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                style={{ background: "var(--brand-accent)", color: "var(--brand-navy)" }}>
                <Send className="h-[18px] w-[18px]" /> Forward to {request.senderName}
              </button>
            ) : (
              <>
                <button
                  onClick={() => {
                    if (request.source === "WhatsApp") {
                      window.open(`https://wa.me/${request.senderPhone}`, "_blank")
                    } else {
                      setTemplateId("")
                      setMessageBody(request.suggestedReply ?? "")
                      setSendMethod("Reply")
                      setActiveTab("details")
                    }
                  }}
                  className="inline-flex h-[42px] items-center gap-2 rounded-[6px] px-[18px] text-[15px] font-semibold transition-colors hover:bg-[var(--hover-bg)]"
                  style={{ border: "1px solid var(--text-primary)", color: "var(--text-primary)" }}>
                  <Reply className="h-[18px] w-[18px]" />
                  <span className="max-w-[46vw] truncate sm:max-w-none">Reply to {request.senderName}</span>
                  {missingCount > 0 && (
                    <span className="rounded-[3px] px-1.5 text-[12.5px] font-semibold tabular-nums text-white" style={{ background: "var(--alert-bright)" }}>{missingCount}</span>
                  )}
                </button>
                <button onClick={() => setRfqOpen(true)}
                  className="inline-flex h-[42px] items-center gap-2 rounded-[6px] px-5 text-[15px] font-semibold transition-colors hover:brightness-95"
                  style={{ background: "var(--brand-accent)", color: "var(--brand-navy)" }}>
                  <Mail className="h-[18px] w-[18px]" /> Send to Carrier
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {fwdOpen && (
        <ForwardQuotationDialog
          requestId={request.id}
          senderEmail={request.senderEmail}
          senderName={request.senderName}
          gmailThreadId={request.gmailThreadId}
          quotes={activeQuotes}
          onClose={() => setFwdOpen(false)}
          onDone={() => { void load(); setRfqRefreshSignal((n) => n + 1) }}
        />
      )}

      {rfqOpen && (
        <SendRfqDialog requestId={request.id} modes={request.modes} originCountry={request.originCountry} destinationCountry={request.destinationCountry} onClose={() => setRfqOpen(false)} onReplyToSender={replyToSender} onDone={() => { load(); setRfqRefreshSignal((n) => n + 1) }} />
      )}
    </div>
  )
}

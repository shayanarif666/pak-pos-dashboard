import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import {
  BadgePercent, BarChart3, Boxes, CalendarRange, Check, ChevronDown, Clock, CreditCard, FolderTree, Layers, ListFilter, Lock, MapPin, Package, X, Percent, RotateCcw, TrendingUp, Users,
} from "lucide-react"
import { useApiList, useApiOne } from "../../lib/apiList.js"
import { apiGet, withQuery } from "../../lib/http.js"
import { rowsToTables, sectionToTables } from "../../lib/exportFile.js"
import { useAuth } from "../../auth/AuthContext.jsx"
import { ExportButton } from "../../ui/ExportButton.jsx"
import { FilterDrawer, filterChips } from "../../ui/FilterDrawer.jsx"
import { PageHeader, KpiCard } from "../../ui/PageHeader.jsx"
import { BackLink, DetailCard } from "../../ui/Detail.jsx"
import { Spinner } from "../../ui/Spinner.jsx"
import { Badge, money } from "../../ui/cells.jsx"
import { formatNumber } from "../../ui/Currency.jsx"
import { formatDateTime } from "../../ui/format.js"

/** The sections the dashboard shows (in this order), with their API id, icon and colour. */
export const REPORT_SECTIONS = [
  { id: "sales", label: "Sales Summary", icon: TrendingUp, tone: "emerald" },
  { id: "profit", label: "Profit & Margin", icon: BarChart3, tone: "teal" },
  { id: "payments", label: "Payments", icon: CreditCard, tone: "indigo" },
  { id: "batches", label: "Z-Reports", icon: Layers, tone: "amber" },
  { id: "sessions", label: "Sessions History", icon: Clock, tone: "sky" },
  { id: "top_products", label: "By Products", icon: Package, tone: "violet" },
  { id: "top_categories", label: "By Categories", icon: FolderTree, tone: "rose" },
  { id: "inventory", label: "Inventory", icon: Boxes, tone: "teal" },
  { id: "refunds_cancelled", label: "Refunds / Cancelled Orders", icon: RotateCcw, tone: "rose" },
  { id: "cashiers", label: "By Cashiers", icon: Users, tone: "sky" },
  { id: "offers", label: "Discount Performance", icon: BadgePercent, tone: "amber" },
  { id: "tax", label: "Tax Breakdown", icon: Percent, tone: "indigo" },
]
const CHIP = {
  emerald: "from-emerald-500 to-emerald-600 shadow-emerald-500/30",
  teal: "from-teal-500 to-teal-600 shadow-teal-500/30",
  indigo: "from-indigo-500 to-indigo-600 shadow-indigo-500/30",
  amber: "from-amber-400 to-amber-500 shadow-amber-500/30",
  sky: "from-sky-500 to-sky-600 shadow-sky-500/30",
  violet: "from-violet-500 to-violet-600 shadow-violet-500/30",
  rose: "from-rose-500 to-rose-600 shadow-rose-500/30",
}
const CARD_BG = {
  emerald: "from-emerald-50", teal: "from-teal-50", indigo: "from-indigo-50", amber: "from-amber-50", sky: "from-sky-50", violet: "from-violet-50", rose: "from-rose-50",
}

const ymd = (date) => date.toISOString().slice(0, 10)
function defaultRange() {
  const to = new Date()
  const from = new Date()
  from.setDate(from.getDate() - 6)
  return { from: ymd(from), to: ymd(to) }
}

/** The dates (in the URL, so a section page keeps them) and the dashboard location. */
function useReportParams() {
  const [search, setSearch] = useSearchParams()
  const fallback = defaultRange()
  const from = search.get("from") || fallback.from
  const to = search.get("to") || fallback.to
  const setDates = (next) => {
    const copy = new URLSearchParams(search)
    for (const [key, value] of Object.entries(next)) value ? copy.set(key, value) : copy.delete(key)
    setSearch(copy, { replace: true })
  }
  const locations = search.get("locations") || "all"
  const query = { from, to, locations }
  return { from, to, locations, setDates, query, urlParams: search, search: `?from=${from}&to=${to}${locations !== "all" ? `&locations=${locations}` : ""}` }
}

// ---------------------------------------------------------------- the section filters (from the API)

/** Sent with every section (endpoint docs: common parameters). */
const COMMON_FILTERS = [{ name: "channel", label: "Channel", type: "enum", values: ["pos", "web"] }]
const LOOKUP_PATH = {
  staff: "/api/v1/staff",
  category: "/api/v1/categories/lists",
  supplier: "/api/v1/suppliers",
  batch: "/api/v1/batches",
  device: "/api/v1/devices",
}
const LOOKUP_LABEL = {
  staff: (row) => `${row.name}${row.role ? ` (${String(row.role).replace("_", " ")})` : ""}`,
  category: (row) => row.name,
  supplier: (row) => row.name,
  batch: (row) => `Batch #${row.id}${row.staff?.name ? ` · ${row.staff.name}` : ""}${row.status ? ` · ${row.status}` : ""}`,
  device: (row) => `${row.name || row.device_id || "Device"} #${row.id}`,
}
const optionLabel = (value) => ({ pos: "POS", web: "Web", cod: "COD", ok: "OK", true: "Yes", false: "No" })[value] || String(value).replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())

/** The lists a section's filters pick from (staff, categories, suppliers, batches, devices), loaded only when needed. */
function useLookups(kinds) {
  const out = {}
  for (const kind of Object.keys(LOOKUP_PATH)) {
    // The kinds are a fixed list, so the hooks always run in the same order.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const query = useApiList(LOOKUP_PATH[kind], { limit: 200 }, { enabled: kinds.includes(kind) })
    out[kind] = (query.data?.rows || []).map((row) => ({ value: String(row.id), label: LOOKUP_LABEL[kind](row) }))
  }
  return out
}

/** An API filter ({ name, label, type, values?, kind? }) as a FilterDrawer filter. */
function drawerFilter(spec, lookups) {
  const base = { key: spec.name, label: spec.label }
  const options = (values) => values.map((value) => ({ value: String(value), label: optionLabel(value) }))
  if (spec.type === "enum") return { ...base, type: "select", options: options(spec.values || []) }
  if (spec.type === "enums") return { ...base, type: "multi", options: options(spec.values || []) }
  if (spec.type === "boolean") return { ...base, type: "select", options: options(["true", "false"]) }
  if ((spec.type === "ref" || spec.type === "refs") && lookups[spec.kind]) return { ...base, type: spec.type === "refs" ? "multi" : "select", options: lookups[spec.kind] }
  if (spec.type === "number") return { ...base, type: "number" }
  return { ...base, type: "text", placeholder: spec.type === "ref" || spec.type === "refs" ? "Its number" : "" }
}

/** Locations: all, or one or several (locations=1,2). A store admin picks them here; a manager sees their own. */
function LocationPicker({ value, setDates }) {
  const { user } = useAuth()
  const admin = user?.role === "store_admin"
  const list = useApiList("/api/v1/locations/lists", { limit: 200 }, { enabled: admin })
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (!ref.current?.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => event.key === "Escape" && setOpen(false)
    document.addEventListener("mousedown", close)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", close)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])
  if (!admin) return null
  const rows = list.data?.rows || []
  const picked = value === "all" ? [] : String(value).split(",").filter(Boolean)
  const save = (next) => setDates({ locations: next.length ? next.join(",") : null })
  const toggle = (id) => save(picked.includes(id) ? picked.filter((item) => item !== id) : [...picked, id])
  const label = !picked.length ? "All locations" : picked.length === 1 ? rows.find((row) => String(row.id) === picked[0])?.name || `Location ${picked[0]}` : `${picked.length} locations`
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-brand-300"
      >
        <MapPin className="h-4 w-4 text-brand-600" aria-hidden="true" />
        <span className="max-w-[12rem] truncate">{label}</span>
        <ChevronDown className={`h-4 w-4 text-slate-400 transition ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open ? (
        <div className="absolute left-0 top-full z-40 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl bg-white p-1.5 shadow-[0_24px_48px_-20px_rgba(6,78,59,0.45)] ring-1 ring-slate-200">
          <button type="button" onClick={() => save([])} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-semibold text-slate-700 hover:bg-brand-50">
            All locations
            {!picked.length ? <Check className="h-4 w-4 text-brand-600" aria-hidden="true" /> : null}
          </button>
          <div className="my-1 h-px bg-slate-100" />
          <div className="max-h-64 overflow-y-auto">
            {rows.map((row) => {
              const id = String(row.id)
              const on = picked.includes(id)
              return (
                <button key={id} type="button" onClick={() => toggle(id)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-slate-700 hover:bg-brand-50">
                  <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white"}`}>
                    {on ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{row.name}</span>
                  <span className="text-xs font-semibold text-slate-400">#{row.id}</span>
                </button>
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** The report tools under the header: locations and dates on the left, filters and export on the right. */
function ReportToolbar({ left, right = null }) {
  return (
    <div className="relative z-[2] flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-sm">
      <div className="flex min-w-0 flex-wrap items-center gap-2">{left}</div>
      {right ? <div className="flex flex-wrap items-center gap-2">{right}</div> : null}
    </div>
  )
}

const locationText = (location) => (location === "all" || !location ? "All locations" : Array.isArray(location) ? location.map((row) => row.name).join(", ") : location.name || "Location")

/** Every list of a section in full (limit=all) as export tables: the summary first. */
async function sectionExport(section, label, query) {
  const json = await apiGet(withQuery(`/api/v1/reporting/${section}`, { ...query, limit: "all" }), { auth: true })
  const data = json?.data || {}
  const tables = data.summary ? sectionToTables(`${label} summary`, data.summary) : []
  for (const [name, table] of Object.entries(data.tables || {})) tables.push(...rowsToTables(name, table?.rows || []))
  return tables
}

function DateBar({ from, to, setDates }) {
  const presets = [
    ["Today", 0],
    ["7 days", 6],
    ["30 days", 29],
    ["90 days", 89],
  ]
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex h-11 w-full items-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm sm:inline-flex sm:w-auto">
        {presets.map(([label, days]) => {
          const start = new Date()
          start.setDate(start.getDate() - days)
          const value = { from: ymd(start), to: ymd(new Date()) }
          const active = value.from === from && value.to === to
          return (
            <button key={label} type="button" onClick={() => setDates(value)} className={["flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition sm:flex-none", active ? "bg-gradient-to-b from-brand-600 to-brand-700 text-white" : "text-slate-600 hover:bg-brand-50"].join(" ")}>
              {label}
            </button>
          )
        })}
      </div>
      <label className="flex h-11 w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm shadow-sm sm:inline-flex sm:w-auto">
        <CalendarRange className="h-4 w-4 text-brand-700" aria-hidden="true" />
        <input type="date" value={from} max={to} onChange={(event) => setDates({ from: event.target.value })} className="w-0 min-w-0 flex-1 bg-transparent text-sm font-medium text-slate-800 outline-none sm:w-[8.5rem] sm:flex-none" aria-label="From" />
        <span className="text-slate-400">→</span>
        <input type="date" value={to} min={from} onChange={(event) => setDates({ to: event.target.value })} className="w-0 min-w-0 flex-1 bg-transparent text-sm font-medium text-slate-800 outline-none sm:w-[8.5rem] sm:flex-none" aria-label="To" />
      </label>
    </div>
  )
}

// ---------------------------------------------------------------- the section cards

export function ReportsHomePage() {
  const { from, to, locations, setDates, query, search } = useReportParams()
  const overview = useApiOne("/api/v1/reporting", query)
  const cards = new Map((overview.data?.data?.cards || []).map((card) => [card.id, card]))
  const plan = overview.data?.data?.plan
  return (
    <section className="space-y-5">
      <PageHeader
        section="Reporting"
        title="Reports"
        description={`Pick a report. ${plan?.name ? `Your plan: ${plan.name} (${plan.reporting_level} reporting).` : ""}`}
      />
      <ReportToolbar left={<><LocationPicker value={locations} setDates={setDates} /><DateBar from={from} to={to} setDates={setDates} /></>} />
      <div className="stagger grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {REPORT_SECTIONS.map((section) => {
          const card = cards.get(section.id)
          const locked = card ? card.locked === true || card.available === false : false
          const Icon = section.icon
          return (
            <Link
              key={section.id}
              to={`/reports/${section.id}${search}`}
              className={`group relative overflow-hidden rounded-[22px] bg-gradient-to-br ${CARD_BG[section.tone]} to-white p-5 ring-1 ring-slate-200/80 transition duration-200 hover:-translate-y-1 hover:shadow-[0_22px_40px_-24px_rgba(6,78,59,0.45)] hover:ring-brand-200`}
            >
              <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/60 blur-2xl transition group-hover:scale-125" aria-hidden="true" />
              <div className="relative flex items-start justify-between gap-3">
                <span className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${CHIP[section.tone]}`}>
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                {locked ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-bold text-white"><Lock className="h-3 w-3" /> Upgrade</span>
                ) : card?.level ? (
                  <span className="rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-bold capitalize text-slate-600 ring-1 ring-slate-200">{card.level}</span>
                ) : null}
              </div>
              <h3 className="relative mt-4 text-lg font-extrabold text-slate-950">{section.label}</h3>
              <p className="relative mt-1 line-clamp-2 min-h-10 text-sm text-slate-600">{card?.about || " "}</p>
              <span className="relative mt-4 inline-flex items-center gap-1 text-sm font-bold text-brand-700 transition group-hover:gap-2">Open report →</span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- one section, exactly as the API gives it

const MONEY_KEY = /(sales|amount|discount|tax|refund|net|collected|cost|profit|price|cash|value|total|surcharge|expected|counted|variance|udhaar|credit|revenue|lost|gross|payments|purchases|balance|shipping|paid|owed)/i
const NOT_MONEY = /(orders|items|units|count|qty|quantity|days|hours|number|percent|rate|shown|level|id$|_id$|^id$)/i
const DATE_KEY = /(_at$|date|^day$|opened|closed)/i
const prettyKey = (key) => String(key).replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())

/** The single values of a section that are counts (never money), by section. */
const COUNT_KEYS = {
  refunds_cancelled: ["refunds", "complete_refunds", "partial_refunds", "voided_orders", "cancelled_orders"],
  offers: ["discounts", "orders_discounted"],
  payments: ["methods", "transactions"],
  sessions: ["sessions", "on_duty_now"],
}

function formatValue(key, value, row = null, counts = []) {
  if (value === null || value === undefined || value === "") return <span className="text-slate-400">—</span>
  if (typeof value === "number" && counts.includes(key)) return formatNumber(value)
  // A discount / surcharge value is a % when its type is percentage.
  if (typeof value === "number" && row && (key === "value" || key === "surcharge_value")) {
    const type = key === "value" ? row.type : row.surcharge_type
    return type === "percentage" ? `${formatNumber(value)}%` : money(value)
  }
  if (typeof value === "boolean") return <Badge value={value ? "yes" : "no"} />
  if (Array.isArray(value)) return value.map((entry) => (typeof entry === "object" ? Object.values(entry).join(" ") : entry)).join(", ")
  if (typeof value === "object") return Object.entries(value).map(([k, v]) => `${prettyKey(k)}: ${typeof v === "number" ? formatNumber(v) : v ?? "—"}`).join(" · ")
  if (typeof value === "number") {
    if (/percent|margin|rate|share/i.test(key)) return `${formatNumber(value)}%`
    if (MONEY_KEY.test(key) && !NOT_MONEY.test(key)) return money(value)
    return formatNumber(value)
  }
  if (DATE_KEY.test(key) && !Number.isNaN(Date.parse(value)) && String(value).length > 9) return String(value).length === 10 ? value : formatDateTime(value)
  if (/status|type|method|channel|level/i.test(key)) return <Badge value={value} />
  return String(value)
}

/** The summary: every number as a KPI card; a nested group (e.g. taxes) as its own small card. */
function Summary({ summary, counts = [] }) {
  const tones = ["emerald", "sky", "amber", "violet", "rose", "teal", "indigo"]
  const flat = Object.entries(summary || {}).filter(([, value]) => typeof value !== "object" || value === null)
  const groups = Object.entries(summary || {}).filter(([, value]) => value && typeof value === "object" && !Array.isArray(value))
  return (
    <div className="space-y-4">
      {flat.length ? (
        <div className="stagger grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
          {flat.map(([key, value], index) => (
            <KpiCard key={key} label={prettyKey(key)} value={typeof value === "number" ? formatValue(key, value, null, counts) : String(value ?? "—")} tone={tones[index % tones.length]} />
          ))}
        </div>
      ) : null}
      {groups.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groups.map(([key, value]) => (
            <DetailCard key={key} title={prettyKey(key)} bodyClassName="p-4">
              <dl className="divide-y divide-slate-100">
                {Object.entries(value).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-4 py-2 text-sm">
                    <dt className="text-slate-600">{prettyKey(k)}</dt>
                    <dd className="font-bold tabular-nums text-slate-900">{formatValue(`${key}_${k}`, v)}</dd>
                  </div>
                ))}
              </dl>
            </DetailCard>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function ReportTable({ name, table, onPage, titled = false }) {
  const rows = table?.rows || []
  const keys = useMemo(() => [...new Set(rows.flatMap((row) => Object.keys(row)))], [rows])
  const pagination = table?.pagination
  return (
    <DetailCard title={titled ? prettyKey(name) : null} bodyClassName="p-0">
      {rows.length ? (
        <div className="max-h-[65vh] overflow-auto">
          <table className="ui-table w-full text-left text-sm">
            <thead>
              <tr>
                {keys.map((key) => (
                  <th key={key} className={rows.some((row) => typeof row[key] === "number") ? "text-right" : ""}>{prettyKey(key)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {keys.map((key) => (
                    <td key={key} className={typeof row[key] === "number" ? "text-right font-medium tabular-nums text-slate-900" : "text-slate-700"}>{formatValue(key, row[key], row)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-5 py-10 text-center text-sm text-slate-500">Nothing in these dates.</p>
      )}
      {pagination && pagination.total_pages > 1 ? (
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-[#f7fbf9] px-5 py-3 text-sm">
          <span className="text-slate-600">Page {pagination.page} of {pagination.total_pages} · {pagination.total} in all</span>
          <span className="flex gap-2">
            <button type="button" disabled={pagination.page <= 1} onClick={() => onPage(name, pagination.page - 1)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold disabled:opacity-40">Previous</button>
            <button type="button" disabled={pagination.page >= pagination.total_pages} onClick={() => onPage(name, pagination.page + 1)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold disabled:opacity-40">Next</button>
          </span>
        </div>
      ) : null}
    </DetailCard>
  )
}

export function ReportSectionPage() {
  const { section } = useParams()
  const navigate = useNavigate()
  const { from, to, locations, setDates, query: baseQuery, urlParams, search } = useReportParams()
  const [paging, setPaging] = useState({ table: null, page: 1 })
  const [drawer, setDrawer] = useState(false)
  const meta = REPORT_SECTIONS.find((row) => row.id === section)
  // The section's filters, as the API lists them (GET /reporting → cards[].filters), plus the common ones.
  const overview = useApiOne("/api/v1/reporting", baseQuery)
  const specs = [...((overview.data?.data?.cards || []).find((card) => card.id === section)?.filters || []), ...COMMON_FILTERS]
  const lookups = useLookups(specs.filter((spec) => spec.kind).map((spec) => spec.kind))
  const filters = specs.map((spec) => drawerFilter(spec, lookups))
  const multi = new Set(filters.filter((filter) => filter.type === "multi").map((filter) => filter.key))
  const values = Object.fromEntries(
    filters.map((filter) => [filter.key, urlParams.get(filter.key)]).filter(([, value]) => value).map(([key, value]) => [key, multi.has(key) ? value.split(",") : value])
  )
  const applied = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, Array.isArray(value) ? value.join(",") : value]))
  const query = { ...baseQuery, ...applied }
  const chips = filterChips(filters, values)
  const applyFilters = (next) => {
    setPaging({ table: null, page: 1 })
    setDates(Object.fromEntries(filters.map((filter) => {
      const value = next[filter.key]
      return [filter.key, Array.isArray(value) ? value.join(",") || null : value || null]
    })))
  }
  const reply = useApiOne(`/api/v1/reporting/${section}`, { ...query, ...(paging.table ? { table: paging.table, page: paging.page } : {}) })
  const data = reply.data?.data
  const Icon = meta?.icon || BarChart3
  return (
    <section className="space-y-5">
      <PageHeader
        back={<BackLink to={`/reports${search}`} label="Reports" />}
        section="Reporting"
        title={
          <span className="inline-flex items-center gap-3">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md ${CHIP[meta?.tone || "emerald"]}`}>
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            {meta?.label || data?.label || section}
          </span>
        }
        description={data ? `${data.from} → ${data.to} · ${locationText(data.location)}` : null}
        actions={
          <>
            <button
              type="button"
              onClick={() => setDrawer(true)}
              disabled={!filters.length}
              className={[
                "inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold shadow-sm transition disabled:opacity-50",
                chips.length ? "border-brand-700 bg-gradient-to-b from-brand-600 to-brand-700 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-brand-300",
              ].join(" ")}
            >
              <ListFilter className="h-4 w-4" aria-hidden="true" />
              Filters
              {chips.length ? <span className="rounded-full bg-white/90 px-1.5 text-xs font-bold text-brand-800">{chips.length}</span> : null}
            </button>
            <ExportButton name={`report-${section}`} disabled={!data} getTables={() => sectionExport(section, meta?.label || section, query)} />
          </>
        }
      />
      <ReportToolbar
        left={
          <>
            <LocationPicker value={locations} setDates={setDates} />
            <DateBar from={from} to={to} setDates={setDates} />
          </>
        }
      />
      <FilterDrawer open={drawer} onClose={() => setDrawer(false)} title={`${meta?.label || "Report"} filters`} filters={filters} values={values} onApply={applyFilters} />
      {chips.length ? (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <span key={chip.id} className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 py-1 pl-3 pr-1.5 text-sm font-semibold text-brand-800 ring-1 ring-inset ring-brand-200">
              {chip.label}
              <button type="button" onClick={() => applyFilters({ ...values, ...Object.fromEntries(chip.clear.map((key) => [key, null])) })} aria-label={`Remove ${chip.label}`} className="rounded-full p-0.5 text-brand-700 transition hover:bg-brand-100">
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
          <button type="button" onClick={() => applyFilters({})} className="text-sm font-semibold text-slate-500 underline-offset-2 hover:text-brand-800 hover:underline">Clear all</button>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {REPORT_SECTIONS.map((row) => (
          <button key={row.id} type="button" onClick={() => { setPaging({ table: null, page: 1 }); navigate(`/reports/${row.id}${search}`) }} className={["whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition", row.id === section ? "bg-brand-700 text-white shadow" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-brand-50"].join(" ")}>
            {row.label}
          </button>
        ))}
      </div>
      {reply.isPending ? (
        <div className="flex justify-center py-20"><Spinner size={30} /></div>
      ) : reply.error ? (
        <div className="card fade-up flex flex-col items-center gap-3 px-6 py-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700"><Lock className="h-6 w-6" /></span>
          <p className="max-w-lg text-sm font-medium text-slate-700">{reply.error.message}</p>
        </div>
      ) : (
        <>
          <Summary summary={data?.summary} counts={COUNT_KEYS[section] || []} />
          {Object.entries(data?.tables || {}).map(([name, table], _index, all) => (
            <ReportTable key={name} name={name} table={table} titled={all.length > 1} onPage={(tableName, page) => setPaging({ table: tableName, page })} />
          ))}
        </>
      )}
    </section>
  )
}

import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useParams, useSearchParams } from "react-router-dom"
import {
  ArrowLeftRight, ArrowRight, BadgePercent, BarChart3, Boxes, Check, ChevronDown, Clock, CreditCard, Flame, FolderTree, Handshake, Hourglass, Layers, Lock, MapPin,
  Package, PackageX, Percent, RotateCcw, Search, TrendingUp, TriangleAlert, UserCircle, Users, Wallet,
} from "lucide-react"
import { useApiList, useApiOne } from "../../lib/apiList.js"
import { apiGet, withQuery } from "../../lib/http.js"
import { rowsToTables, sectionToTables } from "../../lib/exportFile.js"
import { useAuth } from "../../auth/AuthContext.jsx"
import { ExportButton } from "../../ui/ExportButton.jsx"
import { FilterDrawer, filterChips } from "../../ui/FilterDrawer.jsx"
import { rangeProblem } from "../../lib/dateRange.js"
import { DateFilter, FilterBar, Popover, QuickFilter } from "../../ui/FilterBar.jsx"
import { PageHeader, KpiCard } from "../../ui/PageHeader.jsx"
import { BackLink, DetailCard } from "../../ui/Detail.jsx"
import { Spinner } from "../../ui/Spinner.jsx"
import { Badge, MethodBadge, money } from "../../ui/cells.jsx"
import { formatNumber } from "../../ui/Currency.jsx"
import { formatDateTime } from "../../ui/format.js"
import { methodLabel, taxRate } from "../../ui/taxText.js"
import { sectionVisuals } from "./reportVisuals.jsx"

/** The reports the dashboard shows, by group (in this order), with their API id, icon and colour. */
const REPORT_GROUPS = [
  {
    title: "Sales",
    icon: TrendingUp,
    reports: [
      { id: "sales", label: "Sales Summary", icon: TrendingUp, tone: "emerald" },
      { id: "top_products", label: "By Products", icon: Package, tone: "violet" },
      { id: "top_categories", label: "By Categories", icon: FolderTree, tone: "rose" },
      { id: "locations", label: "By Location", icon: MapPin, tone: "sky" },
      { id: "comparison", label: "Period Comparison", icon: ArrowLeftRight, tone: "blue" },
      { id: "peak_hours", label: "Peak Hours", icon: Flame, tone: "amber" },
      { id: "offers", label: "Discount Performance", icon: BadgePercent, tone: "amber" },
      { id: "refunds_cancelled", label: "Refunds / Cancelled", icon: RotateCcw, tone: "rose" },
    ],
  },
  {
    title: "Money",
    icon: Wallet,
    reports: [
      { id: "profit", label: "Profit & Margin", icon: BarChart3, tone: "teal" },
      { id: "payments", label: "Payments", icon: CreditCard, tone: "blue" },
      { id: "batches", label: "Z-Reports", icon: Layers, tone: "amber" },
      { id: "variance", label: "Variance & Losses", icon: TriangleAlert, tone: "rose" },
      { id: "tax", label: "Tax Breakdown", icon: Percent, tone: "blue" },
    ],
  },
  {
    title: "Stock",
    icon: Boxes,
    reports: [
      { id: "inventory", label: "Inventory", icon: Boxes, tone: "teal" },
      { id: "forecast", label: "Stock Forecast", icon: Hourglass, tone: "sky" },
      { id: "dead_stock", label: "Dead Stock", icon: PackageX, tone: "rose" },
      { id: "suppliers", label: "Suppliers", icon: Handshake, tone: "violet" },
    ],
  },
  {
    title: "People",
    icon: Users,
    reports: [
      { id: "cashiers", label: "By Cashiers", icon: Users, tone: "sky" },
      { id: "sessions", label: "Sessions History", icon: Clock, tone: "sky" },
      { id: "customers", label: "Customers", icon: UserCircle, tone: "emerald" },
    ],
  },
]
const REPORT_SECTIONS = REPORT_GROUPS.flatMap((group) => group.reports)

/** The groups with the reports this user has (a manager has no By Location); all of them until the API has answered. */
const groupsFor = (cards) => (cards?.length ? REPORT_GROUPS.map((group) => ({ ...group, reports: group.reports.filter((row) => cards.some((card) => card.id === row.id)) })) : REPORT_GROUPS)
const ICON_TINT = {
  emerald: "bg-emerald-50 text-emerald-700",
  teal: "bg-teal-50 text-teal-700",
  blue: "bg-blue-50 text-blue-700",
  amber: "bg-amber-50 text-amber-700",
  sky: "bg-sky-50 text-sky-700",
  violet: "bg-violet-50 text-violet-700",
  rose: "bg-rose-50 text-rose-700",
}
const LEVEL_LABEL = { basic: "Basic", standard: "Standard", advanced: "Advanced" }

// ---------------------------------------------------------------- dates, locations, channel (in the URL)

const pad2 = (n) => String(n).padStart(2, "0")
const ymd = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
const dayOf = (text) => new Date(`${text}T00:00:00`)
function defaultRange() {
  const to = new Date()
  const from = new Date()
  from.setDate(from.getDate() - 6)
  return { from: ymd(from), to: ymd(to) }
}
const longDate = (text) => dayOf(text).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })

/** The dates, locations and channel (in the URL, so a report page keeps them). */
function useReportParams() {
  const [search, setSearch] = useSearchParams()
  const fallback = defaultRange()
  // Dates of a link that make no range are not sent: the last 7 days are shown, and the page says so.
  const sent = { from: search.get("from") || fallback.from, to: search.get("to") || fallback.to }
  const dateProblem = rangeProblem(sent.from, sent.to)
  const { from, to } = dateProblem ? fallback : sent
  const setDates = (next) => {
    const copy = new URLSearchParams(search)
    for (const [key, value] of Object.entries(next)) value ? copy.set(key, value) : copy.delete(key)
    setSearch(copy, { replace: true })
  }
  const locations = search.get("locations") || "all"
  const channel = search.get("channel") || ""
  const query = { from, to, locations, ...(channel ? { channel } : {}) }
  const keep = `?from=${from}&to=${to}${locations !== "all" ? `&locations=${locations}` : ""}${channel ? `&channel=${channel}` : ""}`
  return { from, to, dateProblem, locations, channel, setDates, query, urlParams: search, search: keep }
}

/** Locations: all, or one or several (locations=1,2). A store admin picks them; a manager sees their own. */
function LocationPicker({ value, setDates }) {
  const { user } = useAuth()
  const admin = user?.role === "store_admin"
  const list = useApiList("/api/v1/locations/lists", { limit: 200 }, { enabled: admin })
  if (!admin) return null
  const rows = list.data?.rows || []
  const picked = value === "all" ? [] : String(value).split(",").filter(Boolean)
  const save = (next) => setDates({ locations: next.length ? next.join(",") : null })
  const label = !picked.length
    ? `All locations${rows.length ? ` (${rows.length})` : ""}`
    : picked.length === 1
      ? rows.find((row) => String(row.id) === picked[0])?.name || `Location ${picked[0]}`
      : `${picked.length} locations`
  return (
    <Popover
      width="w-72"
      button={({ open, toggle }) => (
        <button type="button" onClick={toggle} aria-expanded={open} className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm transition ${picked.length ? "border-brand-300 bg-brand-50 text-brand-800" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
          <MapPin className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <span className="max-w-[13rem] truncate font-medium">{label}</span>
          <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      )}
    >
      {() => (
        <div>
          <button type="button" onClick={() => save([])} className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50">
            All locations
            {!picked.length ? <Check className="h-4 w-4 text-brand-700" aria-hidden="true" /> : null}
          </button>
          <div className="my-1 h-px bg-slate-100" />
          <div className="max-h-64 overflow-y-auto">
            {rows.map((row) => {
              const id = String(row.id)
              const on = picked.includes(id)
              return (
                <button key={id} type="button" onClick={() => save(on ? picked.filter((item) => item !== id) : [...picked, id])} className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50">
                  <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white"}`}>
                    {on ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{row.name}</span>
                  <span className="text-xs text-slate-400">#{row.id}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </Popover>
  )
}

const CHANNEL_FILTER = { key: "channel", label: "Channel", type: "select", options: [{ value: "pos", label: "POS" }, { value: "web", label: "Web" }] }
/** The report tools: locations, channel and the date range — one row. */
function ReportToolbar({ params, withChannel = true }) {
  const { from, to, dateProblem, locations, channel, setDates } = params
  return (
    <div className="flex flex-wrap items-center gap-2">
      <LocationPicker value={locations} setDates={setDates} />
      {withChannel ? <QuickFilter filter={{ ...CHANNEL_FILTER, label: "Channel" }} options={CHANNEL_FILTER.options} value={channel} onChange={(next) => setDates({ channel: next || null })} /> : null}
      <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
        <DateFilter label="Range" from={from} to={to} onChange={(next) => setDates({ from: next.from || null, to: next.to || null })} />
      </div>
      {dateProblem ? <p role="alert" className="w-full rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{dateProblem}. The last 7 days are shown instead.</p> : null}
    </div>
  )
}

const locationText = (location) => (location === "all" || !location ? "All locations" : Array.isArray(location) ? location.map((row) => row.name).join(", ") : location.name || "Location")

// ---------------------------------------------------------------- the reports home

export function ReportsHomePage() {
  // The dates and locations are picked inside a report; one opened from here keeps those of the report before it.
  const { search } = useReportParams()
  const overview = useApiOne("/api/v1/reporting", {})
  const [find, setFind] = useState("")

  const plan = overview.data?.data?.plan
  const cards = new Map((overview.data?.data?.cards || []).map((card) => [card.id, card]))

  const mine = groupsFor(overview.data?.data?.cards)
  const library = mine
    .map((group) => ({
      ...group,
      reports: group.reports.filter((section) => `${section.label} ${group.title} ${cards.get(section.id)?.about || ""}`.toLowerCase().includes(find.trim().toLowerCase())),
    }))
    .filter((group) => group.reports.length)

  return (
    <section className="space-y-5">
      <PageHeader
        title="Reports"
        badge={plan?.name ? <span className="rounded-full bg-brand-100 px-2.5 py-1 text-xs font-bold text-brand-700">Plan: {plan.name}</span> : null}
        description="Sales, tax, payments, till batches and stock."
      />

      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              Report library
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">{mine.reduce((total, group) => total + group.reports.length, 0)} available</span>
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">Open a report to pick its dates, locations and channel.</p>
          </div>
          <label className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={find} onChange={(event) => setFind(event.target.value)} placeholder="Find a report…" className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none placeholder:text-slate-400 hover:border-brand-300 focus:border-brand-400" />
          </label>
        </div>
        {library.map((group) => (
          <div key={group.title} className="space-y-3 pt-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <group.icon className="h-4 w-4 text-slate-500" aria-hidden="true" /> {group.title}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {group.reports.map((section) => {
                const card = cards.get(section.id)
                const locked = card ? card.locked === true : false
                const Icon = section.icon
                return (
                  <Link
                    key={section.id}
                    to={`/reports/${section.id}${search}`}
                    className={`group flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:border-brand-300 hover:shadow-[0_8px_20px_-12px_rgba(16,24,40,0.2)] ${locked ? "opacity-75" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${ICON_TINT[section.tone]}`}>
                        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                      </span>
                      {locked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600"><Lock className="h-3 w-3" /> {LEVEL_LABEL[card.level]}</span>
                      ) : card?.level ? (
                        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${card.level === "basic" ? "bg-slate-100 text-slate-600" : "bg-brand-100 text-brand-700"}`}>{LEVEL_LABEL[card.level]}</span>
                      ) : null}
                    </div>
                    <h4 className="mt-3 text-sm font-semibold text-slate-900">{section.label}</h4>
                    <p className="mt-1 line-clamp-2 min-h-10 text-sm text-slate-500">{card?.about || " "}</p>
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                      <span className="text-slate-400">{locked ? "Upgrade to open" : `${LEVEL_LABEL[card?.level] || ""} report`}</span>
                      <span className="inline-flex items-center gap-1 font-medium text-brand-700 transition group-hover:gap-1.5">
                        Open report <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
        {!library.length ? <p className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center text-sm text-slate-500">No report matches “{find}”.</p> : null}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- one report, exactly as the API gives it

/** Sent with every report (endpoint docs: common parameters); the channel sits in the toolbar. */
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
  device: (row) => `#${row.id}`,
}
const optionLabel = (value) => ({ pos: "POS", web: "Web", cod: "COD", ok: "OK", true: "Yes", false: "No" })[value] || String(value).replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())

/** The lists a report's filters pick from (staff, categories, suppliers, batches, devices), loaded only when needed. */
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

/** An API filter ({ name, label, type, values?, kind? }) as a filter of the bar / drawer. */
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

/** What each payment method was charged of a tax: "Cash 15%: Rs 120 · Card 8%: Rs 16". */
const byMethodText = (row) =>
  (row.by_method || []).map((part) => `${methodLabel(part.method)}${part.rate == null ? "" : ` ${taxRate(row.type, part.rate)}`}: ${money(part.tax_collected)}`).join(" · ")

/** The old payment surcharge: its columns and cards show only when there was one in these dates. */
const isOldSurcharge = (key) => /surcharge|^payments_tax$/.test(key)

/** Every list of a report in full (limit=all) as export tables: the summary first. */
async function sectionExport(section, label, query) {
  const json = await apiGet(withQuery(`/api/v1/reporting/${section}`, { ...query, limit: "all" }), { auth: true })
  const data = json?.data || {}
  const tables = data.summary ? sectionToTables(`${label} summary`, data.summary) : []
  for (const [name, table] of Object.entries(data.tables || {})) tables.push(...rowsToTables(name, (table?.rows || []).map((row) => (Array.isArray(row.by_method) ? { ...row, by_method: byMethodText(row) } : row))))
  return tables
}

const MONEY_KEY = /(sales|amount|discount|tax|refund|net|collected|cost|profit|price|cash|value|total|surcharge|expected|counted|variance|udhaar|credit|revenue|lost|gross|payments|purchases|balance|shipping|paid|owed)/i
// A count, not money: judged on the key's last word (items_discounts is money, refunded_items a count).
const NOT_MONEY_WORDS = new Set(["orders", "items", "units", "count", "qty", "quantity", "days", "hours", "number", "percent", "rate", "shown", "level", "id", "sold", "lines", "products", "sessions", "methods", "transactions", "refunds_count"])
const NOT_MONEY = { test: (key) => NOT_MONEY_WORDS.has(String(key).toLowerCase().split("_").pop()) || /_id$/i.test(key) }
const DATE_KEY = /(_at$|date|^day$|opened|closed)/i
const NEGATIVE_GOOD = /(variance)/i
const prettyKey = (key) => {
  const text = String(key).replaceAll("_", " ")
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** The single values of a report that are counts (never money), by report. */
const COUNT_KEYS = {
  refunds_cancelled: ["refunds", "complete_refunds", "partial_refunds", "voided_orders", "cancelled_orders"],
  offers: ["discounts", "orders_discounted"],
  payments: ["methods", "transactions"],
  sessions: ["sessions", "on_duty_now"],
  variance: ["batches_with_variance"],
}

// ---- badges: every column that holds one of a few fixed words (role, status, type, method, level, channel)
const BADGE_KEY = /(^|_)(role|status|type|method|channel|level)$/i
// A reason is a badge when it is one of the stock reasons; one typed by the cashier stays text.
const LOSS_REASONS = new Set(["damage", "theft", "expiry", "waste"])
/** Colours of the words only the reports use (the others: statusTone in ui/Pill.jsx). */
const BADGE_TONE = {
  on_duty: "emerald", clocked_out: "zinc", no_sales: "zinc", none: "zinc", expiry: "amber",
  pack: "blue", loose: "cyan", weight: "violet",
  percentage: "sky", fixed: "indigo",
  store: "brand", category: "fuchsia", product: "blue", variant: "cyan", bulk: "amber", bundle: "violet", manual: "orange", order: "teal",
}
function ReportBadge({ name, value }) {
  const word = String(value).toLowerCase()
  if (/method/i.test(name)) return <MethodBadge method={word} />
  return <Badge value={word} tone={BADGE_TONE[word]}>{({ pos: "POS", ok: "OK" })[word]}</Badge>
}

function formatValue(key, value, row = null, counts = []) {
  if (value === null || value === undefined || value === "") return <span className="text-slate-400">—</span>
  if (typeof value === "number" && counts.includes(key)) return formatNumber(value)
  // A discount / surcharge value is a % when its type is percentage.
  if (typeof value === "number" && row && (key === "value" || key === "surcharge_value")) {
    const type = key === "value" ? row.type : row.surcharge_type
    return type === "percentage" ? `${formatNumber(value)}%` : money(value)
  }
  // Period Comparison: one row per figure, some of them counts.
  if (typeof value === "number" && row?.metric && ["current", "previous", "change"].includes(key)) return /^(orders|units)/i.test(row.metric) ? formatNumber(value) : money(value)
  if (key === "by_method" && row) return byMethodText(row) || <span className="text-slate-400">—</span>
  if (key === "rate" && row?.type === "fixed") return money(value)
  if (typeof value === "boolean") return <Badge value={value ? "yes" : "no"} tone={value ? "emerald" : "zinc"} />
  if (Array.isArray(value) && /methods$/i.test(key)) return value.length ? <span className="flex flex-wrap gap-1">{value.map((method) => <ReportBadge key={method} name="method" value={method} />)}</span> : <span className="text-slate-400">—</span>
  if (Array.isArray(value)) return value.map((entry) => (typeof entry === "object" ? Object.values(entry).join(" ") : entry)).join(", ")
  if (typeof value === "object") return Object.entries(value).map(([k, v]) => `${prettyKey(k)}: ${typeof v === "number" ? formatNumber(v) : v ?? "—"}`).join(" · ")
  if (typeof value === "number") {
    if (/percent|margin|rate|share/i.test(key)) return `${formatNumber(value)}%`
    if (MONEY_KEY.test(key) && !NOT_MONEY.test(key)) {
      // A variance: green over, red short.
      if (NEGATIVE_GOOD.test(key) && value !== 0) return <span className={value < 0 ? "text-red-600" : "text-brand-700"}>{money(value)}</span>
      return money(value)
    }
    return formatNumber(value)
  }
  if (DATE_KEY.test(key) && !Number.isNaN(Date.parse(value)) && String(value).length > 9) return String(value).length === 10 ? value : formatDateTime(value)
  if (BADGE_KEY.test(key) || (key === "reason" && LOSS_REASONS.has(value))) return <ReportBadge name={key} value={value} />
  return String(value)
}

/** The single values of a report as KPI cards (5 per row on wide screens). */
function Summary({ summary, counts = [], extra = [] }) {
  const tones = ["emerald", "sky", "amber", "violet", "rose", "teal", "indigo"]
  const flat = Object.entries(summary || {}).filter(([key, value]) => (typeof value !== "object" || value === null) && (!isOldSurcharge(key) || Number(value)))
  if (!flat.length && !extra.length) return null
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 2xl:grid-cols-5">
      {flat.map(([key, value], index) => (
        <KpiCard key={key} label={prettyKey(key)} value={typeof value === "number" ? formatValue(key, value, null, counts) : String(value ?? "—")} tone={tones[index % tones.length]} />
      ))}
      {extra.map((kpi) => (
        <KpiCard key={kpi.label} {...kpi} />
      ))}
    </div>
  )
}

/** The KPIs a section works out from its rows (when its summary has none). */
function KpiGrid({ items }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 2xl:grid-cols-5">
      {items.map((kpi) => (
        <KpiCard key={kpi.label} {...kpi} />
      ))}
    </div>
  )
}

/** A report's list: a clean table (heading only when the report has several lists) and its pages. */
function ReportTable({ name, table, onPage, titled = false }) {
  const rows = table?.rows || []
  const keys = useMemo(() => {
    const all = [...new Set(rows.flatMap((row) => Object.keys(row)))]
    return rows.some((row) => Number(row.surcharge) || row.surcharge_type) || !all.includes("surcharge") ? all : all.filter((key) => !isOldSurcharge(key) && key !== "is_active")
  }, [rows])
  const pagination = table?.pagination
  return (
    <DetailCard title={titled ? prettyKey(name) : null} bodyClassName="p-0">
      {rows.length ? (
        <div className="max-h-[68vh] overflow-auto">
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
                    <td key={key} className={typeof row[key] === "number" ? "text-right tabular-nums" : ""}>{formatValue(key, row[key], row)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-5 py-12 text-center text-sm text-slate-500">Nothing in these dates.</p>
      )}
      {pagination ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
          <span>
            Showing <span className="font-medium text-slate-900">{pagination.total ? (pagination.page - 1) * pagination.limit + 1 : 0}–{Math.min(pagination.page * pagination.limit, pagination.total)}</span> of{" "}
            <span className="font-medium text-slate-900">{formatNumber(pagination.total)}</span>
          </span>
          {pagination.total_pages > 1 ? (
            <span className="flex items-center gap-1">
              <button type="button" disabled={pagination.page <= 1} onClick={() => onPage(name, pagination.page - 1)} className="h-8 rounded-md px-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent">Previous</button>
              <span className="px-2 text-slate-900">{pagination.page} / {pagination.total_pages}</span>
              <button type="button" disabled={pagination.page >= pagination.total_pages} onClick={() => onPage(name, pagination.page + 1)} className="h-8 rounded-md px-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent">Next</button>
            </span>
          ) : null}
        </div>
      ) : null}
    </DetailCard>
  )
}

/** From one report to another, the dates and locations kept: the groups, and below them the reports of the chosen one. */
function ReportTabs({ current, search, cards, onPick }) {
  const groups = groupsFor(cards)
  const own = groups.find((group) => group.reports.some((row) => row.id === current))?.title
  const [picked, setPicked] = useState(null)
  const open = groups.find((group) => group.title === (picked || own)) || groups[0]
  const strip = useRef(null)
  // Another report is open: back to its group.
  useEffect(() => setPicked(null), [current])
  // On a small screen the open report is brought to the middle of the strip (the page itself does not move).
  useEffect(() => {
    const box = strip.current
    if (!box) return
    const tab = box.querySelector('[aria-current="page"]')
    box.scrollLeft = tab ? tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2 : 0
  }, [current, open.title])
  return (
    <nav aria-label="Reports" className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div role="group" aria-label="Report groups" className="grid grid-cols-4 border-b border-slate-200 bg-slate-50 sm:flex">
        {groups.map((group) => {
          const active = group.title === open.title
          return (
            <button
              key={group.title}
              type="button"
              aria-pressed={active}
              onClick={() => setPicked(group.title)}
              className={`-mb-px inline-flex min-h-11 items-center justify-center gap-2 border-b-2 px-2 text-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-400 sm:px-5 ${active ? "border-brand-700 font-semibold text-brand-700" : "border-transparent font-medium text-slate-600 hover:text-slate-900"}`}
            >
              <group.icon className="hidden h-4 w-4 sm:block" aria-hidden="true" />
              {group.title}
              <span className={`hidden rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums sm:inline ${active ? "bg-brand-100 text-brand-700" : "bg-slate-200 text-slate-600"}`}>{group.reports.length}</span>
            </button>
          )
        })}
      </div>
      <div ref={strip} className="relative flex gap-1.5 overflow-x-auto p-1.5 [scrollbar-width:thin] lg:flex-wrap lg:overflow-visible">
        {open.reports.map((row) => {
          const active = row.id === current
          const locked = cards?.find((card) => card.id === row.id)?.locked === true
          return (
            <Link
              key={row.id}
              to={`/reports/${row.id}${search}`}
              aria-current={active ? "page" : undefined}
              onClick={onPick}
              className={`flex min-h-11 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg py-1.5 pl-2 pr-3.5 text-sm font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-400 ${active ? "bg-brand-700 text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
            >
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${active ? "bg-snow/20 text-white" : ICON_TINT[row.tone]}`}>
                <row.icon className="h-4 w-4" aria-hidden="true" />
              </span>
              {row.label}
              {locked ? <Lock className={`h-3.5 w-3.5 shrink-0 ${active ? "text-white" : "text-slate-400"}`} aria-label="Not in your plan" /> : null}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

export function ReportSectionPage() {
  const { section } = useParams()
  const params = useReportParams()
  const { setDates, query: baseQuery, urlParams, search } = params
  const [paging, setPaging] = useState({ table: null, page: 1 })
  const [drawer, setDrawer] = useState(false)
  const meta = REPORT_SECTIONS.find((row) => row.id === section)
  // The report's own filters, as the API lists them (GET /reporting → cards[].filters).
  // Sales and Profit also chart the day-by-day trend (GET /reporting?with=trend).
  const withTrend = section === "sales" || section === "profit"
  const overview = useApiOne("/api/v1/reporting", withTrend ? { ...baseQuery, with: "trend" } : baseQuery)
  const card = (overview.data?.data?.cards || []).find((row) => row.id === section)
  const specs = card?.filters || []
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
  const reply = useApiOne(`/api/v1/reporting/${section}`, { ...query, ...(section === "peak_hours" ? { limit: 24 } : {}), ...(paging.table ? { table: paging.table, page: paging.page } : {}) })
  const data = reply.data?.data
  const visuals = data ? sectionVisuals(section, data, overview.data?.data?.trend || []) : { charts: [] }
  const Icon = meta?.icon || BarChart3
  return (
    <section className="space-y-5">
      <PageHeader
        back={<BackLink to={`/reports${search}`} label="All reports" />}
        title={
          <span className="inline-flex items-center gap-2.5">
            <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${ICON_TINT[meta?.tone || "emerald"]}`}>
              <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            {meta?.label || data?.label || section}
          </span>
        }
        badge={card?.level ? <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">{LEVEL_LABEL[card.level]}</span> : null}
        description={data ? `${longDate(data.from)} – ${longDate(data.to)} · ${locationText(data.location)}${card?.about ? ` · ${card.about}` : ""}` : card?.about}
        actions={<ExportButton name={`report-${section}`} disabled={!data} getTables={() => sectionExport(section, meta?.label || section, query)} />}
      />

      <ReportTabs current={section} search={search} cards={overview.data?.data?.cards} onPick={() => setPaging({ table: null, page: 1 })} />

      <ReportToolbar params={params} />
      {filters.length ? (
        <FilterBar
          filters={filters}
          quick={4}
          values={values}
          onChange={(key, value) => applyFilters({ ...values, [key]: value })}
          onMore={() => setDrawer(true)}
          chips={chips}
          onClearChip={(chip) => applyFilters({ ...values, ...Object.fromEntries(chip.clear.map((key) => [key, null])) })}
          onClearAll={() => applyFilters({})}
        />
      ) : null}
      <FilterDrawer open={drawer} onClose={() => setDrawer(false)} title={`${meta?.label || "Report"} filters`} filters={filters} values={values} onApply={applyFilters} />

      {reply.isPending ? (
        <div className="flex justify-center py-20"><Spinner size={30} /></div>
      ) : reply.error ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-amber-50 text-amber-700"><Lock className="h-5 w-5" /></span>
          <p className="max-w-lg text-sm text-slate-700">{reply.error.message}</p>
        </div>
      ) : (
        <>
          {visuals.kpis ? <KpiGrid items={visuals.kpis} /> : <Summary summary={data?.summary} counts={COUNT_KEYS[section] || []} extra={visuals.extraKpis || []} />}
          {visuals.charts.length ? <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{visuals.charts}</div> : null}
          {Object.entries(data?.tables || {}).map(([name, table], _index, all) => (
            <ReportTable key={name} name={name} table={table} titled={all.length > 1} onPage={(tableName, page) => setPaging({ table: tableName, page })} />
          ))}
        </>
      )}
    </section>
  )
}

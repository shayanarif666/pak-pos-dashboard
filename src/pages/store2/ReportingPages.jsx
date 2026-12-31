import { useMemo, useState } from "react"
import { Link, useParams, useSearchParams } from "react-router-dom"
import {
  ArrowLeftRight, ArrowRight, BadgePercent, BarChart3, Boxes, Clock, CreditCard, Flame, FolderTree, Handshake, Hourglass, Layers, ListFilter, Lock, MapPin,
  Package, PackageX, Percent, RotateCcw, Search, TrendingUp, TriangleAlert, UserCircle, Users, Wallet,
} from "lucide-react"
import { useApiList, useApiOne } from "../../lib/apiList.js"
import { apiGet, withQuery } from "../../lib/http.js"
import { rowsToTables, sectionToTables } from "../../lib/exportFile.js"
import { useAuth } from "../../auth/AuthContext.jsx"
import { ExportButton } from "../../ui/ExportButton.jsx"
import { FilterDrawer, filterChips, useLookup } from "../../ui/FilterDrawer.jsx"
import { rangeProblem } from "../../lib/dateRange.js"
import { FilterBar } from "../../ui/FilterBar.jsx"
import { PageHeader } from "../../ui/PageHeader.jsx"
import { BackLink, DetailCard } from "../../ui/Detail.jsx"
import { Spinner } from "../../ui/Spinner.jsx"
import { Badge, MethodBadge, money } from "../../ui/cells.jsx"
import { formatNumber } from "../../ui/Currency.jsx"
import { formatDateTime } from "../../ui/format.js"
import { methodLabel, taxRate } from "../../ui/taxText.js"
import { orderNumber } from "../../ui/orderNumber.js"
import { unitText } from "../../ui/unitText.js"
import { ReportFigures } from "./reportFigures.jsx"
import { ReportTabs } from "./ReportTabs.jsx"
import { ReportsToday } from "./ReportsToday.jsx"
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

/** The filters every report has, before its own: locations (a store admin picks them; a manager sees their own) and channel. */
const COMMON_FILTERS = [
  { key: "locations", label: "Locations", type: "locations" },
  { key: "channel", label: "Channel", type: "select", options: [{ value: "pos", label: "POS" }, { value: "web", label: "Web" }] },
]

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
        description="How the store is doing today, and every report on its sales, money, stock and people."
      />

      <ReportsToday today={ymd(new Date())} />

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
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600"><Lock className="h-3 w-3" /> {LEVEL_LABEL[card.level]} plan</span>
                      ) : (
                        <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-700" aria-hidden="true" />
                      )}
                    </div>
                    <h4 className="mt-3 text-sm font-semibold text-slate-900">{section.label}</h4>
                    <p className="mt-1 min-h-10 text-sm text-slate-500">{card?.about || " "}</p>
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

/** The yes / no filters of the reports in words: what is shown when nothing is picked, and what each choice does. */
const FLAG_FILTER = {
  custom: { label: "Custom sales", allLabel: "Included", options: [{ value: "true", label: "Only custom sales" }, { value: "false", label: "Without custom sales" }] },
  discounted: { label: "Discounts", allLabel: "All orders", options: [{ value: "true", label: "Only discounted orders" }, { value: "false", label: "Only orders without a discount" }] },
  net_of_refunds: { label: "Refunds", allLabel: "Taken off the sales", options: [{ value: "false", label: "Not taken off" }] },
  variance_only: { label: "Variance", allLabel: "All batches", options: [{ value: "true", label: "Only batches with a variance" }] },
  zero_sales: { label: "Products", allLabel: "That sold", options: [{ value: "true", label: "That did not sell" }] },
  has_udhaar: { label: "Udhaar", allLabel: "All customers", options: [{ value: "true", label: "Who owe udhaar" }, { value: "false", label: "Who owe nothing" }] },
}

/** An API filter ({ name, label, type, values?, kind? }) as a filter of the bar / drawer. */
function drawerFilter(spec, lookups) {
  const base = { key: spec.name, label: spec.label }
  const options = (values) => values.map((value) => ({ value: String(value), label: optionLabel(value) }))
  if (FLAG_FILTER[spec.name]) return { ...base, type: "select", ...FLAG_FILTER[spec.name] }
  // The API's first order is the one used when none is picked.
  if (spec.name === "sort" && spec.values?.length) return { ...base, type: "select", allLabel: optionLabel(spec.values[0]), options: options(spec.values.slice(1)) }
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

/** A figure's label where the API's key does not say it well. */
const FIGURE_LABEL = { amount: "Collected", net_amount: "Collected less refunds", refunded_amount: "Refunded", cancelled_amount: "Cancelled" }

/** A figure as plain text, so its card can fit it (a variance has its colour only in the tables). */
const plainValue = (key, value, counts) => (NEGATIVE_GOOD.test(key) && !counts.includes(key) ? money(value) : formatValue(key, value, null, counts))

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

/** The single values of a report as figures: [{ key, label, value, tone? }]. */
const figuresOf = (summary, counts = []) =>
  Object.entries(summary || {})
    .filter(([key, value]) => (typeof value !== "object" || value === null) && (!isOldSurcharge(key) || Number(value)))
    .map(([key, value]) => ({ key, label: FIGURE_LABEL[key] || prettyKey(key), value: typeof value === "number" ? plainValue(key, value, counts) : String(value ?? "—") }))

// ---- the columns of a report's table

/** Numbers of our own that say nothing to a reader (they stay in the export). */
const isIdColumn = (key) => /_id$/i.test(key) || key === "customer_number" || key === "supplier_number"
/** Columns shown inside another one: the variant and the SKU under the product, the cashier under the batch… */
const MERGED = {
  products: ["id", "variant", "sku"],
  categories: ["id"],
  inventory: ["id", "variant", "sku", "unit"],
  cashiers: ["id"],
  discounts: ["id"],
  taxes: ["id"],
  payments: ["id", "is_active"],
  batches: ["cashier"],
  orders: ["order_local_id"],
}
/** The columns that come first; the others follow as the API gives them. */
const FIRST = {
  batches: ["id", "location", "status", "total_sales", "cash_sales", "expected_cash", "counted_cash", "variance"],
  inventory: ["product", "location", "current_stock", "stock_status", "stock_in", "stock_out"],
  products: ["product", "category", "units_sold", "total_sales", "gross_profit"],
  categories: ["category", "units_sold", "total_sales", "gross_profit"],
  cashiers: ["cashier", "role", "orders", "total_sales"],
  orders: ["order_number", "type", "amount", "reason", "cashier"],
}
const COLUMN_LABEL = { id: "#", percent: "Share", order_number: "Order" }
const PRODUCT_TABLES = new Set(["products", "inventory", "rows"])

function columnsOf(name, rows) {
  const all = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  const surcharged = rows.some((row) => Number(row.surcharge) || row.surcharge_type)
  const hidden = new Set(all.filter((key) => (key !== "order_local_id" && isIdColumn(key)) || (!surcharged && isOldSurcharge(key))))
  for (const key of MERGED[name] || []) hidden.add(key)
  if (PRODUCT_TABLES.has(name) && all.includes("product")) for (const key of ["sku", "variant"]) hidden.add(key)
  const first = (FIRST[name] || []).filter((key) => all.includes(key))
  return [...first, ...all.filter((key) => !first.includes(key))].filter((key) => !hidden.has(key))
}

const Two = ({ top, under }) => (
  <span className="flex flex-col leading-tight">
    <span className="font-medium text-slate-900">{top}</span>
    {under ? <span className="mt-0.5 text-xs text-slate-500">{under}</span> : null}
  </span>
)

/** A cell: the few that hold more than one of the API's values, and every other one by its key. */
function cellOf(name, key, row) {
  if (key === "product" && "sku" in row) return <Two top={[row.product, row.variant].filter(Boolean).join(" - ")} under={row.sku} />
  if (name === "batches" && key === "id") return <Two top={`#${row.id}`} under={row.cashier} />
  if (name === "orders" && key === "id") return `#${row.id}`
  if (key === "order_number") return <span title={row.order_local_id || undefined} className="font-mono text-xs font-semibold">{orderNumber({ client_local_id: row.order_local_id, id: row.order_number })}</span>
  if (key === "current_stock") return unitText(row.current_stock, row.unit)
  return formatValue(key, row[key], row)
}

/** A report's list: a clean table (heading only when the report has several lists) and its pages. The first column stays in view. */
function ReportTable({ name, table, onPage, titled = false }) {
  const rows = useMemo(() => table?.rows || [], [table])
  const keys = useMemo(() => columnsOf(name, rows), [name, rows])
  const pagination = table?.pagination
  const isNumber = (key) => rows.some((row) => typeof row[key] === "number") && !["id", "order_number", "batch"].includes(key)
  return (
    <DetailCard title={titled ? prettyKey(name) : null} bodyClassName="p-0">
      {rows.length ? (
        <div className="max-h-[68vh] overflow-auto">
          <table className="ui-table ui-table-pin w-full text-left text-sm">
            <thead>
              <tr>
                {keys.map((key) => (
                  <th key={key} className={isNumber(key) ? "text-right" : ""}>{name === "batches" && key === "id" ? "Batch" : COLUMN_LABEL[key] || prettyKey(key)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {keys.map((key) => (
                    <td key={key} className={isNumber(key) ? "text-right tabular-nums" : ""}>{cellOf(name, key, row)}</td>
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

export function ReportSectionPage() {
  const { section } = useParams()
  const params = useReportParams()
  const { setDates, query: baseQuery, urlParams, search } = params
  const [paging, setPaging] = useState({ table: null, page: 1 })
  const [drawer, setDrawer] = useState(false)
  const meta = REPORT_SECTIONS.find((row) => row.id === section)
  // Locations and channel, then the report's own filters as the API lists them (GET /reporting → cards[].filters).
  // Sales and Profit also chart the day-by-day trend (GET /reporting?with=trend).
  const withTrend = section === "sales" || section === "profit"
  const overview = useApiOne("/api/v1/reporting", withTrend ? { ...baseQuery, with: "trend" } : baseQuery)
  const card = (overview.data?.data?.cards || []).find((row) => row.id === section)
  const specs = card?.filters || []
  const lookups = useLookups(specs.filter((spec) => spec.kind).map((spec) => spec.kind))
  const { user } = useAuth()
  const common = COMMON_FILTERS.filter((filter) => filter.type !== "locations" || user?.role === "store_admin")
  const filters = [...common, ...specs.map((spec) => drawerFilter(spec, lookups))]
  const locationOptions = useLookup("locations", user?.role === "store_admin")
  const multi = new Set(filters.filter((filter) => ["multi", "locations"].includes(filter.type)).map((filter) => filter.key))
  const values = Object.fromEntries(
    filters.map((filter) => [filter.key, urlParams.get(filter.key)]).filter(([, value]) => value).map(([key, value]) => [key, multi.has(key) ? value.split(",").filter((item) => item !== "all") : value]).filter(([, value]) => value.length)
  )
  const applied = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, Array.isArray(value) ? value.join(",") : value]))
  const query = { ...baseQuery, ...applied }
  // The dates are always shown in the bar; a chip only when they are not the usual last 7 days.
  const picked = urlParams.get("from") || urlParams.get("to") ? { from: params.from, to: params.to } : {}
  const chips = filterChips(filters, { ...values, ...picked }, { locations: locationOptions })
  const applyFilters = (next) => {
    setPaging({ table: null, page: 1 })
    setDates({
      ...Object.fromEntries(filters.map((filter) => {
        const value = next[filter.key]
        return [filter.key, Array.isArray(value) ? value.join(",") || null : value || null]
      })),
      ...("from" in next || "to" in next ? { from: next.from || null, to: next.to || null } : {}),
    })
  }
  const reply = useApiOne(`/api/v1/reporting/${section}`, { ...query, ...(section === "peak_hours" ? { limit: 24 } : {}), ...(paging.table ? { table: paging.table, page: paging.page } : {}) })
  const data = reply.data?.data
  // The figures and charts count every row of the report, not just the page of the table that is open.
  const cut = Object.values(data?.tables || {}).some((table) => (table.pagination?.total || 0) > (table.rows || []).length)
  const whole = useApiOne(`/api/v1/reporting/${section}`, { ...query, limit: "all" }, { enabled: cut })
  const visuals = data ? sectionVisuals(section, (cut && whole.data?.data) || data, overview.data?.data?.trend || []) : { charts: [] }
  const cards = overview.data?.data?.cards
  const Icon = meta?.icon || BarChart3
  return (
    <section className="space-y-5">
      <PageHeader back={<BackLink to={`/reports${search}`} label="All reports" />} title="Reports" name={meta?.label || data?.label || section} />

      {/* The tabs, and joined to the open one the sheet with everything that belongs to it. */}
      <div>
        <ReportTabs
          groups={groupsFor(cards)}
          current={section}
          search={search}
          isLocked={(id) => cards?.find((row) => row.id === id)?.locked === true}
          onPick={() => setPaging({ table: null, page: 1 })}
        />
        <div className="rounded-b-2xl border border-t-0 border-slate-200 bg-white shadow-[0_1px_3px_rgba(16,24,40,0.06)]">
          <div className="flex flex-wrap items-start justify-between gap-3 px-4 pb-4 pt-5 sm:px-5">
            <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${ICON_TINT[meta?.tone || "emerald"]}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold leading-6 text-slate-900">{meta?.label || data?.label || section}</h2>
                {card?.about ? <p className="mt-0.5 text-sm text-slate-500">{card.about}</p> : null}
              </div>
            </div>
            <ExportButton name={`report-${section}`} disabled={!data} getTables={() => sectionExport(section, meta?.label || section, query)} />
          </div>

          {/* What the report counts: every filter in one place, tinted so it is not read as part of the figures. */}
          <div role="group" aria-label="Report filters" className="mx-4 mb-5 rounded-xl border border-brand-200 bg-brand-50/70 p-3 sm:mx-5">
            <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-brand-800">
              <ListFilter className="h-3.5 w-3.5" aria-hidden="true" /> Filters
              <span className="font-normal text-slate-600">choose what this report counts</span>
            </p>
            <FilterBar
              className=""
              filters={filters}
              quick={4}
              values={{ ...values, from: params.from, to: params.to }}
              lookups={{ locations: locationOptions }}
              dateRange
              dateFirst
              dateLabel="Dates"
              onChange={(key, value) => applyFilters({ ...values, [key]: value })}
              onDates={({ from, to }) => applyFilters({ ...values, from, to })}
              onMore={() => setDrawer(true)}
              chips={chips}
              onClearChip={(chip) => applyFilters({ ...values, ...Object.fromEntries(chip.clear.map((key) => [key, null])) })}
              onClearAll={() => applyFilters({ from: null, to: null })}
            />
            {params.dateProblem ? <p role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{params.dateProblem}. The last 7 days are shown instead.</p> : null}
          </div>
          <FilterDrawer open={drawer} onClose={() => setDrawer(false)} title={`${meta?.label || "Report"} filters`} filters={filters} dates values={{ ...values, from: params.from, to: params.to }} onApply={(next) => applyFilters({ from: null, to: null, ...next })} />

          {/* The report itself, on the page's grey, its cards white. */}
          <div className="space-y-4 rounded-b-2xl border-t border-slate-200 bg-canvas p-4 sm:p-5">
            {reply.isPending ? (
              <div className="flex justify-center py-20"><Spinner size={30} /></div>
            ) : reply.error ? (
              <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-amber-50 text-amber-700"><Lock className="h-5 w-5" /></span>
                <p className="max-w-lg text-sm text-slate-700">{reply.error.message}</p>
              </div>
            ) : (
              <>
                <h3 className="text-sm font-semibold text-slate-900">
                  {longDate(data.from)} – {longDate(data.to)}
                  <span className="font-normal text-slate-500"> · {locationText(data.location)}</span>
                </h3>
                <ReportFigures section={section} items={visuals.kpis || [...figuresOf(data?.summary, COUNT_KEYS[section]), ...(visuals.extraKpis || [])]} />
                {visuals.charts.length ? <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{visuals.charts}</div> : null}
                {Object.entries(data?.tables || {}).map(([name, table], _index, all) => (
                  <ReportTable key={name} name={name} table={table} titled={all.length > 1} onPage={(tableName, page) => setPaging({ table: tableName, page })} />
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

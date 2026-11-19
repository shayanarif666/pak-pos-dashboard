import { useMemo, useState } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import {
  ArrowRight, BadgePercent, Banknote, BarChart3, Boxes, Check, ChevronDown, Clock, CreditCard, FolderTree, Layers, Lock, MapPin, Package, Percent, Receipt, RotateCcw, Search,
  ShoppingCart, TrendingUp, Users,
} from "lucide-react"
import { useApiList, useApiOne } from "../../lib/apiList.js"
import { apiGet, withQuery } from "../../lib/http.js"
import { rowsToTables, sectionToTables } from "../../lib/exportFile.js"
import { useAuth } from "../../auth/AuthContext.jsx"
import { ExportButton } from "../../ui/ExportButton.jsx"
import { FilterDrawer, filterChips } from "../../ui/FilterDrawer.jsx"
import { DateFilter, FilterBar, Popover, QuickFilter } from "../../ui/FilterBar.jsx"
import { PageHeader, KpiCard } from "../../ui/PageHeader.jsx"
import { BackLink, DetailCard } from "../../ui/Detail.jsx"
import { Spinner } from "../../ui/Spinner.jsx"
import { Badge, money } from "../../ui/cells.jsx"
import { formatNumber } from "../../ui/Currency.jsx"
import { formatDateTime } from "../../ui/format.js"
import { AreaChart, BarList, CHART_COLORS, Donut, compactMoney } from "../../ui/charts.jsx"

/** The reports the dashboard shows (in this order), with their API id, icon and colour. */
export const REPORT_SECTIONS = [
  { id: "sales", label: "Sales Summary", icon: TrendingUp, tone: "emerald" },
  { id: "profit", label: "Profit & Margin", icon: BarChart3, tone: "teal" },
  { id: "payments", label: "Payments", icon: CreditCard, tone: "blue" },
  { id: "batches", label: "Z-Reports", icon: Layers, tone: "amber" },
  { id: "sessions", label: "Sessions History", icon: Clock, tone: "sky" },
  { id: "top_products", label: "By Products", icon: Package, tone: "violet" },
  { id: "top_categories", label: "By Categories", icon: FolderTree, tone: "rose" },
  { id: "inventory", label: "Inventory", icon: Boxes, tone: "teal" },
  { id: "refunds_cancelled", label: "Refunds / Cancelled", icon: RotateCcw, tone: "rose" },
  { id: "cashiers", label: "By Cashiers", icon: Users, tone: "sky" },
  { id: "offers", label: "Discount Performance", icon: BadgePercent, tone: "amber" },
  { id: "tax", label: "Tax Breakdown", icon: Percent, tone: "blue" },
]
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
/** The same number of days just before from → to (for "vs prev period"). */
function previousRange(from, to) {
  const start = dayOf(from)
  const days = Math.round((dayOf(to) - start) / 86400000) + 1
  const end = new Date(start)
  end.setDate(end.getDate() - 1)
  const begin = new Date(end)
  begin.setDate(begin.getDate() - (days - 1))
  return { from: ymd(begin), to: ymd(end) }
}
const shortDate = (text) => dayOf(text).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
const longDate = (text) => dayOf(text).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })

/** The dates, locations and channel (in the URL, so a report page keeps them). */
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
  const channel = search.get("channel") || ""
  const query = { from, to, locations, ...(channel ? { channel } : {}) }
  const keep = `?from=${from}&to=${to}${locations !== "all" ? `&locations=${locations}` : ""}${channel ? `&channel=${channel}` : ""}`
  return { from, to, locations, channel, setDates, query, urlParams: search, search: keep }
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
const PRESETS = [
  ["today", "Today", 0],
  ["yesterday", "Yesterday", 1],
  ["7", "Last 7 days", 6],
  ["30", "Last 30 days", 29],
  ["month", "This month", null],
]
function presetValue(id) {
  const now = new Date()
  if (id === "month") return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(now) }
  if (id === "yesterday") {
    const day = new Date(now)
    day.setDate(day.getDate() - 1)
    return { from: ymd(day), to: ymd(day) }
  }
  const days = PRESETS.find(([key]) => key === id)?.[2] || 0
  const start = new Date(now)
  start.setDate(start.getDate() - days)
  return { from: ymd(start), to: ymd(now) }
}

/** The report tools: locations, channel, date presets and the custom range — one row. */
function ReportToolbar({ params, withChannel = true }) {
  const { from, to, locations, channel, setDates } = params
  return (
    <div className="flex flex-wrap items-center gap-2">
      <LocationPicker value={locations} setDates={setDates} />
      {withChannel ? <QuickFilter filter={{ ...CHANNEL_FILTER, label: "Channel" }} options={CHANNEL_FILTER.options} value={channel} onChange={(next) => setDates({ channel: next || null })} /> : null}
      <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
        <div className="inline-flex h-9 max-w-full items-center overflow-x-auto rounded-lg border border-slate-300 bg-white p-0.5" role="group" aria-label="Date presets">
          {PRESETS.map(([id, label]) => {
            const value = presetValue(id)
            const active = value.from === from && value.to === to
            return (
              <button key={id} type="button" onClick={() => setDates(value)} className={`h-full whitespace-nowrap rounded-md px-2.5 text-sm transition ${active ? "bg-brand-700 font-medium text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}>
                {label}
              </button>
            )
          })}
        </div>
        <DateFilter label="Range" from={from} to={to} onChange={(next) => setDates({ from: next.from || null, to: next.to || null })} />
      </div>
    </div>
  )
}

const locationText = (location) => (location === "all" || !location ? "All locations" : Array.isArray(location) ? location.map((row) => row.name).join(", ") : location.name || "Location")

// ---------------------------------------------------------------- the reports home

const pctChange = (current, previous) => {
  const now = Number(current || 0)
  const before = Number(previous || 0)
  if (!before) return null
  return ((now - before) / Math.abs(before)) * 100
}

function ChartCard({ title, subtitle, action = null, children, footer = null }) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      <div className="flex-1 px-5 py-4">{children}</div>
      {footer ? <div className="border-t border-slate-100 px-5 py-2.5 text-xs text-slate-500">{footer}</div> : null}
    </div>
  )
}

function ChartEmpty({ text = "No sales in these dates." }) {
  return <p className="flex h-full min-h-[10rem] items-center justify-center text-sm text-slate-400">{text}</p>
}

export function ReportsHomePage() {
  const params = useReportParams()
  const { from, to, query, search } = params
  const previous = previousRange(from, to)
  const overview = useApiOne("/api/v1/reporting", { ...query, with: "trend" })
  const sales = useApiOne("/api/v1/reporting/sales", query)
  const before = useApiOne("/api/v1/reporting/sales", { ...query, ...previous })
  const payments = useApiOne("/api/v1/reporting/payments", { ...query, limit: 50 })
  const products = useApiOne("/api/v1/reporting/top_products", { ...query, limit: 5 })
  const [find, setFind] = useState("")

  const plan = overview.data?.data?.plan
  const cards = new Map((overview.data?.data?.cards || []).map((card) => [card.id, card]))
  const now = sales.data?.data?.summary || {}
  const then = before.data?.data?.summary || {}
  const withProfit = now.gross_profit !== undefined
  const margin = Number(now.net_sales) ? (Number(now.gross_profit || 0) / Number(now.net_sales)) * 100 : 0
  const change = (key, invert = false) => {
    const value = pctChange(now[key], then[key])
    return value === null ? null : { value, invert }
  }
  const kpis = [
    { label: "Total sales", value: money(now.total_sales || 0), change: change("total_sales"), hint: "No sales before these dates", icon: Banknote, tone: "emerald" },
    { label: "Completed orders", value: formatNumber(now.orders || 0), change: change("orders"), hint: "No orders before these dates", icon: ShoppingCart, tone: "sky" },
    { label: "Net sales (excl. tax)", value: money(now.net_sales || 0), change: change("net_sales"), hint: "After discounts", icon: Receipt, tone: "violet" },
    { label: "Refunds / returns", value: money(now.refunds || 0), change: change("refunds", true), hint: `${formatNumber(now.refunded_orders || 0)} orders refunded`, icon: RotateCcw, tone: "rose" },
    withProfit
      ? { label: "Gross profit", badge: "Adv", value: money(now.gross_profit || 0), hint: `Margin ${margin.toFixed(1)}%`, icon: TrendingUp, tone: "teal" }
      : { label: "Tax collected", value: money(now.tax || 0), change: change("tax"), hint: "Goods' tax, no surcharges", icon: Percent, tone: "teal" },
  ]

  const trend = (overview.data?.data?.trend || []).map((row) => ({ label: shortDate(row.date), hint: longDate(row.date), value: row.total_sales }))
  const peak = trend.reduce((best, row) => (!best || row.value > best.value ? row : best), null)
  const average = trend.length ? trend.reduce((sum, row) => sum + Number(row.value || 0), 0) / trend.length : 0
  const tenders = (payments.data?.data?.tables?.payments?.rows || []).filter((row) => Number(row.amount) > 0)
  const tenderTotal = tenders.reduce((sum, row) => sum + Number(row.amount || 0), 0)
  const topRows = products.data?.data?.tables?.products?.rows || []
  const topTotal = topRows.reduce((sum, row) => sum + Number(row.total_sales || 0), 0)
  const topShare = Number(now.total_sales) ? (topTotal / Number(now.total_sales)) * 100 : 0

  const library = REPORT_SECTIONS.filter((section) => {
    const text = `${section.label} ${cards.get(section.id)?.about || ""}`.toLowerCase()
    return text.includes(find.trim().toLowerCase())
  })

  return (
    <section className="space-y-5">
      <PageHeader
        title="Reports"
        badge={plan?.name ? <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-200">Plan: {plan.name}</span> : null}
        description="Sales, tax, payments, till batches and stock — for the dates and locations you pick."
        actions={
          <ExportButton
            name="reports-overview"
            disabled={!sales.data}
            getTables={() => [
              ...sectionToTables("Sales summary", now),
              ...rowsToTables("Daily sales", (overview.data?.data?.trend || []).map((row) => ({ date: row.date, orders: row.orders, total_sales: row.total_sales }))),
              ...rowsToTables("Payment methods", tenders),
              ...rowsToTables("Top products", topRows),
            ]}
          />
        }
      />
      <ReportToolbar params={params} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        {kpis.map((kpi) => (
          <KpiCard key={kpi.label} {...kpi} hint={kpi.change ? null : kpi.hint} change={kpi.change} />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.35fr_1fr_1fr]">
        <ChartCard
          title="Daily revenue trend"
          subtitle={`Total sales per day · ${longDate(from)} – ${longDate(to)}`}
          action={<span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">PKR</span>}
          footer={
            trend.some((row) => row.value > 0) ? (
              <span className="flex flex-wrap justify-between gap-2">
                <span>Peak: <span className="font-medium text-slate-900">{peak?.hint} ({money(peak?.value || 0)})</span></span>
                <span>Average: <span className="font-medium text-slate-900">{money(average)} / day</span></span>
              </span>
            ) : null
          }
        >
          {overview.isPending ? <ChartEmpty text="Loading…" /> : trend.some((row) => row.value > 0) ? <AreaChart points={trend} /> : <ChartEmpty />}
        </ChartCard>

        <ChartCard title="Payment methods" subtitle="What each method took (with its surcharge)" footer={tenders.length ? <span>{formatNumber(tenders.reduce((sum, row) => sum + Number(row.transactions || 0), 0))} payments in these dates</span> : null}>
          {tenders.length ? (
            <div className="flex flex-col items-center gap-4 sm:flex-row xl:flex-col 2xl:flex-row">
              <Donut
                slices={tenders.map((row, index) => ({ label: row.method, value: Number(row.amount || 0), color: CHART_COLORS[index % CHART_COLORS.length] }))}
                center={
                  <>
                    <span className="text-lg font-semibold tabular-nums text-slate-900">{compactMoney(tenderTotal, "")}</span>
                    <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">PKR total</span>
                  </>
                }
              />
              <ul className="w-full min-w-0 flex-1 space-y-2.5">
                {tenders.map((row, index) => (
                  <li key={row.method} className="flex items-center gap-2 text-sm">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
                    <span className="min-w-0 flex-1 truncate capitalize text-slate-700">{String(row.method).replaceAll("_", " ")}</span>
                    <span className="font-medium tabular-nums text-slate-900">{money(row.amount)}</span>
                    <span className="w-10 text-right text-xs tabular-nums text-slate-500">{tenderTotal ? Math.round((Number(row.amount) / tenderTotal) * 100) : 0}%</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <ChartEmpty text={payments.isPending ? "Loading…" : "No payments in these dates."} />
          )}
        </ChartCard>

        <ChartCard
          title="Top 5 products"
          subtitle="Ranked by total sales"
          action={<Link to={`/reports/top_products${search}`} className="text-xs font-medium text-brand-700 hover:underline">View all</Link>}
          footer={topRows.length ? <span>Top 5 make <span className="font-medium text-slate-900">{topShare.toFixed(1)}%</span> of total sales</span> : null}
        >
          {topRows.length ? (
            <BarList
              rows={topRows.map((row) => ({
                label: [row.product, row.variant].filter(Boolean).join(" "),
                value: Number(row.total_sales || 0),
                valueText: money(row.total_sales),
                sub: `${formatNumber(row.units_sold)} sold`,
              }))}
            />
          ) : (
            <ChartEmpty text={products.isPending ? "Loading…" : "No products sold in these dates."} />
          )}
        </ChartCard>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              Report library
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">{REPORT_SECTIONS.length} available</span>
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">Every report keeps the dates and locations picked above.</p>
          </div>
          <label className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={find} onChange={(event) => setFind(event.target.value)} placeholder="Find a report…" className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none placeholder:text-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15" />
          </label>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {library.map((section) => {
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
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"><Lock className="h-3 w-3" /> {LEVEL_LABEL[card.level]}</span>
                  ) : card?.level ? (
                    <span className={`rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${card.level === "basic" ? "bg-slate-50 text-slate-600 ring-slate-200" : "bg-brand-50 text-brand-700 ring-brand-200"}`}>{LEVEL_LABEL[card.level]}</span>
                  ) : null}
                </div>
                <h3 className="mt-3 text-sm font-semibold text-slate-900">{section.label}</h3>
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
          {!library.length ? <p className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center text-sm text-slate-500">No report matches “{find}”.</p> : null}
        </div>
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
  device: (row) => `${row.name || row.device_id || "Device"} #${row.id}`,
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

/** Every list of a report in full (limit=all) as export tables: the summary first. */
async function sectionExport(section, label, query) {
  const json = await apiGet(withQuery(`/api/v1/reporting/${section}`, { ...query, limit: "all" }), { auth: true })
  const data = json?.data || {}
  const tables = data.summary ? sectionToTables(`${label} summary`, data.summary) : []
  for (const [name, table] of Object.entries(data.tables || {})) tables.push(...rowsToTables(name, table?.rows || []))
  return tables
}

const MONEY_KEY = /(sales|amount|discount|tax|refund|net|collected|cost|profit|price|cash|value|total|surcharge|expected|counted|variance|udhaar|credit|revenue|lost|gross|payments|purchases|balance|shipping|paid|owed)/i
const NOT_MONEY = /(orders|items|units|count|qty|quantity|days|hours|number|percent|rate|shown|level|id$|_id$|^id$)/i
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
    if (MONEY_KEY.test(key) && !NOT_MONEY.test(key)) {
      // A variance: green over, red short.
      if (NEGATIVE_GOOD.test(key) && value !== 0) return <span className={value < 0 ? "text-red-600" : "text-brand-700"}>{money(value)}</span>
      return money(value)
    }
    return formatNumber(value)
  }
  if (DATE_KEY.test(key) && !Number.isNaN(Date.parse(value)) && String(value).length > 9) return String(value).length === 10 ? value : formatDateTime(value)
  if (/status|type|method|channel|level/i.test(key)) return <Badge value={value} />
  return String(value)
}

/** The single values of a report as KPI cards (5 per row on wide screens). */
function Summary({ summary, counts = [] }) {
  const tones = ["emerald", "sky", "amber", "violet", "rose", "teal", "indigo"]
  const flat = Object.entries(summary || {}).filter(([, value]) => typeof value !== "object" || value === null)
  if (!flat.length) return null
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 2xl:grid-cols-5">
      {flat.map(([key, value], index) => (
        <KpiCard key={key} label={prettyKey(key)} value={typeof value === "number" ? formatValue(key, value, null, counts) : String(value ?? "—")} tone={tones[index % tones.length]} />
      ))}
    </div>
  )
}

/** A report's list: a clean table (heading only when the report has several lists) and its pages. */
function ReportTable({ name, table, onPage, titled = false }) {
  const rows = table?.rows || []
  const keys = useMemo(() => [...new Set(rows.flatMap((row) => Object.keys(row)))], [rows])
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

export function ReportSectionPage() {
  const { section } = useParams()
  const navigate = useNavigate()
  const params = useReportParams()
  const { setDates, query: baseQuery, urlParams, search } = params
  const [paging, setPaging] = useState({ table: null, page: 1 })
  const [drawer, setDrawer] = useState(false)
  const meta = REPORT_SECTIONS.find((row) => row.id === section)
  // The report's own filters, as the API lists them (GET /reporting → cards[].filters).
  const overview = useApiOne("/api/v1/reporting", baseQuery)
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
  const reply = useApiOne(`/api/v1/reporting/${section}`, { ...query, ...(paging.table ? { table: paging.table, page: paging.page } : {}) })
  const data = reply.data?.data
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
        badge={card?.level ? <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{LEVEL_LABEL[card.level]}</span> : null}
        description={data ? `${longDate(data.from)} – ${longDate(data.to)} · ${locationText(data.location)}${card?.about ? ` · ${card.about}` : ""}` : card?.about}
        actions={<ExportButton name={`report-${section}`} disabled={!data} getTables={() => sectionExport(section, meta?.label || section, query)} />}
      />

      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Reports">
        {REPORT_SECTIONS.map((row) => (
          <button
            key={row.id}
            type="button"
            role="tab"
            aria-selected={row.id === section}
            onClick={() => { setPaging({ table: null, page: 1 }); navigate(`/reports/${row.id}${search}`) }}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition ${row.id === section ? "bg-brand-700 font-medium text-white" : "text-slate-600 hover:bg-white hover:text-slate-900"}`}
          >
            {row.label}
          </button>
        ))}
      </div>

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
          <Summary summary={data?.summary} counts={COUNT_KEYS[section] || []} />
          {Object.entries(data?.tables || {}).map(([name, table], _index, all) => (
            <ReportTable key={name} name={name} table={table} titled={all.length > 1} onPage={(tableName, page) => setPaging({ table: tableName, page })} />
          ))}
        </>
      )}
    </section>
  )
}

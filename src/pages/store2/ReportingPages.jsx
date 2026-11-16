import { useMemo, useState } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import {
  BadgePercent, Banknote, BarChart3, Boxes, CalendarRange, Clock, CreditCard, FolderTree, Layers, Lock, MapPin, Package, Percent, RotateCcw, TrendingUp, Users,
} from "lucide-react"
import { useApiList, useApiOne } from "../../lib/apiList.js"
import { apiGet, withQuery } from "../../lib/http.js"
import { rowsToTables, sectionToTables } from "../../lib/exportFile.js"
import { useAuth } from "../../auth/AuthContext.jsx"
import { ExportButton } from "../../ui/ExportButton.jsx"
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
  { id: "batches", label: "Z-Reports (Batches)", icon: Layers, tone: "amber" },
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
  const location = search.get("location") || "all"
  const query = { from, to, location }
  return { from, to, location, setDates, query, search: `?from=${from}&to=${to}${location !== "all" ? `&location=${location}` : ""}` }
}

/** The report API takes one location (or all): a store admin picks it here; a manager sees their own. */
function LocationPicker({ value, setDates }) {
  const { user } = useAuth()
  const admin = user?.role === "store_admin"
  const list = useApiList("/api/v1/locations/lists", { limit: 200 }, { enabled: admin })
  if (!admin) return null
  return (
    <span className="relative inline-flex items-center">
      <MapPin className="pointer-events-none absolute left-3 h-4 w-4 text-brand-600" aria-hidden="true" />
      <select
        value={value}
        onChange={(event) => setDates({ location: event.target.value === "all" ? null : event.target.value })}
        className="h-10 appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-sm font-semibold text-slate-700 shadow-sm outline-none transition hover:border-brand-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
        aria-label="Location"
      >
        <option value="all">All locations</option>
        {(list.data?.rows || []).map((row) => <option key={row.id} value={String(row.id)}>{row.name}</option>)}
      </select>
    </span>
  )
}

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
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        {presets.map(([label, days]) => {
          const start = new Date()
          start.setDate(start.getDate() - days)
          const value = { from: ymd(start), to: ymd(new Date()) }
          const active = value.from === from && value.to === to
          return (
            <button key={label} type="button" onClick={() => setDates(value)} className={["rounded-lg px-3 py-1.5 text-sm font-semibold transition", active ? "bg-gradient-to-b from-brand-600 to-brand-700 text-white" : "text-slate-600 hover:bg-brand-50"].join(" ")}>
              {label}
            </button>
          )
        })}
      </div>
      <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm shadow-sm">
        <CalendarRange className="h-4 w-4 text-brand-700" aria-hidden="true" />
        <input type="date" value={from} max={to} onChange={(event) => setDates({ from: event.target.value })} className="bg-transparent text-sm font-medium text-slate-800 outline-none" aria-label="From" />
        <span className="text-slate-400">→</span>
        <input type="date" value={to} min={from} onChange={(event) => setDates({ to: event.target.value })} className="bg-transparent text-sm font-medium text-slate-800 outline-none" aria-label="To" />
      </label>
    </div>
  )
}

// ---------------------------------------------------------------- the section cards

export function ReportsHomePage() {
  const { from, to, location, setDates, query, search } = useReportParams()
  const overview = useApiOne("/api/v1/reporting", query)
  const cards = new Map((overview.data?.data?.cards || []).map((card) => [card.id, card]))
  const plan = overview.data?.data?.plan
  return (
    <section className="space-y-5">
      <PageHeader
        section="Reporting"
        title="Reports"
        description={`Pick a report. ${plan?.name ? `Your plan: ${plan.name} (${plan.reporting_level} reporting).` : ""}`}
        actions={<><LocationPicker value={location} setDates={setDates} /><DateBar from={from} to={to} setDates={setDates} /></>}
      />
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

function formatValue(key, value) {
  if (value === null || value === undefined || value === "") return <span className="text-slate-400">—</span>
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
function Summary({ summary }) {
  const tones = ["emerald", "sky", "amber", "violet", "rose", "teal", "indigo"]
  const flat = Object.entries(summary || {}).filter(([, value]) => typeof value !== "object" || value === null)
  const groups = Object.entries(summary || {}).filter(([, value]) => value && typeof value === "object" && !Array.isArray(value))
  return (
    <div className="space-y-4">
      {flat.length ? (
        <div className="stagger grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
          {flat.map(([key, value], index) => (
            <KpiCard key={key} label={prettyKey(key)} value={typeof value === "number" ? formatValue(key, value) : String(value ?? "—")} tone={tones[index % tones.length]} />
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

function ReportTable({ name, table, onPage }) {
  const rows = table?.rows || []
  const keys = useMemo(() => [...new Set(rows.flatMap((row) => Object.keys(row)))], [rows])
  const pagination = table?.pagination
  return (
    <DetailCard title={prettyKey(name)} hint={pagination ? `${pagination.total} rows` : null} bodyClassName="p-0">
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
                    <td key={key} className={typeof row[key] === "number" ? "text-right font-medium tabular-nums text-slate-900" : "text-slate-700"}>{formatValue(key, row[key])}</td>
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
          <span className="text-slate-600">Page {pagination.page} of {pagination.total_pages}</span>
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
  const { from, to, location, setDates, query, search } = useReportParams()
  const [paging, setPaging] = useState({ table: null, page: 1 })
  const meta = REPORT_SECTIONS.find((row) => row.id === section)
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
        description={data ? `${data.from} → ${data.to} · ${data.location === "all" ? "All locations" : data.location?.name || "Location"}` : null}
        actions={
          <>
            <LocationPicker value={location} setDates={setDates} />
            <DateBar from={from} to={to} setDates={setDates} />
            <ExportButton name={`report-${section}`} disabled={!data} getTables={() => sectionExport(section, meta?.label || section, query)} />
          </>
        }
      />
      <div className="flex gap-2 overflow-x-auto pb-1">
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
          <Summary summary={data?.summary} />
          {Object.entries(data?.tables || {}).map(([name, table]) => (
            <ReportTable key={name} name={name} table={table} onPage={(tableName, page) => setPaging({ table: tableName, page })} />
          ))}
        </>
      )}
    </section>
  )
}

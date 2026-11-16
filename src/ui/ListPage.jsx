import { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { ListFilter, Search, X } from "lucide-react"
import { useApiList } from "../lib/apiList.js"
import { apiGet, withQuery } from "../lib/http.js"
import { rowsToTables } from "../lib/exportFile.js"
import { DataTable } from "./DataTable.jsx"
import { PageHeader, StatCards, headerIconButton } from "./PageHeader.jsx"
import { ExportButton } from "./ExportButton.jsx"
import { FilterDrawer, filterChips, useLookup } from "./FilterDrawer.jsx"

const isSet = (value) => (Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && value !== "")

/** The query string of the filter values: a list is sent as a,b. */
export function filterParams(filters, values, dateRange) {
  const out = {}
  for (const filter of filters) {
    const value = values[filter.key]
    if (!isSet(value)) continue
    out[filter.param || filter.key] = Array.isArray(value) ? value.join(",") : value
  }
  if (dateRange) {
    if (values.from) out.from = values.from
    if (values.to) out.to = values.to
  }
  return out
}

/** Every row of a list for the current filters (page by page, 200 at a time), for an export. */
async function fetchAll(path, params) {
  const rows = []
  for (let page = 1; page <= 50; page += 1) {
    const json = await apiGet(withQuery(path, { ...params, page, limit: 200 }), { auth: true })
    const batch = Array.isArray(json.data) ? json.data : []
    rows.push(...batch)
    const pages = json.pagination?.total_pages || 1
    if (page >= pages || !batch.length) break
  }
  return rows
}

/**
 * A list tab of the dashboard: the page header (search, filters, export, the page's own actions), KPI cards,
 * the applied filters as chips, and a server-paged table of one API list.
 *
 *   path:        the API list (e.g. "/api/v1/orders/lists")
 *   columns:     DataTable columns
 *   search:      { param: "q", placeholder } — the API's text search
 *   filters:     FilterDrawer filters (sent with their param, a list as a,b)
 *   dateRange:   true = from / to are sent
 *   to(row):     the detail page of a row (a click opens it, the row is handed over)
 *   kpis(page):  KPI cards from the loaded page ({ rows, pagination })
 *   exportName:  the export file name (null = no Export menu)
 *   baseParams:  fixed query parameters
 */
export function ListPage({
  section,
  title,
  description,
  path,
  columns,
  search = null,
  filters = [],
  dateRange = false,
  to = null,
  kpis = null,
  actions = null,
  baseParams = {},
  rowKey = (row) => row.id,
  selection = null,
  emptyText = "Nothing to show yet.",
  exportName = null,
  children = null,
}) {
  const navigate = useNavigate()
  const [paging, setPaging] = useState({ page: 1, limit: 20 })
  const [values, setValues] = useState({})
  const [text, setText] = useState("")
  const [applied, setApplied] = useState("")
  const [drawer, setDrawer] = useState(false)

  const query = useMemo(() => {
    const out = { ...baseParams, ...filterParams(filters, values, dateRange) }
    if (search && applied) out[search.param] = applied
    return out
  }, [baseParams, filters, values, dateRange, search, applied])

  const list = useApiList(path, { ...query, page: paging.page, limit: paging.limit })
  const rows = list.data?.rows || []
  const total = list.data?.pagination?.total ?? rows.length
  const lookups = {
    locations: useLookup("locations", filters.some((filter) => filter.type === "locations")),
    categories: useLookup("categories", filters.some((filter) => filter.type === "categories")),
    staff: useLookup("staff", filters.some((filter) => filter.type === "staff")),
  }
  const chips = filterChips(filters, values, lookups)
  const hasFilters = filters.length > 0 || dateRange

  const applyText = (next) => {
    setApplied(next.trim())
    setPaging((current) => ({ ...current, page: 1 }))
  }

  const tools = (
    <>
      {search ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            applyText(text)
          }}
          className="relative"
        >
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-700" aria-hidden="true" />
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            onBlur={() => text.trim() !== applied && applyText(text)}
            placeholder={search.placeholder || "Search…"}
            aria-label="Search"
            className="h-11 w-56 rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-sm font-medium text-slate-900 shadow-sm outline-none transition focus:w-72 focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15"
          />
          {text ? (
            <button type="button" aria-label="Clear search" onClick={() => { setText(""); applyText("") }} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </form>
      ) : null}
      {hasFilters ? (
        <button type="button" onClick={() => setDrawer(true)} title="Filters" aria-label="Filters" className={headerIconButton(chips.length > 0)}>
          <ListFilter className="h-5 w-5" />
          {chips.length ? <span className="absolute -right-1.5 -top-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-bold text-brand-700 ring-2 ring-brand-700">{chips.length}</span> : null}
        </button>
      ) : null}
      {exportName ? <ExportButton name={exportName} getTables={async () => rowsToTables(title, await fetchAll(path, query))} /> : null}
      {actions}
    </>
  )

  return (
    <section className="space-y-5">
      <PageHeader section={section} title={title} description={description} actions={tools} />
      {kpis && list.data ? <StatCards items={kpis(list.data)} /> : null}
      {chips.length ? (
        <div className="fade-in flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <span key={chip.id} className="inline-flex items-center gap-1.5 rounded-full bg-white py-1 pl-3 pr-1.5 text-xs font-semibold text-brand-800 shadow-sm ring-1 ring-brand-200">
              {chip.label}
              <button
                type="button"
                aria-label={`Remove ${chip.label}`}
                onClick={() => {
                  setValues((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !chip.clear.includes(key))))
                  setPaging((current) => ({ ...current, page: 1 }))
                }}
                className="rounded-full p-0.5 hover:bg-brand-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
          <button type="button" onClick={() => setValues({})} className="text-xs font-bold text-slate-500 underline-offset-2 hover:text-brand-700 hover:underline">
            Clear all
          </button>
        </div>
      ) : null}
      {children}
      <DataTable
        key={JSON.stringify(query)}
        columns={columns}
        rows={rows}
        rowKey={rowKey}
        loading={list.isPending}
        error={list.error}
        server={{ total, onChange: (next) => setPaging((current) => (current.page === next.page && current.limit === next.limit ? current : { page: next.page, limit: next.limit })) }}
        onRowClick={to ? (row) => navigate(to(row), { state: { row } }) : null}
        selection={selection}
        emptyText={chips.length || applied ? "No rows match these filters." : emptyText}
      />
      <FilterDrawer
        open={drawer}
        onClose={() => setDrawer(false)}
        title={`Filter ${String(title).toLowerCase()}`}
        filters={filters}
        dates={dateRange}
        values={values}
        onApply={(next) => {
          setValues(Object.fromEntries(Object.entries(next).filter(([, value]) => isSet(value))))
          setPaging((current) => ({ ...current, page: 1 }))
        }}
      />
    </section>
  )
}

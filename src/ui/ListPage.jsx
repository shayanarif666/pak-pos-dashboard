import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { useApiList } from "../lib/apiList.js"
import { apiGet, withQuery } from "../lib/http.js"
import { rowsToTables } from "../lib/exportFile.js"
import { DataTable } from "./DataTable.jsx"
import { PageHeader, StatCards } from "./PageHeader.jsx"
import { ExportButton } from "./ExportButton.jsx"
import { FilterDrawer, filterChips, useLookup } from "./FilterDrawer.jsx"
import { FilterBar } from "./FilterBar.jsx"

// How long the typing must pause before the list is asked.
const SEARCH_DELAY = 350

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
 * A list page of the dashboard: the page header (title, Export, the page's own actions), KPI cards,
 * the filter bar (search, quick filter dropdowns, date, More filters, applied chips) and a server-paged
 * table of one API list.
 *
 *   path:        the API list (e.g. "/api/v1/orders/lists")
 *   columns:     DataTable columns
 *   search:      { param: "q", placeholder } — the API's text search
 *   filters:     filters (sent with their param, a list as a,b); the first `quickFilters` show in the bar
 *   dateRange:   true = from / to are sent
 *   to(row):     the detail page of a row (a click opens it, the row is handed over)
 *   onRowClick(row): instead of `to`: what a click on a row does (e.g. open its details in a dialog)
 *   kpis(page):  KPI cards from the loaded page ({ rows, pagination, summary })
 *   totals:      true = the list is asked for its totals too (with=summary): summary = the figures of every
 *                row that matches the filters, not only of the page
 *   defaultDates: { from, to } the list opens with; clearing the dates goes back to them
 *   sort:        { param, options: [{ value, label }] } — a sort menu; the first option is the default
 *   exportName:  the export file name (null = no Export menu)
 *   exportPath:  the API the export reads (default: path) — e.g. the full detail list behind a short one
 *   exportRows:  rows => the rows to save (default: as the API gives them)
 *   selection:   { selected, onChange, actions?(keys) } — checkboxes and the bulk action bar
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
  quickFilters = 4,
  dateRange = false,
  defaultDates = null,
  sort = null,
  to = null,
  onRowClick = null,
  kpis = null,
  totals = false,
  actions = null,
  baseParams = {},
  rowKey = (row) => row.id,
  selection = null,
  emptyText = "Nothing to show yet.",
  exportName = null,
  exportPath = null,
  exportRows = null,
  children = null,
}) {
  const navigate = useNavigate()
  const [paging, setPaging] = useState({ page: 1, limit: 20 })
  const [values, setAllValues] = useState(defaultDates || {})
  // No dates left = the default ones again.
  const setValues = (next) =>
    setAllValues((current) => {
      const out = typeof next === "function" ? next(current) : next
      return defaultDates && !out.from && !out.to ? { ...out, ...defaultDates } : out
    })
  const [text, setText] = useState("")
  const [applied, setApplied] = useState("")
  const [drawer, setDrawer] = useState(false)
  const [order, setOrder] = useState(sort?.options[0].value)

  const query = useMemo(() => {
    const out = { ...baseParams, ...filterParams(filters, values, dateRange) }
    if (search && applied) out[search.param] = applied
    if (sort) out[sort.param] = order
    return out
  }, [baseParams, filters, values, dateRange, search, applied, sort, order])

  const list = useApiList(path, { ...query, ...(totals ? { with: "summary" } : {}), page: paging.page, limit: paging.limit })
  const rows = list.data?.rows || []
  const total = list.data?.pagination?.total ?? rows.length
  const lookups = {
    locations: useLookup("locations", filters.some((filter) => filter.type === "locations")),
    categories: useLookup("categories", filters.some((filter) => filter.type === "categories")),
    staff: useLookup("staff", filters.some((filter) => filter.type === "staff")),
  }
  const isDefaultDates = defaultDates && values.from === defaultDates.from && values.to === defaultDates.to
  const chips = filterChips(filters, isDefaultDates ? { ...values, from: "", to: "" } : values, lookups)
  const showBar = Boolean(search) || filters.length > 0 || dateRange || Boolean(sort)
  const toFirstPage = () => setPaging((current) => ({ ...current, page: 1 }))
  const applySearch = (next) => {
    if (next.trim() === applied) return
    setApplied(next.trim())
    toFirstPage()
  }
  // Search as the user types, once they pause.
  useEffect(() => {
    if (text.trim() === applied) return undefined
    const timer = setTimeout(() => applySearch(text), SEARCH_DELAY)
    return () => clearTimeout(timer)
    // applySearch only reads the two values below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, applied])
  const setValue = (key, value) => {
    setValues((current) => {
      const next = { ...current, [key]: value }
      return Object.fromEntries(Object.entries(next).filter(([, item]) => isSet(item)))
    })
    toFirstPage()
  }

  return (
    <section className="space-y-5">
      <PageHeader
        section={section}
        title={title}
        description={description}
        actions={
          <>
            {exportName ? (
              <ExportButton
                name={exportName}
                getTables={async () => {
                  const rows = await fetchAll(exportPath || path, query)
                  return rowsToTables(title, exportRows ? exportRows(rows) : rows)
                }}
              />
            ) : null}
            {actions}
          </>
        }
      />
      {kpis && list.data ? <StatCards items={kpis(list.data)} /> : null}
      {children}
      {showBar ? (
        <FilterBar
          search={search}
          text={text}
          setText={setText}
          onSearch={applySearch}
          searching={text.trim() !== applied || (Boolean(applied) && list.isPlaceholderData)}
          filters={filters}
          quick={quickFilters}
          values={values}
          lookups={lookups}
          dateRange={dateRange}
          sort={
            sort && {
              options: sort.options,
              value: order,
              onChange: (next) => {
                setOrder(next)
                toFirstPage()
              },
            }
          }
          onChange={setValue}
          onDates={({ from, to: until }) => {
            setValues((current) => {
              const next = { ...current, from, to: until }
              return Object.fromEntries(Object.entries(next).filter(([, item]) => isSet(item)))
            })
            toFirstPage()
          }}
          onMore={() => setDrawer(true)}
          chips={chips}
          onClearChip={(chip) => {
            setValues((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !chip.clear.includes(key))))
            toFirstPage()
          }}
          onClearAll={() => {
            setValues({})
            toFirstPage()
          }}
        />
      ) : null}
      <DataTable
        key={JSON.stringify(query)}
        columns={columns}
        rows={rows}
        rowKey={rowKey}
        loading={list.isPending}
        error={list.error}
        server={{ total, onChange: (next) => setPaging((current) => (current.page === next.page && current.limit === next.limit ? current : { page: next.page, limit: next.limit })) }}
        onRowClick={to ? (row) => navigate(to(row), { state: { row } }) : onRowClick}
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
          toFirstPage()
        }}
      />
    </section>
  )
}

import { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { useApiList } from "../lib/apiList.js"
import { useDashboardLocation } from "../features/scope/DashboardLocation.jsx"
import { DataTable } from "./DataTable.jsx"
import { PageHeader, StatCards } from "./PageHeader.jsx"

/**
 * A list tab of the dashboard: the page header, optional KPI cards and a server-paged table of one API list.
 *
 *   path:        the API list (e.g. "/api/v1/orders/lists")
 *   columns:     DataTable columns
 *   searchParam: the API's text search parameter (e.g. "q"); null = no search box
 *   filters:     [{ key, label, options, param? }] — sent to the API as param (default key)
 *   dateRange:   true = from / to are sent to the API
 *   to(row):     the detail page of a row (the row opens it on click)
 *   kpis(page):  [{ label, value, hint, icon, tone }] from the loaded page ({ rows, pagination })
 *   withLocation: false = the API is not scoped by the dashboard location
 *   baseParams:  fixed query parameters
 */
export function ListPage({
  section,
  title,
  description,
  path,
  columns,
  searchParam = null,
  searchPlaceholder = "Search…",
  filters = [],
  dateRange = false,
  to = null,
  kpis = null,
  actions = null,
  withLocation = true,
  baseParams = {},
  rowKey = (row) => row.id,
  selection = null,
  emptyText = "Nothing to show yet.",
  tableTitle = null,
  children = null,
}) {
  const navigate = useNavigate()
  const { params: locationParams } = useDashboardLocation()
  const [state, setState] = useState({ page: 1, limit: 20, search: "", filters: {}, from: "", to: "" })

  const params = useMemo(() => {
    const out = { ...baseParams, ...(withLocation ? locationParams : {}), page: state.page, limit: state.limit }
    if (searchParam && state.search) out[searchParam] = state.search
    for (const filter of filters) {
      const value = state.filters[filter.key]
      if (value !== undefined && value !== null && value !== "") out[filter.param || filter.key] = value
    }
    if (dateRange) {
      if (state.from) out.from = state.from
      if (state.to) out.to = state.to
    }
    return out
  }, [state, baseParams, withLocation, locationParams, searchParam, filters, dateRange])

  const query = useApiList(path, params)
  const rows = query.data?.rows || []
  const total = query.data?.pagination?.total ?? rows.length

  return (
    <section className="space-y-5">
      <PageHeader section={section} title={title} description={description} actions={actions} />
      {kpis && query.data ? <StatCards items={kpis(query.data)} /> : null}
      {children}
      <DataTable
        title={tableTitle}
        columns={columns}
        rows={rows}
        rowKey={rowKey}
        loading={query.isPending}
        error={query.error}
        search={searchParam ? { placeholder: searchPlaceholder, text: () => "" } : null}
        filters={filters.map((filter) => ({ ...filter, server: true }))}
        dateRange={dateRange ? { label: "Date", value: () => null } : null}
        server={{ total, onChange: (next) => setState(next) }}
        onRowClick={to ? (row) => navigate(to(row), { state: { row } }) : null}
        selection={selection}
        emptyText={emptyText}
      />
    </section>
  )
}

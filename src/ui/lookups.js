import { useEffect, useMemo, useState } from "react"
import { keepPreviousData, useInfiniteQuery, useQueries, useQueryClient } from "@tanstack/react-query"
import { apiGet, withQuery } from "../lib/http.js"

/*
 * The API lists the dropdowns and filters pick from. Every one is paged and takes q (the search) and
 * ids (only these rows: how the name of a value that was saved before is found).
 *   labelOf(row): its name in the closed box and in the list; noteOf(row): a small second line in the list
 */
const words = (value) => String(value || "").replaceAll("_", " ")
const join = (...parts) => parts.filter(Boolean).join(" · ")

export const LOOKUPS = {
  locations: { path: "/api/v1/locations/lists", labelOf: (row) => row.name, noteOf: (row) => row.city },
  // Each staff member comes with their latest sessions: one is the fewest the API sends.
  staff: { path: "/api/v1/staff", params: { sessions_limit: 1 }, labelOf: (row) => (row.role ? `${row.name} (${words(row.role)})` : row.name), noteOf: (row) => row.location?.name },
  suppliers: { path: "/api/v1/suppliers", labelOf: (row) => row.name, noteOf: (row) => row.phone },
  customers: { path: "/api/v1/customers", labelOf: (row) => join(row.name, row.phone) },
  categories: { path: "/api/v1/categories/lists", labelOf: (row) => row.name },
  // A till is shown by its Device Id, as on the Devices page (its number when it has none).
  devices: { path: "/api/v1/devices", labelOf: (row) => row.device_id || `#${row.id}`, noteOf: (row) => join(`#${row.id}`, row.name, row.location?.name) },
  batches: { path: "/api/v1/batches", labelOf: (row) => join(`Batch #${row.id}`, row.staff?.name), noteOf: (row) => join(row.location?.name, row.status) },
  stores: { path: "/api/v1/admin/stores", labelOf: (row) => row.name, noteOf: (row) => row.owner_name },
}

/** The filter types that pick from a list of the API, and the kind of list; a filter may also name it itself (lookup). */
const TYPE_LOOKUP = { locations: "locations", categories: "categories", staff: "staff" }
export const lookupOf = (filter) => LOOKUPS[filter.lookup || TYPE_LOOKUP[filter.type]] || null

/** Whether several values can be picked. */
export const isMulti = (filter) => ["multi", "locations", "categories"].includes(filter.type)

const PAGE = 20
const SEARCH_DELAY = 300
const rowKey = (path, id) => ["api", path, "row", String(id)]

/** The text, once the typing pauses. */
function usePaused(text) {
  const [paused, setPaused] = useState(text)
  useEffect(() => {
    const timer = setTimeout(() => setPaused(text), SEARCH_DELAY)
    return () => clearTimeout(timer)
  }, [text])
  return paused
}

const NO_ROWS = []
/**
 * The rows of a dropdown, 20 at a time: from the API (source = { path, params }), or from options given
 * ([{ value, label }], for a list the page already holds).
 * { rows, loading, searching, error, more(), hasMore, retry() }
 */
export function useLookupRows({ source, options, text, enabled = true }) {
  const typed = text.trim()
  const q = usePaused(typed)
  const [shown, setShown] = useState(PAGE)
  useEffect(() => setShown(PAGE), [typed])
  const query = useInfiniteQuery({
    queryKey: ["api", source?.path, "pages", source?.params || {}, q],
    queryFn: ({ pageParam }) => apiGet(withQuery(source.path, { ...source.params, q, page: pageParam, limit: PAGE }), { auth: true }),
    initialPageParam: 1,
    getNextPageParam: (last) => ((last.pagination?.page || 1) < (last.pagination?.total_pages || 1) ? last.pagination.page + 1 : undefined),
    placeholderData: keepPreviousData,
    enabled: Boolean(source) && enabled,
  })
  // A row added meanwhile moves the pages on by one: never list a row twice.
  const pages = query.data?.pages
  const fetched = useMemo(() => (pages ? [...new Map(pages.flatMap((page) => page.data || []).map((row) => [row.id, row])).values()] : NO_ROWS), [pages])

  if (!source) {
    const found = (options || NO_ROWS).filter((option) => String(option.label).toLowerCase().includes(typed.toLowerCase()))
    return { rows: found.slice(0, shown), loading: false, searching: false, error: null, hasMore: found.length > shown, more: () => setShown((count) => count + PAGE), retry: () => {} }
  }
  return {
    rows: fetched,
    loading: query.isPending || query.isFetchingNextPage,
    // The rows on show are still the ones of the older text.
    searching: typed !== q || query.isPlaceholderData,
    error: query.error,
    hasMore: Boolean(query.hasNextPage),
    more: () => {
      if (query.hasNextPage && !query.isFetchingNextPage && !query.isPlaceholderData && !query.isFetchNextPageError) query.fetchNextPage()
    },
    retry: () => (fetched.length ? query.fetchNextPage() : query.refetch()),
  }
}

/** wants = [{ source, id }] → the rows in the same order (undefined = still loading or not there). A picked row is known already. */
function useKnownRows(wants) {
  return useQueries({
    queries: wants.map(({ source, id }) => ({
      queryKey: rowKey(source.path, id),
      queryFn: async () => (await apiGet(withQuery(source.path, { ...source.params, ids: id, page: 1, limit: 1 }), { auth: true })).data?.[0] ?? null,
    })),
  }).map((query) => query.data || undefined)
}

/** The row of each picked id of one list. */
export const useLookupPicked = (source, ids) => useKnownRows(source ? ids.map((id) => ({ source, id })) : [])

/** Remembers a picked row, so that its name shows without asking the API again. */
export function useRememberRow() {
  const client = useQueryClient()
  return (source, row) => source && row && client.setQueryData(rowKey(source.path, row.id), row)
}

const listOf = (value) => (Array.isArray(value) ? value : value ? String(value).split(",") : [])
/** A function (filter, value) → the name of a picked value, for the chips of the applied filters. */
export function useFilterNames(filters, values) {
  const wants = filters.flatMap((filter) => {
    const source = lookupOf(filter)
    const fixed = new Set((filter.options || []).map((option) => String(option.value)))
    return source ? listOf(values[filter.key]).filter((id) => !fixed.has(String(id))).map((id) => ({ filter, source, id: String(id) })) : []
  })
  const rows = useKnownRows(wants)
  return (filter, value) => {
    const option = (filter.options || []).find((entry) => String(entry.value) === String(value))
    if (option) return option.label
    const at = wants.findIndex((want) => want.filter === filter && want.id === String(value))
    return rows[at] ? wants[at].source.labelOf(rows[at]) : lookupOf(filter) ? `#${value}` : value
  }
}

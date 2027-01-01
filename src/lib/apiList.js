import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { apiGet, withQuery } from "./http.js"

const auth = { auth: true }

/**
 * A paged list of the API (the endpoint-documentation shape): { rows, pagination }.
 * params are sent as the query string (empty values are left out).
 */
export function useApiList(path, params = {}, options = {}) {
  return useQuery({
    queryKey: ["api", path, params],
    queryFn: async () => {
      const json = await apiGet(withQuery(path, params), auth)
      // summary: the totals some lists send next to the page (e.g. cash movements).
      return { rows: Array.isArray(json.data) ? json.data : [], pagination: json.pagination || null, summary: json.summary || null, data: json.data }
    },
    placeholderData: keepPreviousData,
    enabled: options.enabled !== false,
  })
}

/** One record of the API (GET /…/:id): its data, and the pagination when the reply has one. */
export function useApiOne(path, params = {}, options = {}) {
  return useQuery({
    queryKey: ["api", path, params],
    queryFn: async () => {
      const json = await apiGet(withQuery(path, params), auth)
      return { data: json.data ?? null, pagination: json.pagination || null }
    },
    enabled: options.enabled !== false && Boolean(path),
    // fresh: asked again every time it comes on screen, whatever is cached.
    ...(options.fresh ? { refetchOnMount: "always" } : {}),
  })
}

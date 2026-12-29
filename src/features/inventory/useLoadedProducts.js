import { useQueries } from "@tanstack/react-query"
import { apiGet, withQuery } from "../../lib/http.js"
import { targetsOf } from "./movementLines.js"

const one = (path, params = {}) => ({
  queryKey: ["api", path, params],
  queryFn: async () => {
    const json = await apiGet(withQuery(path, params), { auth: true })
    return { data: json.data ?? null, rows: Array.isArray(json.data) ? json.data : [], pagination: json.pagination || null }
  },
})

/**
 * The products a form works with, each with its packs and variants and its stock at every branch (kept fresh
 * by the live sync). Returns { loaded: Map(id → { product, targets, stock }), failed: [{ id, message }] }.
 */
export function useLoadedProducts(ids) {
  const products = useQueries({ queries: ids.map((id) => one(`/api/v1/products/${id}`)) })
  const stocks = useQueries({ queries: ids.map((id) => one("/api/v1/products/stock", { product_id: id, limit: 1 })) })
  const loaded = new Map()
  const failed = []
  ids.forEach((id, index) => {
    const product = products[index].data?.data
    const problem = products[index].error || stocks[index].error
    if (product && stocks[index].data) loaded.set(id, { product, targets: targetsOf(product), stock: stocks[index].data.rows[0]?.product || null })
    else if (problem) failed.push({ id, message: problem.message })
  })
  return { loaded, failed }
}

/** The stock rows (one per branch) of a line's product or variant. */
export const stockRowsOf = (stock, variantId) => (variantId == null ? stock : (stock?.variants || []).find((row) => Number(row.id) === variantId))?.stock || []

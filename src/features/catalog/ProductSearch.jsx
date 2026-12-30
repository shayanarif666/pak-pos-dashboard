import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Loader2, Package, ScanBarcode, Search } from "lucide-react"
import { apiGet, withQuery } from "../../lib/http.js"
import { withUnit } from "../../ui/units.js"
import { useFollowBox } from "../../ui/useFollowBox.js"

/*
 * The product picker of the dashboard: GET /products/search (name, SKU or barcode, a page at a time) —
 * never the whole catalog. A scanner's barcode + Enter picks the exact hit. Used by Record stock movement
 * and the discount forms.
 */

const SEARCH_LIMIT = 20

export function Thumb({ src, title, size = "h-9 w-9" }) {
  return src ? (
    <img src={src} alt="" className={`${size} shrink-0 rounded-md border border-slate-200 object-cover`} />
  ) : (
    <span className={`${size} flex shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-400`} title={title}>
      <Package className="h-4 w-4" aria-hidden="true" />
    </span>
  )
}

/** Pages of GET /products/search for q (debounced); more() loads the next page. */
function useProductSearch(text, enabled) {
  // loadedQuery: the text the rows are for (the rows of an older text are not the answer yet).
  const [state, setState] = useState({ rows: [], page: 1, total: 0, loading: false, error: "", loadedQuery: null })
  const [query, setQuery] = useState(text)
  const run = useRef(0)

  // Wait for the typing to stop (300 ms) before asking the server.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300)
    return () => clearTimeout(timer)
  }, [text])

  const load = async (q, page) => {
    const id = ++run.current
    setState((current) => ({ ...current, loading: true, error: "" }))
    try {
      const json = await apiGet(withQuery("/api/v1/products/search", { q, page, limit: SEARCH_LIMIT }), { auth: true })
      if (id !== run.current) return
      const rows = Array.isArray(json.data) ? json.data : []
      setState((current) => ({
        rows: page === 1 ? rows : [...current.rows, ...rows],
        page,
        total: json.pagination?.total ?? rows.length,
        loading: false,
        error: "",
        loadedQuery: q,
      }))
    } catch (err) {
      if (id === run.current) setState((current) => ({ ...current, loading: false, error: err.message }))
    }
  }

  useEffect(() => {
    // One letter finds too much: wait for two (empty = the newest products).
    if (!enabled || query.length === 1) return
    load(query, 1)
    // load is stable enough: it only reads its arguments.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, enabled])

  return {
    ...state,
    settled: state.loadedQuery === text.trim() && query === text.trim() && !state.loading,
    tooShort: text.trim().length === 1,
    hasMore: state.rows.length < state.total,
    more: () => load(query, state.page + 1),
    query,
  }
}

/** The product picker: type a name, SKU or barcode (or scan it) and pick from the results. */
export function ProductSearch({ onPick, addedIds = [], label = "Product *", placeholder = "Search by name, SKU or barcode — or scan it" }) {
  const [text, setText] = useState("")
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [pendingEnter, setPendingEnter] = useState(false)
  const box = useRef(null)
  const panel = useRef(null)
  const place = useFollowBox(box, open, { max: 384 })
  const search = useProductSearch(text, open)

  useEffect(() => {
    const close = (event) => {
      if (!box.current?.contains(event.target) && !panel.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [])
  useEffect(() => setActive(0), [search.query])
  useEffect(() => {
    if (open) panel.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" })
  }, [active, open])

  const pick = (row) => {
    onPick(row)
    setText("")
    setOpen(false)
    setPendingEnter(false)
  }

  // A scanner types the barcode and presses Enter at once: pick the exact hit when the results arrive.
  useEffect(() => {
    if (!pendingEnter || !search.settled) return
    const exact = search.rows.find((row) => row.exact)
    if (exact) pick(exact)
    else if (search.rows.length === 1) pick(search.rows[0])
    setPendingEnter(false)
    // pick only closes the box; the results are what change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingEnter, search.settled, search.rows])

  const onKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setOpen(true)
      if (search.hasMore && !search.loading && active >= search.rows.length - 2) search.more()
      setActive((index) => Math.min(index + 1, Math.max(search.rows.length - 1, 0)))
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setActive((index) => Math.max(index - 1, 0))
    } else if (event.key === "Enter") {
      event.preventDefault()
      if (!search.settled) setPendingEnter(true)
      else {
        const exact = search.rows.find((row) => row.exact)
        const row = exact || search.rows[active]
        if (row) pick(row)
      }
    } else if (event.key === "Escape" || event.key === "Tab") {
      setOpen(false)
    }
  }

  return (
    <div>
      <label className="block">
        {label ? <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span> : null}
        <span ref={box} className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            role="combobox"
            aria-expanded={open}
            aria-autocomplete="list"
            className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-10 text-sm outline-none placeholder:text-slate-400 hover:border-brand-300 focus:border-brand-400"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
            {search.loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ScanBarcode className="h-4 w-4" aria-hidden="true" />}
          </span>
        </span>
      </label>
      {place ? createPortal(
        <div ref={panel} style={place} className="fixed z-[80] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white p-1 shadow-[0_12px_32px_-12px_rgba(16,24,40,0.25)]" role="listbox">
          {search.tooShort ? (
            <p className="px-3 py-4 text-center text-sm text-slate-500">Type one more letter…</p>
          ) : search.error ? (
            <p className="px-3 py-4 text-center text-sm text-rose-600">{search.error}</p>
          ) : !search.rows.length ? (
            <p className="px-3 py-4 text-center text-sm text-slate-500">{search.loading ? "Searching…" : search.query ? `No product matches “${search.query}”.` : "No products yet."}</p>
          ) : (
            <>
              {!search.query ? <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Newest products</p> : null}
              {search.rows.map((row, index) => (
                <button
                  key={row.id}
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => pick(row)}
                  className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left ${index === active ? "bg-brand-50" : "hover:bg-slate-50"}`}
                >
                  <Thumb src={row.matched_variant?.image || row.image} title={row.title} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-slate-900">{row.title}</span>
                      {row.matched_variant ? <span className="shrink-0 rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">{row.matched_variant.name}</span> : null}
                      {row.exact ? <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">Exact</span> : null}
                      {addedIds.includes(row.id) ? <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">Added</span> : null}
                    </span>
                    <span className="block truncate font-mono text-[11px] text-slate-500">
                      #{row.id} · {row.matched_variant?.sku || row.sku}
                      {row.matched_variant?.barcode || row.barcode ? ` · ${row.matched_variant?.barcode || row.barcode}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-slate-500">
                    <span className="block">{row.has_variants ? `${row.total_variants} variants` : row.category?.name || ""}</span>
                    <span className="block tabular-nums">{withUnit(row.total_qty, row.unit)} in stock</span>
                  </span>
                </button>
              ))}
              {search.hasMore ? (
                <button type="button" onClick={search.more} disabled={search.loading} className="mt-1 w-full rounded-lg px-3 py-2 text-center text-sm font-medium text-brand-700 hover:bg-brand-50 disabled:opacity-60">
                  {search.loading ? "Loading…" : `Show more (${search.total - search.rows.length} left)`}
                </button>
              ) : null}
            </>
          )}
        </div>,
        document.body,
      ) : null}
    </div>
  )
}


import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { ArrowLeft, Loader2, Package, Plus, ScanBarcode, Search, Trash2, X } from "lucide-react"
import { useAuth } from "../../auth/AuthContext.jsx"
import { resolveDashboardLocation } from "../../features/catalog/dashboardLocation.js"
import { useLocationsQuery, useProductQuery } from "../../features/catalog/catalogQuery.jsx"
import { useCreateStockMovementsBulk, useSuppliersQuery } from "../../features/inventory/inventoryQuery.js"
import { useStaffQuery } from "../../features/operations/operationsQuery.js"
import { apiGet, withQuery } from "../../lib/http.js"
import { useApiList } from "../../lib/apiList.js"
import { Button } from "../../ui/Button.jsx"
import { Checkbox } from "../../ui/Checkbox.jsx"
import { Input } from "../../ui/Input.jsx"
import { PageHeader } from "../../ui/PageHeader.jsx"
import { Select } from "../../ui/Select.jsx"
import { PageLoader } from "../../ui/Spinner.jsx"
import { useToast } from "../../ui/Toast.jsx"
import { unitShort, withUnit } from "../../ui/units.js"

/*
 * New stock movement (/movements/new) — the Bulk Stock Movements body:
 * { staffId, items: [{ product_id, movement_type, reason, supplier_id?, reason_note?,
 *   variants: [{ id, stock: [{ location_id, qty, stock_unit?, expiry_date?, lot_id? }] }] | stock: [...] }] }.
 *
 * Products are found with GET /products/search (name, SKU or barcode — a page at a time, never the whole
 * catalog); the picked product's detail is fetched on its own. Its variants are a checklist table: the ticked
 * variants × the ticked locations, one qty per cell (an empty cell is skipped).
 */

const TYPES = [
  { value: "stock_in", label: "Stock in" },
  { value: "stock_out", label: "Stock out" },
  { value: "adjustment", label: "Adjustment (count)" },
]
// Reasons per type (opening_balance is written when a product is created).
const REASONS_BY_TYPE = {
  stock_in: ["purchase", "customer_return", "other"],
  stock_out: ["damage", "expiry", "waste", "theft", "return_to_supplier", "other"],
  adjustment: ["count", "other"],
}
// A supplier goes with a purchase or a return to the supplier.
const SUPPLIER_REASONS = new Set(["purchase", "return_to_supplier"])
const label = (value) => String(value || "").replaceAll("_", " ")
const SEARCH_LIMIT = 20

// A pack product / pack variant: units per pack (null = loose). Its qty can be given in packs.
function packSizeOf(row) {
  const size = Number(row?.pack_size)
  return row?.is_pack_product && size >= 2 ? size : null
}

let nextKey = 1
const newItem = () => ({
  key: nextKey++,
  // The search row picked: { id (product number), title, sku, image, ... } and the variant a scan matched.
  picked: null,
  movement_type: "stock_in",
  reason: "purchase",
  // Empty = the supplier / note given once above.
  supplier_id: "",
  reason_note: "",
  // { "targetKey|locationId": { qty, lot_id } } and { targetKey: { stock_unit, expiry_date } }.
  qtys: {},
  rowOpts: {},
  // The ticked variants (target keys); a product without variants has one target, "product".
  selected: [],
  // Filled from the product's detail: what can be moved and where it is sold.
  targets: [],
  soldAt: null,
  hasVariants: false,
})

function Section({ title, description, actions, children }) {
  return (
    <section className="rounded-[24px] border border-slate-200 bg-white p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-950">{title}</h2>
          {description ? <p className="mt-0.5 text-sm text-slate-500">{description}</p> : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  )
}

function Thumb({ src, title, size = "h-9 w-9" }) {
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
function ProductSearch({ onPick, addedIds }) {
  const [text, setText] = useState("")
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [pendingEnter, setPendingEnter] = useState(false)
  const box = useRef(null)
  const search = useProductSearch(text, open)

  useEffect(() => {
    const close = (event) => {
      if (box.current && !box.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [])
  useEffect(() => setActive(0), [search.query])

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
    } else if (event.key === "Escape") {
      setOpen(false)
    }
  }

  return (
    <div ref={box} className="relative">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-slate-700">Product *</span>
        <span className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder="Search by name, SKU or barcode — or scan it"
            role="combobox"
            aria-expanded={open}
            aria-autocomplete="list"
            className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-10 text-sm outline-none placeholder:text-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
            {search.loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ScanBarcode className="h-4 w-4" aria-hidden="true" />}
          </span>
        </span>
      </label>
      {open ? (
        <div className="absolute left-0 right-0 z-30 mt-1 max-h-96 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-[0_12px_32px_-12px_rgba(16,24,40,0.25)]" role="listbox">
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
                      {row.exact ? <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">Exact</span> : null}
                      {addedIds.includes(row.id) ? <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">Added</span> : null}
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
        </div>
      ) : null}
    </div>
  )
}

/** One product of the movement: its type, reason, supplier and the qty per ticked variant and location. */
function MovementItem({ index, item, onChange, onRemove, suppliers, locations, canRemove, addedIds, defaults }) {
  const productId = item.picked?.id ?? null
  // The product (variants, packs, where it is sold) and, apart, its stock with the lots per location.
  const productQuery = useProductQuery(productId, {}, { enabled: Boolean(productId) })
  const stockQuery = useApiList("/api/v1/products/stock", { product_id: productId, limit: 1 }, { enabled: Boolean(productId) })
  const product = productId ? productQuery.data : null
  const stockRow = productId ? stockQuery.data?.rows?.[0]?.product || null : null
  const initialised = useRef(null)

  // Keep what the body needs on the item; a scanned variant comes ticked alone (only when a product is picked).
  useEffect(() => {
    if (!product || Number(product.id) !== Number(productId)) return
    const stocksOf = (list) => (list || []).map((stock) => ({ location_id: stock.location?.id, qty: stock.qty, lots: stock.lots || [] }))
    const targets = product.has_variants
      ? (product.variants || []).map((variant) => ({
          key: String(variant.id),
          label: variant.name,
          sku: variant.sku,
          image: variant.image || null,
          stocks: stocksOf(stockRow?.variants?.find((row) => Number(row.id) === Number(variant.id))?.stock),
          packSize: packSizeOf(variant),
          unit: product.unit,
          active: variant.is_active !== false,
        }))
      : [{ key: "product", label: product.title, sku: product.sku, image: null, stocks: stocksOf(stockRow?.stock), packSize: packSizeOf(product), unit: product.unit, active: true }]
    const first = initialised.current !== productId
    initialised.current = productId
    const matched = item.picked?.matched_variant?.id
    onChange((current) => ({
      ...current,
      targets,
      hasVariants: Boolean(product.has_variants),
      soldAt: product.location_scope === "selected" ? (product.location_ids || []).map(Number) : null,
      ...(first
        ? { selected: !product.has_variants ? ["product"] : matched && targets.some((target) => target.key === String(matched)) ? [String(matched)] : [] }
        : {}),
    }))
    // onChange updates this item only; the product and its stock are what change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, stockRow])

  const set = (fields) => onChange((current) => ({ ...current, ...fields }))
  const shownLocations = locations.filter((location) => !item.soldAt || item.soldAt.includes(location.id))
  const skipped = locations.filter((location) => item.soldAt && !item.soldAt.includes(location.id))
  const cellOf = (target, locationId) => item.qtys[`${target.key}|${locationId}`] || { qty: "", lot_id: "" }
  const optsOf = (target) => item.rowOpts[target.key] || { stock_unit: target.packSize ? "pack" : "unit", expiry_date: "" }
  const patchCell = (target, locationId, field, value) =>
    onChange((current) => {
      const id = `${target.key}|${locationId}`
      return { ...current, qtys: { ...current.qtys, [id]: { ...(current.qtys[id] || { qty: "", lot_id: "" }), [field]: value } } }
    })
  const patchOpts = (target, field, value) =>
    onChange((current) => ({ ...current, rowOpts: { ...current.rowOpts, [target.key]: { ...optsOf(target), ...(current.rowOpts[target.key] || {}), [field]: value } } }))
  const toggle = (key) => set({ selected: item.selected.includes(key) ? item.selected.filter((value) => value !== key) : [...item.selected, key] })
  const allTicked = item.targets.length > 0 && item.selected.length === item.targets.length
  const anyPack = item.targets.some((target) => target.packSize)
  const isIn = item.movement_type === "stock_in"
  const defaultSupplier = suppliers.find((row) => String(row.id) === String(defaults.supplier_id))

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">Product {index + 1}</p>
        {canRemove ? (
          <Button variant="icon" type="button" aria-label={`Remove product ${index + 1}`} title="Remove" onClick={onRemove}>
            <Trash2 className="h-4 w-4 text-rose-600" />
          </Button>
        ) : null}
      </div>

      {item.picked ? (
        <div className="mb-3 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
          <Thumb src={item.picked.image} title={item.picked.title} size="h-11 w-11" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">{item.picked.title}</p>
            <p className="truncate font-mono text-[11px] text-slate-500">
              #{item.picked.id} · {item.picked.sku}
              {item.picked.category?.name ? ` · ${item.picked.category.name}` : ""}
            </p>
          </div>
          <Button type="button" variant="ghost" onClick={() => set({ picked: null, qtys: {}, rowOpts: {}, selected: [], targets: [], soldAt: null, hasVariants: false })}>
            <X className="h-4 w-4" /> Change
          </Button>
        </div>
      ) : (
        <div className="mb-3">
          <ProductSearch addedIds={addedIds} onPick={(row) => set({ picked: row, qtys: {}, rowOpts: {}, selected: [], targets: [], soldAt: null, hasVariants: false })} />
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select label="Type" value={item.movement_type} onChange={(e) => set({ movement_type: e.target.value, reason: REASONS_BY_TYPE[e.target.value][0] })}>
          {TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </Select>
        <Select label="Reason" value={item.reason} onChange={(e) => set({ reason: e.target.value })}>
          {REASONS_BY_TYPE[item.movement_type].map((reason) => (
            <option key={reason} value={reason}>
              {label(reason)}
            </option>
          ))}
        </Select>
        {SUPPLIER_REASONS.has(item.reason) ? (
          <Select label="Supplier" value={item.supplier_id} onChange={(e) => set({ supplier_id: e.target.value })}>
            <option value="">{defaultSupplier ? `Same as above (${defaultSupplier.name})` : "Same as above (none)"}</option>
            {suppliers.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </Select>
        ) : null}
        <Input
          className={SUPPLIER_REASONS.has(item.reason) ? "" : "lg:col-span-2"}
          label="Note"
          placeholder={defaults.reason_note ? `Same as above: ${defaults.reason_note}` : "e.g. Bill #4521"}
          value={item.reason_note}
          onChange={(e) => set({ reason_note: e.target.value })}
        />
      </div>

      {!item.picked ? null : productQuery.isPending ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading product…
        </p>
      ) : productQuery.error ? (
        <p className="mt-4 text-sm text-rose-600">{productQuery.error.message}</p>
      ) : !locations.length ? (
        <p className="mt-4 text-sm text-amber-700">Tick a location above to enter quantities.</p>
      ) : !shownLocations.length ? (
        <p className="mt-4 text-sm text-amber-700">This product is not sold at the locations ticked above.</p>
      ) : (
        <div className="mt-4 space-y-2">
          <p className="text-xs text-slate-500">
            {item.hasVariants ? "Tick the variants to move. " : ""}
            {item.movement_type === "adjustment" ? "Qty with a sign: +5 adds, -5 takes away." : "Positive qty."} Leave a location empty to skip it.
            {skipped.length ? ` Not sold at ${skipped.map((row) => row.name).join(", ")}.` : ""}
          </p>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  {item.hasVariants ? (
                    <th className="w-10 px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label="Select all variants"
                        className="h-4 w-4 rounded border-slate-300 accent-brand-700"
                        checked={allTicked}
                        onChange={() => set({ selected: allTicked ? [] : item.targets.map((target) => target.key) })}
                      />
                    </th>
                  ) : null}
                  <th className="px-3 py-2.5">{item.hasVariants ? "Variant" : "Product"}</th>
                  {shownLocations.map((location) => (
                    <th key={location.id} className="px-3 py-2.5">{location.name}</th>
                  ))}
                  {anyPack ? <th className="px-3 py-2.5">Qty in</th> : null}
                  {isIn ? <th className="px-3 py-2.5">Expiry</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {item.targets.map((target) => {
                  const ticked = item.selected.includes(target.key)
                  const opts = optsOf(target)
                  const inPacks = Boolean(target.packSize) && opts.stock_unit === "pack"
                  return (
                    <tr key={target.key} className={ticked ? "" : "bg-slate-50/60"}>
                      {item.hasVariants ? (
                        <td className="px-3 py-2.5 align-top">
                          <input type="checkbox" aria-label={`Select ${target.label}`} className="mt-2 h-4 w-4 rounded border-slate-300 accent-brand-700" checked={ticked} onChange={() => toggle(target.key)} />
                        </td>
                      ) : null}
                      <td className="px-3 py-2.5 align-top">
                        <span className="flex min-w-[10rem] items-center gap-2.5">
                          {item.hasVariants ? <Thumb src={target.image || item.picked.image} title={target.label} size="h-8 w-8" /> : null}
                          <span className="min-w-0">
                            <span className={`block truncate font-medium ${ticked ? "text-slate-900" : "text-slate-500"}`}>
                              {item.hasVariants ? <span className="mr-1.5 text-xs font-normal text-slate-400">#{target.key}</span> : null}
                              {target.label}
                            </span>
                            <span className="block truncate text-[11px] text-slate-500">
                              {target.sku}
                              {target.packSize ? ` · pack of ${withUnit(target.packSize, target.unit)}` : ""}
                              {!target.active ? " · inactive" : ""}
                            </span>
                          </span>
                        </span>
                      </td>
                      {shownLocations.map((location) => {
                        const cell = cellOf(target, location.id)
                        const stockHere = target.stocks.find((stock) => stock.location_id === location.id)
                        const nowQty = Number(stockHere?.qty || 0)
                        const lots = stockHere?.lots || []
                        return (
                          <td key={location.id} className="px-3 py-2.5 align-top">
                            <input
                              type="number"
                              aria-label={`${target.label} at ${location.name}`}
                              disabled={!ticked}
                              min={item.movement_type === "adjustment" ? undefined : "0"}
                              step={inPacks ? "1" : "0.01"}
                              placeholder={inPacks ? "Packs" : unitShort(target.unit)}
                              value={cell.qty}
                              onChange={(e) => patchCell(target, location.id, "qty", e.target.value)}
                              className="h-9 w-28 rounded-lg border border-slate-300 bg-white px-2.5 text-sm tabular-nums outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15 disabled:cursor-not-allowed disabled:bg-slate-100"
                            />
                            <span className="mt-1 block text-[11px] text-slate-500">
                              Now {withUnit(nowQty, target.unit)}
                              {target.packSize ? ` (${Math.floor(nowQty / target.packSize)} packs)` : ""}
                              {inPacks && cell.qty !== "" ? ` · = ${Number(cell.qty) * target.packSize} ${unitShort(target.unit)}` : ""}
                            </span>
                            {!isIn && ticked && lots.length ? (
                              // Stock out / adjustment: which lot (default: the one that expires first).
                              <select
                                aria-label={`Stock # of ${target.label} at ${location.name}`}
                                value={cell.lot_id || ""}
                                onChange={(e) => patchCell(target, location.id, "lot_id", e.target.value)}
                                className="mt-1 h-8 w-40 rounded-lg border border-slate-300 bg-white px-2 text-xs outline-none focus:border-brand-600"
                              >
                                <option value="">Soonest expiry first</option>
                                {lots.map((lot) => (
                                  <option key={lot.id} value={lot.id}>
                                    #{lot.id} · {lot.qty} left{lot.expiry_date ? ` · exp. ${lot.expiry_date}` : ""}
                                  </option>
                                ))}
                              </select>
                            ) : null}
                          </td>
                        )
                      })}
                      {anyPack ? (
                        <td className="px-3 py-2.5 align-top">
                          {target.packSize ? (
                            <select
                              aria-label={`Qty in for ${target.label}`}
                              disabled={!ticked}
                              value={opts.stock_unit}
                              onChange={(e) => patchOpts(target, "stock_unit", e.target.value)}
                              className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm outline-none focus:border-brand-600 disabled:bg-slate-100"
                            >
                              <option value="pack">Packs (× {target.packSize})</option>
                              <option value="unit">Loose ({unitShort(target.unit)})</option>
                            </select>
                          ) : (
                            <span className="text-xs text-slate-400">{unitShort(target.unit)}</span>
                          )}
                        </td>
                      ) : null}
                      {isIn ? (
                        <td className="px-3 py-2.5 align-top">
                          {/* A new expiry date makes a new lot; the same date adds to that lot. */}
                          <input
                            type="date"
                            aria-label={`Expiry of ${target.label}`}
                            disabled={!ticked}
                            value={opts.expiry_date}
                            onChange={(e) => patchOpts(target, "expiry_date", e.target.value)}
                            className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm outline-none focus:border-brand-600 disabled:bg-slate-100"
                          />
                        </td>
                      ) : null}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

export function StockMovementFormPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()
  const isAdmin = auth.user.role === "store_admin"
  const tokenLocation = resolveDashboardLocation(auth)
  const locationsQuery = useLocationsQuery({ enabled: isAdmin })
  const suppliersQuery = useSuppliersQuery()
  const staffQuery = useStaffQuery()
  const saveBulk = useCreateStockMovementsBulk()

  // A store admin ticks the locations; a manager moves stock at their own location only.
  const allLocations = useMemo(
    () => (isAdmin ? (locationsQuery.data || []).filter((row) => row.is_active !== false) : tokenLocation ? [tokenLocation] : []),
    [isAdmin, locationsQuery.data, tokenLocation]
  )
  const [locationIds, setLocationIds] = useState(null)
  const pickedIds = locationIds ?? (allLocations.length === 1 ? [allLocations[0].id] : [])
  const pickedLocations = allLocations.filter((row) => pickedIds.includes(row.id))
  const allPicked = allLocations.length > 0 && pickedLocations.length === allLocations.length
  const [staffId, setStaffId] = useState("")
  // The supplier and note of the whole bill; a product can still give its own.
  const [defaults, setDefaults] = useState({ supplier_id: "", reason_note: "" })
  const [items, setItems] = useState(() => [newItem()])
  const [error, setError] = useState("")

  const staff = (staffQuery.data || []).filter((row) => row.is_active !== false)
  const suppliers = suppliersQuery.data || []
  const addedIds = items.map((item) => item.picked?.id).filter((id) => id != null)

  const toggleLocation = (id) => setLocationIds(pickedIds.includes(id) ? pickedIds.filter((value) => value !== id) : [...pickedIds, id])
  const updateItem = (key) => (update) =>
    setItems((current) => current.map((row) => (row.key === key ? (typeof update === "function" ? update(row) : update) : row)))

  /** The item as the API takes it, or null when no qty was entered. */
  function itemBody(item) {
    const rowsOf = (target) => {
      const opts = item.rowOpts[target.key] || { stock_unit: target.packSize ? "pack" : "unit", expiry_date: "" }
      const inPacks = Boolean(target.packSize) && opts.stock_unit === "pack"
      return pickedLocations
        .filter((location) => !item.soldAt || item.soldAt.includes(location.id))
        .map((location) => {
          const cell = item.qtys[`${target.key}|${location.id}`]
          if (!cell || cell.qty === "" || Number(cell.qty) === 0) return null
          return {
            location_id: location.id,
            qty: Number(cell.qty),
            ...(inPacks ? { stock_unit: "pack" } : {}),
            ...(opts.expiry_date && item.movement_type === "stock_in" ? { expiry_date: opts.expiry_date } : {}),
            // The lot to take from (stock out / adjustment); left out = the one that expires first.
            ...(cell.lot_id && item.movement_type !== "stock_in" ? { lot_id: Number(cell.lot_id) } : {}),
          }
        })
        .filter(Boolean)
    }
    const supplier = item.supplier_id || defaults.supplier_id
    const note = item.reason_note.trim() || defaults.reason_note.trim()
    const body = {
      product_id: item.picked.id,
      movement_type: item.movement_type,
      reason: item.reason,
      ...(SUPPLIER_REASONS.has(item.reason) && supplier ? { supplier_id: supplier } : {}),
      ...(note ? { reason_note: note } : {}),
    }
    const ticked = item.targets.filter((target) => item.selected.includes(target.key))
    if (item.hasVariants) {
      body.variants = ticked.map((target) => ({ id: Number(target.key), stock: rowsOf(target) })).filter((row) => row.stock.length)
      return body.variants.length ? body : null
    }
    body.stock = ticked.length ? rowsOf(ticked[0]) : []
    return body.stock.length ? body : null
  }

  async function save(event) {
    event.preventDefault()
    setError("")
    if (!pickedLocations.length) return setError("Tick at least one location the stock came in at (or left from).")
    const chosen = items.filter((item) => item.picked)
    if (!chosen.length) return setError("Search and pick at least one product.")
    const noVariant = chosen.find((item) => item.hasVariants && !item.selected.length)
    if (noVariant) return setError(`Product ${items.indexOf(noVariant) + 1}: tick at least one variant.`)
    const bodies = chosen.map(itemBody)
    const empty = bodies.findIndex((body) => !body)
    if (empty >= 0) return setError(`Product ${items.indexOf(chosen[empty]) + 1}: enter a quantity for at least one location.`)
    try {
      const json = await saveBulk.mutateAsync({ ...(staffId ? { staffId } : {}), items: bodies })
      const failed = json?.data?.failed || []
      if (failed.length) {
        // "Product 1 · 1.5L · Defense View: …" — which row failed, each message once.
        const locationName = (ref) => allLocations.find((row) => row.id === ref || String(row.location_number) === String(ref))?.name
        const lines = failed.map((row) => {
          const item = chosen[row.index]
          const variant = item?.targets.find((target) => target.key === String(row.variant_id))?.label
          const where = [`Product ${items.indexOf(item) + 1}`, variant, locationName(row.location_id)].filter(Boolean).join(" · ")
          return `${where}: ${row.message}`
        })
        setError([...new Set(lines)].join("\n"))
        toast(`Saved ${json?.data?.created_count ?? 0}, ${failed.length} failed`, "error")
        return
      }
      toast("Stock movement recorded")
      navigate("/movements")
    } catch (err) {
      setError(err.message)
    }
  }

  if (isAdmin && locationsQuery.isPending) return <PageLoader label="Loading…" />

  return (
    <section className="space-y-6">
      <Link to="/movements" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" />
        Back to stock movements
      </Link>
      <PageHeader
        section="Inventory"
        title="Record stock movement"
        description="Stock in, stock out or a count for one or more products, at all, one or several locations. Search a product by name, SKU or barcode (or scan it), then tick its variants."
      />

      <form onSubmit={save} className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-3">
          <Section title="Locations" description={isAdmin ? "Where the stock came in (or left): all, one or several." : "Your location."}>
            {allLocations.length ? (
              <div className="space-y-3">
                {isAdmin && allLocations.length > 1 ? (
                  <Checkbox label="All locations" checked={allPicked} onChange={() => setLocationIds(allPicked ? [] : allLocations.map((row) => row.id))} />
                ) : null}
                <div className="grid gap-2 sm:grid-cols-2">
                  {allLocations.map((row) => (
                    <Checkbox key={row.id} label={row.name} checked={pickedIds.includes(row.id)} disabled={!isAdmin} onChange={() => toggleLocation(row.id)} />
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500">No location on this account.</p>
            )}
          </Section>
          <Section title="Bill details" description="The supplier and note for every product below; a product can still give its own.">
            <div className="space-y-3">
              <Select label="Supplier" value={defaults.supplier_id} onChange={(e) => setDefaults((current) => ({ ...current, supplier_id: e.target.value }))}>
                <option value="">No supplier</option>
                {suppliers.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </Select>
              <Input label="Note" placeholder="e.g. Bill #4521" value={defaults.reason_note} onChange={(e) => setDefaults((current) => ({ ...current, reason_note: e.target.value }))} />
              <p className="text-xs text-slate-500">The supplier is saved on purchases and returns to the supplier.</p>
            </div>
          </Section>
          <Section title="Done by" description="The staff member who received or removed the stock.">
            <Select label="Staff" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
              <option value="">Me ({auth.user.name})</option>
              {staff
                .filter((row) => row.id !== auth.user.id)
                .map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name} · {label(row.role)}
                  </option>
                ))}
            </Select>
          </Section>
        </div>

        <Section
          title="Products"
          description="One block per product and reason. Each ticked variant gets a quantity per ticked location."
          actions={
            <Button type="button" variant="ghost" onClick={() => setItems((current) => [...current, newItem()])}>
              <Plus className="h-4 w-4" /> Add product
            </Button>
          }
        >
          <div className="space-y-4">
            {items.map((item, index) => (
              <MovementItem
                key={item.key}
                index={index}
                item={item}
                onChange={updateItem(item.key)}
                onRemove={() => setItems((current) => current.filter((row) => row.key !== item.key))}
                suppliers={suppliers}
                locations={pickedLocations}
                canRemove={items.length > 1}
                addedIds={addedIds}
                defaults={defaults}
              />
            ))}
          </div>
        </Section>

        {error ? <p className="whitespace-pre-line rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
        <div className="flex justify-end gap-3">
          <Link to="/movements">
            <Button variant="ghost" type="button">Cancel</Button>
          </Link>
          <Button type="submit" disabled={saveBulk.isPending}>{saveBulk.isPending ? "Saving…" : "Record movement"}</Button>
        </div>
      </form>
    </section>
  )
}

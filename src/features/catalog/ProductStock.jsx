import { Fragment, useState } from "react"
import { ChevronRight, MapPin, Pencil, Plus } from "lucide-react"
import { useAuth } from "../../auth/AuthContext.jsx"
import { useApiList } from "../../lib/apiList.js"
import { useBulkPatch, usePost } from "../../pages/store2/common.jsx"
import { Button } from "../../ui/Button.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { Badge, IdChip, qty } from "../../ui/cells.jsx"
import { hasLooseStock, packTotal } from "./productForm.js"
import { stockLines } from "./stockLines.js"

// Reasons a stock change can be saved with (PATCH /product-stocks/bulk); count = a shelf count.
const STOCK_EDIT_REASONS = ["count", "purchase", "customer_return", "damage", "expiry", "waste", "theft", "return_to_supplier", "other"].map((value) => ({
  value,
  label: value.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase()),
}))
// The low stock level counts packs, or single units (shown with the product's unit, e.g. bottle).
const lowUnitText = (stock, unit) => (stock.low_stock_unit === "pack" ? "packs" : unit || "units")

/**
 * A product's / variant's stock: one row per location (qty, packs, loose items, low stock level, status),
 * the arrow at its start opens its lots. Stock is updated lot by lot (PATCH /product-stocks/bulk with lot_id).
 * product = { id (product number), variantId (variant number or null), unit, isPack, sellLoose }.
 */
export function StockByLocation({ stocks, product }) {
  const patch = useBulkPatch()
  // The locations whose lots are shown (none at first).
  const [opened, setOpened] = useState(() => new Set())
  const [editing, setEditing] = useState(null)
  const list = stocks || []
  if (!list.length) return <p className="py-6 text-center text-sm text-slate-500">No stock held.</p>

  const toggle = (id) =>
    setOpened((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const unit = product.unit || "units"
  const isPack = (stock) => Boolean(stock.pack_size) && product.isPack !== false
  const columns = 9

  // The fields of the lot modal: packs (+ loose) for a pack product, else the qty, and the lot's expiry.
  const editing$ = editing || {}
  const stock = editing$.stock
  const lot = editing$.lot || null
  const pack = stock ? isPack(stock) : false
  // Packs and loose units are counted for the location: a lot that is all of its stock shows them; one of
  // several lots shows its whole packs and what is left over.
  const wholeStock = !lot || Number(lot.qty) === Number(stock?.qty)
  const lotPacks = lot && pack ? Math.floor(Number(lot.qty) / Number(stock.pack_size)) : 0
  const initial = !stock
    ? {}
    : {
        ...(pack
          ? !wholeStock
            ? { number_of_packs: String(lotPacks), loose_units: String(Math.round((Number(lot.qty) - lotPacks * Number(stock.pack_size)) * 10000) / 10000) }
            : { number_of_packs: String(stock.number_of_packs ?? 0), loose_units: String(stock.loose_items ?? 0) }
          : { qty: String(lot ? lot.qty : stock.qty) }),
        expiry_date: lot?.expiry_date || "",
        reason: "count",
        reason_note: "",
      }
  const fields = !stock
    ? []
    : [
        ...(pack
          ? [
              { key: "number_of_packs", label: `Packs (× ${stock.pack_size} ${unit})`, type: "number", required: true },
              ...(product.sellLoose ? [{ key: "loose_units", label: `Loose ${unit}`, type: "number" }] : []),
            ]
          : [{ key: "qty", label: `Quantity (${unit})`, type: "number", required: true }]),
        { key: "expiry_date", label: "Expiry date", type: "date", hint: "Empty = no expiry" },
        { key: "reason", label: "Reason (for a qty change)", type: "select", options: STOCK_EDIT_REASONS },
        { key: "reason_note", label: "Note", placeholder: "e.g. Shelf count" },
      ]

  const submit = (values) => {
    const row = { product_id: product.id, ...(product.variantId != null ? { variant_id: product.variantId } : {}), location_id: stock.location?.id, lot_id: lot.id }
    let changed = false
    if (pack) {
      const packs = Number(values.number_of_packs || 0)
      const loose = Number(values.loose_units || 0)
      if (String(packs) !== String(Number(initial.number_of_packs)) || String(loose) !== String(Number(initial.loose_units || 0))) {
        Object.assign(row, { number_of_packs: packs, ...(product.sellLoose ? { loose_units: loose } : {}) })
        changed = true
      }
    } else if (Number(values.qty) !== Number(initial.qty)) {
      if (values.qty === "" || Number.isNaN(Number(values.qty)) || Number(values.qty) < 0) throw new Error("Quantity must be 0 or more")
      row.qty = Number(values.qty)
      changed = true
    }
    if ((values.expiry_date || "") !== (initial.expiry_date || "")) {
      row.expiry_date = values.expiry_date || null
      changed = true
    }
    if (!changed) throw new Error("Nothing changed")
    if (row.qty !== undefined || row.number_of_packs !== undefined) {
      row.reason = values.reason || "count"
      if (values.reason_note?.trim()) row.reason_note = values.reason_note.trim()
    }
    return patch("/api/v1/product-stocks/bulk", row, "Stock updated")
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="w-10 px-3 py-2.5" aria-label="Open stock entries" />
              <th className="px-3 py-2.5">Location</th>
              <th className="px-3 py-2.5 text-right">Qty</th>
              <th className="px-3 py-2.5 text-right">Remaining packs</th>
              <th className="px-3 py-2.5 text-right">Pack size</th>
              <th className="px-3 py-2.5 text-right">Loose items</th>
              <th className="px-3 py-2.5">Low stock at</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5 text-right">Stocks</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.map((row) => {
              const id = row.location?.id
              const expanded = opened.has(id)
              const lots = row.lots || []
              return (
                <Fragment key={id}>
                  <tr className={expanded ? "bg-brand-50/40" : "hover:bg-slate-50"}>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggle(id)}
                        aria-expanded={expanded}
                        aria-label={`${expanded ? "Hide" : "Show"} stock at ${row.location?.name}`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <ChevronRight className={`h-4 w-4 transition-transform ${expanded ? "rotate-90" : ""}`} aria-hidden="true" />
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-2 font-semibold text-slate-900">
                        <MapPin className="h-4 w-4 text-sky-600" aria-hidden="true" />
                        {row.location?.name}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                      {qty(row.qty)} <span className="text-xs font-normal text-slate-500">{unit}</span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{isPack(row) ? qty(row.number_of_packs) : "—"}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{isPack(row) ? <>{qty(row.pack_size)} <span className="text-xs text-slate-500">{unit}</span></> : "—"}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{isPack(row) ? qty(row.loose_items) : "—"}</td>
                    <td className="px-3 py-2.5">{row.low_stock_threshold == null ? "—" : `${qty(row.low_stock_threshold)} ${lowUnitText(row, unit)}`}</td>
                    <td className="px-3 py-2.5"><Badge value={row.stock_status} /></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{lots.length}</td>
                  </tr>
                  {expanded ? (
                    <tr>
                      <td colSpan={columns} className="bg-slate-50/70 px-4 py-3">
                        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                          <table className="w-full text-left text-sm">
                            <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                              <tr className="border-b border-slate-100">
                                <th className="px-3 py-2">Stock #</th>
                                <th className="px-3 py-2">Received</th>
                                <th className="px-3 py-2">Supplier</th>
                                <th className="px-3 py-2 text-right">Qty</th>
                                <th className="px-3 py-2">Expiry</th>
                                <th className="px-3 py-2 text-right">Days left</th>
                                <th className="px-3 py-2">Status</th>
                                <th className="px-3 py-2 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {lots.length ? (
                                // Stock # is the row's place in this location's list (1, 2, 3…); the API's lot number stays behind it.
                                lots.map((item, index) => (
                                  <tr key={item.id}>
                                    <td className="px-3 py-2"><IdChip value={index + 1} /></td>
                                    <td className="px-3 py-2">{item.received_at ? new Date(item.received_at).toLocaleDateString() : "—"}</td>
                                    <td className="px-3 py-2">{item.supplier?.name || "—"}</td>
                                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{qty(item.qty)}</td>
                                    <td className="px-3 py-2">{item.expiry_date || "—"}</td>
                                    <td className="px-3 py-2 text-right tabular-nums">{item.days_to_expiry ?? "—"}</td>
                                    <td className="px-3 py-2"><Badge value={item.expiry_status} /></td>
                                    <td className="px-3 py-2 text-right">
                                      <button
                                        type="button"
                                        onClick={() => setEditing({ stock: row, lot: item, number: index + 1 })}
                                        aria-label={`Edit stock ${index + 1}`}
                                        title="Edit stock"
                                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-brand-700"
                                      >
                                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                    </td>
                                  </tr>
                                ))
                              ) : (
                                <tr>
                                  <td colSpan={8} className="px-3 py-4 text-center text-slate-500">No stock entries.</td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
      <FormModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Edit stock #${editing?.number ?? ""}${stock?.location?.name ? ` · ${stock.location.name}` : ""}`}
        description={`This stock's new total${pack ? " in packs and loose items" : ""} and its expiry. A qty change is saved as a stock movement for the difference.`}
        submitLabel="Save stock"
        initial={initial}
        fields={fields}
        onSubmit={submit}
      />
    </>
  )
}

/** The locations that hold the product's stock (sold there and, when chosen, stocked there). */
function useStockLocations(product, enabled) {
  const query = useApiList("/api/v1/locations/lists", { limit: 200 }, { enabled })
  const within = (scope, ids) => (row) => scope !== "selected" || (ids || []).map(String).includes(String(row.id))
  return (query.data?.rows || [])
    .filter((row) => row.is_active !== false)
    .filter(within(product.location_scope, product.location_ids))
    .filter(within(product.stock_scope, product.stock_location_ids))
    .map((row) => ({ value: String(row.id), label: row.name }))
}

/**
 * New stock for a product or one of its variants, saved right away as a purchase (POST /stock-movements/bulk):
 * a lot of its own, or added to the lot with the same expiry and supplier. The admin picks the location,
 * a manager adds at their own. line = the variant (or the product itself) as it is saved.
 */
function AddStockModal({ open, onClose, product, line, variantId }) {
  const auth = useAuth()
  const isAdmin = auth.user?.role === "store_admin"
  const post = usePost()
  const locations = useStockLocations(product, open && isAdmin)
  const suppliers = useApiList("/api/v1/suppliers", { limit: 200 }, { enabled: open })
  const unit = product.unit || "units"
  const packSize = line.is_pack_product && Number(line.pack_size) >= 1 ? Number(line.pack_size) : null
  const withLoose = Boolean(packSize) && hasLooseStock(line)
  // One branch only: nothing to choose.
  const branchOf = (values) => values.location_id || (locations.length === 1 ? locations[0].value : "")

  const submit = async (values) => {
    const location_id = branchOf(values)
    if (isAdmin && !location_id) throw new Error("Choose the location")
    const amount = (key, label, whole = false) => {
      const value = Number(values[key] || 0)
      if (Number.isNaN(value) || value < 0 || (whole && !Number.isInteger(value))) throw new Error(`${label} must be a ${whole ? "whole " : ""}number, 0 or more`)
      return value
    }
    const packs = packSize ? amount("number_of_packs", "Packs", true) : 0
    const loose = withLoose ? amount("loose_units", "Loose") : 0
    const total = packSize ? packTotal(packs, loose, packSize) : amount("qty", "Quantity")
    if (!(total > 0)) throw new Error("Enter how much stock came in")
    const row = {
      // Left out for a manager: the API uses their own branch.
      ...(isAdmin ? { location_id: Number(location_id) } : {}),
      ...(packSize ? { number_of_packs: packs, loose_units: loose } : {}),
      qty: total,
      // null = no expiry date: a lot of its own, not the latest one.
      expiry_date: values.expiry_date || null,
    }
    await post(
      "/api/v1/stock-movements/bulk",
      {
        items: [
          {
            product_id: product.id,
            movement_type: "stock_in",
            reason: "purchase",
            ...(values.supplier_id ? { supplier_id: Number(values.supplier_id) } : {}),
            ...(values.reason_note?.trim() ? { reason_note: values.reason_note.trim() } : {}),
            ...(variantId != null ? { variants: [{ id: variantId, stock: [row] }] } : { stock: [row] }),
          },
        ],
      },
      "Stock added",
    )
  }

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title="Add stock"
      description={[variantId != null ? `${product.title} - ${line.name}` : product.title, isAdmin ? null : auth.location?.name].filter(Boolean).join(" · ")}
      submitLabel="Add stock"
      fields={[
        ...(isAdmin && locations.length !== 1 ? [{ key: "location_id", label: "Location", type: "select", required: true, options: locations, placeholder: "Choose the location", span: 2 }] : []),
        ...(packSize
          ? [
              { key: "number_of_packs", label: `Packs (1 pack = ${packSize} ${unit})`, type: "number", placeholder: "0", span: withLoose ? undefined : 2 },
              ...(withLoose ? [{ key: "loose_units", label: `Loose (${unit})`, type: "number", placeholder: "0" }] : []),
            ]
          : [{ key: "qty", label: `Quantity (${unit})`, type: "number", required: true, placeholder: "0", span: 2 }]),
        { key: "expiry_date", label: "Expiry date (optional)", type: "date" },
        { key: "supplier_id", label: "Supplier (optional)", type: "select", options: (suppliers.data?.rows || []).filter((row) => row.is_active !== false).map((row) => ({ value: String(row.id), label: row.name })), placeholder: "No supplier" },
        { key: "reason_note", label: "Note (optional)", placeholder: "e.g. Bill #4521", span: 2 },
      ]}
      summary={(values) =>
        [
          isAdmin && locations.length === 1 ? `Location: ${locations[0].label}` : null,
          packSize && (values.number_of_packs || values.loose_units) ? `Total: ${packTotal(values.number_of_packs, withLoose ? values.loose_units : 0, packSize)} ${unit}` : null,
        ]
          .filter(Boolean)
          .join(" · ")
      }
      onSubmit={submit}
    />
  )
}

/**
 * "Add stock" with its form, for a store admin or manager.
 * product = GET /products/:id (null while it loads); variantId = the variant's number, null for the product itself.
 */
export function AddStockButton({ product, variantId = null }) {
  const auth = useAuth()
  const [open, setOpen] = useState(false)
  if (!["store_admin", "manager"].includes(auth.user?.role)) return null
  const line = product ? stockLines(product).find((row) => String(row.id) === String(variantId)) : null
  return (
    <>
      <Button variant="soft" disabled={!line} aria-label={line?.name ? `Add stock to ${line.name}` : undefined} onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden="true" /> Add stock
      </Button>
      {open && line ? <AddStockModal open onClose={() => setOpen(false)} product={product} line={line} variantId={variantId} /> : null}
    </>
  )
}

/**
 * A saved product's stock: per variant (or the product) its branches with their lots (GET /products/stock?product_id)
 * and Add stock. product = GET /products/:id. Everything here saves on its own, apart from any form around it.
 */
export function ProductStock({ product }) {
  const query = useApiList("/api/v1/products/stock", { product_id: product.id, limit: 1 })
  // While another product loads the query still holds the previous one.
  const held = (query.data?.rows || []).map((row) => row.product).find((row) => String(row.id) === String(product.id)) || null
  if (query.isPending || (query.isPlaceholderData && !held)) return <p className="py-6 text-center text-sm text-slate-500">Loading stock…</p>
  if (query.error) return <p role="alert" className="py-6 text-center text-sm text-rose-600">{query.error.message}</p>

  const heldLines = held ? stockLines(held) : []
  // Every saved variant shows, also one without stock yet.
  const lines = stockLines(product).map((line) => ({ line, stock: heldLines.find((row) => String(row.id) === String(line.id)) }))
  return (
    <div className="space-y-6">
      {lines.map(({ line, stock }) => (
        <div key={line.id ?? "product"}>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              {line.id != null ? <span className="mr-2 font-semibold text-slate-900">{line.name}</span> : null}
              <span className="font-semibold tabular-nums text-slate-900">{qty(stock?.total_qty || 0)}</span> {product.unit} in stock
            </p>
            <AddStockButton product={product} variantId={line.id} />
          </div>
          <StockByLocation
            stocks={stock?.stock}
            product={{ id: product.id, variantId: line.id ?? null, unit: product.unit, isPack: line.is_pack_product, sellLoose: hasLooseStock(line) }}
          />
        </div>
      ))}
    </div>
  )
}

/*
 * The lines of Record stock movement: what each kind of entry asks for, and what a line sends.
 * A line is one product (or one variant) at the entry's branch: { key, productId, variantId, packs, loose,
 * expiry_date, lot_id, base }. base = the stock when its count was first typed: a sale after that does not
 * change the difference that was counted.
 */
import { isCounted, unitShort } from "../../ui/units.js"

const round4 = (value) => Math.round((Number(value) + Number.EPSILON) * 10000) / 10000 || 0

// in = adds, out = takes away, count = the shelf has this much (the difference is saved).
export const MOVEMENT_KINDS = [
  { value: "receive", mode: "in", title: "Stock received", hint: "New stock from a supplier", type: "stock_in", reason: "purchase", supplier: true, submit: "Add stock", done: "Stock added" },
  { value: "loss", mode: "out", title: "Damaged or lost", hint: "Broken, expired, wasted or stolen", type: "stock_out", reasons: ["damage", "expiry", "waste", "theft", "other"], submit: "Remove stock", done: "Stock removed" },
  { value: "supplier_return", mode: "out", title: "Return to supplier", hint: "Sent back to the supplier", type: "stock_out", reason: "return_to_supplier", supplier: true, submit: "Remove stock", done: "Stock removed" },
  { value: "customer_return", mode: "in", title: "Customer return", hint: "Brought back, without a receipt", type: "stock_in", reason: "customer_return", submit: "Add stock", done: "Stock added" },
  { value: "count", mode: "count", title: "Stock count", hint: "Enter what is on the shelf", type: "adjustment", reason: "count", submit: "Save count", done: "Count saved" },
]
export const LOSS_REASONS = { damage: "Damaged", expiry: "Expired", waste: "Wasted", theft: "Stolen", other: "Other" }

/** What can be moved of a product: itself, or each of its variants (variantId = its number; active = still sold). */
export function targetsOf(product) {
  const target = (row, variantId) => ({
    variantId,
    active: row.is_active !== false,
    label: variantId == null ? null : row.name,
    sku: row.sku,
    image: row.image || product.image || null,
    unit: product.unit,
    packSize: row.is_pack_product && Number(row.pack_size) >= 1 ? Number(row.pack_size) : null,
    // Sold by weight: a part of a pack can come in (2.5 kg of a 1 kg pack).
    sellLoose: row.sell_loose !== false || Boolean(row.is_weight_based),
    counted: isCounted(product.unit, row.is_weight_based),
  })
  if (!product.has_variants) return [target(product, null)]
  return (product.variants || []).map((row) => target(row, Number(row.id)))
}

/** The stock of a target at the branch: { qty, packs, loose, lots }. stock = its row of GET /products/stock (or none). */
export function stockNow(stock) {
  return { qty: Number(stock?.qty || 0), packs: Number(stock?.number_of_packs || 0), loose: Number(stock?.loose_items || 0), lots: stock?.lots || [] }
}

/** The message for a quantity its unit cannot have (2.5 pieces), or "". */
export const unitProblem = (target, qty) => (target.counted && !Number.isInteger(round4(qty)) ? `Counted in ${unitShort(target.unit)}: enter a whole number` : "")

/**
 * What a line does. Returns
 *   { empty }           nothing filled in: it is skipped
 *   { error }           the message to show at the line
 *   { delta, row }      the change in units and the stock row to send (row null = the count matches)
 */
export function lineResult(kind, line, target, now) {
  const { packSize } = target
  const withLoose = !packSize || target.sellLoose
  const packsText = packSize ? line.packs : ""
  const looseText = withLoose ? line.loose : ""
  if (packsText === "" && looseText === "") return line.expiry_date && kind.mode === "in" ? { error: "Enter the quantity" } : { empty: true }
  const packs = Number(packsText || 0)
  const loose = Number(looseText || 0)
  if (!Number.isInteger(packs) || packs < 0) return { error: "Packs must be a whole number, 0 or more" }
  if (!Number.isFinite(loose) || loose < 0) return { error: `${packSize ? "Loose units" : "Quantity"} must be 0 or more` }

  // What it leaves counts: an old 2.5 can still be brought back to a whole number.
  const wrongAfter = (delta) => (unitProblem(target, delta) ? unitProblem(target, now.qty + delta) : "")

  if (kind.mode === "count") {
    // An empty box is not a 0: nothing is wiped by forgetting one.
    if (packSize && withLoose && (packsText === "" || looseText === "")) return { error: "Enter both packs and loose units (0 if there are none)" }
    const base = line.base || now
    if (!packSize) {
      const delta = round4(loose - base.qty)
      if (wrongAfter(delta)) return { error: wrongAfter(delta) }
      return { delta, row: delta ? { qty: delta } : null }
    }
    const packsBy = packs - base.packs
    // Sold only in whole packs: what does not fill a pack stays as it is.
    const looseBy = withLoose ? round4(loose - base.loose) : 0
    const delta = round4(packsBy * packSize + looseBy)
    if (wrongAfter(delta)) return { error: wrongAfter(delta) }
    return { delta, row: packsBy || looseBy ? { number_of_packs: packsBy, loose_units: looseBy, qty: delta } : null }
  }

  const total = round4(packSize ? packs * packSize + loose : loose)
  if (!total) return { error: "Enter more than 0" }
  const wrong = wrongAfter(kind.mode === "in" ? total : -total)
  if (wrong) return { error: wrong }
  const row = { ...(packSize ? { number_of_packs: packs, loose_units: loose } : {}), qty: total }
  // null = no expiry date: a lot of its own, not the latest one.
  if (kind.mode === "in") return { delta: total, row: { ...row, expiry_date: line.expiry_date || null } }
  const lot = line.lot_id ? now.lots.find((entry) => String(entry.id) === String(line.lot_id)) : null
  if (lot && total > Number(lot.qty)) return { error: `This stock entry has only ${Number(lot.qty)} left` }
  return { delta: -total, row: { ...row, ...(line.lot_id ? { lot_id: Number(line.lot_id) } : {}) } }
}

/** One line as an item of POST /stock-movements/bulk: a failed item then names its line. */
export function lineItem(kind, line, row, { locationId, reason, supplierId, note }) {
  const stock = [{ ...(locationId != null ? { location_id: locationId } : {}), ...row }]
  return {
    product_id: line.productId,
    movement_type: kind.type,
    reason: kind.reason || reason,
    ...(kind.supplier && supplierId ? { supplier_id: supplierId } : {}),
    ...(note ? { reason_note: note } : {}),
    ...(line.variantId != null ? { variants: [{ id: line.variantId, stock }] } : { stock }),
  }
}

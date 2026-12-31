import { formatCurrency } from "../../ui/Currency.jsx"

// The units the API accepts (PRODUCT_UNIT on the backend).
export const PRODUCT_UNITS = [
  "piece", "kg", "gram", "liter", "ml", "packet", "box", "dozen", "pair",
  "meter", "yard", "roll", "set", "carton", "bag", "bottle", "can",
]

export const emptyTax = () => ({ name: "GST", type: "percentage", value: "" })

// What a variant's own discount opens with when it is switched on.
const emptyVariantDiscount = { discount_type: "percentage", discount_value: "", discount_name: "", discount_applies_to: "all" }

// A variant row: id = an existing variant's product id (edit); none = a new variant. key keeps
// a new row's stock inputs apart until it is saved.
export const emptyVariant = () => ({
  id: null,
  key: `new-${Math.random().toString(36).slice(2, 10)}`,
  variant_number: null,
  name: "",
  sku: "",
  barcode: "",
  cost: "",
  price: "",
  stock: "",
  is_pack_product: false,
  pack_size: "",
  pack_cost: "",
  pack_price: "",
  sell_loose: false,
  // What the low stock level counts when it is sold both ways: pack | unit.
  low_stock_threshold: "10",
  low_stock_unit: "unit",
  is_weight_based: false,
  // Its own taxes (on top of the product's) and its own discount (in place of the product's), each with a switch: off = none is saved.
  has_taxes: false,
  taxes: [],
  has_discount: false,
  ...emptyVariantDiscount,
  // The colours it comes in (hex codes).
  colors: [],
  // The Colors switch: off = no colours are saved.
  has_colors: false,
  // Its own image: image = the saved URL; imageFile = a new file to upload; removeImage = drop it.
  image: "",
  imageFile: null,
  removeImage: false,
})

export const emptyProductForm = {
  title: "",
  sku: "",
  barcode: "",
  category_id: "",
  unit: "piece",
  description: "",
  is_pack_product: false,
  cost: "",
  price: "",
  pack_size: "",
  pack_cost: "",
  pack_price: "",
  sell_loose: false,
  is_weight_based: false,
  low_stock_threshold: "10",
  low_stock_unit: "unit",
  // The product level discount; discount_applies_to: all | pack | loose | weight.
  discount_type: "",
  discount_value: "",
  discount_name: "",
  discount_applies_to: "all",
  taxes: [],
  // The colours it comes in (hex codes); with variants each variant has its own.
  colors: [],
  // The Colors switch: off = no colours are saved.
  has_colors: false,
  variants: [],
  is_active: true,
  is_pos_visible: true,
  is_web_visible: true,
  is_published: false,
  location_scope: "all",
  location_ids: [],
  // Which of those locations hold its stock: all, or the ones in stock_location_ids.
  stock_scope: "all",
  stock_location_ids: [],
}

const text = (value) => (value == null ? "" : String(value))

const taxesToForm = (taxes) => (taxes || []).map((tax) => ({ name: tax.name || "", type: tax.type === "fixed" ? "fixed" : "percentage", value: text(tax.value) }))

/** The discount set on the variant itself (row.discounts also lists the product's, the category's and bulk ones). */
function ownDiscountToForm(row) {
  const own = (row.discounts || []).find((entry) => entry.level === "variant")
  return own
    ? { has_discount: true, discount_type: own.type, discount_value: text(own.value), discount_name: own.name || "", discount_applies_to: own.applies_to || "all" }
    : { has_discount: false, ...emptyVariantDiscount }
}

/** A product from the API (GET /products/:id) as form values (edit). */
export function productToForm(product) {
  const discount = product.product_discount
  return {
    title: product.title || "",
    sku: product.sku || "",
    barcode: product.barcode || "",
    category_id: product.category?.id ?? "",
    unit: product.unit || "piece",
    description: product.description || "",
    is_pack_product: Boolean(product.is_pack_product),
    cost: text(product.cost_price),
    price: text(product.selling_price),
    pack_size: text(product.pack_size),
    pack_cost: text(product.pack_cost_price),
    pack_price: text(product.pack_selling_price),
    sell_loose: Boolean(product.sell_loose),
    is_weight_based: Boolean(product.is_weight_based),
    colors: product.colors || [],
    has_colors: Boolean(product.colors?.length),
    discount_type: discount?.type || "",
    discount_value: text(discount?.value),
    discount_name: discount?.name || "",
    discount_applies_to: discount?.applies_to || "all",
    low_stock_threshold: String(Math.round(Number(product.low_stock_threshold ?? 10)) || 0),
    low_stock_unit: product.low_stock_unit === "pack" ? "pack" : "unit",
    // Only the taxes set on the product: product.taxes also lists the store's and the category's.
    taxes: taxesToForm(product.product_taxes),
    variants: (product.variants || []).map((row) => ({
      ...ownDiscountToForm(row),
      id: row.id,
      key: row.id,
      variant_number: row.id,
      name: row.name || "",
      sku: row.sku || "",
      barcode: row.barcode || "",
      cost: text(row.cost_price),
      price: text(row.selling_price),
      stock: "",
      is_pack_product: Boolean(row.is_pack_product),
      pack_size: text(row.pack_size),
      pack_cost: text(row.pack_cost_price),
      pack_price: text(row.pack_selling_price),
      sell_loose: Boolean(row.sell_loose),
      low_stock_threshold: String(Math.round(Number(row.low_stock_threshold ?? 10)) || 0),
      low_stock_unit: row.low_stock_unit === "pack" ? "pack" : "unit",
      is_weight_based: Boolean(row.is_weight_based),
      colors: row.colors || [],
      has_colors: Boolean(row.colors?.length),
      image: row.image || "",
      imageFile: null,
      removeImage: false,
      // Only the variant's own taxes; the product's taxes reach every variant anyway.
      has_taxes: (row.taxes || []).some((tax) => tax.level === "variant"),
      taxes: taxesToForm((row.taxes || []).filter((tax) => tax.level === "variant")),
    })),
    is_active: product.is_active !== false,
    is_pos_visible: product.is_pos_visible !== false,
    is_web_visible: product.is_web_visible !== false,
    is_published: Boolean(product.is_published),
    location_scope: product.location_scope || "all",
    location_ids: product.location_ids || [],
    stock_scope: product.stock_scope || "all",
    stock_location_ids: product.stock_location_ids || [],
  }
}

/** Stock inputs of a product as { "key|locationId": { qty, packs, loose, expiry_date } } (key = variant id or "product"). */
export function stockToForm(product) {
  const rows = {}
  const add = (key, stocks) => {
    for (const row of stocks || []) {
      rows[`${key}|${row.location_id}`] = {
        ...emptyOpeningStock(),
        qty: row.qty == null ? "" : String(Number(row.qty)),
        expiry_date: row.expiry_date ? String(row.expiry_date).slice(0, 10) : "",
      }
    }
  }
  if (product.has_variants) for (const variant of product.variants || []) add(variant.id, variant.stocks)
  else add("product", product.stocks)
  return rows
}

function taxesError(taxes, label) {
  for (const [index, tax] of taxes.entries()) {
    if (tax.value === "" || Number(tax.value) < 0) return `${label} ${index + 1}: enter its value.`
    if (tax.type === "percentage" && Number(tax.value) > 100) return `${label} ${index + 1}: a percentage cannot be over 100.`
  }
  return ""
}

/**
 * What is wrong with a discount's value, or "": a percentage over 100, or a fixed amount above a price
 * it is taken off. rows = what it is taken off: the product, one variant, or the variants that take the
 * product's. A fixed amount is per unit, so a pack takes it off once for each unit in it.
 */
export function discountValueError(discount, rows = [discount]) {
  const value = Number(discount.discount_value)
  if (!discount.discount_type || !(value > 0)) return ""
  if (discount.discount_type === "percentage") return value > 100 ? "A discount percentage cannot be over 100." : ""
  for (const row of rows) {
    const kind = appliesTo({ ...row, discount_applies_to: discount.discount_applies_to })
    const pack = Number(row.pack_price) / Number(row.pack_size)
    const prices = [
      row.is_pack_product && ["all", "pack"].includes(kind) && pack > 0 && ["pack price per unit", pack],
      (!row.is_pack_product || row.sell_loose) && kind !== "pack" && Number(row.price) > 0 && ["price", Number(row.price)],
    ].filter(Boolean)
    for (const [label, price] of prices) {
      if (value > price) return `The discount cannot be more than the ${label}${row.name ? ` of ${row.name}` : ""} (${formatCurrency(price)}).`
    }
  }
  return ""
}

/** What the product's own discount is taken off: with variants, the ones without a discount of their own. */
export const productDiscountRows = (form) => (form.variants.length ? form.variants.filter((row) => !row.has_discount) : [form])

/** Checks the form; returns an error message or "". */
export function productFormError(form) {
  if (!form.title.trim()) return "Title is required."
  if (!form.category_id) return "Pick a category."
  // With variants, each variant has its own barcode and prices; the parent's are not needed.
  if (form.variants.length) {
    for (const [index, row] of form.variants.entries()) {
      const label = `Variant ${index + 1}`
      if (!row.name.trim()) return `${label}: enter its name (e.g. Size: M).`
      if (!row.barcode.trim()) return `${label}: enter its barcode (or press Generate).`
      if (row.is_pack_product) {
        if (!(Number(row.pack_size) >= 1)) return `${label}: pack size must be 1 or more.`
        if (!(Number(row.pack_cost) > 0)) return `${label}: enter its pack cost.`
        if (!(Number(row.pack_price) > 0)) return `${label}: enter its pack price.`
        // A pack variant that is also sold loose has its own unit cost and price.
        if (row.sell_loose && (row.cost === "" || Number(row.cost) < 0)) return `${label}: enter its unit cost (sold as single units).`
        if (row.sell_loose && (row.price === "" || Number(row.price) < 0)) return `${label}: enter its unit price (sold as single units).`
      } else {
        if (row.cost === "" || Number(row.cost) < 0) return `${label}: enter its cost.`
        if (row.price === "" || Number(row.price) < 0) return `${label}: enter its price.`
      }
      if (row.has_taxes) {
        const problem = taxesError(row.taxes, `${label}, tax`)
        if (problem) return problem
      }
      if (row.has_discount) {
        if (!(Number(row.discount_value) > 0)) return `${label}: enter its discount value, or turn its discount off.`
        const problem = discountValueError(row)
        if (problem) return `${label}: ${problem}`
      }
    }
  } else if (!form.barcode.trim()) {
    return "Barcode is required."
  } else if (form.is_pack_product) {
    if (!(Number(form.pack_size) >= 1)) return "Pack size must be 1 or more."
    if (!(Number(form.pack_cost) > 0)) return "Pack cost is required."
    if (!(Number(form.pack_price) > 0)) return "Pack price is required."
    // A pack that is also sold loose has its own unit cost and price (a loose item may cost more than pack price ÷ size).
    if (form.sell_loose && (form.cost === "" || Number(form.cost) < 0)) return "Unit cost is required for the single units."
    if (form.sell_loose && (form.price === "" || Number(form.price) < 0)) return "Unit price is required for the single units."
  } else if (form.cost === "" || Number(form.cost) < 0) {
    return "Cost is required."
  } else if (form.price === "" || Number(form.price) < 0) {
    return "Price is required."
  }
  return (
    taxesError(form.taxes, "Tax") ||
    (form.discount_type && !(Number(form.discount_value) > 0) ? "Enter the discount value, or press Clear discount." : discountValueError(form, productDiscountRows(form)))
  )
}

/**
 * What a product discount can be taken off, by how the product is sold: the pack, the loose
 * item, the weight, or all of them (form = the product or one variant row). Only the ways this product is sold are listed; with variants
 * (each sold in its own way) it is always all.
 */
export function discountAppliesToOptions(form) {
  const options = [{ value: "all", label: "All" }]
  if (form.variants?.length) return options
  if (form.is_pack_product) options.push({ value: "pack", label: "Pack" })
  if (!form.is_weight_based && (!form.is_pack_product || form.sell_loose)) options.push({ value: "loose", label: "Loose item" })
  if (form.is_weight_based) options.push({ value: "weight", label: "Weight" })
  return options
}

const taxesBody = (taxes) =>
  taxes.filter((tax) => tax.value !== "").map((tax) => ({ name: tax.name.trim() || null, type: tax.type, value: Number(tax.value) }))

/** discount_applies_to as it can be saved: all when it is not sold that way any more. */
const appliesTo = (row) => (discountAppliesToOptions(row).some((option) => option.value === row.discount_applies_to) ? row.discount_applies_to : "all")

/**
 * The body for POST / PATCH /products (same names as the API docs: cost, price, pack_cost…).
 * stockFor(key) gives the stock rows of the product ("product") or a variant (its id / key):
 * opening stock on create, the counted stock on edit.
 */
export function productPayload(form, { withScope = false, stockFor = () => undefined } = {}) {
  const hasVariants = form.variants.length > 0
  const body = {
    title: form.title.trim(),
    // Empty = the API makes the SKU from the title.
    ...(form.sku.trim() ? { sku: form.sku.trim() } : {}),
    barcode: form.barcode.trim() || (hasVariants ? null : ""),
    category_id: form.category_id,
    unit: form.unit,
    description: form.description.trim() || null,
    is_pack_product: Boolean(form.is_pack_product),
    sell_loose: Boolean(form.sell_loose),
    is_weight_based: Boolean(form.is_weight_based),
    // With variants the colours are each variant's.
    colors: hasVariants || !form.has_colors ? [] : form.colors,
    // With variants the product's own level is 0: each variant sends its own.
    low_stock_threshold: hasVariants ? 0 : form.low_stock_threshold === "" ? 10 : Math.max(0, Math.round(Number(form.low_stock_threshold))),
    // Only a pack + loose product has a choice; the others are decided by how they are sold.
    ...(!hasVariants && form.is_pack_product && form.sell_loose ? { low_stock_unit: form.low_stock_unit === "pack" ? "pack" : "unit" } : {}),
    taxes: taxesBody(form.taxes),
    is_active: Boolean(form.is_active),
    is_pos_visible: Boolean(form.is_pos_visible),
    is_web_visible: Boolean(form.is_web_visible),
    is_published: Boolean(form.is_published),
  }
  if (hasVariants) {
    // Each variant: its own SKU, barcode, prices; stock only when it is new.
    body.is_pack_product = false
    body.variants = form.variants.map((row) => ({
      ...(row.id ? { id: row.id } : {}),
      name: row.name.trim(),
      ...(row.sku.trim() ? { sku: row.sku.trim() } : {}),
      barcode: row.barcode.trim(),
      is_pack_product: Boolean(row.is_pack_product),
      is_weight_based: Boolean(row.is_weight_based),
      colors: row.has_colors ? row.colors : [],
      low_stock_threshold: row.low_stock_threshold === "" ? 10 : Math.max(0, Math.round(Number(row.low_stock_threshold))),
      ...(row.is_pack_product && row.sell_loose ? { low_stock_unit: row.low_stock_unit === "pack" ? "pack" : "unit" } : {}),
      ...(row.is_pack_product
        ? { pack_size: Number(row.pack_size), pack_cost: Number(row.pack_cost), pack_price: Number(row.pack_price), sell_loose: Boolean(row.sell_loose), ...(row.sell_loose ? { cost: Number(row.cost), price: Number(row.price) } : {}) }
        : { cost: Number(row.cost), price: Number(row.price) }),
      // Its own taxes, on top of the product's taxes.
      taxes: row.has_taxes ? taxesBody(row.taxes) : [],
      // Its own discount replaces the product's; null = none of its own (it takes the product's).
      discount: row.has_discount ? { name: row.discount_name.trim() || null, type: row.discount_type, value: Number(row.discount_value), applies_to: appliesTo(row) } : null,
      ...(stockFor(row.id || row.key) ? { stock: stockFor(row.id || row.key) } : {}),
    }))
  } else if (form.is_pack_product) {
    body.pack_size = Number(form.pack_size)
    body.pack_cost = Number(form.pack_cost)
    body.pack_price = Number(form.pack_price)
    // A pack that is also sold loose: its own unit cost / price.
    if (form.sell_loose) {
      body.cost = Number(form.cost)
      body.price = Number(form.price)
    }
  } else {
    body.cost = Number(form.cost)
    body.price = Number(form.price)
  }
  // The product level discount (with variants: every variant takes it). None clears it (an empty type on edit).
  const discount = Boolean(form.discount_type) && Number(form.discount_value) > 0
  body.discount_type = discount ? form.discount_type : null
  body.discount_value = discount ? Number(form.discount_value) : null
  body.discount_name = discount ? form.discount_name.trim() || null : null
  body.discount_applies_to = discount ? appliesTo(form) : "all"
  if (!hasVariants && stockFor("product")) body.stock = stockFor("product")
  if (withScope) {
    body.location_scope = form.location_scope
    body.location_ids = form.location_scope === "selected" ? form.location_ids : []
    body.stock_scope = form.stock_scope
    body.stock_location_ids = form.stock_scope === "selected" ? form.stock_location_ids : []
  }
  return body
}

// A pack product fills in packs and loose (single units on top of the packs), any other product qty.
export function emptyOpeningStock() {
  return { qty: "", packs: "", loose: "", expiry_date: "" }
}

/** Does a pack product have stock outside its sealed packs: single units, or a part of a weighed pack? */
export const hasLooseStock = (row) => row?.sell_loose !== false || Boolean(row?.is_weight_based)

/** Sealed packs and loose units as one number of units. */
export const packTotal = (packs, loose, packSize) => Math.round((Number(packs || 0) * packSize + Number(loose || 0)) * 10000) / 10000

export function money(value) {
  return formatCurrency(value)
}

// Reasons for a manual stock movement (opening_balance is written when a product is created).
export const STOCK_REASONS = [
  "purchase",
  "customer_return",
  "return_to_supplier",
  "damage",
  "expiry",
  "waste",
  "theft",
  "count",
  "other",
]

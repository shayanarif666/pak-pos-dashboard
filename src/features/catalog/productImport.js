/*
 * Product import: turns the rows of a shop's own spreadsheet into POST /products/bulk items (new
 * products with their opening stock) and PATCH /products/bulk items (products already in the system).
 *
 *   1. detectHeaderRow / autoMap: find the header row and match each column to a field by its name
 *      (many names per field: "Rate", "MRP", "Sale Price" → selling price). Unmatched columns are ignored.
 *   2. buildImportPlan: read every row (Rs. 1,200/- → 1200, "pcs" → piece, 12/05/2026 → 2026-05-12),
 *      group variant rows and per-location rows, find duplicates in the sheet and products already in the
 *      store, and give each row its result: ready, update, skipped or an error — with warnings.
 *   3. The plan's create / patch items go to the API in batches (ProductImportModal).
 *
 * Only a product name and a price are needed; everything else has a default (a barcode is made, no
 * category = "General", no cost = 0, no unit = piece, no stock = 0 at the chosen location).
 */
import { storeCurrency, withSymbol } from "../../lib/currency.js"
import { isCounted } from "../../ui/units.js"
import { generateBarcode } from "./barcode.js"

export const MAX_IMPORT_ROWS = 5000
export const DEFAULT_CATEGORY = "General"

// ---------------------------------------------------------------- fields

/** Every field a column can be matched to; aliases are compared after normalize(). */
export const IMPORT_FIELDS = [
  { key: "title", label: "Product name", required: true, aliases: ["product name", "product", "name", "item name", "item", "title", "product title", "item description", "description of goods", "particulars", "article name", "naam", "product naam", "item naam", "نام"] },
  { key: "variant", label: "Variant name", hint: "Rows with the same product name and a variant become one product with variants", aliases: ["variant", "variant name", "variation", "size", "flavour", "flavor", "option", "option value", "pack variant"] },
  { key: "selling_price", label: "Selling price", required: "price", aliases: ["selling price", "sale price", "price", "retail price", "rate", "sale rate", "mrp", "sp", "unit price", "retail", "selling rate", "price per unit", "qeemat", "keemat", "قیمت"] },
  { key: "cost_price", label: "Cost price", aliases: ["cost price", "cost", "purchase price", "buying price", "purchase rate", "cp", "cost rate", "buy price", "unit cost", "khareed", "khareed qeemat"] },
  { key: "barcode", label: "Barcode", aliases: ["barcode", "bar code", "barcode number", "ean", "ean13", "upc", "gtin", "scan code"] },
  { key: "sku", label: "SKU / item code", aliases: ["sku", "item code", "product code", "code", "article", "article no", "art no", "item no", "item number", "product id", "item id", "ref", "reference"] },
  { key: "category", label: "Category", aliases: ["category", "category name", "group", "item group", "product group", "department", "dept", "section", "product category", "family", "class"] },
  { key: "unit", label: "Unit", aliases: ["unit", "uom", "unit of measure", "unit of measurement", "measure", "measurement", "unit type"] },
  { key: "stock", label: "Opening stock", hint: "Goes to the location chosen below (or the Location column)", aliases: ["stock", "qty", "quantity", "opening stock", "opening qty", "opening quantity", "stock qty", "in stock", "on hand", "qty on hand", "available", "available qty", "balance", "closing stock", "current stock", "inventory", "maal", "stock quantity"] },
  { key: "location", label: "Location", hint: "The location this row's stock is at; one product may have a row per location", aliases: ["location", "branch", "store", "warehouse", "outlet", "shop", "godown", "location name", "branch name"] },
  { key: "stock_unit", label: "Stock counted in", hint: "pack or unit, per row", aliases: ["stock unit", "qty unit", "stock in", "stock uom", "qty uom"] },
  { key: "expiry", label: "Expiry date", aliases: ["expiry", "expiry date", "exp", "exp date", "expire", "expires", "expiration", "expiration date", "best before", "use by", "use before"] },
  { key: "low_stock", label: "Low stock alert", aliases: ["low stock", "low stock alert", "low stock level", "reorder level", "reorder", "reorder point", "min stock", "minimum stock", "min qty", "alert qty", "minimum qty"] },
  { key: "pack_size", label: "Pack size", hint: "Units in one pack / carton (2 or more)", aliases: ["pack size", "units per pack", "pcs per pack", "pieces per pack", "per carton", "carton size", "case size", "pack qty", "units per carton", "pcs per carton", "packing"] },
  { key: "pack_price", label: "Pack price", aliases: ["pack price", "carton price", "case price", "box price", "pack selling price", "pack rate", "carton rate"] },
  { key: "pack_cost", label: "Pack cost", aliases: ["pack cost", "carton cost", "case cost", "pack cost price", "box cost", "pack purchase price", "carton purchase price"] },
  { key: "weight", label: "Sold by weight", hint: "yes / no", aliases: ["sold by weight", "by weight", "weighted", "weight based", "is weight based", "weighable", "scale item"] },
  { key: "tax", label: "Tax %", aliases: ["tax", "tax %", "tax percent", "tax rate", "gst", "gst %", "sales tax", "vat", "vat %", "tax percentage"] },
  { key: "discount", label: "Discount", hint: "% or an amount — choose below", aliases: ["discount", "discount %", "disc", "disc %", "discount percent", "discount rate", "off", "discount amount", "discount rs"] },
  { key: "description", label: "Description", aliases: ["description", "details", "product description", "detail", "about"] },
  { key: "image", label: "Image URL", aliases: ["image", "image url", "image link", "photo", "picture", "img", "image src", "photo url"] },
  { key: "status", label: "Active", hint: "active / inactive, yes / no", aliases: ["status", "active", "is active", "enabled", "product status"] },
]
const FIELD = Object.fromEntries(IMPORT_FIELDS.map((field) => [field.key, field]))

/** "Selling Price (Rs.)*" → "selling price rs" — lower case, letters and digits, single spaces. */
export function normalize(text) {
  return String(text ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[​-‏﻿]/g, "")
    .replace(/[^\p{L}\p{N}%]+/gu, " ")
    .trim()
}

/** Header text without a unit / note in brackets and the template's "*". */
const headerKey = (text) => normalize(String(text ?? "").replace(/\([^)]*\)|\[[^\]]*\]|\*/g, " "))

const ALIAS_INDEX = (() => {
  const map = new Map()
  for (const field of IMPORT_FIELDS) for (const alias of field.aliases) if (!map.has(normalize(alias))) map.set(normalize(alias), field.key)
  return map
})()

/** A stock column for one location: "stock@<location id>". */
export const stockAt = (locationId) => `stock@${locationId}`
export const stockLocationOf = (fieldKey) => (String(fieldKey || "").startsWith("stock@") ? String(fieldKey).slice(6) : null)

const STOCK_WORDS = ["stock", "qty", "quantity", "opening", "maal", "inventory", "balance"]

/** The "header row" of a sheet that has none: its first row is already a product. */
export const NO_HEADER = -1

const isNumberCell = (cell) => Number.isFinite(parseAmount(cell))

/** The column names of a sheet: the header row's cells, or "Column 1", "Column 2"… when it has none. */
export function sheetHeaders(rows, headerRow) {
  return headerRow === NO_HEADER ? (rows[0] || []).map((_, index) => `Column ${index + 1}`) : rows[headerRow] || []
}

/**
 * The header row: of the first 30 rows, the one whose cells match the most field names. NO_HEADER when
 * none does and the sheet starts with a row that holds a number (a price, a barcode), so with a product.
 */
export function detectHeaderRow(rows) {
  let best = 0
  let bestScore = 0
  for (let r = 0; r < Math.min(rows.length, 30); r += 1) {
    const keys = new Set()
    for (const cell of rows[r] || []) {
      const key = ALIAS_INDEX.get(headerKey(cell))
      if (key) keys.add(key)
    }
    // The product name column counts double: a title row ("ABC Traders — Stock list") matches nothing.
    const score = keys.size + (keys.has("title") ? 1 : 0)
    // One match beside a number is a product row ("Tea | 100 | active"), not column names.
    if (keys.size < 2 && rows[r].some(isNumberCell)) continue
    if (score > bestScore) {
      best = r
      bestScore = score
    }
  }
  if (!bestScore && (rows.find((row) => row.some((cell) => clean(cell))) || []).some(isNumberCell)) return NO_HEADER
  return best
}

/*
 * Words that make a header about something else, though it holds a field's name: "Shelf Location" is no
 * branch, "Tax Invoice No" no tax, "Sale Qty Last Month" no stock. OTHER_WORDS count for every field,
 * OTHER_WORDS_OF for that field (or for a stock column of one location).
 */
const wordSet = (text) => new Set(text.split(" "))
const OTHER_WORDS = wordSet("rack shelf bin aisle invoice bill voucher receipt order ordered po supplier vendor customer client company manufacturer brand employee staff user by last previous old past month week year day date time phone mobile address email remarks remark note notes value margin profit")
const OTHER_WORDS_OF = {
  stock: wordSet("sale sales sold purchase purchased return returned min minimum max maximum damage damaged"),
  selling_price: wordSet("total amount"),
  cost_price: wordSet("total amount"),
  tax: wordSet("amount no number id total"),
  discount: wordSet("name type total"),
  sku: wordSet("hs hsn category tax branch location zip postal store"),
  status: wordSet("stock payment tax"),
}
/** Is the header about the field? key = the normalized header, own = its words that name the field. */
function fitsField(key, own, field) {
  const ownWords = new Set(own.split(" "))
  return !key.split(" ").some((word) => !ownWords.has(word) && (OTHER_WORDS.has(word) || OTHER_WORDS_OF[field]?.has(word)))
}

/**
 * Header → field for every column: an exact alias first, then a header that holds an alias as whole
 * words ("Retail Price Rs" → selling price) and no word that makes it something else ("Price Last
 * Year"); a header naming a location with a stock word (or the location name alone) → that location's
 * stock. A field is given to one column only.
 */
export function autoMap(headers, locations = []) {
  const mapping = headers.map(() => "")
  const used = new Set()
  const keys = headers.map(headerKey)
  keys.forEach((key, index) => {
    const field = ALIAS_INDEX.get(key)
    if (field && !used.has(field)) {
      mapping[index] = field
      used.add(field)
    }
  })
  const locationNames = locations.map((location) => ({ id: String(location.id), key: normalize(location.name) })).filter((entry) => entry.key)
  keys.forEach((key, index) => {
    if (mapping[index] || !key) return
    const words = ` ${key} `
    const location = locationNames.find((entry) => words.includes(` ${entry.key} `))
    if (location && (key === location.key || STOCK_WORDS.some((word) => words.includes(` ${word} `)))) {
      if (!used.has(stockAt(location.id)) && fitsField(key, location.key, "stock")) {
        mapping[index] = stockAt(location.id)
        used.add(stockAt(location.id))
      }
    }
  })
  // One column per location: another "… Qty" is then a location this store does not have, not its stock.
  const perBranch = mapping.some((field) => stockLocationOf(field))
  keys.forEach((key, index) => {
    if (mapping[index] || !key) return
    const words = ` ${key} `
    let match = ""
    for (const [alias, field] of ALIAS_INDEX) {
      if (used.has(field) || alias.length < 3 || (perBranch && field === "stock")) continue
      if (words.includes(` ${alias} `) && alias.length > match.length && fitsField(key, alias, field)) match = alias
    }
    if (match) {
      mapping[index] = ALIAS_INDEX.get(match)
      used.add(mapping[index])
    }
  })
  return mapping
}

/**
 * The columns of a sheet without column names, by their values: the text column with the most different
 * values is the name, 8 to 14 digits are a barcode, and a single number column is the price. With more
 * number columns nothing tells cost, price and stock apart: the user picks them.
 */
export function guessMap(rows) {
  const sample = rows.filter((row) => row.some((value) => clean(value))).slice(0, 200)
  const mapping = (rows[0] || []).map(() => "")
  const numbers = []
  let name = -1
  let most = 0
  mapping.forEach((_, index) => {
    const values = sample.map((row) => clean(row[index])).filter(Boolean)
    if (!values.length) return
    const mostly = (test) => values.filter(test).length > values.length / 2
    if (mostly((value) => /^\d{8,14}$/.test(value))) {
      if (!mapping.includes("barcode")) mapping[index] = "barcode"
    } else if (mostly(isNumberCell)) numbers.push(index)
    else if (mostly((value) => /\p{L}/u.test(value))) {
      const different = new Set(values.map(normalize)).size
      if (different > most) {
        name = index
        most = different
      }
    }
  })
  if (name >= 0) mapping[name] = "title"
  if (numbers.length === 1) mapping[numbers[0]] = "selling_price"
  return mapping
}

/** What the mapping still misses before the import can run (none = ready). */
export function mappingProblems(mapping) {
  const has = (key) => mapping.includes(key)
  const problems = []
  if (!has("title")) problems.push("Choose the column that holds the product name.")
  if (!has("selling_price") && !has("pack_price")) problems.push("Choose the column that holds the selling price (or the pack price).")
  const counts = new Map()
  for (const key of mapping) if (key) counts.set(key, (counts.get(key) || 0) + 1)
  for (const [key, count] of counts) {
    if (count > 1) problems.push(`${fieldLabel(key)} is chosen for ${count} columns: keep it on one.`)
  }
  return problems
}

export function fieldLabel(key, locations = []) {
  const at = stockLocationOf(key)
  if (at) return `Stock at ${locations.find((location) => String(location.id) === at)?.name || `location ${at}`}`
  return FIELD[key]?.label || key
}

// ---------------------------------------------------------------- cell values

const clean = (value) => String(value ?? "").replace(/[ ​-‏﻿]/g, " ").replace(/\s+/g, " ").trim()

/** The words and signs of a currency in a cell: the usual rupee ones and the store's own (letters may end in a dot: "Rs."). */
function moneySigns() {
  const own = [storeCurrency().symbol, storeCurrency().code].map((sign) => `${sign.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}${/[a-z]$/i.test(sign) ? "\\.?" : ""}`)
  return new RegExp(`${own.join("|")}|rs\\.?|pkr|inr|usd|\\$|€|£|₹|₨|روپے`, "gi")
}

/**
 * "1,200.50" → "1200.50", with either sign as the decimal one ("1.200,50"), and the thousands also in
 * lakhs ("1,20,000"). A lone comma before three digits is a thousands comma ("1,200"), before one or two
 * a decimal one ("12,5"); a lone dot is always the decimal point. "" when the signs make no number.
 */
function plainNumber(text) {
  const comma = text.lastIndexOf(",")
  const dot = text.lastIndexOf(".")
  if (comma < 0 && text.indexOf(".") === dot) return text
  const sign = /^[+-]/.test(text) ? text[0] : ""
  const digits = text.slice(sign.length)
  const thousands = (part, mark) => {
    const groups = part.split(mark)
    const good = /^[1-9]\d{0,2}$/.test(groups[0]) && groups.slice(1, -1).every((group) => /^\d{2,3}$/.test(group)) && /^\d{3}$/.test(groups[groups.length - 1])
    return groups.length === 1 ? part : good ? groups.join("") : null
  }
  if (comma >= 0 && dot >= 0) {
    const [mark, point] = comma > dot ? [".", ","] : [",", "."]
    const parts = digits.split(point)
    const whole = parts.length === 2 ? thousands(parts[0], mark) : null
    return whole === null || !/^\d*$/.test(parts[1]) ? "" : `${sign}${whole}.${parts[1]}`
  }
  const whole = thousands(digits, comma >= 0 ? "," : ".")
  if (whole !== null) return `${sign}${whole}`
  return /^\d+,\d{1,3}$/.test(digits) ? `${sign}${digits.replace(",", ".")}` : ""
}

/** The cell without its currency, spaces, "/-" and "%": what is left should be a number. */
const amountText = (text) =>
  text
    .replace(/\/-$/, "")
    .replace(moneySigns(), "")
    .replace(/[\s']/g, "")
    .replace(/%$/, "")

/** Is the comma of this cell read as the decimal point ("12,5", "1.200,00")? Then the user is told. */
const hasDecimalComma = (value) => {
  const text = amountText(clean(value))
  return text.includes(",") && plainNumber(text).includes(".") && text.lastIndexOf(",") > text.lastIndexOf(".")
}

/**
 * A money / qty cell → a number: "Rs. 1,200/-", "PKR 99.50", "1 200", "12,5" (= 12.5), "(50)" (= −50).
 * Returns null for a blank cell and NaN when it holds no number.
 */
export function parseAmount(value) {
  let text = clean(value)
  if (!text || text === "-" || text === "—") return null
  let negative = false
  if (/^\(.*\)$/.test(text)) {
    negative = true
    text = text.slice(1, -1)
  }
  text = plainNumber(amountText(text))
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(text)) return Number.NaN
  const number = Number(text)
  return negative ? -number : number
}

const YES = new Set(["yes", "y", "true", "1", "haan", "han", "ha", "ji", "active", "enabled", "on", "✓", "✔"])
const NO = new Set(["no", "n", "false", "0", "nahi", "nahin", "inactive", "disabled", "off", "draft", "archived", "x", "✗"])
/** yes / no / blank → true / false / null (undefined when it is neither). */
export function parseYesNo(value) {
  const text = normalize(value)
  if (!text) return null
  if (YES.has(text)) return true
  if (NO.has(text)) return false
  return undefined
}

const UNIT_ALIASES = {
  piece: ["piece", "pieces", "pcs", "pc", "pce", "nos", "no", "number", "each", "ea", "unit", "units", "item", "items", "qty", "adad", "dana"],
  kg: ["kg", "kgs", "kilo", "kilos", "kilogram", "kilograms", "kilogramme"],
  gram: ["gram", "grams", "g", "gm", "gms", "gr", "grm", "gramme"],
  liter: ["liter", "liters", "litre", "litres", "l", "ltr", "ltrs", "lt"],
  ml: ["ml", "mls", "milliliter", "millilitre", "milliliters"],
  packet: ["packet", "packets", "pkt", "pkts", "pack", "packs", "pk", "sachet"],
  box: ["box", "boxes", "bx"],
  dozen: ["dozen", "dozens", "dz", "doz", "darjan"],
  pair: ["pair", "pairs", "pr", "jora", "jori"],
  meter: ["meter", "meters", "metre", "metres", "m", "mtr", "mtrs"],
  yard: ["yard", "yards", "yd", "yds", "gaz"],
  roll: ["roll", "rolls"],
  set: ["set", "sets"],
  carton: ["carton", "cartons", "ctn", "ctns", "case", "cases"],
  bag: ["bag", "bags", "sack", "bori", "katta"],
  bottle: ["bottle", "bottles", "btl", "btls", "bot"],
  can: ["can", "cans", "tin", "tins"],
}
const UNIT_INDEX = new Map(Object.entries(UNIT_ALIASES).flatMap(([unit, names]) => names.map((name) => [name, unit])))

/** "PCS" / "Kgs" / "ltr" → piece / kg / liter; null when blank, undefined when not known. */
export function parseUnit(value) {
  const text = normalize(value).replace(/\s+/g, "")
  if (!text) return null
  return UNIT_INDEX.get(text) ?? UNIT_INDEX.get(text.replace(/s$/, "")) ?? undefined
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 }
const monthOf = (name) => MONTHS[String(name).slice(0, 4).toLowerCase()] ?? MONTHS[String(name).slice(0, 3).toLowerCase()]
const pad = (n) => String(n).padStart(2, "0")
function isoDate(year, month, day) {
  if (year < 100) year += 2000
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined
  return `${year}-${pad(month)}-${pad(day)}`
}

/**
 * An expiry cell → "YYYY-MM-DD": an Excel date number (46000), 2026-05-12, 12/05/2026 (day first, as
 * in Pakistan; 05/13/2026 is read month first because 13 cannot be a month), 12-May-26, May 2026
 * (the month's last day). null when blank, undefined when it is no date.
 */
export function parseDate(value) {
  const text = clean(value)
  if (!text) return null
  if (/^\d{4,5}(\.\d+)?$/.test(text)) {
    const serial = Math.floor(Number(text))
    if (serial < 20000 || serial > 80000) return undefined
    const date = new Date(Date.UTC(1899, 11, 30) + serial * 86400000)
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
  }
  let match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/.exec(text)
  if (match) return isoDate(Number(match[1]), Number(match[2]), Number(match[3]))
  match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:[ T].*)?$/.exec(text)
  if (match) {
    const [a, b, year] = [Number(match[1]), Number(match[2]), Number(match[3])]
    return b > 12 && a <= 12 ? isoDate(year, a, b) : isoDate(year, b, a)
  }
  match = /^(\d{1,2})[-/ .]?([a-z]{3,9})[-/ .,]*(\d{2}|\d{4})$/i.exec(text)
  if (match && monthOf(match[2])) return isoDate(Number(match[3]), monthOf(match[2]), Number(match[1]))
  match = /^([a-z]{3,9})[-/ .,]*(\d{1,2})?[-/ .,]+(\d{4})$/i.exec(text)
  if (match) {
    const month = monthOf(match[1])
    if (!month) return undefined
    const year = Number(match[3])
    const day = match[2] ? Number(match[2]) : new Date(Date.UTC(year, month, 0)).getUTCDate()
    return isoDate(year, month, day)
  }
  return undefined
}

/**
 * A barcode cell → its text. "8964000123456.0" → "8964000123456". A barcode Excel has turned into
 * 8.96E+12 (a CSV saved from Excel) has lost its digits: { broken: true }.
 */
export function parseBarcode(value) {
  let text = clean(value).replace(/\s+/g, "")
  if (!text) return { code: null }
  if (/^\d+(\.\d+)?e\+?\d+$/i.test(text)) return { code: null, broken: true, text }
  if (/^\d+\.0+$/.test(text)) text = text.replace(/\.0+$/, "")
  if (text.length > 64) return { code: null, tooLong: true, text }
  return { code: text }
}

// ---------------------------------------------------------------- the plan

const keyOf = (text) => normalize(text)
/** "Beverages" / "beverage" / "BEVERAGES " → one key (case, spaces and a plural s left out). */
const looseKey = (text) => normalize(text).replace(/\s+/g, "").replace(/s$/, "")
const TOTAL_ROWS = new Set(["total", "totals", "grand total", "sub total", "subtotal", "net total", "total amount", "sum"])
const round = (value, places = 4) => Math.round(value * 10 ** places) / 10 ** places

/**
 * The import plan for the sheet's rows.
 *   rows:      the sheet (string[][]); headerRow: its index; mapping: field per column
 *   context:   { products (GET /products), categories (GET /categories), locations (GET /locations) }
 *   options:   { stockLocationId, stockUnit: unit | pack, discountType: percentage | fixed,
 *                existing: skip | update, newCategories: create | default, defaultCategory }
 * Returns { lines (one per sheet row read), creates, patches, newCategories, totals }.
 */
export function buildImportPlan({ rows, headerRow, mapping, context, options }) {
  const { products = [], categories = [], locations = [] } = context
  const opts = {
    stockUnit: "unit",
    discountType: "percentage",
    existing: "skip",
    newCategories: "create",
    defaultCategory: DEFAULT_CATEGORY,
    ...options,
  }
  const headers = headerRow === NO_HEADER ? [] : rows[headerRow] || []
  const columnOf = {}
  const stockColumns = []
  mapping.forEach((field, index) => {
    if (!field) return
    const at = stockLocationOf(field)
    if (at) stockColumns.push({ index, locationId: at })
    else if (columnOf[field] === undefined) columnOf[field] = index
  })
  const activeLocations = locations.filter((location) => location.is_active !== false)
  const locationById = new Map(locations.map((location) => [String(location.id), location]))
  const locationByName = new Map()
  for (const location of locations) {
    locationByName.set(keyOf(location.name), location)
    locationByName.set(String(location.id), location)
  }
  const defaultLocation =
    locationById.get(String(opts.stockLocationId ?? "")) || activeLocations.find((location) => location.is_default) || activeLocations[0] || null

  // ---- categories: the store's, matched by name (case, spaces, plural s left out)
  const categoryByKey = new Map()
  const categoryByLoose = new Map()
  for (const category of categories) {
    categoryByKey.set(keyOf(category.name), category)
    if (!categoryByLoose.has(looseKey(category.name))) categoryByLoose.set(looseKey(category.name), category)
  }
  const newCategories = new Map() // key → { name, rows: Set }

  // ---- products already in the store: by barcode, by SKU, by name
  const existingByBarcode = new Map()
  const existingBySku = new Map()
  const existingByTitle = new Map()
  const sameTitle = new Map() // title key → how many products have it
  for (const product of products) {
    const own = { product, variant: null }
    if (product.barcode) existingByBarcode.set(String(product.barcode).toLowerCase(), own)
    if (product.sku) existingBySku.set(String(product.sku).toLowerCase(), own)
    sameTitle.set(keyOf(product.title), (sameTitle.get(keyOf(product.title)) || 0) + 1)
    if (!existingByTitle.has(keyOf(product.title))) existingByTitle.set(keyOf(product.title), product)
    for (const variant of product.variants || []) {
      const entry = { product, variant }
      if (variant.barcode) existingByBarcode.set(String(variant.barcode).toLowerCase(), entry)
      if (variant.sku) existingBySku.set(String(variant.sku).toLowerCase(), entry)
    }
  }

  const cell = (row, field) => (columnOf[field] === undefined ? "" : clean(row[columnOf[field]]))
  const lines = []
  let blankRows = 0
  let totalRows = 0
  let repeatedHeaders = 0
  let cut = false

  // ---------------------------------------------------------------- 1. read each row
  for (let r = headerRow + 1; r < rows.length; r += 1) {
    const row = rows[r] || []
    if (!row.some((value) => clean(value))) {
      blankRows += 1
      continue
    }
    const title = cell(row, "title")
    const titleKey = keyOf(title)
    // A "Total" row under the list, or the header printed again on every page.
    if (TOTAL_ROWS.has(titleKey) || (!title && !cell(row, "barcode") && !cell(row, "sku") && TOTAL_ROWS.has(keyOf(row.find((value) => clean(value)))))) {
      totalRows += 1
      continue
    }
    if (headers.length && row.every((value, index) => !clean(value) || keyOf(value) === keyOf(headers[index]))) {
      repeatedHeaders += 1
      continue
    }
    if (lines.length >= MAX_IMPORT_ROWS) {
      cut = true
      break
    }
    const line = { rowNumber: r + 1, raw: row, errors: [], warnings: [], status: "ready", message: "" }
    lines.push(line)
    const error = (text) => line.errors.push(text)
    const warn = (text) => line.warnings.push(text)
    const warnComma = (label, text, value) => {
      if (hasDecimalComma(text)) warn(`${label} "${text}" read as ${value}`)
    }

    // Name
    if (!title) error("Product name is empty")
    let name = title
    if (name.length > 200) {
      name = name.slice(0, 200).trim()
      warn("Product name was longer than 200 characters and was cut")
    }
    line.title = name
    line.variant = cell(row, "variant")
    if (line.variant.length > 100) {
      line.variant = line.variant.slice(0, 100).trim()
      warn("Variant name was cut to 100 characters")
    }

    // Prices
    // Only the selling price stops the row; another figure that is no number is left out with a warning.
    const amount = (field, label, { strict = false } = {}) => {
      const value = parseAmount(cell(row, field))
      if (Number.isNaN(value)) {
        if (strict) error(`${label} "${cell(row, field)}" is not a number`)
        else warn(`${label} "${cell(row, field)}" is not a number — left out`)
        return null
      }
      if (value != null && value < 0) {
        error(`${label} cannot be below 0 (${value})`)
        return null
      }
      if (value != null) warnComma(label, cell(row, field), round(value, 2))
      return value == null ? null : round(value, 2)
    }
    const selling = amount("selling_price", "Selling price", { strict: true })
    let cost = amount("cost_price", "Cost price")
    // "12", "12 pcs", "12 x 250ml" → 12.
    const packText = cell(row, "pack_size")
    const packNumber = parseAmount(packText)
    const packSizeRaw = !packText
      ? null
      : packNumber > 0
        ? packNumber
        : Number(/^(\d+)\s*(x|pcs|pc|pieces|units|nos|\*|×)/i.exec(packText)?.[1] ?? Number.NaN)
    const packPrice = amount("pack_price", "Pack price")
    let packCost = amount("pack_cost", "Pack cost")

    // Pack: a size of 2 or more and a pack price.
    let pack = null
    if (packSizeRaw != null || packPrice != null || packCost != null) {
      const size = packSizeRaw
      if (size == null || Number.isNaN(size) || size < 2 || !Number.isInteger(size)) {
        if (size != null || packPrice) warn(`Pack size "${cell(row, "pack_size") || "empty"}" must be a whole number of 2 or more — sold as single items, no pack`)
      } else if (!(packPrice > 0)) {
        warn("Pack price is missing — sold as single items, no pack")
      } else {
        if (!(packCost > 0)) {
          if (cost > 0) {
            packCost = round(cost * size, 2)
            warn(`Pack cost missing — set to cost × pack size (${packCost})`)
          } else {
            packCost = packPrice
            warn("Pack cost missing — set to the pack price; correct it later for a true profit report")
          }
        }
        pack = { size, price: packPrice, cost: packCost, sellLoose: selling != null && selling > 0 }
      }
    }
    line.pack = pack
    if (pack) {
      if (pack.sellLoose && cost == null) {
        cost = round(pack.cost / pack.size, 2)
      }
      if (pack.price < pack.cost) warn(`Pack price ${pack.price} is below pack cost ${pack.cost}`)
    } else {
      if (selling == null && !line.errors.some((text) => text.startsWith("Selling price"))) error("Selling price is empty")
      if (selling === 0) warn("Selling price is 0")
    }
    if (cost == null && !(pack && !pack.sellLoose)) {
      cost = 0
      if (selling != null) line.costMissing = true
    }
    if (selling > 0 && cost > selling) warn(`Selling price ${selling} is below cost ${cost}`)
    line.selling = selling
    line.cost = cost

    // Barcode, SKU
    const barcode = parseBarcode(cell(row, "barcode"))
    if (barcode.broken) {
      error(`Barcode "${barcode.text}" was changed by Excel into a short number and its digits are lost. Format the barcode column as Text in Excel, type the barcodes again, and save as .xlsx`)
    } else if (barcode.tooLong) error("Barcode is longer than 64 characters")
    line.barcode = barcode.code
    line.sku = cell(row, "sku") || null
    if (line.sku && line.sku.length > 64) {
      error("SKU is longer than 64 characters")
      line.sku = null
    }

    // Category
    const categoryName = cell(row, "category")
    line.categoryName = categoryName || opts.defaultCategory || DEFAULT_CATEGORY
    line.noCategory = !categoryName && columnOf.category !== undefined

    // Unit, weight
    const unitText = cell(row, "unit")
    const unit = parseUnit(unitText)
    if (unit === undefined) warn(`Unit "${unitText}" is not known — set to piece`)
    line.unit = unit || "piece"
    const weight = parseYesNo(cell(row, "weight"))
    if (weight === undefined) warn(`Sold by weight "${cell(row, "weight")}" is not yes or no — set to no`)
    line.isWeight = weight === true

    // Stock: the Stock column (at the row's location or the chosen one) and every "Stock at …" column.
    line.stock = new Map()
    const expiry = parseDate(cell(row, "expiry"))
    if (expiry === undefined) warn(`Expiry date "${cell(row, "expiry")}" could not be read — left out`)
    else if (expiry && expiry < new Date().toISOString().slice(0, 10)) warn(`Expiry date ${expiry} has already passed`)
    line.expiry = expiry || null
    const stockUnitText = normalize(cell(row, "stock_unit"))
    const rowStockUnit = !stockUnitText
      ? null
      : ["pack", "packs", "carton", "cartons", "ctn", "box", "boxes", "case", "cases", "dozen"].includes(stockUnitText)
        ? "pack"
        : ["unit", "units", "piece", "pieces", "pcs", "pc", "loose", "item", "items", "single"].includes(stockUnitText)
          ? "unit"
          : undefined
    if (rowStockUnit === undefined) warn(`Stock counted in "${cell(row, "stock_unit")}" is not pack or unit — read as units`)
    line.stockUnit = pack ? rowStockUnit || opts.stockUnit : "unit"
    const addStock = (location, text, label) => {
      const value = parseAmount(text)
      if (value == null) return
      if (Number.isNaN(value)) return warn(`${label} "${text}" is not a number — no stock added`)
      if (!location) return warn(`${label}: there is no location to put the stock at — no stock added`)
      warnComma(label, text, round(value, 3))
      let qty = value
      if (qty < 0) {
        warn(`${label} ${qty} is below 0 — set to 0`)
        qty = 0
      }
      const units = line.stockUnit === "pack" ? qty * Number(pack?.size || 1) : qty
      if (!Number.isInteger(round(units, 3)) && isCounted(line.unit, line.isWeight)) return warn(`${label} ${qty} must be a whole number for a ${line.unit} product — no stock added`)
      if (location.is_active === false) warn(`${location.name} is switched off; stock added there anyway`)
      line.stock.set(String(location.id), { location, qty: round(qty, 3) })
    }
    const locationText = cell(row, "location")
    let rowLocation = defaultLocation
    if (locationText) {
      rowLocation = locationByName.get(keyOf(locationText)) || null
      // Only the Stock column goes to the row's own location; a "Stock at …" column has its own.
      if (!rowLocation && parseAmount(cell(row, "stock"))) warn(`Location "${locationText}" is not one of your locations — the stock of ${cell(row, "stock")} in the "${clean(headers[columnOf.stock]) || "Stock"}" column was not added`)
    }
    line.locationKey = locationText ? keyOf(locationText) : ""
    if (columnOf.stock !== undefined && (rowLocation || !locationText)) addStock(rowLocation, cell(row, "stock"), "Stock")
    for (const column of stockColumns) {
      addStock(locationById.get(column.locationId), clean(row[column.index]), `Stock at ${locationById.get(column.locationId)?.name || column.locationId}`)
    }

    // Low stock, tax, discount, description, image, status
    const low = amount("low_stock", "Low stock alert")
    line.lowStock = low
    const taxValue = parseAmount(cell(row, "tax"))
    if (Number.isNaN(taxValue)) warn(`Tax "${cell(row, "tax")}" is not a number — no tax added`)
    else if (taxValue != null && taxValue > 0) {
      // A cell formatted as % holds 0.18 for 18%.
      const percent = taxValue < 1 && !cell(row, "tax").includes("%") ? round(taxValue * 100, 2) : taxValue
      warnComma("Tax", cell(row, "tax"), percent)
      if (percent > 100) warn(`Tax ${percent}% is above 100% — no tax added`)
      else line.tax = { name: taxName(headers[columnOf.tax]), type: "percentage", value: percent }
    }
    const discountText = cell(row, "discount")
    const discountValue = parseAmount(discountText)
    if (Number.isNaN(discountValue)) warn(`Discount "${discountText}" is not a number — no discount added`)
    else if (discountValue != null && discountValue > 0) {
      const type = discountText.includes("%") ? "percentage" : moneySigns().test(discountText) ? "fixed" : opts.discountType
      const value = type === "percentage" && discountValue < 1 && !discountText.includes("%") ? round(discountValue * 100, 2) : discountValue
      warnComma("Discount", discountText, value)
      if (type === "percentage" && value > 100) warn(`Discount ${value}% is above 100% — no discount added`)
      else if (type === "fixed" && value >= (pack && !pack.sellLoose ? pack.price / pack.size : selling ?? Infinity)) warn(`Discount ${withSymbol(String(value))} is not below the price — no discount added`)
      else line.discount = { type, value }
    }
    line.description = cell(row, "description") || null
    const image = cell(row, "image")
    if (image && !/^https?:\/\/\S+$/i.test(image)) warn("Image is not a web link (http…) — left out")
    else line.image = image || null
    const status = parseYesNo(cell(row, "status"))
    if (status === undefined) warn(`Active "${cell(row, "status")}" is not yes / no / active / inactive — set to active`)
    line.isActive = status !== false
  }

  // ---------------------------------------------------------------- 2. duplicates inside the sheet
  // The same barcode / SKU on two rows: the later row is a duplicate — unless the two rows are the
  // same product at two locations (a Location column), then the stock is added to the first.
  const firstByBarcode = new Map()
  const firstBySku = new Map()
  const firstByName = new Map()
  for (const line of lines) {
    if (line.errors.length) continue
    const nameKey = `${keyOf(line.title)}|${keyOf(line.variant)}`
    const checks = [
      line.barcode && [firstByBarcode, line.barcode.toLowerCase(), "barcode"],
      line.sku && [firstBySku, line.sku.toLowerCase(), "SKU"],
      // Without a barcode or SKU the name is what tells two rows apart.
      !line.barcode && !line.sku && [firstByName, nameKey, "name"],
    ].filter(Boolean)
    for (const [index, key, label] of checks) {
      const first = index.get(key)
      if (!first) continue
      const sameProduct = keyOf(first.title) === keyOf(line.title) && keyOf(first.variant) === keyOf(line.variant)
      const otherPlace = line.locationKey && [...line.stock.keys()].every((id) => !first.stock.has(id))
      if (sameProduct && otherPlace && line.stock.size) {
        for (const [id, entry] of line.stock) first.stock.set(id, entry)
        line.mergedInto = first
        line.status = "merged"
        line.message = `Stock added to row ${first.rowNumber} (same product, another location)`
      } else {
        line.errors.push(`Same ${label} as row ${first.rowNumber}${label === "name" ? " (give each a barcode, SKU or variant name)" : ""}`)
      }
      break
    }
    if (line.errors.length || line.mergedInto) continue
    if (line.barcode) firstByBarcode.set(line.barcode.toLowerCase(), line)
    if (line.sku) firstBySku.set(line.sku.toLowerCase(), line)
    if (!line.barcode && !line.sku) firstByName.set(nameKey, line)
    else if (!firstByName.has(nameKey)) firstByName.set(nameKey, line)
  }

  // ---------------------------------------------------------------- 3. products: variant groups and single rows
  const live = lines.filter((line) => !line.errors.length && !line.mergedInto)
  const groups = new Map() // title key → { title, lines (variants), parentLines }
  const singles = []
  for (const line of live) {
    if (line.variant) {
      const key = keyOf(line.title)
      const group = groups.get(key) || { title: line.title, lines: [], parentLines: [] }
      group.lines.push(line)
      groups.set(key, group)
    }
  }
  for (const line of live) {
    if (line.variant) continue
    const group = groups.get(keyOf(line.title))
    // A row with no variant name over the variant rows of the same product: the product's own row.
    if (group) {
      group.parentLines.push(line)
      line.status = "merged"
      line.message = "Product row of its variants (its category, unit, tax… are used)"
      if (line.barcode || line.stock.size) line.warnings.push("This row has variants under it: its barcode, price and stock are not used — each variant has its own")
    } else singles.push(line)
  }

  // ---------------------------------------------------------------- 4. categories
  const categoryFor = (line) => {
    const name = line.categoryName
    if (line.noCategory) line.warnings.push(`No category — put in "${name}"`)
    const exact = categoryByKey.get(keyOf(name))
    if (exact) return { ref: exact.id, name: exact.name }
    const loose = categoryByLoose.get(looseKey(name))
    if (loose) {
      if (keyOf(name) !== keyOf(loose.name)) line.warnings.push(`Category "${name}" read as your category "${loose.name}"`)
      return { ref: loose.id, name: loose.name }
    }
    let target = name
    if (opts.newCategories === "default" && keyOf(name) !== keyOf(opts.defaultCategory)) {
      line.warnings.push(`Category "${name}" is not in your store — put in "${opts.defaultCategory}"`)
      target = opts.defaultCategory
      const known = categoryByKey.get(keyOf(target)) || categoryByLoose.get(looseKey(target))
      if (known) return { ref: known.id, name: known.name }
    }
    const key = looseKey(target)
    const entry = newCategories.get(key) || { name: target, rows: new Set() }
    entry.rows.add(line.rowNumber)
    newCategories.set(key, entry)
    return { ref: null, newKey: key, name: entry.name }
  }

  // ---------------------------------------------------------------- 5. match products already in the store
  const findExisting = (line) => {
    if (line.barcode) {
      const hit = existingByBarcode.get(line.barcode.toLowerCase())
      if (hit) return { ...hit, by: "barcode" }
    }
    if (line.sku) {
      const hit = existingBySku.get(line.sku.toLowerCase())
      if (hit) return { ...hit, by: "SKU" }
    }
    return null
  }
  const existingLabel = (hit) => `#${hit.product.id} ${hit.product.title}${hit.variant ? ` — ${hit.variant.name}` : ""}`

  const creates = []
  const patches = []
  const stockRows = (line) =>
    [...line.stock.values()].map((entry) => ({
      location_id: entry.location.id,
      qty: entry.qty,
      ...(line.expiry ? { expiry_date: line.expiry } : {}),
      ...(line.pack && line.stockUnit === "pack" ? { stock_unit: "pack" } : {}),
    }))
  const priceFields = (line) => ({
    ...(line.pack && !line.pack.sellLoose ? {} : { cost_price: line.cost ?? 0, selling_price: line.selling ?? 0 }),
    ...(line.pack
      ? { is_pack_product: true, pack_size: line.pack.size, pack_cost_price: line.pack.cost, pack_selling_price: line.pack.price, sell_loose: line.pack.sellLoose }
      : {}),
  })
  const productFields = (line, category) => ({
    title: line.title,
    category_id: category,
    unit: line.unit,
    ...(line.isWeight ? { is_weight_based: true } : {}),
    ...(line.description ? { description: line.description } : {}),
    ...(line.image ? { image: line.image } : {}),
    ...(line.tax ? { taxes: [line.tax] } : {}),
    ...(line.discount ? { discount_type: line.discount.type, discount_value: line.discount.value, discount_name: "Discount" } : {}),
    ...(line.isActive ? {} : { is_active: false }),
  })
  /** What an update sends: only the columns this sheet has (stock is not changed by an update). */
  const updateFields = (line, category, { variant = false } = {}) => {
    const has = (field) => columnOf[field] !== undefined
    const out = {}
    if (!variant) {
      if (has("category")) out.category_id = category
      if (has("unit") && cell(line.raw, "unit")) out.unit = line.unit
      if (has("description") && line.description) out.description = line.description
      if (has("image") && line.image) out.image = line.image
      if (has("weight") && cell(line.raw, "weight")) out.is_weight_based = line.isWeight
      if (has("tax") && line.tax) out.taxes = [line.tax]
      if (has("discount") && line.discount) Object.assign(out, { discount_type: line.discount.type, discount_value: line.discount.value, discount_name: "Discount" })
      if (has("status") && cell(line.raw, "status")) out.is_active = line.isActive
    } else {
      if (has("status") && cell(line.raw, "status")) out.is_active = line.isActive
      if (has("tax") && line.tax) out.taxes = [line.tax]
      if (has("discount") && line.discount) out.discount = { type: line.discount.type, value: line.discount.value, name: "Discount" }
    }
    if (has("selling_price") && line.selling != null) out.selling_price = line.selling
    if (has("cost_price") && cell(line.raw, "cost_price")) out.cost_price = line.cost
    if (line.pack) Object.assign(out, { is_pack_product: true, pack_size: line.pack.size, pack_cost_price: line.pack.cost, pack_selling_price: line.pack.price, sell_loose: line.pack.sellLoose })
    if (has("low_stock") && line.lowStock != null) out.low_stock_threshold = line.lowStock
    if (line.sku && !variant) out.sku = line.sku
    return out
  }
  const skip = (line, hit) => {
    line.status = "skipped"
    line.existing = hit
    line.message = `Already in your store (${existingLabel(hit)}, same ${hit.by}) — left as it is`
  }

  // Single products
  for (const line of singles) {
    // Same name as a product already in the store, and nothing (barcode / SKU) to tell them apart:
    // most likely the same product uploaded again.
    const sameName = !line.barcode && !line.sku && existingByTitle.get(keyOf(line.title))
    const hit = findExisting(line) || (sameName ? { product: sameName, variant: null, by: "name" } : null)
    if (hit) {
      if (opts.existing !== "update") {
        skip(line, hit)
        continue
      }
      // The name alone does not say which one is meant: nothing is changed by a guess.
      const unclear =
        hit.by !== "name"
          ? ""
          : sameTitle.get(keyOf(line.title)) > 1
            ? `${sameTitle.get(keyOf(line.title))} products in your store have this name — add the barcode or SKU of the one to update`
            : hit.product.has_variants
              ? `${existingLabel(hit)} has variants — add a Variant column, or their barcodes, to update them`
              : ""
      if (unclear) {
        line.status = "error"
        line.errors.push(unclear)
        continue
      }
      // A category is changed only when the sheet has a category column.
      const category = columnOf.category !== undefined && !hit.variant ? categoryFor(line) : {}
      const target = hit.variant || hit.product
      if (target.is_pack_product && !target.sell_loose && !line.pack && line.selling != null) {
        line.warnings.push("Sold only in packs: its price is not changed by this row — it needs the Pack size and Pack price columns")
      }
      const fields = updateFields(line, category.ref ?? null, { variant: Boolean(hit.variant) })
      if (hit.variant) {
        if (columnOf.title !== undefined && line.title && keyOf(line.title) !== keyOf(hit.product.title)) {
          line.warnings.push(`Name in the sheet "${line.title}" differs from "${hit.product.title}" — the name is not changed for a variant`)
        }
        patches.push({ kind: "update", lines: [line], categoryKeys: [], body: { id: hit.product.id, variants: [{ id: hit.variant.id, ...fields }] } })
      } else {
        patches.push({ kind: "update", lines: [line], categoryKeys: category.newKey ? [category.newKey] : [], body: { id: hit.product.id, ...(hit.by === "name" ? {} : { title: line.title }), ...fields } })
      }
      line.status = "update"
      line.existing = hit
      line.message = `Updates ${existingLabel(hit)} (same ${hit.by}); its stock is not changed — use the Stock page for that`
      continue
    }
    const category = categoryFor(line)
    let barcode = line.barcode
    if (!barcode) {
      barcode = generateBarcode()
      line.madeBarcode = barcode
    }
    creates.push({
      lines: [line],
      categoryKeys: category.newKey ? [category.newKey] : [],
      body: {
        ...productFields(line, category.ref),
        ...(line.sku ? { sku: line.sku } : {}),
        barcode,
        ...priceFields(line),
        ...(line.lowStock != null ? { low_stock_threshold: line.lowStock } : {}),
        ...(line.stock.size ? { stock: stockRows(line) } : {}),
      },
    })
    line.message = line.madeBarcode ? `New product (barcode ${line.madeBarcode} made for it)` : "New product"
  }

  // Products with variants
  for (const group of groups.values()) {
    const head = group.parentLines[0] || group.lines[0]
    // The product's own values: its own row, or the first variant row; the other rows must agree.
    for (const line of group.lines) {
      if (line === head) continue
      if (keyOf(line.categoryName) !== keyOf(head.categoryName) && cell(line.raw, "category")) line.warnings.push(`Category "${line.categoryName}" differs from row ${head.rowNumber} — the product keeps "${head.categoryName}"`)
      if (line.unit !== head.unit && cell(line.raw, "unit")) line.warnings.push(`Unit ${line.unit} differs from row ${head.rowNumber} — the product keeps ${head.unit}`)
    }
    const seenNames = new Map()
    const variants = []
    for (const line of group.lines) {
      const nameKey = keyOf(line.variant)
      if (seenNames.has(nameKey)) {
        line.errors.push(`Variant "${line.variant}" is listed twice for ${group.title} (row ${seenNames.get(nameKey).rowNumber})`)
        line.status = "error"
        continue
      }
      seenNames.set(nameKey, line)
      variants.push(line)
    }
    const parent =
      existingByTitle.get(keyOf(group.title)) ||
      variants.map((line) => findExisting(line)?.product).find((product) => product && product.has_variants) ||
      null
    const newVariant = (line) => {
      let barcode = line.barcode
      if (!barcode) {
        barcode = generateBarcode()
        line.madeBarcode = barcode
      }
      return {
        name: line.variant,
        ...(line.sku ? { sku: line.sku } : {}),
        barcode,
        ...priceFields(line),
        ...(line.isWeight ? { is_weight_based: true } : {}),
        // Its own tax (on top of the product's) and its own discount, from its own row.
        ...(line.tax ? { taxes: [line.tax] } : {}),
        ...(line.discount ? { discount: { type: line.discount.type, value: line.discount.value, name: "Discount" } } : {}),
        ...(line.lowStock != null ? { low_stock_threshold: line.lowStock } : {}),
        ...(line.isActive ? {} : { is_active: false }),
        ...(line.image ? { image: line.image } : {}),
        ...(line.stock.size ? { stock: stockRows(line) } : {}),
      }
    }
    if (parent) {
      // The product is in the store: its known variants are skipped (or updated), new ones are added.
      const adds = []
      const addLines = []
      for (const line of variants) {
        if (line.errors.length) continue
        const hit = findExisting(line)
        const own = (parent.variants || []).find((variant) => keyOf(variant.name) === keyOf(line.variant))
        const match = hit && hit.product.id === parent.id ? hit : own ? { product: parent, variant: own, by: "variant name" } : hit
        if (match) {
          if (match.product.id !== parent.id) {
            line.errors.push(`Barcode / SKU belongs to another product: ${existingLabel(match)}`)
            line.status = "error"
            continue
          }
          if (opts.existing !== "update") {
            skip(line, match)
            continue
          }
          if (!match.variant) {
            line.errors.push(`${existingLabel(match)} has no variants — this row cannot update it as a variant`)
            line.status = "error"
            continue
          }
          patches.push({ kind: "update", lines: [line], categoryKeys: [], body: { id: parent.id, variants: [{ id: match.variant.id, ...updateFields(line, null, { variant: true }) }] } })
          line.status = "update"
          line.existing = match
          line.message = `Updates ${existingLabel(match)}; its stock is not changed — use the Stock page for that`
          continue
        }
        if (!parent.has_variants) {
          line.errors.push(`#${parent.id} ${parent.title} is already in your store without variants — add this variant to it on its edit page`)
          line.status = "error"
          continue
        }
        adds.push(newVariant(line))
        addLines.push(line)
        line.message = `New variant of #${parent.id} ${parent.title}${line.madeBarcode ? ` (barcode ${line.madeBarcode} made for it)` : ""}`
      }
      if (adds.length) patches.push({ kind: "add-variants", lines: addLines, categoryKeys: [], body: { id: parent.id, variants: adds } })
      for (const line of group.parentLines) {
        line.status = "skipped"
        line.message = `Product row of ${group.title}, which is already in your store`
      }
      continue
    }
    const ready = variants.filter((line) => !line.errors.length)
    if (!ready.length) continue
    const sameBarcode = ready.find((line) => findExisting(line))
    if (sameBarcode) {
      for (const line of ready) {
        const hit = findExisting(line)
        if (hit) {
          line.errors.push(`Barcode / SKU belongs to another product: ${existingLabel(hit)}`)
          line.status = "error"
        }
      }
    }
    const fresh = ready.filter((line) => !line.errors.length)
    if (!fresh.length) continue
    const category = categoryFor(head)
    // Each variant keeps its own tax and discount (newVariant). The product itself gets a tax or a
    // discount only from its own product row; taken from the first variant row, it reached every
    // variant (17% on all four sizes when only one had it) and the other rows' values were lost.
    const own = group.parentLines[0]
    const { taxes: _taxes, discount_type: _type, discount_value: _value, discount_name: _name, ...fields } = productFields(head, category.ref)
    const body = {
      ...fields,
      ...(own?.tax ? { taxes: [own.tax] } : {}),
      ...(own?.discount ? { discount_type: own.discount.type, discount_value: own.discount.value, discount_name: "Discount" } : {}),
      variants: fresh.map(newVariant),
    }
    creates.push({ lines: [...fresh, ...group.parentLines], categoryKeys: category.newKey ? [category.newKey] : [], body })
    for (const line of fresh) line.message = `Variant of new product ${group.title}${line.madeBarcode ? ` (barcode ${line.madeBarcode} made for it)` : ""}`
  }

  for (const line of lines) {
    if (line.errors.length) {
      line.status = "error"
      line.message = line.errors.join("; ")
    }
    if (line.costMissing && line.status === "ready") line.warnings.push("No cost price — set to 0 (profit reports will count the whole price as profit)")
  }

  const count = (status) => lines.filter((line) => line.status === status).length
  return {
    lines,
    creates,
    patches,
    newCategories: [...newCategories.entries()]
      .filter(([key]) => [...creates, ...patches].some((item) => item.categoryKeys.includes(key)))
      .map(([key, entry]) => ({ key, name: entry.name, rows: entry.rows.size })),
    defaultLocation,
    totals: {
      rows: lines.length,
      products: creates.length,
      variants: creates.reduce((sum, item) => sum + (item.body.variants?.length || 0), 0) + patches.filter((item) => item.kind === "add-variants").reduce((sum, item) => sum + item.body.variants.length, 0),
      updates: patches.filter((item) => item.kind === "update").length,
      ready: count("ready"),
      update: count("update"),
      skipped: count("skipped"),
      merged: count("merged"),
      errors: count("error"),
      warnings: lines.filter((line) => line.status !== "error" && line.warnings.length).length,
      madeBarcodes: lines.filter((line) => line.madeBarcode && line.status !== "error").length,
      blankRows,
      totalRows,
      repeatedHeaders,
      cut,
    },
  }
}

function taxName(header) {
  const text = clean(header).replace(/\([^)]*\)|%|\*/g, "").trim()
  return !text || /^(tax|tax rate|tax percent|tax percentage)$/i.test(text) ? "Tax" : text.slice(0, 60)
}

/** A category made by the import fills in the items that were waiting for it. */
export function withCategoryIds(item, categoryIds) {
  if (!item.categoryKeys.length) return item.body
  const id = categoryIds.get(item.categoryKeys[0])
  return id == null ? null : { ...item.body, category_id: id }
}

// ---------------------------------------------------------------- template and report

export const TEMPLATE_HEADERS = [
  "Product Name*", "Variant", "Barcode", "SKU", "Category", "Unit", "Cost Price", "Selling Price*",
  "Opening Stock", "Location", "Expiry Date", "Low Stock Alert", "Pack Size", "Pack Cost", "Pack Price",
  "Sold By Weight", "Tax %", "Discount %", "Description", "Image URL",
]

export function templateTables(locationName = "") {
  const row = (values) => Object.fromEntries(TEMPLATE_HEADERS.map((header, index) => [header, values[index] ?? ""]))
  return [
    {
      title: "Products",
      rows: [
        row(["Lipton Tea 95g", "", "8964000123456", "", "Beverages", "pcs", 310, 350, 24, locationName, "", 5, "", "", "", "", "", "", "", ""]),
        row(["Pepsi", "500ml", "8961012000017", "", "Beverages", "bottle", 85, 100, 48, locationName, "2027-03-31", 12, 12, 1000, 1150]),
        row(["Pepsi", "1.5 Litre", "8961012000024", "", "Beverages", "bottle", 180, 210, 30, locationName, "2027-03-31", 6, 6, 1050, 1200]),
        row(["Basmati Rice", "", "", "RICE-01", "Grocery", "kg", 380, 420, 50.5, locationName, "", 10, "", "", "", "yes", "", "", "", ""]),
      ],
    },
    {
      title: "How to fill",
      rows: [
        ["Product Name*", "Required. The name shown on the POS and the receipt."],
        ["Selling Price*", "Required (or a Pack Price). 1,200/- or 1200 are both fine."],
        ["Variant", "Sizes / flavours: one row per variant with the same Product Name (see Pepsi). Leave empty for a single product."],
        ["Barcode", "Leave empty and one is made for it. Format this column as Text in Excel so long barcodes keep every digit."],
        ["Category", "Empty = General. A category that is not in your store is made for you."],
        ["Unit", "pcs, kg, gram, liter, ml, dozen, box, carton, bottle… Empty = piece."],
        ["Cost Price", "Empty = 0 (then profit reports are not correct)."],
        ["Opening Stock / Location", "The stock you have now. Location = your location name; empty = the location chosen while importing. A product at two locations: one row per location."],
        ["Pack Size / Pack Cost / Pack Price", "For cartons / packs: units in one pack (2 or more) and the pack's cost and price."],
        ["Sold By Weight", "yes for items weighed on the scale."],
        ["Other columns", "Any column not listed here is ignored. The column names may be your own (Rate, MRP, Qty…): you match them while importing."],
      ].map(([column, note]) => ({ Column: column, "What to write": note })),
    },
  ]
}

const RESULT_LABEL = { ready: "Imported", update: "Updated", skipped: "Skipped", merged: "Merged", error: "Not imported" }

/** The sheet's rows with what happened to each: all of them, or only the ones not imported (to fix and upload again). */
export function reportTables({ headers, lines, onlyFailed = false }) {
  const columns = headers.map((header, index) => clean(header) || `Column ${index + 1}`)
  const list = onlyFailed ? lines.filter((line) => line.status === "error") : lines
  const rows = list.map((line) => {
    const out = onlyFailed ? {} : { Row: line.rowNumber, Result: RESULT_LABEL[line.status] || line.status }
    columns.forEach((column, index) => {
      out[column] = line.raw[index] ?? ""
    })
    out[onlyFailed ? "Error" : "Message"] = line.message || ""
    if (line.warnings.length) out.Warnings = line.warnings.join("; ")
    if (line.madeBarcode && line.status !== "error") out["Barcode made"] = line.madeBarcode
    return out
  })
  return [{ title: onlyFailed ? "Not imported" : "Import report", rows }]
}

// ---------------------------------------------------------------- running it

export const IMPORT_BATCH = 25

/** Every page of a list (200 a page). api.get(path) resolves to the API's JSON. */
async function getAll(api, path) {
  const rows = []
  for (let page = 1; page <= 100; page += 1) {
    const json = await api.get(`${path}${path.includes("?") ? "&" : "?"}page=${page}&limit=200`)
    const batch = Array.isArray(json?.data) ? json.data : []
    rows.push(...batch)
    if (page >= (json?.pagination?.total_pages || 1) || !batch.length) break
  }
  return rows
}

/** What the plan is checked against: the store's products, categories and locations. */
export async function loadImportContext(api) {
  const [products, categories, locations] = await Promise.all([
    getAll(api, "/api/v1/products"),
    getAll(api, "/api/v1/categories"),
    getAll(api, "/api/v1/locations"),
  ])
  return { products, categories, locations }
}

/** A bulk reply → one { ok, row?, message } per item sent (the API lists only the failed ones by index). */
function bulkResults(items, json, error) {
  const failedBody = error ? error.body?.failed : json?.failed
  const failed = new Map((failedBody || []).map((row) => [row.index, row.message]))
  if (error && !failedBody) return items.map(() => ({ ok: false, message: error.message || "Request failed" }))
  const created = Array.isArray(json?.data) ? json.data : Array.isArray(json?.data?.created) ? json.data.created : []
  let next = 0
  return items.map((_, index) => (failed.has(index) ? { ok: false, message: failed.get(index) } : { ok: true, row: created[next++] }))
}

const setResult = (lines, status, message) => {
  for (const line of lines) {
    line.status = status
    line.message = message
  }
}

/** A barcode the store already used (a deleted product's, say) is changed by the server: say so. */
function noteBarcodes(item, row) {
  if (!row) return
  const sent = item.body
  if (!sent.variants && sent.barcode && row.barcode && String(row.barcode) !== String(sent.barcode)) {
    item.lines[0].warnings.push(`Barcode ${sent.barcode} was already used in your store, so it got barcode ${row.barcode}`)
  }
  for (const variant of sent.variants || []) {
    const saved = (row.variants || []).find((entry) => keyOf(entry.name) === keyOf(variant.name))
    const line = item.lines.find((entry) => keyOf(entry.variant) === keyOf(variant.name))
    if (saved && line && variant.barcode && saved.barcode && String(saved.barcode) !== String(variant.barcode)) {
      line.warnings.push(`Barcode ${variant.barcode} was already used in your store, so it got barcode ${saved.barcode}`)
    }
  }
}

/**
 * Runs the plan: makes the new categories, then sends the new products (POST /products/bulk) and the
 * updates (PATCH /products/bulk) in batches. Each line gets its result (status + message). A failed
 * row never stops the others; stop() is checked before each batch.
 *   api: { get(path), post(path, body), patch(path, body) } — each resolves to the JSON or throws
 *        an error with .body (the API's JSON) when the API refused.
 */
export async function runImport(plan, api, { storeId, onProgress = () => {}, shouldStop = () => false } = {}) {
  const store = storeId != null ? { storeId } : {}
  const total = plan.newCategories.length + plan.creates.length + plan.patches.length
  let done = 0
  const tick = (label) => onProgress({ done, total, label })
  tick("Making categories")

  // 1. Categories
  const categoryIds = new Map()
  const categoryErrors = new Map()
  let known = null
  for (const category of plan.newCategories) {
    if (shouldStop()) break
    try {
      const json = await api.post("/api/v1/categories", { name: category.name })
      categoryIds.set(category.key, json?.data?.id ?? json?.data?.category_number)
    } catch (error) {
      // Made meanwhile (another tab, an earlier try): use it.
      known = known || (await getAll(api, "/api/v1/categories").catch(() => []))
      const found = known.find((row) => looseKey(row.name) === category.key)
      if (found) categoryIds.set(category.key, found.id)
      else categoryErrors.set(category.key, `Category "${category.name}" could not be made: ${error.message}`)
    }
    done += 1
    tick("Making categories")
  }

  // 2. New products, 3. updates — in batches.
  const counts = { created: 0, variants: 0, updated: 0, failed: 0 }
  const send = async (list, method, path, onDone) => {
    for (let start = 0; start < list.length; start += IMPORT_BATCH) {
      const batch = list.slice(start, start + IMPORT_BATCH)
      if (shouldStop()) {
        for (const item of list.slice(start)) setResult(item.lines, "error", "Not imported: the import was stopped")
        counts.failed += list.length - start
        done += list.length - start
        return false
      }
      const ready = []
      for (const item of batch) {
        const body = withCategoryIds(item, categoryIds)
        if (body) ready.push({ item, body })
        else {
          setResult(item.lines, "error", categoryErrors.get(item.categoryKeys[0]) || "Not imported: its category could not be made")
          counts.failed += 1
        }
      }
      if (ready.length) {
        let json = null
        let error = null
        try {
          json = await api[method](path, { ...store, items: ready.map((entry) => entry.body) })
        } catch (err) {
          error = err
        }
        bulkResults(ready, json, error).forEach((result, index) => {
          const { item } = ready[index]
          if (result.ok) onDone(item, result.row)
          else {
            setResult(item.lines, "error", `Not imported: ${result.message}`)
            counts.failed += 1
          }
        })
      }
      done += batch.length
      tick(method === "post" ? "Adding products" : "Updating products")
    }
    return true
  }

  const created = await send(plan.creates, "post", "/api/v1/products/bulk", (item, row) => {
    counts.created += 1
    counts.variants += item.body.variants?.length || 0
    noteBarcodes(item, row)
    for (const line of item.lines) {
      if (line.status === "merged") continue
      line.status = "ready"
      line.message = `Imported${row?.id != null ? ` as product #${row.id}` : ""}${line.variant ? ` — variant ${line.variant}` : ""}${line.madeBarcode ? ` (barcode ${row?.variants ? (row.variants.find((v) => keyOf(v.name) === keyOf(line.variant))?.barcode ?? line.madeBarcode) : row?.barcode ?? line.madeBarcode} made for it)` : ""}`
    }
  })
  if (created) {
    await send(plan.patches, "patch", "/api/v1/products/bulk", (item) => {
      if (item.kind === "add-variants") counts.variants += item.body.variants.length
      else counts.updated += 1
      for (const line of item.lines) {
        line.message =
          item.kind === "add-variants"
            ? `Added as a new variant ${line.variant} of product #${item.body.id}`
            : `Updated ${line.existing ? `#${line.existing.product.id} ${line.existing.product.title}${line.existing.variant ? ` — ${line.existing.variant.name}` : ""}` : `product #${item.body.id}`} (stock not changed)`
      }
    })
  } else {
    for (const item of plan.patches) setResult(item.lines, "error", "Not imported: the import was stopped")
    counts.failed += plan.patches.length
  }
  tick("Done")
  return counts
}

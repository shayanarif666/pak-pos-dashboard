import { currencySymbol } from "../../lib/currency.js"
import { useEffect, useRef, useState } from "react"
import { Link, Navigate, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, BadgePercent, CalendarDays, Gift, Layers, Package, Plus, ShoppingBasket, Tag, Trash2, X } from "lucide-react"
import { useProductQuery } from "../../features/catalog/catalogQuery.jsx"
import { ProductSearch, Thumb } from "../../features/catalog/ProductSearch.jsx"
import { Button } from "../../ui/Button.jsx"
import { FormSection, SectionSwitch } from "../../ui/FormSection.jsx"
import { Input } from "../../ui/Input.jsx"
import { PageHeader } from "../../ui/PageHeader.jsx"
import { Select } from "../../ui/Select.jsx"
import { money } from "../../ui/cells.jsx"
import { useApiOne } from "../../lib/apiList.js"
import { PageLoader } from "../../ui/Spinner.jsx"
import { useBulkPatch, usePost } from "./common.jsx"
import { Voucher } from "./DiscountVoucher.jsx"

/*
 * Add Discount (/discounts/new/:type) — one of the three kinds, each with POST …/bulk { storeId, items: [one] }:
 *   order  — /discounts: name, discount_type (percentage | fixed), discount_value.
 *   bulk   — /bulk-discounts: name, product_id (+ variant_id), sale_unit, tiers [{ min_qty, discount_type, discount_value }].
 *   bundle — /bundle-discounts: name, products [{ product_id, variant_id?, qty, sale_unit }], reward
 *            { type: free_item, items: [...] } or { type: percentage | fixed, value }.
 * Bulk and bundle also take start_at / end_at. Products are found with the product search, never listed whole.
 */

export const DISCOUNT_KINDS = {
  order: { label: "Order discount", api: "/api/v1/discounts/bulk", tab: "discounts", icon: BadgePercent, about: "A percentage or amount off the whole bill, picked at the till." },
  bulk: { label: "Bulk discount", api: "/api/v1/bulk-discounts/bulk", tab: "bulk", icon: Layers, about: "Buy more, pay less: one product gets cheaper from a quantity on." },
  bundle: { label: "Bundle discount", api: "/api/v1/bundle-discounts/bulk", tab: "bundle", icon: Gift, about: "Buy these products together and get a free item or money off." },
}
const REWARDS = [
  { value: "free_item", title: "Free product", hint: "Something on the house", icon: Gift },
  { value: "percentage", title: "Percentage off", hint: "e.g. 10% off the bundle", icon: BadgePercent },
  { value: "fixed", title: "Amount off", get hint() { return `e.g. ${money(100)} off the bundle` }, icon: Tag },
]

let nextKey = 1
const newLine = () => ({ key: nextKey++, product: null, variant_id: "", qty: "1", sale_unit: "unit" })
const newTier = () => ({ key: nextKey++, min_qty: "", discount_type: "percentage", discount_value: "" })

/** A discount's value with its type next to it: [ 10 ] [ % | Rs ]. onType null = the type is chosen elsewhere. */
function ValueField({ id, label, type, value, onType = null, onValue, hint, error }) {
  const percent = type === "percentage"
  const symbol = currencySymbol()
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</label>
      <div className="flex gap-2">
        <span className="relative min-w-0 flex-1">
          {percent ? null : <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500" aria-hidden="true">{symbol}</span>}
          <input id={id} type="number" min="0" step="0.01" inputMode="decimal" value={value} placeholder={percent ? "10" : "100"} aria-invalid={Boolean(error)} onChange={(event) => onValue(event.target.value)} className={`w-full rounded-lg border border-slate-300 bg-white text-sm tabular-nums text-slate-900 outline-none ${percent ? "pl-3 pr-8" : "pr-3"}`} style={percent ? undefined : { paddingLeft: `calc(${Math.max(2, symbol.length)}ch + 1.375rem)` }} />
          {percent ? <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500" aria-hidden="true">%</span> : null}
        </span>
        {onType ? (
          <span role="group" aria-label={`${label.replace(" *", "")}: type`} className="inline-flex shrink-0 rounded-lg border border-slate-300 bg-white p-1">
            {[["percentage", "%", "Percentage"], ["fixed", symbol, `Amount in ${symbol}`]].map(([key, sign, name]) => (
              <button key={key} type="button" aria-label={name} title={name} aria-pressed={type === key} onClick={() => onType(key)} className={`min-w-10 rounded-md px-2.5 text-sm font-semibold transition ${type === key ? "bg-brand-700 text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}>
                {sign}
              </button>
            ))}
          </span>
        ) : null}
      </div>
      {error ? <p className="mt-1 text-xs font-medium text-rose-700">{error}</p> : hint ? <p className="mt-1 text-xs text-slate-600">{hint}</p> : null}
    </div>
  )
}

/** The prices of a product / variant (POS shape): one unit, and one pack when it is a pack product. */
function pricesOf(row) {
  if (!row) return null
  const packSize = row.is_pack_product && Number(row.pack_size) >= 1 ? Number(row.pack_size) : null
  return {
    unit: row.selling_price == null ? null : Number(row.selling_price),
    pack: packSize && row.pack_selling_price != null ? Number(row.pack_selling_price) : null,
    packSize,
    sellsLoose: !packSize || row.sell_loose !== false,
  }
}

/** The price strip of a picked product: what one unit and one pack sell for. */
function PriceStrip({ row, unit }) {
  const prices = pricesOf(row)
  if (!prices || (prices.unit == null && prices.pack == null)) return null
  return (
    <div className="mt-3 flex flex-wrap gap-2 text-sm">
      {prices.unit != null && prices.sellsLoose ? (
        <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5">
          <span className="text-slate-500">Unit price</span> <span className="font-semibold tabular-nums text-slate-900">{money(prices.unit)}</span>
          <span className="text-xs text-slate-500"> / {unit || "unit"}</span>
        </span>
      ) : null}
      {prices.pack != null ? (
        <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5">
          <span className="text-slate-500">Pack price</span> <span className="font-semibold tabular-nums text-slate-900">{money(prices.pack)}</span>
          <span className="text-xs text-slate-500"> / pack of {prices.packSize} {unit || "units"}</span>
        </span>
      ) : null}
    </div>
  )
}

/** A picked product: its variant (when it has variants) and, for a pack, whether it is counted in packs. */
function ProductLine({ line, onChange, onRemove, withQty = true, label = "Product", locked = false }) {
  const productQuery = useProductQuery(line.product?.id ?? null, {}, { enabled: Boolean(line.product) })
  const product = line.product ? productQuery.data : null
  const variants = product?.has_variants ? product.variants || [] : []
  const chosen = variants.find((row) => String(row.id) === String(line.variant_id)) || (product && !product.has_variants ? product : null)
  const packSize = chosen?.is_pack_product && Number(chosen.pack_size) >= 1 ? Number(chosen.pack_size) : null
  const set = (fields) => onChange({ ...line, ...fields })

  if (!line.product) {
    return (
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <ProductSearch label={label} onPick={(row) => set({ product: row, variant_id: row.matched_variant ? String(row.matched_variant.id) : "", variant_name: row.matched_variant?.name || "", sale_unit: "unit" })} />
        </div>
        {onRemove ? (
          <Button variant="icon" type="button" aria-label="Remove" title="Remove" onClick={onRemove}>
            <Trash2 className="h-4 w-4 text-rose-600" />
          </Button>
        ) : null}
      </div>
    )
  }
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <div className="flex items-center gap-3">
        <Thumb src={chosen?.image || line.product.image} title={line.product.title} size="h-10 w-10" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900">{line.product.title}</p>
          <p className="truncate font-mono text-[11px] text-slate-500">#{line.product.id} · {chosen?.sku || line.product.sku}</p>
        </div>
        {locked ? (
          <span className="text-xs text-slate-500">The product of a saved discount stays</span>
        ) : (
          <Button type="button" variant="ghost" onClick={() => set({ product: null, variant_id: "", variant_name: "", sale_unit: "unit" })}>
            <X className="h-4 w-4" /> Change
          </Button>
        )}
        {onRemove ? (
          <Button variant="icon" type="button" aria-label="Remove" title="Remove" onClick={onRemove}>
            <Trash2 className="h-4 w-4 text-rose-600" />
          </Button>
        ) : null}
      </div>
      {productQuery.isPending ? <p className="mt-2 text-xs text-slate-500">Loading product…</p> : null}
      {product && (variants.length || withQty || packSize) ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {variants.length ? (
            <Select label="Variant *" value={line.variant_id} disabled={locked} onChange={(e) => set({ variant_id: e.target.value, variant_name: variants.find((row) => String(row.id) === e.target.value)?.name || "", sale_unit: "unit" })}>
              <option value="">Choose a variant…</option>
              {variants.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name} · {row.sku}
                </option>
              ))}
            </Select>
          ) : null}
          {withQty ? <Input label="Qty *" type="number" min="0" step="1" value={line.qty} onChange={(e) => set({ qty: e.target.value })} /> : null}
          {packSize ? (
            <Select label="Counted in" value={line.sale_unit} onChange={(e) => set({ sale_unit: e.target.value })}>
              <option value="unit">Units ({product.unit})</option>
              <option value="pack">Packs (× {packSize})</option>
            </Select>
          ) : null}
        </div>
      ) : null}
      {product && chosen ? <PriceStrip row={chosen} unit={product.unit} /> : null}
    </div>
  )
}

/** The API row of a line: { product_id, variant_id?, qty?, sale_unit }. */
function lineBody(line, { withQty = true } = {}) {
  return {
    product_id: line.product.id,
    ...(line.variant_id ? { variant_id: Number(line.variant_id) } : {}),
    ...(withQty ? { qty: Number(line.qty) } : {}),
    sale_unit: line.sale_unit || "unit",
  }
}
function lineError(line, what, { withQty = true } = {}) {
  if (!line.product) return `Pick the ${what}.`
  if (line.product.has_variants && !line.variant_id) return `Choose a variant of ${line.product.title}.`
  if (withQty && !(Number(line.qty) > 0)) return `Enter a qty above 0 for ${line.product.title}.`
  return null
}
const toIso = (value) => (value ? new Date(value).toISOString() : null)

/** A saved date as the datetime-local field shows it (local time); "" when none. */
function localInput(value) {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  const pad = (n) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/**
 * /discounts/new/:type creates; /discounts/edit/bulk/:id opens the same form with the saved bulk discount
 * filled in (its product stays — the API keeps it) and saves the changes with PATCH /bulk-discounts/bulk.
 */
export function DiscountFormPage() {
  const { type, id } = useParams()
  const kind = DISCOUNT_KINDS[type]
  const editing = Boolean(id)
  const navigate = useNavigate()
  const post = usePost()
  const patch = useBulkPatch()
  const savedQuery = useApiOne("/api/v1/discounts/lists", {}, { enabled: editing })
  const saved = editing ? (savedQuery.data?.data?.bulk_discounts || []).find((row) => String(row.id) === String(id)) || null : null
  const filled = useRef(false)
  const [name, setName] = useState("")
  const [active, setActive] = useState(true)
  const [value, setValue] = useState({ discount_type: "percentage", discount_value: "" })
  const [period, setPeriod] = useState({ start_at: "", end_at: "" })
  // Off = it runs from now on, without an end.
  const [dated, setDated] = useState(false)
  // Bulk: one product and its tiers.
  const [bulkLine, setBulkLine] = useState(() => newLine())
  // The bulk product's detail (the same query ProductLine reads), for the price after each tier.
  const bulkProductQuery = useProductQuery(bulkLine.product?.id ?? null, {}, { enabled: type === "bulk" && Boolean(bulkLine.product) })
  const bulkProduct = bulkLine.product ? bulkProductQuery.data : null
  const bulkRow = bulkProduct ? (bulkProduct.has_variants ? (bulkProduct.variants || []).find((row) => String(row.id) === String(bulkLine.variant_id)) : bulkProduct) : null
  const bulkPrices = pricesOf(bulkRow)
  // A tier counts packs when the discount is counted in packs: the price it cuts is the pack's.
  // The tier's preview: the total of its qty (qty × price) before and after the discount value.
  const tierHint = (tier) => {
    const count = Number(tier.min_qty)
    const amount = Number(tier.discount_value)
    if (!tierBase || !(count > 0) || !(amount > 0)) return null
    const total = count * tierBase.price
    const after = Math.max(0, tier.discount_type === "percentage" ? total * (1 - amount / 100) : total - amount)
    return { count, total, after }
  }
  const tierBase = bulkPrices ? (bulkLine.sale_unit === "pack" && bulkPrices.pack != null ? { price: bulkPrices.pack, per: "pack" } : bulkPrices.unit != null ? { price: bulkPrices.unit, per: bulkProduct?.unit || "unit" } : null) : null
  const [tiers, setTiers] = useState(() => [newTier()])
  // Bundle: the products bought together and the reward.
  const [buyLines, setBuyLines] = useState(() => [newLine()])
  const [rewardType, setRewardType] = useState("free_item")
  const [freeLines, setFreeLines] = useState(() => [newLine()])
  // What stops it from being saved: { text, field } (field = the id of the box to fix, when there is one).
  const [problem, setProblem] = useState(null)
  const [saving, setSaving] = useState(false)

  // Edit: fill the form once with the saved discount.
  useEffect(() => {
    if (!saved || filled.current) return
    filled.current = true
    setName(saved.name || "")
    setActive(saved.is_active !== false)
    setPeriod({ start_at: localInput(saved.start_at), end_at: localInput(saved.end_at) })
    setDated(Boolean(saved.start_at || saved.end_at))
    const product = saved.product || {}
    setBulkLine({
      key: nextKey++,
      product: { id: product.id, title: product.title, sku: product.sku, image: null },
      variant_id: product.variant?.id != null ? String(product.variant.id) : "",
      variant_name: product.variant?.name || "",
      qty: "1",
      sale_unit: saved.sale_unit || "unit",
    })
    setTiers(
      (saved.tiers || []).length
        ? saved.tiers.map((tier) => ({ key: nextKey++, min_qty: String(Number(tier.min_qty)), discount_type: tier.discount_type, discount_value: String(Number(tier.discount_value)) }))
        : [newTier()]
    )
  }, [saved])

  if (!kind || (editing && type !== "bulk")) return <Navigate to="/discounts" replace />
  if (editing && savedQuery.isPending) return <PageLoader label="Loading discount…" />
  if (editing && !saved) {
    return (
      <section className="space-y-4">
        <Link to="/discounts?tab=bulk" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-700">
          <ArrowLeft className="h-4 w-4" /> Back to discounts
        </Link>
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{savedQuery.error?.message || "Bulk discount not found"}</p>
      </section>
    )
  }

  const valueError = (type, amount, what) => {
    const number = Number(amount)
    if (amount === "" || !(number > 0)) return `${what}: enter a value above 0.`
    if (type === "percentage" && number > 100) return `${what}: a percentage cannot be over 100.`
    return null
  }

  function build() {
    if (!name.trim()) return { error: "Give the discount a name.", field: "discount-name" }
    const base = { name: name.trim(), is_active: active }
    if (type === "order") {
      const problem = valueError(value.discount_type, value.discount_value, "Discount")
      if (problem) return { error: problem, field: "discount-value" }
      return { body: { ...base, discount_type: value.discount_type, discount_value: Number(value.discount_value) } }
    }
    const { start_at, end_at } = dated ? period : {}
    if (start_at && end_at && new Date(end_at) <= new Date(start_at)) return { error: "The end must be after the start.", field: "discount-end" }
    const dates = { ...(start_at ? { start_at: toIso(start_at) } : {}), ...(end_at ? { end_at: toIso(end_at) } : {}) }
    if (type === "bulk") {
      const problem = lineError(bulkLine, "product", { withQty: false })
      if (problem) return { error: problem }
      const seen = new Set()
      for (const [index, tier] of tiers.entries()) {
        if (!(Number(tier.min_qty) > 0)) return { error: `Tier ${index + 1}: enter the qty it starts at.`, field: `tier-qty-${tier.key}` }
        if (seen.has(Number(tier.min_qty))) return { error: `Tier ${index + 1}: qty ${tier.min_qty} is used twice.`, field: `tier-qty-${tier.key}` }
        seen.add(Number(tier.min_qty))
        const bad = valueError(tier.discount_type, tier.discount_value, `Tier ${index + 1}`)
        if (bad) return { error: bad, field: `tier-value-${tier.key}` }
        // A fixed amount cannot be more than what the tier's qty costs.
        if (tier.discount_type === "fixed" && tierBase && Number(tier.discount_value) > Number(tier.min_qty) * tierBase.price) {
          return { error: `Tier ${index + 1}: ${money(tier.discount_value)} off is more than ${tier.min_qty} × ${money(tierBase.price)}.`, field: `tier-value-${tier.key}` }
        }
      }
      const { qty: _qty, ...product } = lineBody(bulkLine, { withQty: false })
      return {
        body: {
          ...base,
          ...product,
          tiers: tiers.map((tier) => ({ min_qty: Number(tier.min_qty), discount_type: tier.discount_type, discount_value: Number(tier.discount_value) })),
          ...dates,
        },
      }
    }
    for (const line of buyLines) {
      const problem = lineError(line, "product to buy")
      if (problem) return { error: problem }
    }
    let reward
    if (rewardType === "free_item") {
      for (const line of freeLines) {
        const problem = lineError(line, "free product")
        if (problem) return { error: problem }
      }
      reward = { type: "free_item", items: freeLines.map((line) => lineBody(line)) }
    } else {
      const problem = valueError(rewardType, value.discount_value, "Reward")
      if (problem) return { error: problem, field: "discount-value" }
      reward = { type: rewardType, value: Number(value.discount_value) }
    }
    return { body: { ...base, products: buyLines.map((line) => lineBody(line)), reward, ...dates } }
  }

  async function save(event) {
    event.preventDefault()
    setProblem(null)
    const { body, error, field } = build()
    if (error) {
      if (field) document.getElementById(field)?.focus()
      return setProblem({ text: error, field })
    }
    setSaving(true)
    try {
      if (editing) {
        const { product_id: _product, variant_id: _variant, ...changes } = body
        await patch(kind.api, { id: saved.id, ...changes, start_at: changes.start_at ?? null, end_at: changes.end_at ?? null }, `${kind.label} updated`)
      } else {
        await post(kind.api, { items: [body] }, `${kind.label} created`)
      }
      navigate(`/discounts?tab=${kind.tab}`)
    } catch (err) {
      setProblem({ text: err.message })
    } finally {
      setSaving(false)
    }
  }

  const Icon = kind.icon
  const errorAt = (field) => (problem?.field === field ? problem.text : "")
  const change = (setter) => (next) => {
    setProblem(null)
    setter(next)
  }
  const setAmount = (fields) => change(setValue)((current) => ({ ...current, ...fields }))
  const linesEditor = (lines, setLines, what) => (
    <div className="space-y-3">
      {lines.map((line, index) => (
        <ProductLine
          key={line.key}
          line={line}
          label={lines.length > 1 ? `${what} ${index + 1} *` : `${what} *`}
          onChange={(next) => change(setLines)((current) => current.map((row) => (row.key === line.key ? next : row)))}
          onRemove={lines.length > 1 ? () => change(setLines)((current) => current.filter((row) => row.key !== line.key)) : null}
        />
      ))}
      <Button type="button" variant="ghost" className="w-full border-dashed" onClick={() => setLines((current) => [...current, newLine()])}>
        <Plus className="h-4 w-4" aria-hidden="true" /> Add another product
      </Button>
    </div>
  )

  // The discount as typed so far, for the preview.
  const shown = (line) => ({ title: line.product.title, variant: line.variant_name ? { name: line.variant_name } : null })
  const buying = buyLines.filter((line) => line.product)
  const free = freeLines.filter((line) => line.product)
  const preview = {
    name: name.trim() || "Discount name",
    is_active: active,
    start_at: dated ? toIso(period.start_at) : null,
    end_at: dated ? toIso(period.end_at) : null,
    discount_type: value.discount_type,
    discount_value: Number(value.discount_value) || 0,
    product: bulkLine.product ? shown(bulkLine) : { title: "the product you pick" },
    sale_unit: bulkLine.sale_unit,
    tiers: tiers.filter((tier) => Number(tier.min_qty) > 0 && Number(tier.discount_value) > 0).map((tier) => ({ ...tier, min_qty: Number(tier.min_qty), discount_value: Number(tier.discount_value) })),
    products: buying.length ? buying.map((line) => ({ ...shown(line), qty: Number(line.qty) || 0 })) : [{ title: "the products you pick", qty: 1 }],
    reward: rewardType === "free_item" ? { type: rewardType, items: free.length ? free.map((line) => ({ qty: Number(line.qty) || 0, product: shown(line) })) : [{ qty: 1, product: { title: "the product you pick" } }] } : { type: rewardType, value: Number(value.discount_value) || 0 },
  }

  return (
    <section className="space-y-6">
      <Link to={`/discounts?tab=${kind.tab}`} className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to discounts
      </Link>
      <PageHeader section="Discounts" title={editing ? `Edit ${kind.label.toLowerCase()} #${saved.id}` : `New ${kind.label.toLowerCase()}`} description={kind.about} />

      <form
        onSubmit={save}
        // Enter in a box (or a scanner's) must not save a half filled discount.
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target.tagName === "INPUT") event.preventDefault()
        }}
        className="product-form space-y-6"
      >
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-6">
            <FormSection icon={Tag} title="Discount" description={active ? "On: it can be used at the till." : "Off: saved, but not offered at the till."} actions={<SectionSwitch label="Active" checked={active} onChange={setActive} />}>
              <div className={`grid items-start gap-5 ${type === "order" ? "md:grid-cols-2" : ""}`}>
                <Input id="discount-name" label="Name *" hint="The name this discount is listed under." error={errorAt("discount-name")} placeholder={type === "order" ? "e.g. Azadi Sale 10%" : type === "bulk" ? "e.g. Buy 6 Pepsi, 10% off" : "e.g. 2 Pepsi + free Dew"} value={name} onChange={(e) => change(setName)(e.target.value)} />
                {type === "order" ? (
                  <ValueField id="discount-value" label="Discount *" type={value.discount_type} value={value.discount_value} onType={(discount_type) => setAmount({ discount_type })} onValue={(discount_value) => setAmount({ discount_value })} error={errorAt("discount-value")} hint="Off the whole bill." />
                ) : null}
              </div>
            </FormSection>

            {type === "bulk" ? (
              <>
                <FormSection icon={Package} title="Product" description="The product (or variant) that gets cheaper.">
                  <ProductLine line={bulkLine} onChange={change(setBulkLine)} withQty={false} label="Product *" locked={editing} />
                </FormSection>
                <FormSection icon={Layers} title="Tiers" description={`The more they buy, the more they save. The discount comes off the total of the tier's quantity.${tierBase ? ` One ${tierBase.per} sells for ${money(tierBase.price)}.` : ""}`}>
                  <ol className="space-y-3">
                    {tiers.map((tier, index) => {
                      const set = (fields) => change(setTiers)((current) => current.map((row) => (row.key === tier.key ? { ...row, ...fields } : row)))
                      const result = tierHint(tier)
                      const unit = bulkLine.sale_unit === "pack" ? "packs" : "units"
                      return (
                        <li key={tier.key} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                          <div className="mb-3 flex items-center justify-between gap-3">
                            <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-700 text-xs font-semibold text-white" aria-hidden="true">{index + 1}</span>
                              Tier {index + 1}
                            </span>
                            {tiers.length > 1 ? (
                              <Button variant="icon" type="button" aria-label={`Remove tier ${index + 1}`} title="Remove" onClick={() => change(setTiers)((current) => current.filter((row) => row.key !== tier.key))}>
                                <Trash2 className="h-4 w-4 text-rose-600" aria-hidden="true" />
                              </Button>
                            ) : null}
                          </div>
                          <div className="grid items-start gap-4 sm:grid-cols-2">
                            <Input id={`tier-qty-${tier.key}`} label={`Buy at least (${unit}) *`} type="number" min="1" step="1" placeholder={index ? "12" : "6"} error={errorAt(`tier-qty-${tier.key}`)} value={tier.min_qty} onChange={(e) => set({ min_qty: e.target.value })} />
                            <ValueField id={`tier-value-${tier.key}`} label="Discount *" type={tier.discount_type} value={tier.discount_value} onType={(discount_type) => set({ discount_type })} onValue={(discount_value) => set({ discount_value })} error={errorAt(`tier-value-${tier.key}`)} />
                          </div>
                          {result ? (
                            <p className="mt-3 flex flex-wrap items-baseline gap-x-2 border-t border-slate-200 pt-3 text-sm tabular-nums text-slate-600" aria-live="polite">
                              <span>{result.count} × {money(tierBase.price)}</span>
                              <s>{money(result.total)}</s>
                              <span className="font-semibold text-slate-900">{money(result.after)}</span>
                              <span className="font-semibold text-emerald-700">saves {money(result.total - result.after)}</span>
                            </p>
                          ) : null}
                        </li>
                      )
                    })}
                  </ol>
                  <Button type="button" variant="ghost" className="mt-3 w-full border-dashed" onClick={() => setTiers((current) => [...current, newTier()])}>
                    <Plus className="h-4 w-4" aria-hidden="true" /> Add tier
                  </Button>
                </FormSection>
              </>
            ) : null}

            {type === "bundle" ? (
              <>
                <FormSection icon={ShoppingBasket} title="Customer buys" description="All of these together, with how many of each.">
                  {linesEditor(buyLines, setBuyLines, "Product")}
                </FormSection>
                <FormSection icon={Gift} title="Customer gets" description="The reward once all of them are in the cart.">
                  <div role="radiogroup" aria-label="Reward" className="grid gap-3 sm:grid-cols-3">
                    {REWARDS.map((row) => {
                      const on = row.value === rewardType
                      return (
                        <button key={row.value} type="button" role="radio" aria-checked={on} onClick={() => change(setRewardType)(row.value)} className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-left transition ${on ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-slate-300 bg-white hover:bg-slate-50"}`}>
                          <row.icon className={`h-5 w-5 shrink-0 ${on ? "text-brand-700" : "text-slate-500"}`} aria-hidden="true" />
                          <span>
                            <span className="block text-sm font-semibold text-slate-900">{row.title}</span>
                            <span className="block text-xs text-slate-600">{row.hint}</span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                  <div className="mt-5">
                    {rewardType === "free_item" ? (
                      linesEditor(freeLines, setFreeLines, "Free product")
                    ) : (
                      <div className="sm:max-w-xs">
                        <ValueField id="discount-value" label={rewardType === "percentage" ? "Percentage off *" : `Amount off (${currencySymbol()}) *`} type={rewardType} value={value.discount_value} onValue={(discount_value) => setAmount({ discount_value })} error={errorAt("discount-value")} />
                      </div>
                    )}
                  </div>
                </FormSection>
              </>
            ) : null}

            {type === "order" ? null : (
              <FormSection icon={CalendarDays} title="Only between certain dates" description={dated ? "Leave a box empty for no start or no end." : "Off: it runs from now on, until you switch it off."} actions={<SectionSwitch label="Only between certain dates" checked={dated} onChange={change(setDated)} />}>
                {dated ? (
                  <div className="grid items-start gap-5 md:grid-cols-2">
                    <Input id="discount-start" label="Starts" type="datetime-local" value={period.start_at} onChange={(e) => change(setPeriod)((current) => ({ ...current, start_at: e.target.value }))} hint="Empty = from now" />
                    <Input id="discount-end" label="Ends" type="datetime-local" error={errorAt("discount-end")} value={period.end_at} onChange={(e) => change(setPeriod)((current) => ({ ...current, end_at: e.target.value }))} hint="Empty = no end" />
                  </div>
                ) : null}
              </FormSection>
            )}
          </div>

          <aside aria-label="Preview" className="min-w-0 xl:sticky xl:top-24">
            <p className="mb-2 text-sm font-semibold text-slate-900">Preview</p>
            <Voucher type={type} row={preview} preview />
          </aside>
        </div>

        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 rounded-t-xl border border-slate-200 bg-white px-4 py-3 shadow-[0_-4px_12px_rgba(16,24,40,0.08)] sm:px-6">
          {problem ? <p role="alert" className="min-w-0 flex-1 basis-60 whitespace-pre-line rounded-lg border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">{problem.text}</p> : null}
          <Link to={`/discounts?tab=${kind.tab}`} className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Cancel
          </Link>
          <Button type="submit" className="min-h-11 px-5" disabled={saving}>
            <Icon className="h-4 w-4" aria-hidden="true" /> {saving ? "Saving…" : editing ? "Save changes" : "Create discount"}
          </Button>
        </div>
      </form>
    </section>
  )
}

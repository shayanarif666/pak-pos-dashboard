import { useEffect, useRef, useState } from "react"
import { Link, Navigate, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, BadgePercent, Gift, Layers, Plus, Trash2, X } from "lucide-react"
import { useProductQuery } from "../../features/catalog/catalogQuery.jsx"
import { ProductSearch, Thumb } from "../../features/catalog/ProductSearch.jsx"
import { Button } from "../../ui/Button.jsx"
import { Input } from "../../ui/Input.jsx"
import { PageHeader } from "../../ui/PageHeader.jsx"
import { Select } from "../../ui/Select.jsx"
import { Switch } from "../../ui/Switch.jsx"
import { money } from "../../ui/cells.jsx"
import { useApiOne } from "../../lib/apiList.js"
import { PageLoader } from "../../ui/Spinner.jsx"
import { useBulkPatch, usePost } from "./common.jsx"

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
  bulk: { label: "Bulk discount", api: "/api/v1/bulk-discounts/bulk", tab: "bulk", icon: Layers, about: "Buy more, pay less: from a quantity on, every unit of one product costs less." },
  bundle: { label: "Bundle discount", api: "/api/v1/bundle-discounts/bulk", tab: "bundle", icon: Gift, about: "Buy these products together and get a free item or money off." },
}
const VALUE_TYPES = [
  { value: "percentage", label: "Percentage (%)" },
  { value: "fixed", label: "Fixed amount (Rs)" },
]

let nextKey = 1
const newLine = () => ({ key: nextKey++, product: null, variant_id: "", qty: "1", sale_unit: "unit" })
const newTier = () => ({ key: nextKey++, min_qty: "", discount_type: "percentage", discount_value: "" })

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

/** The prices of a product / variant (POS shape): one unit, and one pack when it is a pack product. */
function pricesOf(row) {
  if (!row) return null
  const packSize = row.is_pack_product && Number(row.pack_size) >= 2 ? Number(row.pack_size) : null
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
  const packSize = chosen?.is_pack_product && Number(chosen.pack_size) >= 2 ? Number(chosen.pack_size) : null
  const set = (fields) => onChange({ ...line, ...fields })

  if (!line.product) {
    return (
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <ProductSearch label={label} onPick={(row) => set({ product: row, variant_id: row.matched_variant ? String(row.matched_variant.id) : "", sale_unit: "unit" })} />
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
          <Button type="button" variant="ghost" onClick={() => set({ product: null, variant_id: "", sale_unit: "unit" })}>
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
            <Select label="Variant *" value={line.variant_id} disabled={locked} onChange={(e) => set({ variant_id: e.target.value, sale_unit: "unit" })}>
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
    if (!tierBase || !(count > 0) || !(amount > 0)) return undefined
    const total = count * tierBase.price
    const after = Math.max(0, tier.discount_type === "percentage" ? total * (1 - amount / 100) : total - amount)
    return `${count} × ${money(tierBase.price)} = ${money(total)} → ${money(after)} (${money(total - after)} off)`
  }
  const tierBase = bulkPrices ? (bulkLine.sale_unit === "pack" && bulkPrices.pack != null ? { price: bulkPrices.pack, per: "pack" } : bulkPrices.unit != null ? { price: bulkPrices.unit, per: bulkProduct?.unit || "unit" } : null) : null
  const [tiers, setTiers] = useState(() => [newTier()])
  // Bundle: the products bought together and the reward.
  const [buyLines, setBuyLines] = useState(() => [newLine()])
  const [rewardType, setRewardType] = useState("free_item")
  const [freeLines, setFreeLines] = useState(() => [newLine()])
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  // Edit: fill the form once with the saved discount.
  useEffect(() => {
    if (!saved || filled.current) return
    filled.current = true
    setName(saved.name || "")
    setActive(saved.is_active !== false)
    setPeriod({ start_at: localInput(saved.start_at), end_at: localInput(saved.end_at) })
    const product = saved.product || {}
    setBulkLine({
      key: nextKey++,
      product: { id: product.id, title: product.title, sku: product.sku, image: null },
      variant_id: product.variant?.id != null ? String(product.variant.id) : "",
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
    if (!name.trim()) return { error: "Give the discount a name." }
    const base = { name: name.trim(), is_active: active }
    if (type === "order") {
      const problem = valueError(value.discount_type, value.discount_value, "Discount")
      if (problem) return { error: problem }
      return { body: { ...base, discount_type: value.discount_type, discount_value: Number(value.discount_value) } }
    }
    if (period.start_at && period.end_at && new Date(period.end_at) <= new Date(period.start_at)) return { error: "The end must be after the start." }
    const dates = { ...(period.start_at ? { start_at: toIso(period.start_at) } : {}), ...(period.end_at ? { end_at: toIso(period.end_at) } : {}) }
    if (type === "bulk") {
      const problem = lineError(bulkLine, "product", { withQty: false })
      if (problem) return { error: problem }
      const seen = new Set()
      for (const [index, tier] of tiers.entries()) {
        if (!(Number(tier.min_qty) > 0)) return { error: `Tier ${index + 1}: enter the qty it starts at.` }
        if (seen.has(Number(tier.min_qty))) return { error: `Tier ${index + 1}: qty ${tier.min_qty} is used twice.` }
        seen.add(Number(tier.min_qty))
        const bad = valueError(tier.discount_type, tier.discount_value, `Tier ${index + 1}`)
        if (bad) return { error: bad }
        // A fixed amount cannot be more than what the tier's qty costs.
        if (tier.discount_type === "fixed" && tierBase && Number(tier.discount_value) > Number(tier.min_qty) * tierBase.price) {
          return { error: `Tier ${index + 1}: Rs ${tier.discount_value} off is more than ${tier.min_qty} × ${money(tierBase.price)}.` }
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
      if (problem) return { error: problem }
      reward = { type: rewardType, value: Number(value.discount_value) }
    }
    return { body: { ...base, products: buyLines.map((line) => lineBody(line)), reward, ...dates } }
  }

  async function save(event) {
    event.preventDefault()
    setError("")
    const { body, error: problem } = build()
    if (problem) return setError(problem)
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
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const Icon = kind.icon
  const linesEditor = (lines, setLines, what) => (
    <div className="space-y-3">
      {lines.map((line, index) => (
        <ProductLine
          key={line.key}
          line={line}
          label={`${what} ${index + 1}`}
          onChange={(next) => setLines((current) => current.map((row) => (row.key === line.key ? next : row)))}
          onRemove={lines.length > 1 ? () => setLines((current) => current.filter((row) => row.key !== line.key)) : null}
        />
      ))}
      <Button type="button" variant="ghost" onClick={() => setLines((current) => [...current, newLine()])}>
        <Plus className="h-4 w-4" /> Add product
      </Button>
    </div>
  )

  return (
    <section className="space-y-6">
      <Link to={`/discounts?tab=${kind.tab}`} className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" />
        Back to discounts
      </Link>
      <PageHeader section="Discounts" title={editing ? `Edit ${kind.label.toLowerCase()} #${saved.id}` : `New ${kind.label.toLowerCase()}`} description={kind.about} />

      <form onSubmit={save} className="space-y-6">
        <Section title="Discount" description="Its name as the till and the receipts show it.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Name *" placeholder={type === "order" ? "e.g. Azadi Sale 10%" : type === "bulk" ? "e.g. Buy 6 Pepsi, 10% off" : "e.g. 2 Pepsi + free Dew"} value={name} onChange={(e) => setName(e.target.value)} />
            <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 px-4 py-3 sm:mt-6">
              <span>
                <span className="block text-sm font-medium text-slate-700">Active</span>
                <span className="block text-xs text-slate-500">An inactive discount is not offered at the till.</span>
              </span>
              <Switch checked={active} onChange={setActive} label="Active" />
            </div>
            {type === "order" ? (
              <>
                <Select label="Type *" value={value.discount_type} onChange={(e) => setValue((current) => ({ ...current, discount_type: e.target.value }))}>
                  {VALUE_TYPES.map((row) => (
                    <option key={row.value} value={row.value}>
                      {row.label}
                    </option>
                  ))}
                </Select>
                <Input label={value.discount_type === "percentage" ? "Value (%) *" : "Value (Rs) *"} type="number" min="0" step="0.01" value={value.discount_value} onChange={(e) => setValue((current) => ({ ...current, discount_value: e.target.value }))} />
              </>
            ) : (
              <>
                <Input label="Starts (optional)" type="datetime-local" value={period.start_at} onChange={(e) => setPeriod((current) => ({ ...current, start_at: e.target.value }))} hint="Empty = from now" />
                <Input label="Ends (optional)" type="datetime-local" value={period.end_at} onChange={(e) => setPeriod((current) => ({ ...current, end_at: e.target.value }))} hint="Empty = no end" />
              </>
            )}
          </div>
        </Section>

        {type === "bulk" ? (
          <>
            <Section title="Product" description="The product (or variant) the tiers apply to. Search it by name, SKU or barcode.">
              <ProductLine line={bulkLine} onChange={setBulkLine} withQty={false} label="Product *" locked={editing} />
            </Section>
            <Section
              title="Tiers"
              description={`Buying the tier's qty gets the discount value off its total — a percentage, or a fixed amount in Rs.${tierBase ? ` One ${tierBase.per} sells for ${money(tierBase.price)}.` : ""} A pack product counts packs when it is counted in packs.`}
              actions={
                <Button type="button" variant="ghost" onClick={() => setTiers((current) => [...current, newTier()])}>
                  <Plus className="h-4 w-4" /> Add tier
                </Button>
              }
            >
              <div className="space-y-3">
                {tiers.map((tier, index) => {
                  const set = (fields) => setTiers((current) => current.map((row) => (row.key === tier.key ? { ...row, ...fields } : row)))
                  return (
                    <div key={tier.key} className="grid items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                      <Input label={`Tier ${index + 1}: from qty *`} type="number" min="1" step="1" value={tier.min_qty} onChange={(e) => set({ min_qty: e.target.value })} />
                      <Select label="Type" value={tier.discount_type} onChange={(e) => set({ discount_type: e.target.value })}>
                        {VALUE_TYPES.map((row) => (
                          <option key={row.value} value={row.value}>
                            {row.label}
                          </option>
                        ))}
                      </Select>
                      <Input
                        label="Discount Value *"
                        type="number"
                        min="0"
                        step="0.01"
                        value={tier.discount_value}
                        onChange={(e) => set({ discount_value: e.target.value })}
                        placeholder={tier.discount_type === "percentage" ? "e.g. 10 (%)" : "e.g. 100 (Rs)"}
                        hint={tierHint(tier)}
                      />
                      {tiers.length > 1 ? (
                        <span className="sm:pt-7">
                        <Button variant="icon" type="button" aria-label={`Remove tier ${index + 1}`} title="Remove" onClick={() => setTiers((current) => current.filter((row) => row.key !== tier.key))}>
                          <Trash2 className="h-4 w-4 text-rose-600" />
                        </Button>
                        </span>
                      ) : (
                        <span />
                      )}
                    </div>
                  )
                })}
              </div>
            </Section>
          </>
        ) : null}

        {type === "bundle" ? (
          <>
            <Section title="Buy" description="The products the customer has to buy together, with how many of each.">
              {linesEditor(buyLines, setBuyLines, "Product")}
            </Section>
            <Section title="Get" description="The reward when all of them are in the cart.">
              <div className="mb-4 grid gap-3 sm:grid-cols-2">
                <Select label="Reward *" value={rewardType} onChange={(e) => setRewardType(e.target.value)}>
                  <option value="free_item">Free item(s)</option>
                  <option value="percentage">Percentage off (%)</option>
                  <option value="fixed">Amount off (Rs)</option>
                </Select>
                {rewardType === "free_item" ? null : (
                  <Input label={rewardType === "percentage" ? "Value (%) *" : "Value (Rs) *"} type="number" min="0" step="0.01" value={value.discount_value} onChange={(e) => setValue((current) => ({ ...current, discount_value: e.target.value }))} />
                )}
              </div>
              {rewardType === "free_item" ? linesEditor(freeLines, setFreeLines, "Free product") : null}
            </Section>
          </>
        ) : null}

        {error ? <p className="whitespace-pre-line rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
        <div className="flex justify-end gap-3">
          <Link to={`/discounts?tab=${kind.tab}`}>
            <Button variant="ghost" type="button">Cancel</Button>
          </Link>
          <Button type="submit" disabled={saving}>
            <Icon className="h-4 w-4" /> {saving ? "Saving…" : editing ? "Save changes" : `Create ${kind.label.toLowerCase()}`}
          </Button>
        </div>
      </form>
    </section>
  )
}

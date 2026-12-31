import { currencySymbol } from "../../lib/currency.js"
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, BadgePercent, Banknote, Barcode, Boxes, Eye, ImagePlus, Layers, MapPin, Package, Palette, Plus, ReceiptText, Trash2, X } from "lucide-react"
import { useAuth } from "../../auth/AuthContext.jsx"
import {
  useCategoriesQuery,
  useLocationsQuery,
  useProductQuery,
  useSaveProduct,
} from "../../features/catalog/catalogQuery.jsx"
import { resolveDashboardLocation } from "../../features/catalog/dashboardLocation.js"
import { LocationScopeField } from "../../features/scope/LocationScopeField.jsx"
import { generateBarcode } from "../../features/catalog/barcode.js"
import {
  PRODUCT_UNITS,
  discountAppliesToOptions,
  discountValueError,
  emptyOpeningStock,
  packTotal,
  emptyProductForm,
  emptyTax,
  emptyVariant,
  productDiscountRows,
  productFormError,
  productPayload,
  productToForm,
  stockToForm,
} from "../../features/catalog/productForm.js"
import { IMAGE_ACCEPT, imageProblem } from "../../lib/imageFile.js"
import { Button } from "../../ui/Button.jsx"
import { Checkbox } from "../../ui/Checkbox.jsx"
import { BackLink } from "../../ui/Detail.jsx"
import { SectionLinks } from "../../ui/SectionLinks.jsx"
import { ClearButton, FormSection, SectionSwitch } from "../../ui/FormSection.jsx"
import { Input } from "../../ui/Input.jsx"
import { PageHeader } from "../../ui/PageHeader.jsx"
import { Select } from "../../ui/Select.jsx"
import { PageLoader } from "../../ui/Spinner.jsx"
import { useToast } from "../../ui/Toast.jsx"
import { unitShort } from "../../ui/units.js"
import { ColorsField } from "../../features/catalog/ColorsField.jsx"
import { ProductStock } from "../../features/catalog/ProductStock.jsx"

// A big file: loaded with this page only.
const RichTextEditor = lazy(() => import("../../ui/RichTextEditor.jsx"))

/** Barcode input with a Generate button (a new 13-digit barcode). */
function BarcodeField({ label, required, value, onChange, hint = null }) {
  return (
    <div>
      <div className="flex items-end gap-2">
        <Input label={label} required={required} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Scan, type or generate" className="min-w-0 flex-1" />
        <Button type="button" className="h-11 shrink-0" onClick={() => onChange(generateBarcode())}>
          <Barcode className="h-5 w-5" aria-hidden="true" /> Generate
        </Button>
      </div>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  )
}

/** A titled group of fields inside a section, set apart by a line. */
function Group({ title, hint = null, actions = null, children }) {
  return (
    <div className="border-t border-slate-200 pt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
        </div>
        {actions}
      </div>
      {children}
    </div>
  )
}

/** A yes / no option as a bordered tile: the whole tile is clickable and turns green when it is on. */
function OptionTile({ title, hint, checked, onChange }) {
  return (
    <Checkbox
      className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 transition hover:bg-slate-50 has-checked:border-brand-600 has-checked:bg-brand-50"
      label={
        <>
          <span className="block font-semibold text-slate-900">{title}</span>
          {hint ? <span className="block text-xs text-slate-600">{hint}</span> : null}
        </>
      }
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
    />
  )
}

/** The product image / a variant's own image: a preview with Upload / Change and Remove (saved with the product). */
function ImagePicker({ src, uploadLabel, hint = null, onPick, onRemove }) {
  const [problem, setProblem] = useState("")
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-slate-300 bg-slate-50">
        {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : <ImagePlus className="h-8 w-8 text-slate-400" aria-hidden="true" />}
      </div>
      <div className="min-w-0 flex-1 basis-44 space-y-2">
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-brand-600 bg-white px-4 py-2 text-sm font-semibold text-brand-700 focus-within:ring-4 focus-within:ring-brand-500/20 hover:bg-brand-50">
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            {src ? "Change image" : uploadLabel}
            <input
              type="file"
              accept={IMAGE_ACCEPT}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                const refused = file ? imageProblem(file) : ""
                setProblem(refused)
                if (file && !refused) onPick(file)
                e.target.value = ""
              }}
            />
          </label>
          {src ? (
            <Button variant="ghost" type="button" className="min-h-11" onClick={onRemove}>
              <X className="h-4 w-4" /> Remove
            </Button>
          ) : null}
        </div>
        {problem ? <p role="alert" className="text-xs font-medium text-rose-700">{problem}</p> : null}
        {hint ? <p className="text-xs text-slate-500">{hint}</p> : null}
      </div>
    </div>
  )
}

function VariantImageField({ row, onPick, onRemove }) {
  const preview = useMemo(() => (row.imageFile ? URL.createObjectURL(row.imageFile) : ""), [row.imageFile])
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])
  const current = preview || (row.removeImage ? "" : row.image)
  return <ImagePicker src={current} uploadLabel="Upload image" hint={current ? null : "Without one, the product's image is shown."} onPick={onPick} onRemove={onRemove} />
}

const SALE_TYPES = [
  { value: false, title: "Loose item", hint: "Sold and priced one unit at a time" },
  { value: true, title: "Pack product", hint: "Sold and priced by the whole pack" },
]

/** How it is sold and its prices: the same fields for a product and for a variant. row = its values. */
function PricingFields({ row, unit, onChange }) {
  const short = unitShort(unit)
  const perPack = row.pack_size ? `For 1 pack of ${row.pack_size} ${short}` : "For 1 whole pack"
  const money = { type: "number", min: "0", step: "0.01", required: true }
  const field = (key) => ({ value: row[key], onChange: (e) => onChange(key, e.target.value) })
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-1.5 text-sm font-semibold text-slate-700">How is it sold?</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {SALE_TYPES.map((option) => {
            const on = row.is_pack_product === option.value
            return (
              <button
                key={option.title}
                type="button"
                aria-pressed={on}
                onClick={() => onChange("is_pack_product", option.value)}
                className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-left transition ${on ? "border-brand-600 bg-brand-50" : "border-slate-300 bg-white hover:bg-slate-50"}`}
              >
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-brand-600" : "border-slate-300"}`}>
                  {on ? <span className="h-2.5 w-2.5 rounded-full bg-brand-600" /> : null}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-900">{option.title}</span>
                  <span className="block text-xs text-slate-600">{option.hint}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
      {row.is_pack_product ? (
        <div className="grid gap-4 md:grid-cols-3">
          <Input label="Pack size" hint={`How many ${short} in 1 pack${short === "kg" ? " (a 1 kg pack = 1)" : ""}`} type="number" min="1" step="1" required {...field("pack_size")} />
          <Input label={`Pack cost (${currencySymbol()})`} hint={perPack} {...money} {...field("pack_cost")} />
          <Input label={`Pack price (${currencySymbol()})`} hint={perPack} {...money} {...field("pack_price")} />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Input label={`Cost price (${currencySymbol()})`} hint={`What you pay for 1 ${short}`} {...money} {...field("cost")} />
          <Input label={`Selling price (${currencySymbol()})`} hint={`What the customer pays for 1 ${short}`} {...money} {...field("price")} />
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {row.is_pack_product ? (
          <OptionTile title="Also sold as single units" hint="Has its own unit cost and price" checked={row.sell_loose} onChange={(on) => onChange("sell_loose", on)} />
        ) : null}
        <OptionTile title="Sold by weight (kg)" hint="The quantity is weighed at the till" checked={row.is_weight_based} onChange={(on) => onChange("is_weight_based", on)} />
      </div>
      {row.is_pack_product && row.sell_loose ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Input label={`Unit cost (${currencySymbol()})`} hint={`For 1 ${short} sold loose`} {...money} {...field("cost")} />
          <Input label={`Unit price (${currencySymbol()})`} hint={`For 1 ${short} sold loose`} {...money} {...field("price")} />
        </div>
      ) : null}
    </div>
  )
}

/** When its stock counts as low, and in what: packs, units, or (a pack also sold loose) the one picked. */
function LowStockFields({ row, unit, onChange }) {
  const inPacks = row.is_pack_product && (!row.sell_loose || row.low_stock_unit === "pack")
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Input
        label="Low stock alert"
        hint={`Warns when the stock reaches this many ${inPacks ? "packs" : unitShort(unit)}`}
        type="number"
        min="0"
        step="1"
        value={row.low_stock_threshold}
        onChange={(e) => onChange("low_stock_threshold", e.target.value)}
      />
      <Select label="Low stock is counted in" value={inPacks ? "pack" : "unit"} onChange={(e) => onChange("low_stock_unit", e.target.value)}>
        {row.is_pack_product && !row.sell_loose ? null : <option value="unit">{row.is_pack_product ? `Single units (${unitShort(unit)})` : unitShort(unit)}</option>}
        {row.is_pack_product ? <option value="pack">Packs</option> : null}
      </Select>
    </div>
  )
}

/** Tax rows: name, type and rate, each removable. */
function TaxRows({ taxes, onChange }) {
  const set = (index, key, value) => onChange(taxes.map((tax, i) => (i === index ? { ...tax, [key]: value } : tax)))
  return (
    <div className="space-y-3">
      {taxes.map((tax, index) => (
        <div key={index} className="grid items-end gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
          <Input label="Tax name" value={tax.name} onChange={(e) => set(index, "name", e.target.value)} placeholder="GST" />
          <Select label="Type" value={tax.type} onChange={(e) => set(index, "type", e.target.value)}>
            <option value="percentage">Percentage (%)</option>
            <option value="fixed">Fixed ({currencySymbol()} per unit)</option>
          </Select>
          <Input label={tax.type === "percentage" ? "Rate (%)" : `Amount (${currencySymbol()})`} type="number" min="0" step="0.01" required value={tax.value} onChange={(e) => set(index, "value", e.target.value)} />
          <Button variant="ghost" type="button" className="h-11" aria-label="Remove tax" onClick={() => onChange(taxes.filter((_, i) => i !== index))}>
            <Trash2 className="h-4 w-4" /> <span className="sm:hidden">Remove</span>
          </Button>
        </div>
      ))}
    </div>
  )
}

const NO_DISCOUNT = { discount_type: "", discount_value: "", discount_name: "", discount_applies_to: "all" }

/** A product's or a variant's discount. row = its values; rows: what it is taken off, when not row itself; noneLabel: the type can be left at none. */
function DiscountFields({ row, rows, onChange, noneLabel = null }) {
  const options = discountAppliesToOptions(row)
  return (
    <div className="grid gap-x-5 gap-y-5 md:grid-cols-2">
      <Select label="Discount type" value={row.discount_type} onChange={(e) => onChange("discount_type", e.target.value)}>
        {noneLabel ? <option value="">{noneLabel}</option> : null}
        <option value="percentage">Percentage (%)</option>
        <option value="fixed">Fixed ({currencySymbol()} per unit)</option>
      </Select>
      {row.discount_type ? (
        <>
          <Input label={row.discount_type === "percentage" ? "Discount (%)" : `Discount (${currencySymbol()})`} type="number" min="0" max={row.discount_type === "percentage" ? 100 : undefined} step="0.01" required error={discountValueError(row, rows)} value={row.discount_value} onChange={(e) => onChange("discount_value", e.target.value)} />
          <Input label="Discount name (optional)" value={row.discount_name} onChange={(e) => onChange("discount_name", e.target.value)} placeholder="Eid special" />
          {options.length > 1 ? (
            <Select label="Discount applies to" value={options.some((option) => option.value === row.discount_applies_to) ? row.discount_applies_to : "all"} onChange={(e) => onChange("discount_applies_to", e.target.value)}>
              {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </Select>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

const emptyBox = "rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-sm text-slate-600"

/** Add and edit a product: one form (/products/new and /products/:id/edit). */
export function ProductFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const auth = useAuth()
  const isAdmin = auth.user?.role === "store_admin"
  const ownLocation = resolveDashboardLocation(auth)
  const { toast } = useToast()
  const saveProduct = useSaveProduct()
  const categoriesQuery = useCategoriesQuery()
  const locationsQuery = useLocationsQuery({ enabled: isAdmin })
  const productQuery = useProductQuery(id, {}, { enabled: isEdit })
  const product = productQuery.data

  const [form, setForm] = useState(emptyProductForm)
  const [stock, setStock] = useState({})
  const [imageFile, setImageFile] = useState(null)
  const [removeImage, setRemoveImage] = useState(false)
  // Variants put aside when the Variants switch is turned off: turning it on again brings them back.
  const [parkedVariants, setParkedVariants] = useState([])
  const [error, setError] = useState("")
  // The form as the product filled it in, and as it is now: the same object = nothing was changed yet.
  const filled = useRef(null)
  const formNow = useRef(form)
  useEffect(() => {
    formNow.current = form
  }, [form])

  // Inactive categories are not offered (a product being edited keeps the one it is in).
  const ownCategory = product?.category
  const categories = (categoriesQuery.data || []).filter((row) => row.is_active !== false || row.id === ownCategory?.id)
  if (ownCategory && !categories.some((row) => row.id === ownCategory.id)) categories.unshift(ownCategory)
  const allLocations = useMemo(() => locationsQuery.data || [], [locationsQuery.data])
  const activeLocations = allLocations.filter((row) => row.is_active !== false)
  // Sold at: every location or the selected ones. Stock is held at all of those or a few of them.
  // A manager works with their own location only.
  const soldLocations = form.location_scope === "selected"
    ? activeLocations.filter((row) => form.location_ids.includes(row.id))
    : activeLocations
  const stockLocations = isAdmin
    ? form.stock_scope === "selected"
      ? soldLocations.filter((row) => form.stock_location_ids.includes(row.id))
      : soldLocations
    : ownLocation
      ? [ownLocation]
      : []
  const selectedCategory = categories.find((row) => String(row.id) === String(form.category_id))
  const imagePreview = useMemo(() => (imageFile ? URL.createObjectURL(imageFile) : ""), [imageFile])
  useEffect(() => () => imagePreview && URL.revokeObjectURL(imagePreview), [imagePreview])
  const currentImage = removeImage ? "" : imagePreview || product?.image || ""

  // A variant is not edited on its own: its product's form edits every variant.
  useEffect(() => {
    if (product?.parent_product_id) navigate(`/products/${product.parent_product_id}/edit`, { replace: true })
  }, [product, navigate])

  useEffect(() => {
    if (!product || product.parent_product_id) return
    // The product is loaded again when stock is added or the till sells it: what was typed here stays.
    const last = filled.current
    if (last?.id === product.id && last.form !== formNow.current) return
    const next = productToForm(product)
    filled.current = { id: product.id, form: next }
    setForm(next)
    setStock(stockToForm(product))
  }, [product])

  const patch = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const savedKeys = new Set(form.variants.filter((row) => row.id).map((row) => row.id))
  const patchVariantAll = (index, values) =>
    setForm((current) => ({ ...current, variants: current.variants.map((row, i) => (i === index ? { ...row, ...values } : row)) }))
  const patchVariant = (index, key, value) => patchVariantAll(index, { [key]: value })
  // The Variants switch is on when there are variants: on shows them, off shows the product's own price, colours…
  const hasVariants = form.variants.length > 0
  const toggleVariants = (on) => {
    if (!on) setParkedVariants(form.variants)
    patch("variants", on ? (parkedVariants.length ? parkedVariants : [emptyVariant()]) : [])
  }
  const stockKey = (key, locationId) => `${key}|${locationId}`
  // A pack product / pack variant: units per pack (null = loose). Its stock can be given in packs.
  const packSizeOf = (key) => {
    const row = key === "product" ? form : form.variants.find((variant) => (variant.id || variant.key) === key)
    const size = Number(row?.pack_size)
    return row?.is_pack_product && size >= 1 ? size : null
  }
  // Sold as single units too, or by weight: what is outside its packs is counted next to them.
  const sellsLoose = (key) => {
    const row = key === "product" ? form : form.variants.find((variant) => (variant.id || variant.key) === key)
    return Boolean(row?.sell_loose || row?.is_weight_based)
  }
  const isNewTarget = (key) => !isEdit || (key !== "product" && !savedKeys.has(key))
  const patchStock = (key, locationId, field, value) =>
    setStock((current) => {
      const id = stockKey(key, locationId)
      return { ...current, [id]: { ...(current[id] || emptyOpeningStock()), [field]: value } }
    })

  /** The opening stock rows sent with the product for one variant (its id / key) or "product": what was filled in. */
  function stockFor(key) {
    const packSize = packSizeOf(key)
    const rows = stockLocations
      .map((location) => {
        const row = stock[stockKey(key, location.id)] || emptyOpeningStock()
        const loose = sellsLoose(key) ? row.loose : ""
        const filled = packSize ? row.packs !== "" || loose !== "" : row.qty !== ""
        if (!filled && !row.expiry_date) return null
        return {
          location_id: location.id,
          // A pack product: sealed packs and loose units, qty = their total.
          ...(packSize
            ? { number_of_packs: Number(row.packs || 0), loose_units: Number(loose || 0), qty: packTotal(row.packs, loose, packSize) }
            : { qty: Number(row.qty || 0) }),
          ...(row.expiry_date ? { expiry_date: row.expiry_date } : {}),
        }
      })
      .filter(Boolean)
    return rows.length ? rows : undefined
  }
  // Stock is only given here as opening stock: for a new product, or a variant added while editing. The stock
  // of what is saved is changed from Stock (update / lots) or Stock movements, never from this form.
  const stockOf = (key) => (isNewTarget(key) ? stockFor(key) : undefined)
  // Stock rows to fill in: each new variant (or the new product itself).
  const stockTargets = (
    hasVariants
      ? form.variants.map((row, index) => ({ key: row.id || row.key, label: row.name || `Variant ${index + 1}`, number: row.variant_number }))
      : [{ key: "product", label: form.title || "This product" }]
  ).filter((target) => isNewTarget(target.key))

  async function save(event) {
    event.preventDefault()
    setError("")
    const problem = productFormError(form)
    if (problem) return setError(problem)
    if (isAdmin && form.location_scope === "selected" && !form.location_ids.length) {
      return setError("Pick at least one location the product is sold at, or choose All locations.")
    }
    if (isAdmin && form.stock_scope === "selected" && !stockLocations.length) {
      return setError("Pick at least one location that holds its stock, or choose All locations.")
    }
    const body = productPayload(form, { withScope: isAdmin, stockFor: stockOf })
    // Switching a product on or off does the same to its variants: only sent when it was changed here.
    if (isEdit && form.is_active === (product.is_active !== false)) delete body.is_active
    try {
      const json = await saveProduct.mutateAsync({
        id: isEdit ? id : undefined,
        body,
        imageFile,
        removeImage: removeImage && !imageFile,
        variantImages: form.variants.map((row) => ({
          id: row.id,
          name: row.name.trim(),
          file: row.imageFile,
          remove: Boolean(row.id && row.removeImage && !row.imageFile && row.image),
        })),
      })
      toast(isEdit ? "Product updated" : "Product created")
      // A barcode already in use was swapped for a new one by the API.
      if (json.data?.barcode_replaced) {
        toast(`Barcode ${json.data.barcode_replaced.requested} was already in use — saved as ${json.data.barcode_replaced.used}`, "error")
      }
      if (json.data?.stock_warnings?.length) toast(json.data.stock_warnings.join(" · "), "error")
      navigate(`/products/${json.productId}`)
    } catch (err) {
      setError(err.message)
    }
  }

  if (categoriesQuery.isPending || (isAdmin && locationsQuery.isPending) || (isEdit && productQuery.isPending)) {
    return <PageLoader label={isEdit ? "Loading product…" : "Loading form…"} />
  }
  // Nothing to edit (a wrong link, a deleted product, no connection): no empty form.
  if (isEdit && !product) {
    const missing = [400, 404].includes(productQuery.error?.status)
    return (
      <section className="space-y-6">
        <BackLink to="/products" label="Back to products" />
        <div role="alert" className="card px-6 py-12 text-center">
          <h1 className="text-lg font-semibold text-slate-900">{missing ? `Product #${id} was not found` : "The product could not be loaded"}</h1>
          <p className="mt-1 text-sm text-slate-600">{missing ? "It may have been deleted, or the link is wrong." : productQuery.error?.message}</p>
          {missing ? null : <Button type="button" className="mt-4" onClick={() => productQuery.refetch()}>Try again</Button>}
        </div>
      </section>
    )
  }
  const loadError = categoriesQuery.error?.message || locationsQuery.error?.message || productQuery.error?.message

  const addVariantButton = (
    <Button variant="soft" type="button" className="min-h-11" onClick={() => patch("variants", [...form.variants, emptyVariant()])}>
      <Plus className="h-4 w-4" /> Add variant
    </Button>
  )

  return (
    <section className="space-y-6">
      <Link to={isEdit ? `/products/${id}` : "/products"} className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" />
        {isEdit ? "Back to product" : "Back to products"}
      </Link>
      <PageHeader
        section="Catalog"
        title={isEdit ? `Edit ${product?.title || "product"}` : "New product"}
        description={isEdit ? `#${product?.id} · SKU ${product?.sku}` : "Fill in the fields marked * and press Create product. Everything else is optional."}
      />
      {loadError ? <p className="text-sm text-rose-700">{loadError}</p> : null}

      <form onSubmit={save} className="product-form space-y-6">
        <SectionLinks
          sections={[
            { id: "part-details", title: "Details" },
            { id: "part-image", title: "Image" },
            { id: "part-variants", title: "Variants" },
            ...(hasVariants ? [] : [{ id: "part-price", title: "Price" }]),
            { id: "part-locations", title: "Locations" },
            { id: "part-stock", title: "Stock" },
            { id: "part-discount", title: "Discount" },
            { id: "part-taxes", title: "Taxes" },
            ...(hasVariants ? [] : [{ id: "part-colors", title: "Colors" }]),
            { id: "part-availability", title: "Availability" },
          ]}
        />
        <FormSection id="part-details" icon={Package} title="Product details" description="The name, category and codes of the product.">
          <div className="grid gap-x-5 gap-y-5 md:grid-cols-2">
            <Input label="Title" required className="md:col-span-2" value={form.title} onChange={(e) => patch("title", e.target.value)} placeholder="1 Litre Pepsi" />
            <Select label="Category" required value={form.category_id} onChange={(e) => patch("category_id", e.target.value)}>
              <option value="">Select category</option>
              {categories.map((row) => (
                <option key={row.id} value={row.id}>{row.name}</option>
              ))}
            </Select>
            <Select label="Unit" value={form.unit} onChange={(e) => patch("unit", e.target.value)}>
              {PRODUCT_UNITS.map((unit) => (
                <option key={unit} value={unit}>{unit}</option>
              ))}
            </Select>
            <BarcodeField
              label="Barcode"
              hint={hasVariants ? "Optional: each variant has its own barcode." : null}
              required={!hasVariants}
              value={form.barcode}
              onChange={(value) => patch("barcode", value)}
            />
            <Input label="SKU (optional)" value={form.sku} onChange={(e) => patch("sku", e.target.value)} placeholder="Made from the title if empty" />
            <Suspense fallback={<div className="h-40 animate-pulse rounded-lg bg-slate-100 md:col-span-2" />}>
              <RichTextEditor label="Description (optional)" className="md:col-span-2" value={form.description} onChange={(value) => patch("description", value)} placeholder="Enter description" />
            </Suspense>
          </div>
          {selectedCategory?.tax_type || selectedCategory?.discount_type ? (
            <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-700">
              {selectedCategory.name} adds its own
              {selectedCategory.discount_type ? ` discount (${selectedCategory.discount_value}${selectedCategory.discount_type === "percentage" ? "%" : ` ${currencySymbol()}`})` : ""}
              {selectedCategory.discount_type && selectedCategory.tax_type ? " and" : ""}
              {selectedCategory.tax_type ? ` tax (${selectedCategory.tax_value}${selectedCategory.tax_type === "percentage" ? "%" : ` ${currencySymbol()}`})` : ""} at checkout.
            </p>
          ) : null}
        </FormSection>

        <FormSection id="part-image" icon={ImagePlus} title="Product image" description="One picture, shown on the POS and the website.">
          <ImagePicker
            src={currentImage}
            uploadLabel="Upload image"
            hint={currentImage ? "A new image replaces this one." : "No image yet."}
            onPick={(file) => {
              setImageFile(file)
              setRemoveImage(false)
            }}
            onRemove={() => {
              setImageFile(null)
              setRemoveImage(Boolean(product?.image))
            }}
          />
        </FormSection>

        <FormSection
          id="part-variants"
          icon={Layers}
          title="Variants"
          description={
            savedKeys.size
              ? "This product has saved variants, so this stays on."
              : hasVariants
                ? "Each variant has its own barcode, price, colours and stock."
                : "Turn on if this product comes in sizes, colours or flavours."
          }
          actions={<SectionSwitch label="This product has variants" checked={hasVariants} disabled={savedKeys.size > 0} onChange={toggleVariants} />}
        >
          {hasVariants ? (
            <div className="space-y-5">
              {form.variants.map((row, index) => (
                <div key={row.id || row.key} className="overflow-hidden rounded-xl border border-slate-300 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-100 px-4 py-3">
                    <p className="flex min-w-0 items-center gap-2.5 font-semibold text-slate-950">
                      <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-brand-700 px-2 text-sm text-white">{index + 1}</span>
                      <span className="truncate">{row.name || "New variant"}</span>
                      {row.variant_number ? <span className="text-xs font-normal text-slate-500">#{row.variant_number}</span> : null}
                    </p>
                    {row.id ? (
                      <Link to={`/products/${id}/variants/${row.id}`} className="text-sm font-medium text-brand-700 hover:underline">Stock & detail →</Link>
                    ) : (
                      <Button variant="ghost" type="button" aria-label={`Remove variant ${index + 1}`} onClick={() => patch("variants", form.variants.filter((_, i) => i !== index))}>
                        <Trash2 className="h-4 w-4" /> Remove
                      </Button>
                    )}
                  </div>
                  <div className="space-y-5 p-4 sm:p-5">
                    <div className="grid gap-x-5 gap-y-5 md:grid-cols-2">
                      <Input label="Variant name" required value={row.name} onChange={(e) => patchVariant(index, "name", e.target.value)} placeholder="1.5L" />
                      <Input label="SKU (optional)" value={row.sku} onChange={(e) => patchVariant(index, "sku", e.target.value)} placeholder="Made automatically if empty" />
                      <BarcodeField label="Barcode" required value={row.barcode} onChange={(value) => patchVariant(index, "barcode", value)} />
                    </div>
                    <Group title="Price">
                      <PricingFields row={row} unit={form.unit} onChange={(key, value) => patchVariant(index, key, value)} />
                    </Group>
                    <Group title="Low stock" hint={row.id ? "Its quantities are under Stock below." : "Its quantities are filled in under Opening stock below."}>
                      <LowStockFields row={row} unit={form.unit} onChange={(key, value) => patchVariant(index, key, value)} />
                    </Group>
                    <Group title="Image">
                      <VariantImageField
                        row={row}
                        onPick={(file) => setForm((current) => ({ ...current, variants: current.variants.map((v, i) => (i === index ? { ...v, imageFile: file, removeImage: false } : v)) }))}
                        onRemove={() => setForm((current) => ({ ...current, variants: current.variants.map((v, i) => (i === index ? { ...v, imageFile: null, removeImage: true } : v)) }))}
                      />
                    </Group>
                    <Group
                      title="Colors"
                      hint={row.has_colors ? null : "Turn on to add the colours of this variant."}
                      actions={<SectionSwitch label={`Variant ${index + 1} has colours`} checked={row.has_colors} onChange={(on) => patchVariant(index, "has_colors", on)} />}
                    >
                      {row.has_colors ? <ColorsField label="Pick a colour, then press Add color" value={row.colors} onChange={(colors) => patchVariant(index, "colors", colors)} /> : null}
                    </Group>
                    <Group
                      title="Taxes"
                      hint={row.has_taxes ? "Only for this variant. The product's taxes apply too." : "Turn on to add a tax to this variant only."}
                      actions={
                        <span className="flex flex-wrap items-center gap-3">
                          <ClearButton label="Clear taxes" show={row.has_taxes} onClick={() => patchVariantAll(index, { has_taxes: false, taxes: [] })} />
                          <SectionSwitch
                            label={`Variant ${index + 1} has its own taxes`}
                            checked={row.has_taxes}
                            onChange={(on) => patchVariantAll(index, { has_taxes: on, taxes: on && !row.taxes.length ? [emptyTax()] : row.taxes })}
                          />
                        </span>
                      }
                    >
                      {row.has_taxes ? (
                        <div className="space-y-3">
                          {/* Without a tax left the switch goes off. */}
                          <TaxRows taxes={row.taxes} onChange={(taxes) => patchVariantAll(index, { taxes, has_taxes: taxes.length > 0 })} />
                          <Button variant="ghost" type="button" onClick={() => patchVariant(index, "taxes", [...row.taxes, emptyTax()])}>
                            <Plus className="h-4 w-4" /> Add another tax
                          </Button>
                        </div>
                      ) : null}
                    </Group>
                    <Group
                      title="Discount"
                      hint={row.has_discount ? "Used in place of the product's discount." : form.discount_type ? "Off: this variant takes the product's discount." : "Turn on to give this variant its own discount."}
                      actions={
                        <span className="flex flex-wrap items-center gap-3">
                          <ClearButton label="Clear discount" show={row.has_discount} onClick={() => patchVariantAll(index, { ...NO_DISCOUNT, discount_type: "percentage", has_discount: false })} />
                          <SectionSwitch label={`Variant ${index + 1} has its own discount`} checked={row.has_discount} onChange={(on) => patchVariant(index, "has_discount", on)} />
                        </span>
                      }
                    >
                      {row.has_discount ? <DiscountFields row={row} onChange={(key, value) => patchVariant(index, key, value)} /> : null}
                    </Group>
                  </div>
                </div>
              ))}
              {addVariantButton}
              <p className="text-sm text-slate-600">A barcode already used by another product is replaced with a new one when you save.</p>
            </div>
          ) : null}
        </FormSection>

        {hasVariants ? null : (
          <FormSection id="part-price" icon={Banknote} title="Price" description="What you pay for it and what the customer pays.">
            <PricingFields row={form} unit={form.unit} onChange={patch} />
          </FormSection>
        )}

        <FormSection id="part-locations" icon={MapPin} title="Locations" description="The locations that sell this product.">
          {isAdmin ? (
            <LocationScopeField
              title="Sold at"
              value={form}
              locations={activeLocations}
              onChange={(next) => setForm((current) => ({ ...current, location_scope: next.location_scope, location_ids: next.location_ids }))}
            />
          ) : (
            <p className="text-sm text-slate-700">Sold and stocked at {ownLocation?.name || "your location"}.</p>
          )}
        </FormSection>

        <FormSection
          id="part-stock"
          icon={Boxes}
          title={isEdit ? "Stock" : "Opening stock"}
          description={
            isEdit
              ? "What you have at each location. Added stock is saved right away, without Save product."
              : "How much you have right now at each location. Leave empty for 0."
          }
          actions={
            isEdit ? (
              <Link to={`/stock/${id}`} className="text-sm font-medium text-brand-700 hover:underline">
                Open in Stock
              </Link>
            ) : null
          }
        >
          <div className="space-y-5">
            {isEdit && product ? <ProductStock key={product.id} product={product} /> : null}
            {isAdmin ? (
              <LocationScopeField
                title="Stock held at"
                allHint="Every location it is sold at"
                value={{ location_scope: form.stock_scope, location_ids: form.stock_location_ids }}
                locations={soldLocations}
                onChange={(next) => setForm((current) => ({ ...current, stock_scope: next.location_scope, stock_location_ids: next.location_ids }))}
              />
            ) : null}
            {hasVariants ? null : <LowStockFields row={form} unit={form.unit} onChange={patch} />}
            {!stockTargets.length ? null : stockLocations.length ? (
              <Group title={isEdit ? "Opening stock of the new variants" : "Quantity at each location"}>
                <div className="space-y-5">
                  {stockTargets.map((target) => {
                    const packSize = packSizeOf(target.key)
                    // A pack product is counted in packs, also while its pack size is not filled in yet.
                    const inPacks = Boolean((target.key === "product" ? form : form.variants.find((variant) => (variant.id || variant.key) === target.key))?.is_pack_product)
                    const withLoose = inPacks && sellsLoose(target.key)
                    const unit = unitShort(form.unit)
                    return (
                      <div key={target.key}>
                        {hasVariants ? (
                          <p className="mb-2 font-semibold text-slate-950">
                            {target.label}
                            {target.number ? <span className="ml-2 text-xs font-normal text-slate-500">#{target.number}</span> : null}
                          </p>
                        ) : null}
                        <div className="space-y-3">
                          {stockLocations.map((location) => {
                            const row = stock[stockKey(target.key, location.id)] || emptyOpeningStock()
                            const setStockField = (field) => (e) => patchStock(target.key, location.id, field, e.target.value)
                            const looseCount = withLoose ? row.loose : ""
                            return (
                              <div key={location.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                                <p className="mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                                  <MapPin className="h-4 w-4 text-brand-700" aria-hidden="true" />
                                  {location.name}
                                  {location.is_default ? <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-medium text-brand-800">Default location</span> : null}
                                </p>
                                <div className={`grid items-start gap-4 ${withLoose ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2"}`}>
                                  {inPacks ? (
                                    <Input label={packSize ? `Quantity in packs (1 pack = ${packSize} ${unit})` : "Quantity in packs"} placeholder="0" type="number" min="0" step="1" value={row.packs} onChange={setStockField("packs")} />
                                  ) : (
                                    <Input label={`Quantity (${unit})`} placeholder="0" type="number" min="0" step="0.01" value={row.qty} onChange={setStockField("qty")} />
                                  )}
                                  {withLoose ? (
                                    <Input label={`Loose (${unit})`} placeholder="0" type="number" min="0" step="0.01" value={row.loose} onChange={setStockField("loose")} />
                                  ) : null}
                                  <Input label="Expiry date (optional)" type="date" value={row.expiry_date} onChange={(e) => patchStock(target.key, location.id, "expiry_date", e.target.value)} />
                                </div>
                                {packSize && (row.packs !== "" || looseCount !== "") ? (
                                  <p className="mt-3 text-sm text-slate-600" aria-live="polite">
                                    Total: <span className="font-semibold tabular-nums text-slate-900">{packTotal(row.packs, looseCount, packSize)} {unit}</span>
                                  </p>
                                ) : null}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Group>
            ) : (
              <p className={emptyBox}>Pick the locations that sell it and hold its stock to fill in their quantities.</p>
            )}
          </div>
        </FormSection>

        <FormSection
          id="part-discount"
          icon={BadgePercent}
          title="Discount"
          description={hasVariants ? "Optional. Taken off every variant without a discount of its own. Category and order discounts are separate." : "Optional. Category and order discounts are separate."}
          actions={<ClearButton label="Clear discount" show={Boolean(form.discount_type)} onClick={() => setForm((current) => ({ ...current, ...NO_DISCOUNT }))} />}
        >
          <DiscountFields row={form} rows={productDiscountRows(form)} onChange={patch} noneLabel="No discount" />
        </FormSection>

        <FormSection
          id="part-taxes"
          icon={ReceiptText}
          title="Taxes"
          description="Optional. The category tax and the store's sales tax are added at checkout."
          actions={
            <span className="flex flex-wrap items-center gap-3">
              <ClearButton label="Clear taxes" show={form.taxes.length > 0} onClick={() => patch("taxes", [])} />
              <Button variant="soft" type="button" className="min-h-11" onClick={() => patch("taxes", [...form.taxes, emptyTax()])}>
                <Plus className="h-4 w-4" /> Add tax
              </Button>
            </span>
          }
        >
          {form.taxes.length ? <TaxRows taxes={form.taxes} onChange={(taxes) => patch("taxes", taxes)} /> : <p className={emptyBox}>No tax on this product.</p>}
        </FormSection>

        {hasVariants ? null : (
          <FormSection
            id="part-colors"
            icon={Palette}
            title="Colors"
            description={form.has_colors ? "The colours this product comes in." : "Turn on if this product comes in colours."}
            actions={<SectionSwitch label="This product has colours" checked={form.has_colors} onChange={(on) => patch("has_colors", on)} />}
          >
            {form.has_colors ? <ColorsField label="Pick a colour, then press Add color" value={form.colors} onChange={(colors) => patch("colors", colors)} /> : null}
          </FormSection>
        )}

        <FormSection id="part-availability" icon={Eye} title="Availability" description="Where customers and cashiers can see it.">
          <div className="grid gap-3 sm:grid-cols-2">
            <OptionTile title="Active" hint="The product is on sale" checked={form.is_active} onChange={(on) => patch("is_active", on)} />
            <OptionTile title="Shown on the POS" hint="Cashiers can sell it" checked={form.is_pos_visible} onChange={(on) => patch("is_pos_visible", on)} />
            <OptionTile title="Shown on the website" hint="Listed in the online store" checked={form.is_web_visible} onChange={(on) => patch("is_web_visible", on)} />
            <OptionTile title="Published on the website" hint="Customers can buy it online" checked={form.is_published} onChange={(on) => patch("is_published", on)} />
          </div>
        </FormSection>

        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 rounded-t-xl border border-slate-200 bg-white px-4 py-3 shadow-[0_-4px_12px_rgba(16,24,40,0.08)] sm:px-6">
          {error ? (
            <p role="alert" className="min-w-0 flex-1 basis-60 rounded-lg border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">{error}</p>
          ) : (
            <p className="mr-auto hidden text-sm text-slate-600 sm:block"><span className="font-semibold text-rose-600">*</span> Required</p>
          )}
          <Link to={isEdit ? `/products/${id}` : "/products"} className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Cancel
          </Link>
          <Button type="submit" className="min-h-11 px-5" disabled={saveProduct.isPending}>
            {saveProduct.isPending ? "Saving…" : isEdit ? "Save product" : "Create product"}
          </Button>
        </div>
      </form>
    </section>
  )
}

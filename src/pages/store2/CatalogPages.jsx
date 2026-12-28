import { Fragment, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { Ban, Boxes, CheckCircle2, ChevronRight, FolderTree, Layers, MapPin, Package, Pencil, Percent, Plus, Scale, Tag, Upload, Warehouse } from "lucide-react"
import { ListPage } from "../../ui/ListPage.jsx"
import { useLookup } from "../../ui/FilterDrawer.jsx"
import { PageHeader, StatCards } from "../../ui/PageHeader.jsx"
import { Button } from "../../ui/Button.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { useApiList, useApiOne } from "../../lib/apiList.js"
import { actionsColumn } from "../../ui/RowActions.jsx"
import { BackLink, DetailCard, DetailState, KeyValues, MiniTable } from "../../ui/Detail.jsx"
import { Badge, IdChip, Money, Pill, ProductCell, money, qty } from "../../ui/cells.jsx"
import { ACTIVE_OPTIONS, LOCATIONS_FILTER, compact, useBulkPatch, usePost, useRefreshAll, useRemove } from "./common.jsx"
import { ProductImportModal } from "../../features/catalog/ProductImportModal.jsx"

const levelBadges = (list = [], tone = "emerald") =>
  list.length ? (
    <span className="flex flex-wrap gap-1">
      {list.map((entry, index) => (
        <Pill key={index} tone={entry.level === "bulk" ? "sky" : tone} dot={false}>
          {entry.level ? `${entry.level} · ` : ""}
          {entry.name || ""}
          {entry.value != null ? ` ${entry.type === "fixed" ? money(entry.value) : `${entry.value}%`}` : entry.tiers ? ` ${entry.tiers.length} tiers` : ""}
        </Pill>
      ))}
    </span>
  ) : (
    <span className="text-slate-400">—</span>
  )

/** Location names as badges: at most 3, then "+N more". */
export function LocationBadges({ names }) {
  const unique = [...new Set(names.filter(Boolean))]
  if (!unique.length) return <span className="text-slate-400">—</span>
  return (
    <span className="flex flex-wrap items-center gap-1">
      {unique.slice(0, 3).map((name) => (
        <Pill key={name} tone="sky" dot={false}>
          <MapPin className="h-3 w-3" aria-hidden="true" />
          {name}
        </Pill>
      ))}
      {unique.length > 3 ? <Pill tone="zinc" dot={false}>+{unique.length - 3} more</Pill> : null}
    </span>
  )
}

// ---------------------------------------------------------------- Products

const PRODUCT_TYPES = [
  { value: "pack", label: "Pack" },
  { value: "loose", label: "Loose" },
  { value: "weight", label: "By weight" },
]

/** Bulk Activate / Deactivate for the ticked rows: PATCH /<resource>/bulk with isActive (the docs body). */
export function BulkStatusActions({ path, keys, noun, onDone }) {
  const patch = useBulkPatch()
  const run = async (isActive) => {
    await patch(path, keys.map((id) => ({ id, isActive })), `${keys.length} ${noun} ${isActive ? "activated" : "deactivated"}`)
    onDone()
  }
  const button = "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-sm font-medium transition"
  return (
    <>
      <button type="button" onClick={() => run(true)} className={`${button} text-brand-700 hover:bg-brand-100`}>
        <CheckCircle2 className="h-4 w-4" /> Activate
      </button>
      <button type="button" onClick={() => run(false)} className={`${button} text-slate-600 hover:bg-slate-200/60`}>
        <Ban className="h-4 w-4" /> Deactivate
      </button>
    </>
  )
}

export function ProductsListPage() {
  const navigate = useNavigate()
  const remove = useRemove()
  const refresh = useRefreshAll()
  const [selected, setSelected] = useState([])
  const [importOpen, setImportOpen] = useState(false)
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "title", header: "Product", render: (row) => <ProductCell product={row} /> },
    { key: "barcode", header: "Barcode", render: (row) => <span className="font-mono text-xs text-slate-600">{row.barcode || "—"}</span> },
    { key: "category", header: "Category", render: (row) => (row.category?.name || row.category || <span className="text-slate-400">—</span>) },
    { key: "total_variants", header: "Variants", render: (row) => (row.total_variants ? <span className="text-slate-700">{row.total_variants} {row.total_variants === 1 ? "variant" : "variants"}</span> : <span className="text-slate-400">Single item</span>) },
    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
    actionsColumn((row) => ({
      onView: () => navigate(`/products/${row.id}`),
      onEdit: () => navigate(`/products/${row.id}/edit`),
      onDelete: () => remove(`/api/v1/products/${row.id}`, `product #${row.id}`),
    })),
  ]
  return (
    <>
    <ProductImportModal open={importOpen} onClose={() => setImportOpen(false)} onImported={refresh} />
    <ListPage
      section="Catalog"
      title="Products"
      description="Manage items, variants, barcodes and where each product is sold."
      path="/api/v1/products/lists"
      columns={columns}
      search={{ param: "q", placeholder: "Title, SKU or barcode" }}
      filters={[{ key: "categories", label: "Categories", type: "categories" }, { key: "type", label: "Type", type: "multi", options: PRODUCT_TYPES }, LOCATIONS_FILTER]}
      exportName="products"
      // The export reads the full products (GET /products, the same filters) and saves one row per variant.
      exportPath="/api/v1/products"
      exportRows={productExportRows}
      to={(row) => `/products/${row.id}`}
      selection={{ selected, onChange: setSelected, actions: (keys) => <BulkStatusActions path="/api/v1/products/bulk" keys={keys} noun="products" onDone={() => setSelected([])} /> }}
      actions={
        <>
          <Button variant="ghost" onClick={() => setImportOpen(true)}>
            <Upload className="h-4 w-4" /> Import
          </Button>
          <Link to="/products/new">
            <Button>
              <Plus className="h-4 w-4" /> Add Product
            </Button>
          </Link>
        </>
      }
      kpis={({ rows, pagination }) => [
        { label: "Products", value: pagination?.total ?? rows.length, hint: "Matching the filters", icon: Package },
        { label: "With variants", value: rows.filter((row) => row.total_variants > 0).length, hint: "On this page", icon: Layers, tone: "indigo" },
        { label: "Active", value: rows.filter((row) => row.status === "active").length, hint: "On this page", icon: Tag, tone: "teal" },
        { label: "Selected", value: selected.length, hint: "Rows ticked", icon: Boxes, tone: "amber" },
      ]}
      emptyText="No products yet."
    />
    </>
  )
}

const round2 = (value) => Math.round(Number(value || 0) * 100) / 100
const levelLabel = (level) => String(level || "").replace(/^./, (letter) => letter.toUpperCase())
const amountText = (entry) => (entry.type === "fixed" ? money(entry.value) : `${entry.value}%`)

/**
 * The price a customer pays, from the API figures (GET /products/:id, /products/variants/:id): per unit and
 * per pack — price, discount, price after discount, tax, final price — then every discount and tax with its
 * level. Bulk discounts depend on the qty bought, so they are listed but not in the final price.
 */
function PricingCards({ row, unit }) {
  const lines = []
  const sellsLoose = !row.is_pack_product || row.sell_loose !== false
  if (sellsLoose && row.selling_price != null) {
    lines.push({ key: "unit", label: `1 ${unit || "unit"}`, price: Number(row.selling_price), discount: Number(row.unit_discount_value || 0), tax: Number(row.unit_tax_value || 0) })
  }
  if (row.is_pack_product && row.pack_selling_price != null) {
    lines.push({ key: "pack", label: `1 pack (${row.pack_size} ${unit || "units"})`, price: Number(row.pack_selling_price), discount: Number(row.pack_discount_value || 0), tax: Number(row.pack_tax_value || 0) })
  }
  const discounts = (row.discounts || []).filter((entry) => entry.level !== "bulk")
  const bulks = (row.discounts || []).filter((entry) => entry.level === "bulk")
  const taxes = row.taxes || []
  const head = "px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500"
  return (
    <>
      <DetailCard title="Price & final price" icon={Tag} hint="What the customer pays: price − discount + tax" bodyClassName="p-0">
        {lines.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className={head}>Sold as</th>
                  <th className={`${head} text-right`}>Price</th>
                  <th className={`${head} text-right`}>Discount</th>
                  <th className={`${head} text-right`}>After discount</th>
                  <th className={`${head} text-right`}>Tax</th>
                  <th className={`${head} text-right`}>Final price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((line) => {
                  const after = round2(line.price - line.discount)
                  return (
                    <tr key={line.key}>
                      <td className="px-4 py-3 font-medium text-slate-900">{line.label}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{money(line.price)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-rose-700">{line.discount ? `− ${money(line.discount)}` : "—"}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{money(after)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-amber-700">{line.tax ? `+ ${money(line.tax)}` : "—"}</td>
                      <td className="px-4 py-3 text-right text-base font-bold tabular-nums text-brand-700">{money(round2(after + line.tax))}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-5 text-sm text-slate-500">No price set.</p>
        )}
        {bulks.length ? <p className="border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">Bulk discounts depend on the qty bought, so they are not in the final price.</p> : null}
      </DetailCard>
      <div className="grid gap-5 lg:grid-cols-2">
        <DetailCard title="Discounts" icon={Percent} hint={`${discounts.length + bulks.length} applied`} bodyClassName="p-0">
          {discounts.length || bulks.length ? (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className={head}>Level</th>
                  <th className={head}>Name</th>
                  <th className={`${head} text-right`}>Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {discounts.map((entry, index) => (
                  <tr key={`d${index}`}>
                    <td className="px-4 py-2.5"><Pill tone="emerald" dot={false}>{levelLabel(entry.level)}</Pill></td>
                    <td className="px-4 py-2.5 text-slate-800">{entry.name || "—"}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{amountText(entry)}</td>
                  </tr>
                ))}
                {bulks.map((entry, index) => (
                  <tr key={`b${index}`}>
                    <td className="px-4 py-2.5"><Pill tone="sky" dot={false}>Bulk</Pill></td>
                    <td className="px-4 py-2.5 text-slate-800">{entry.name || "—"}</td>
                    <td className="px-4 py-2.5 text-right text-xs">
                      {(entry.tiers || []).map((tier, tierIndex) => (
                        <span key={tierIndex} className="block tabular-nums">
                          {qty(tier.min_qty)}+ {entry.sale_unit === "pack" ? "packs" : unit || "units"} → <span className="font-semibold">{tier.discount_type === "fixed" ? money(tier.discount_value) : `${tier.discount_value}%`}</span>
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-5 text-sm text-slate-400">No discount.</p>
          )}
        </DetailCard>
        <DetailCard title="Taxes" icon={Percent} hint={`${taxes.length} applied`} bodyClassName="p-0">
          {taxes.length ? (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className={head}>Level</th>
                  <th className={head}>Name</th>
                  <th className={`${head} text-right`}>Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {taxes.map((entry, index) => (
                  <tr key={index}>
                    <td className="px-4 py-2.5"><Pill tone="indigo" dot={false}>{levelLabel(entry.level)}</Pill></td>
                    <td className="px-4 py-2.5 text-slate-800">{entry.name || "—"}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{amountText(entry)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-5 text-sm text-slate-400">No tax.</p>
          )}
        </DetailCard>
      </div>
    </>
  )
}

/** One variant (GET /products/variants/:id?product_id=…): its information, prices, discounts, taxes and stock. */
export function VariantDetailPage() {
  const { id, variantId } = useParams()
  const query = useApiOne(`/api/v1/products/variants/${variantId}`, { product_id: id })
  return (
    <DetailState query={query}>
      {(variant) => {
        const product = variant.product || {}
        const image = variant.image || product.image || null
        return (
          <section className="space-y-5">
            <PageHeader
              back={<BackLink to={`/products/${id}`} label={product.title || "Product"} />}
              section={`Variant #${variant.id}`}
              title={variant.name}
              description={[product.title, product.category?.name, variant.sku].filter(Boolean).join(" · ")}
              actions={<Badge value={variant.is_active === false ? "inactive" : "active"} />}
            />
            <StatCards
              items={[
                { label: "In stock", value: `${qty(variant.total_qty || 0)} ${product.unit || ""}`, hint: `${(variant.stock || []).length} locations`, icon: Warehouse, tone: "teal" },
                { label: "Price", value: money(variant.selling_price), hint: `Cost ${money(variant.cost_price)}`, icon: Tag },
                { label: "Pack", value: variant.is_pack_product ? money(variant.pack_selling_price) : "No pack", hint: variant.is_pack_product ? `${variant.pack_size} per pack` : null, icon: Boxes, tone: "indigo" },
                { label: "Final price", value: money(round2(Number(variant.selling_price || 0) - Number(variant.unit_discount_value || 0) + Number(variant.unit_tax_value || 0))), hint: `per ${product.unit || "unit"}, with discount and tax`, icon: Percent, tone: "rose" },
              ]}
            />
            <DetailCard title="Information" icon={Package}>
              <div className="flex flex-col gap-5 sm:flex-row">
                <div className="flex h-32 w-32 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  {image ? <img src={image} alt={variant.name} className="h-full w-full object-cover" /> : <Package className="h-8 w-8 text-slate-300" aria-hidden="true" />}
                </div>
                <div className="min-w-0 flex-1">
                  <KeyValues
                    items={[
                      ["Variant", variant.name],
                      ["Product", product.title],
                      ["Category", product.category?.name],
                      ["SKU", variant.sku],
                      ["Barcode", variant.barcode],
                      ["Unit", product.unit],
                      ["Cost price", money(variant.cost_price)],
                      ["Selling price", money(variant.selling_price)],
                      ["Pack", variant.is_pack_product ? `${variant.pack_size} per pack · cost ${money(variant.pack_cost_price)} · price ${money(variant.pack_selling_price)}` : "No"],
                      ["Sold loose", variant.sell_loose ? "Yes" : "No"],
                      ["Sold by weight", variant.is_weight_based ? "Yes" : "No"],
                      ["Colours", (variant.colors || []).length ? variant.colors.join(", ") : null],
                    ]}
                  />
                </div>
              </div>
            </DetailCard>
            <PricingCards row={variant} unit={product.unit} />
            <DetailCard title="Stock" icon={Warehouse} actions={<Pill tone="brand" dot={false}>{qty(variant.total_qty || 0)} in stock</Pill>}>
              <StockByLocation stocks={variant.stock} product={{ id: product.id, variantId: variant.id, unit: product.unit, isPack: variant.is_pack_product, sellLoose: variant.sell_loose !== false }} />
            </DetailCard>
          </section>
        )
      }}
    </DetailState>
  )
}

/** Discounts / taxes of a product or variant as one cell: "category · Eid 5%, bulk · Pepsi bulk (3+ 5%)". */
const levelText = (list = []) =>
  list
    .map((entry) =>
      entry.tiers
        ? `${entry.level} · ${entry.name || ""} (${entry.tiers.map((tier) => `${tier.min_qty}+ ${tier.discount_type === "fixed" ? `Rs ${tier.discount_value}` : `${tier.discount_value}%`}`).join(", ")})`
        : `${entry.level} · ${entry.name || ""} ${entry.type === "fixed" ? `Rs ${entry.value}` : `${entry.value}%`}`
    )
    .join(", ")
const finalOf = (price, discount, tax) => (price == null ? null : Math.round((Number(price) - Number(discount || 0) + Number(tax || 0)) * 100) / 100)

/**
 * Products export: one row per variant (a product without variants is one row) with the product's details
 * and the variant's own — prices, pack, flags, image, colours, discounts, taxes and the final prices.
 */
function productExportRows(products) {
  const rows = []
  for (const product of products) {
    const base = {
      product_id: product.id,
      title: product.title,
      description: product.description || "",
      category: product.category?.name || "",
      unit: product.unit,
      product_sku: product.sku,
      product_barcode: product.barcode,
      product_image: product.image || "",
      total_variants: product.total_variants || 0,
      sold_at: product.location_scope === "selected" ? (product.location_ids || []).join(", ") : "All locations",
      status: product.is_active === false ? "Inactive" : "Active",
      pos_visible: product.is_pos_visible !== false,
      web_visible: product.is_web_visible !== false,
    }
    const lines = product.variants?.length ? product.variants : [{ ...product, id: null, name: "" }]
    for (const line of lines) {
      rows.push({
        ...base,
        variant_id: line.id,
        variant_name: line.name || "",
        sku: line.sku,
        barcode: line.barcode,
        cost_price: line.cost_price,
        selling_price: line.selling_price,
        is_pack_product: Boolean(line.is_pack_product),
        pack_size: line.pack_size,
        pack_cost_price: line.pack_cost_price,
        pack_selling_price: line.pack_selling_price,
        sell_loose: Boolean(line.sell_loose),
        is_weight_based: Boolean(line.is_weight_based),
        image: line.image || "",
        colors: (line.colors || []).join(", "),
        discounts: levelText(line.discounts),
        taxes: levelText(line.taxes),
        unit_discount: line.unit_discount_value,
        unit_tax: line.unit_tax_value,
        unit_final_price: finalOf(line.selling_price, line.unit_discount_value, line.unit_tax_value),
        pack_discount: line.pack_discount_value,
        pack_tax: line.pack_tax_value,
        pack_final_price: line.is_pack_product ? finalOf(line.pack_selling_price, line.pack_discount_value, line.pack_tax_value) : null,
        variant_status: line.is_active === false ? "Inactive" : "Active",
      })
    }
  }
  return rows
}

export function ProductDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const query = useApiOne(`/api/v1/products/${id}`)
  return (
    <DetailState query={query}>
      {(product) => {
        const variants = product.variants || []
        return (
          <section className="space-y-5">
            <PageHeader
              back={<BackLink to="/products" label="Products" />}
              section={`Product #${product.id}`}
              title={product.title}
              description={[product.category?.name, product.unit, product.sku].filter(Boolean).join(" · ")}
              actions={
                <span className="flex flex-wrap items-center gap-2">
                  <Badge value={product.is_active === false ? "inactive" : "active"} />
                  <Link to={`/products/${product.id}/edit`}>
                    <Button variant="ghost">Edit</Button>
                  </Link>
                </span>
              }
            />
            <StatCards
              items={[
                { label: "Variants", value: product.total_variants || 0, icon: Layers, tone: "indigo" },
                { label: "Price", value: product.has_variants ? "Per variant" : money(product.selling_price), hint: product.is_pack_product ? `Pack ${money(product.pack_selling_price)}` : product.unit, icon: Tag },
                // With variants the discounts, taxes and final price sit on each variant (see Variants below).
                product.has_variants
                  ? { label: "Discounts & taxes", value: "Per variant", hint: "Open a variant for its final price", icon: Percent, tone: "amber" }
                  : { label: "Discounts", value: (product.discounts || []).length, icon: Percent, tone: "amber" },
                product.has_variants
                  ? { label: "Final price", value: "Per variant", hint: "Shown in the Variants table", icon: Percent, tone: "rose" }
                  : { label: "Final price", value: money(round2(Number(product.selling_price || 0) - Number(product.unit_discount_value || 0) + Number(product.unit_tax_value || 0))), hint: `per ${product.unit || "unit"}, with discount and tax`, icon: Percent, tone: "rose" },
              ]}
            />
            <DetailCard title="Information" icon={Package}>
              <KeyValues
                items={[
                  ["Title", product.title],
                  ["SKU", product.sku],
                  ["Barcode", product.barcode],
                  ["Category", product.category?.name],
                  ["Unit", product.unit],
                  ["Sold by weight", product.is_weight_based ? "Yes" : "No"],
                  ...(product.has_variants
                    ? []
                    : [
                        ["Cost price", money(product.cost_price)],
                        ["Selling price", money(product.selling_price)],
                        ["Pack", product.is_pack_product ? `${product.pack_size} per pack · ${money(product.pack_selling_price)}` : "No"],
                        ["Sold loose", product.sell_loose ? "Yes" : "No"],
                      ]),
                  ["Low stock level", product.low_stock_threshold != null ? `${product.low_stock_threshold} ${product.low_stock_unit || ""}` : null],
                  ["Sold at", product.location_scope === "selected" ? `${(product.location_ids || []).length} locations` : "All locations"],
                  ["Shown on", [product.is_pos_visible ? "POS" : null, product.is_web_visible ? "Web" : null].filter(Boolean).join(" · ") || "Hidden"],
                ]}
              />
            </DetailCard>
            {product.has_variants ? null : <ProductStockCard key={product.id} productId={product.id} />}
            {product.has_variants ? null : <PricingCards row={product} unit={product.unit} />}
            {variants.length ? (
              <DetailCard title="Variants" icon={Layers} hint={`${variants.length} ${variants.length === 1 ? "variant" : "variants"}`}>
                <MiniTable
                  columns={[
                    { key: "id", header: "#", render: (row) => <IdChip value={row.id} prefix="" /> },
                    { key: "name", header: "Variant", render: (row) => <ProductCell product={{ title: row.name, sku: row.sku }} image={row.image || product.image || null} /> },
                    { key: "barcode", header: "Barcode", render: (row) => <span className="font-mono text-xs">{row.barcode || "—"}</span> },
                    { key: "cost_price", header: "Cost", align: "right", render: (row) => money(row.cost_price) },
                    { key: "selling_price", header: "Price", align: "right", render: (row) => <Money value={row.selling_price} /> },
                    { key: "pack", header: "Pack", render: (row) => (row.is_pack_product ? `${row.pack_size} · ${money(row.pack_selling_price)}` : "—") },
                    // What the customer pays per unit (and per pack): price − discount + tax, from the API's figures.
                    {
                      key: "final",
                      header: "Final price",
                      align: "right",
                      render: (row) => (
                        <span className="flex flex-col items-end leading-tight">
                          <span className="font-bold text-brand-700">{money(round2(Number(row.selling_price || 0) - Number(row.unit_discount_value || 0) + Number(row.unit_tax_value || 0)))}</span>
                          {row.is_pack_product && row.pack_selling_price != null ? (
                            <span className="text-xs text-slate-500">pack {money(round2(Number(row.pack_selling_price) - Number(row.pack_discount_value || 0) + Number(row.pack_tax_value || 0)))}</span>
                          ) : null}
                        </span>
                      ),
                    },
                    { key: "discounts", header: "Discounts", render: (row) => levelBadges(row.discounts) },
                    { key: "taxes", header: "Taxes", render: (row) => levelBadges(row.taxes, "indigo") },
                    { key: "status", header: "Status", render: (row) => <Badge value={row.is_active === false ? "inactive" : "active"} /> },
                    actionsColumn((row) => ({ onView: () => navigate(`/products/${product.id}/variants/${row.id}`) })),
                  ]}
                  rows={variants}
                />
              </DetailCard>
            ) : null}
            {product.has_variants ? <ProductStockCard key={product.id} productId={product.id} /> : null}
          </section>
        )
      }}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Categories

const soldAtText = (soldAt) => (soldAt?.scope === "selected" ? (soldAt.locations || []).map((loc) => loc.name).join(", ") || "Selected" : "All locations")

/** The category form: its details, tax, discount and where it is sold (every location, or the ones picked). */
const categoryFields = (locations) => [
  { key: "name", label: "Name", required: true, span: 2 },
  { key: "tax_name", label: "Tax name", placeholder: "e.g. GST" },
  { key: "tax_type", label: "Tax type", type: "select", options: [{ value: "percentage", label: "Percentage" }, { value: "fixed", label: "Fixed" }] },
  { key: "tax_value", label: "Tax value", type: "number" },
  { key: "discount_name", label: "Discount name" },
  { key: "discount_type", label: "Discount type", type: "select", options: [{ value: "percentage", label: "Percentage" }, { value: "fixed", label: "Fixed" }] },
  { key: "discount_value", label: "Discount value", type: "number" },
  { key: "location_scope", label: "Sold at", type: "select", required: true, options: [{ value: "all", label: "All locations" }, { value: "selected", label: "Selected locations" }] },
  { key: "is_active", label: "Active", type: "switch" },
  { key: "location_ids", label: "Locations", type: "multi", required: true, options: locations, showIf: (values) => values.location_scope === "selected", hint: "The branches this category is sold at." },
]
function categoryBody(values) {
  const body = compact({ name: values.name, tax_name: values.tax_name, tax_type: values.tax_type, discount_name: values.discount_name, discount_type: values.discount_type, location_scope: values.location_scope || "all" })
  if (values.tax_value !== undefined && values.tax_value !== "") body.tax_value = Number(values.tax_value)
  if (values.discount_value !== undefined && values.discount_value !== "") body.discount_value = Number(values.discount_value)
  if (body.location_scope === "selected") body.location_ids = (Array.isArray(values.location_ids) ? values.location_ids : []).map(Number).filter(Boolean)
  if (values.is_active !== undefined) body.isActive = Boolean(values.is_active)
  return body
}

export function CategoriesListPage() {
  const locations = useLookup("locations", true)
  const navigate = useNavigate()
  const remove = useRemove()
  const post = usePost()
  const patch = useBulkPatch()
  const [selected, setSelected] = useState([])
  const [form, setForm] = useState(null)
  const columns = [
    { key: "id", header: "Category #", render: (row) => <IdChip value={row.id} /> },
    { key: "name", header: "Name", render: (row) => <span className="font-semibold text-slate-900">{row.name}</span> },
    { key: "sold_at", header: "Sold At", render: (row) => (row.sold_at?.scope === "selected" ? <LocationBadges names={row.sold_at.locations.map((loc) => loc.name)} /> : <Pill tone="emerald" dot={false}>All locations</Pill>) },
    { key: "active", header: "Active", render: (row) => <Badge value={row.status} /> },
    actionsColumn((row) => ({
      onView: () => navigate(`/categories/${row.id}`),
      onEdit: () => setForm({ id: row.id, initial: { name: row.name, location_scope: row.sold_at?.scope || "all", location_ids: (row.sold_at?.locations || []).map((loc) => String(loc.id)), is_active: row.status === "active" } }),
      onDelete: () => remove(`/api/v1/categories/${row.id}`, `category #${row.id}`),
    })),
  ]
  return (
    <>
      <ListPage
        section="Catalog"
        title="Categories"
        description="Group products; each category may carry its own tax and discount and be sold at chosen locations."
        path="/api/v1/categories/lists"
        columns={columns}
        search={{ param: "q", placeholder: "Search categories" }}
        filters={[{ key: "isActive", label: "Active", type: "select", options: ACTIVE_OPTIONS }, LOCATIONS_FILTER]}
        exportName="categories"
        to={(row) => `/categories/${row.id}`}
        selection={{ selected, onChange: setSelected, actions: (keys) => <BulkStatusActions path="/api/v1/categories/bulk" keys={keys} noun="categories" onDone={() => setSelected([])} /> }}
        actions={
          <Button onClick={() => setForm({ id: null, initial: { location_scope: "all", location_ids: [], is_active: true } })}>
            <Plus className="h-4 w-4" /> Add Category
          </Button>
        }
        kpis={({ rows, pagination }) => [
          { label: "Categories", value: pagination?.total ?? rows.length, icon: FolderTree },
          { label: "Sold everywhere", value: rows.filter((row) => row.sold_at?.scope !== "selected").length, icon: MapPin, tone: "sky" },
          { label: "Active", value: rows.filter((row) => row.status === "active").length, icon: Tag, tone: "teal" },
          { label: "Selected", value: selected.length, icon: Boxes, tone: "amber" },
        ]}
      />
      <FormModal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? `Edit category #${form.id}` : "Add Category"}
        description={form?.id ? "Change the category's name, tax, discount or locations." : "Group products; a category may carry its own tax and discount."}
        submitLabel={form?.id ? "Save changes" : "Create category"}
        initial={form?.initial || {}}
        fields={categoryFields(locations)}
        onSubmit={(values) => (form?.id ? patch("/api/v1/categories/bulk", { id: form.id, ...categoryBody(values) }, "Category updated") : post("/api/v1/categories", categoryBody(values), "Category created"))}
      />
    </>
  )
}

export function CategoryDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const query = useApiOne(`/api/v1/categories/${id}`, { limit: 200 })
  return (
    <DetailState query={query}>
      {(category, reply) => (
        <section className="space-y-5">
          <PageHeader back={<BackLink to="/categories" label="Categories" />} section={`Category #${category.id}`} title={category.name} description={soldAtText(category.sold_at)} actions={<Badge value={category.is_active === false ? "inactive" : "active"} />} />
          <StatCards
            items={[
              { label: "Products", value: reply.pagination?.total ?? (category.products || []).length, icon: Package },
              { label: "Tax", value: category.tax_type ? (category.tax_type === "fixed" ? money(category.tax_value) : `${category.tax_value}%`) : "None", hint: category.tax_name, icon: Percent, tone: "rose" },
              { label: "Discount", value: category.discount_type ? (category.discount_type === "fixed" ? money(category.discount_value) : `${category.discount_value}%`) : "None", hint: category.discount_name, icon: Tag, tone: "amber" },
              { label: "Sold at", value: category.sold_at?.scope === "selected" ? category.sold_at.locations.length : "All", hint: "locations", icon: MapPin, tone: "sky" },
            ]}
          />
          <DetailCard title="Category" icon={FolderTree}>
            <KeyValues items={[["Name", category.name], ["Slug", category.slug], ["Description", category.description], ["Tax", category.tax_name ? `${category.tax_name} · ${category.tax_type === "fixed" ? money(category.tax_value) : `${category.tax_value}%`}` : null], ["Discount", category.discount_name ? `${category.discount_name} · ${category.discount_type === "fixed" ? money(category.discount_value) : `${category.discount_value}%`}` : null], ["Sold at", soldAtText(category.sold_at)]]} />
          </DetailCard>
          <DetailCard title="Products in this category" icon={Package}>
            <MiniTable
              onRowClick={(row) => navigate(`/products/${row.id}`)}
              columns={[
                { key: "id", header: "Product #", render: (row) => <IdChip value={row.id} /> },
                { key: "title", header: "Title", render: (row) => <span className="font-semibold">{row.title}</span> },
                { key: "sku", header: "SKU", render: (row) => <span className="font-mono text-xs">{row.sku || "—"}</span> },
                { key: "barcode", header: "Barcode", render: (row) => <span className="font-mono text-xs">{row.barcode || "—"}</span> },
                { key: "total_variants", header: "Variants", align: "center", render: (row) => row.total_variants || "—" },
                { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
              ]}
              rows={category.products}
              empty="No products in this category yet."
            />
          </DetailCard>
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Stock

const stockLines = (product) => (product.variants?.length ? product.variants : [{ ...product, id: null, name: null, stock: product.stock || [] }])
const locationNames = (product) => stockLines(product).flatMap((line) => (line.stock || []).map((stock) => stock.location?.name))

const STOCK_STATUS = [
  { value: "ok", label: "OK" },
  { value: "warning", label: "Low" },
  { value: "critical", label: "Critical" },
  { value: "out", label: "Out of stock" },
]

export function StockListPage() {
  const navigate = useNavigate()
  const columns = [
    { key: "product", header: "Product", render: (row) => <ProductCell product={{ title: row.product.title, sku: row.product.sku, image: row.product.image }} /> },
    { key: "variants", header: "Variants", align: "center", render: (row) => (row.product.variants?.length ? <Pill tone="indigo" dot={false}>{row.product.variants.length} {row.product.variants.length === 1 ? "variant" : "variants"}</Pill> : <span className="text-slate-400">—</span>) },
    { key: "locations", header: "Locations", render: (row) => <LocationBadges names={locationNames(row.product)} /> },
    actionsColumn((row) => ({ onView: () => navigate(`/stock/${row.product.id}`, { state: { row } }) })),
  ]
  return (
    <ListPage
      section="Catalog"
      title="Stock"
      description="What is in stock at each location, per product and variant, with its lots."
      path="/api/v1/products/stock"
      columns={columns}
      rowKey={(row) => row.product.id}
      search={{ param: "q", placeholder: "Title, SKU or barcode" }}
      filters={[{ key: "status", label: "Stock status", type: "select", options: STOCK_STATUS }, LOCATIONS_FILTER]}
      dateRange
      exportName="stock"
      to={(row) => `/stock/${row.product.id}`}
      kpis={({ rows, pagination }) => [
        { label: "Products", value: pagination?.total ?? rows.length, icon: Warehouse },
        { label: "Variants", value: rows.reduce((sum, row) => sum + (row.product.variants?.length || 0), 0), hint: "On this page", icon: Layers, tone: "indigo" },
        { label: "Locations", value: new Set(rows.flatMap((row) => locationNames(row.product)).filter(Boolean)).size, hint: "Holding stock", icon: MapPin, tone: "sky" },
        { label: "Lots", value: rows.reduce((sum, row) => sum + stockLines(row.product).reduce((s, line) => s + (line.stock || []).reduce((n, stock) => n + (stock.lots || []).length, 0), 0), 0), hint: "On this page", icon: Boxes, tone: "amber" },
      ]}
    />
  )
}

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
 * lotsOpen: the lots of every location show from the start.
 */
function StockByLocation({ stocks, product, lotsOpen = false }) {
  const patch = useBulkPatch()
  const [open, setOpen] = useState(() => new Set(lotsOpen ? (stocks || []).filter((row) => row.lots?.length).map((row) => row.location?.id) : []))
  const [editing, setEditing] = useState(null)
  const list = stocks || []
  if (!list.length) return <p className="py-6 text-center text-sm text-slate-500">No stock held.</p>

  const toggle = (id) =>
    setOpen((current) => {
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
              const expanded = open.has(id)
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

/** The Stock card of the product page (GET /products/stock?product_id): each location with its lots, per variant when it has them. */
function ProductStockCard({ productId }) {
  const query = useApiList("/api/v1/products/stock", { product_id: productId, limit: 1 })
  // While another product loads the query still holds the previous one.
  const product = (query.data?.rows || []).map((row) => row.product).find((row) => String(row.id) === String(productId)) || null
  const lines = product ? stockLines(product) : []
  const total = lines.reduce((sum, line) => sum + Number(line.total_qty || 0), 0)
  const loading = query.isPending || (query.isPlaceholderData && !product)
  return (
    <DetailCard
      title="Stock"
      icon={Warehouse}
      actions={
        product ? (
          <span className="flex flex-wrap items-center gap-3">
            <Pill tone="brand" dot={false}>{qty(total)} {product.unit || ""} in stock</Pill>
            <Link to={`/stock/${productId}`} className="text-sm font-medium text-brand-700 hover:underline">Open in Stock</Link>
          </span>
        ) : null
      }
    >
      {loading ? (
        <p className="py-6 text-center text-sm text-slate-500">Loading stock…</p>
      ) : query.error ? (
        <p role="alert" className="py-6 text-center text-sm text-rose-600">{query.error.message}</p>
      ) : !product ? (
        <p className="py-6 text-center text-sm text-slate-500">No stock held.</p>
      ) : (
        <div className="space-y-6">
          {lines.map((line) => (
            <div key={line.id ?? "product"}>
              {line.id != null ? (
                <p className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                  {line.name}
                  <span className="text-xs font-normal text-slate-500">{qty(line.total_qty || 0)} {product.unit} in stock</span>
                </p>
              ) : null}
              <StockByLocation
                lotsOpen
                stocks={line.stock}
                product={{ id: product.id, variantId: line.id ?? null, unit: product.unit, isPack: line.is_pack_product, sellLoose: line.sell_loose !== false }}
              />
            </div>
          ))}
        </div>
      )}
    </DetailCard>
  )
}

/** One product's stock (GET /products/stock?product_id): a card per variant (or the product), its locations inside. */
export function StockDetailPage() {
  const { id } = useParams()
  const query = useApiList("/api/v1/products/stock", { product_id: id, limit: 1 })
  const row = query.data?.rows?.[0] || null
  return (
    <DetailState query={{ isPending: query.isPending, error: query.error || (!query.isPending && !row ? new Error("Product not found in stock") : null), data: { data: row } }}>
      {(data) => {
        const product = data.product
        const lines = stockLines(product)
        return (
          <section className="space-y-5">
            <PageHeader back={<BackLink to="/stock" label="Stock" />} section={`Product #${product.id}`} title={product.title} description={[product.sku, product.unit].filter(Boolean).join(" · ")} />
            {lines.map((line) => (
              <DetailCard
                key={line.id ?? "product"}
                title={<ProductCell product={{ title: line.name || product.title, sku: line.sku }} image={line.image || product.image || null} />}
                actions={line.total_qty != null ? <Pill tone="brand" dot={false}>{qty(line.total_qty)} in stock</Pill> : null}
                bodyClassName="p-4"
              >
                <StockByLocation
                  stocks={line.stock}
                  product={{ id: product.id, variantId: line.id ?? null, unit: product.unit, isPack: line.is_pack_product, sellLoose: line.sell_loose !== false }}
                />
              </DetailCard>
            ))}
          </section>
        )
      }}
    </DetailState>
  )
}

export function WeightedListPage() {
  const navigate = useNavigate()
  const columns = [
    { key: "product", header: "Product", render: (row) => <span className="font-semibold text-slate-900">{row.variant ? `${row.title} - ${row.variant.name}` : row.title}</span> },
    { key: "category", header: "Category", render: (row) => (row.category ? <Pill tone="teal" dot={false}>{row.category.name}</Pill> : "—") },
    { key: "price", header: "Price", align: "right", render: (row) => <span><Money value={row.price} /> <span className="text-xs text-slate-500">/ {row.unit}</span></span> },
    { key: "cost", header: "Cost", align: "right", render: (row) => (row.cost_price == null ? "—" : <span>{money(row.cost_price)} <span className="text-xs text-slate-500">/ {row.unit}</span></span>) },
    actionsColumn((row) => ({ onView: () => navigate(`/products/${row.id}`), onEdit: () => navigate(`/products/${row.id}/edit`) })),
  ]
  return (
    <ListPage
      section="Catalog"
      title="Weighted Products"
      description="Products and variants sold by weight, with their price and cost per unit."
      path="/api/v1/products/weighted"
      columns={columns}
      rowKey={(row) => `${row.id}-${row.variant?.id ?? 0}`}
      exportName="weighted-products"
      to={(row) => `/products/${row.id}`}
      kpis={({ rows, pagination }) => [
        { label: "Weighted items", value: pagination?.total ?? rows.length, icon: Scale },
        { label: "Products", value: new Set(rows.map((row) => row.id)).size, icon: Package, tone: "teal" },
        { label: "Average price", value: rows.length ? money(rows.reduce((sum, row) => sum + Number(row.price || 0), 0) / rows.length) : "—", hint: "Per unit", icon: Tag, tone: "amber" },
        { label: "Categories", value: new Set(rows.map((row) => row.category?.id)).size, icon: FolderTree, tone: "violet" },
      ]}
    />
  )
}

import { useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, Boxes, FolderTree, Layers, MapPin, Package, Percent, Plus, Scale, Tag, Warehouse } from "lucide-react"
import { ListPage } from "../../ui/ListPage.jsx"
import { PageHeader, StatCards } from "../../ui/PageHeader.jsx"
import { Button } from "../../ui/Button.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { useApiOne } from "../../lib/apiList.js"
import { apiPost } from "../../lib/http.js"
import { useToast } from "../../ui/Toast.jsx"
import { BackLink, DetailCard, DetailState, KeyValues, MiniTable } from "../../ui/Detail.jsx"
import { Badge, DateCell, IdChip, Money, Pill, ProductCell, money, qty, useRowFromList } from "../../ui/cells.jsx"

const ACTIVE_OPTIONS = [
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" },
]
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

// ---------------------------------------------------------------- Products

export function ProductsListPage() {
  const [selected, setSelected] = useState([])
  const columns = [
    { key: "id", header: "Product #", render: (row) => <IdChip value={row.id} /> },
    { key: "title", header: "Title", render: (row) => <span className="font-semibold text-slate-900">{row.title}</span> },
    { key: "sku", header: "SKU", render: (row) => <span className="font-mono text-xs text-slate-600">{row.sku || "—"}</span> },
    { key: "barcode", header: "Barcode", render: (row) => <span className="font-mono text-xs text-slate-600">{row.barcode || "—"}</span> },
    { key: "total_variants", header: "Total Variants", align: "center", render: (row) => (row.total_variants ? <Pill tone="indigo" dot={false}>{row.total_variants} variants</Pill> : <span className="text-slate-400">No variants</span>) },
    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
    { key: "actions", header: "Actions", align: "right", render: () => <span className="text-sm font-semibold text-brand-700">View →</span> },
  ]
  return (
    <ListPage
      section="Catalog"
      title="Products"
      description="Every product of the store. Open one for its full information, variants, discounts and taxes."
      path="/api/v1/products/lists"
      withLocation={false}
      columns={columns}
      searchParam="q"
      searchPlaceholder="Search title, SKU or barcode"
      filters={[{ key: "type", label: "Type", options: [{ value: "pack", label: "Pack" }, { value: "loose", label: "Loose" }, { value: "weight", label: "By weight" }] }]}
      to={(row) => `/products/${row.id}`}
      selection={{ selected, onChange: setSelected }}
      actions={
        <Link to="/products/new">
          <Button>
            <Plus className="h-4 w-4" /> Add Product
          </Button>
        </Link>
      }
      kpis={({ rows, pagination }) => [
        { label: "Products", value: pagination?.total ?? rows.length, icon: Package },
        { label: "With variants", value: rows.filter((row) => row.total_variants > 0).length, hint: "On this page", icon: Layers, tone: "indigo" },
        { label: "Active", value: rows.filter((row) => row.status === "active").length, hint: "On this page", icon: Tag, tone: "teal" },
        { label: "Selected", value: selected.length, hint: "Rows ticked", icon: Boxes, tone: "amber" },
      ]}
      emptyText="No products yet."
    />
  )
}

export function ProductDetailPage() {
  const { id } = useParams()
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
                { label: "Discounts", value: (product.discounts || []).length, icon: Percent, tone: "amber" },
                { label: "Taxes", value: (product.taxes || []).length, icon: Percent, tone: "rose" },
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
                  ["POS / Web", `${product.is_pos_visible ? "POS" : ""}${product.is_pos_visible && product.is_web_visible ? " · " : ""}${product.is_web_visible ? "Web" : ""}` || "Hidden"],
                ]}
              />
            </DetailCard>
            <div className="grid gap-5 lg:grid-cols-2">
              <DetailCard title="Discounts" icon={Percent}>{levelBadges(product.discounts)}</DetailCard>
              <DetailCard title="Taxes" icon={Percent}>{levelBadges(product.taxes, "indigo")}</DetailCard>
            </div>
            {variants.length ? (
              <DetailCard title="Variants" icon={Layers} hint={`${variants.length} variants`}>
                <MiniTable
                  columns={[
                    { key: "id", header: "#", render: (row) => <IdChip value={row.id} prefix="" /> },
                    { key: "name", header: "Variant", render: (row) => <ProductCell product={{ title: row.name, sku: row.sku }} /> },
                    { key: "barcode", header: "Barcode", render: (row) => <span className="font-mono text-xs">{row.barcode || "—"}</span> },
                    { key: "cost_price", header: "Cost", align: "right", render: (row) => money(row.cost_price) },
                    { key: "selling_price", header: "Price", align: "right", render: (row) => <Money value={row.selling_price} /> },
                    { key: "pack", header: "Pack", render: (row) => (row.is_pack_product ? `${row.pack_size} · ${money(row.pack_selling_price)}` : "—") },
                    { key: "discounts", header: "Discounts", render: (row) => levelBadges(row.discounts) },
                    { key: "taxes", header: "Taxes", render: (row) => levelBadges(row.taxes, "indigo") },
                    { key: "status", header: "Status", render: (row) => <Badge value={row.is_active === false ? "inactive" : "active"} /> },
                  ]}
                  rows={variants}
                />
              </DetailCard>
            ) : null}
          </section>
        )
      }}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Categories

const soldAtText = (soldAt) => (soldAt?.scope === "selected" ? (soldAt.locations || []).map((loc) => loc.name).join(", ") || "Selected" : "All locations")

export function CategoriesListPage() {
  const [selected, setSelected] = useState([])
  const [adding, setAdding] = useState(false)
  const client = useQueryClient()
  const { toast } = useToast()
  const columns = [
    { key: "id", header: "Category #", render: (row) => <IdChip value={row.id} /> },
    { key: "name", header: "Name", render: (row) => <span className="font-semibold text-slate-900">{row.name}</span> },
    { key: "sold_at", header: "Sold At", render: (row) => (row.sold_at?.scope === "selected" ? <span className="flex flex-wrap gap-1">{row.sold_at.locations.map((loc) => <Pill key={loc.id} tone="sky" dot={false}><MapPin className="h-3 w-3" />{loc.name}</Pill>)}</span> : <Pill tone="emerald" dot={false}>All locations</Pill>) },
    { key: "active", header: "Active", render: (row) => <Badge value={row.status} /> },
    { key: "actions", header: "Actions", align: "right", render: () => <span className="text-sm font-semibold text-brand-700">View →</span> },
  ]
  return (
    <>
      <ListPage
        section="Catalog"
        title="Categories"
        description="Group products; each category may carry its own tax and discount and be sold at chosen locations."
        path="/api/v1/categories/lists"
        withLocation={false}
        columns={columns}
        searchParam="q"
        filters={[{ key: "isActive", label: "Active", options: ACTIVE_OPTIONS }]}
        to={(row) => `/categories/${row.id}`}
        selection={{ selected, onChange: setSelected }}
        actions={
          <Button onClick={() => setAdding(true)}>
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
        open={adding}
        onClose={() => setAdding(false)}
        title="Add Category"
        description="POST /api/v1/categories"
        submitLabel="Create category"
        initial={{ location_scope: "all" }}
        fields={[
          { key: "name", label: "Name", required: true, span: 2 },
          { key: "tax_name", label: "Tax name", placeholder: "e.g. GST" },
          { key: "tax_type", label: "Tax type", type: "select", options: [{ value: "percentage", label: "Percentage" }, { value: "fixed", label: "Fixed" }] },
          { key: "tax_value", label: "Tax value", type: "number" },
          { key: "discount_name", label: "Discount name" },
          { key: "discount_type", label: "Discount type", type: "select", options: [{ value: "percentage", label: "Percentage" }, { value: "fixed", label: "Fixed" }] },
          { key: "discount_value", label: "Discount value", type: "number" },
          { key: "location_scope", label: "Sold at", type: "select", options: [{ value: "all", label: "All locations" }, { value: "selected", label: "Selected locations" }] },
          { key: "location_ids", label: "Location numbers", placeholder: "e.g. 1, 2", hint: "Only with Selected locations" },
        ]}
        onSubmit={async (values) => {
          const body = { name: values.name, location_scope: values.location_scope || "all" }
          if (values.tax_type && values.tax_value !== "" && values.tax_value != null) Object.assign(body, { tax_name: values.tax_name || null, tax_type: values.tax_type, tax_value: Number(values.tax_value) })
          if (values.discount_type && values.discount_value !== "" && values.discount_value != null) Object.assign(body, { discount_name: values.discount_name || null, discount_type: values.discount_type, discount_value: Number(values.discount_value) })
          if (body.location_scope === "selected") body.location_ids = String(values.location_ids || "").split(",").map((part) => Number(part.trim())).filter(Boolean)
          await apiPost("/api/v1/categories", body, { auth: true })
          toast("Category created")
          await client.invalidateQueries({ queryKey: ["api", "/api/v1/categories/lists"] })
        }}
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

const stockLines = (product) => (product.variants?.length ? product.variants : [{ ...product, name: null, stock: product.stock || [] }])
const worstStatus = (lines) => {
  const all = lines.flatMap((line) => (line.stock || []).map((stock) => stock.stock_status))
  return all.includes("out") || all.includes("critical") ? "critical" : all.includes("low") || all.includes("warning") ? "low" : all.length ? "ok" : "none"
}
const totalQty = (lines) => lines.reduce((sum, line) => sum + Number(line.total_qty ?? (line.stock || []).reduce((s, x) => s + Number(x.qty || 0), 0)), 0)
const nearestExpiry = (lines) => lines.flatMap((line) => (line.stock || []).map((stock) => stock.nearest_expiry_date)).filter(Boolean).sort()[0] || null

export function StockListPage() {
  const columns = [
    { key: "product", header: "Product", render: (row) => <ProductCell product={row.product} /> },
    { key: "variants", header: "Variants", align: "center", render: (row) => row.product.variants?.length || "—" },
    { key: "locations", header: "Locations", render: (row) => [...new Set(stockLines(row.product).flatMap((line) => (line.stock || []).map((stock) => stock.location?.name)))].filter(Boolean).join(", ") || "—" },
    { key: "qty", header: "In stock", align: "right", render: (row) => <span className="font-bold tabular-nums">{qty(totalQty(stockLines(row.product)))} {row.product.unit}</span> },
    { key: "expiry", header: "Nearest expiry", render: (row) => <DateCell value={nearestExpiry(stockLines(row.product))} dateOnly /> },
    { key: "status", header: "Status", render: (row) => <Badge value={worstStatus(stockLines(row.product))} /> },
    { key: "actions", header: "Actions", align: "right", render: () => <span className="text-sm font-semibold text-brand-700">View →</span> },
  ]
  return (
    <ListPage
      section="Catalog"
      title="Stock"
      description="What is in stock at each location, per product and variant, with lots and expiry dates."
      path="/api/v1/products/stock"
      columns={columns}
      rowKey={(row) => row.product.id}
      searchParam="q"
      to={(row) => `/stock/${row.product.id}`}
      kpis={({ rows, pagination }) => [
        { label: "Products", value: pagination?.total ?? rows.length, icon: Warehouse },
        { label: "Low / critical", value: rows.filter((row) => worstStatus(stockLines(row.product)) !== "ok").length, hint: "On this page", icon: AlertTriangle, tone: "rose" },
        { label: "Expiring soon", value: rows.filter((row) => { const date = nearestExpiry(stockLines(row.product)); return date && new Date(date) - Date.now() < 30 * 86400000 }).length, hint: "Within 30 days", icon: AlertTriangle, tone: "amber" },
        { label: "Variants", value: rows.reduce((sum, row) => sum + (row.product.variants?.length || 0), 0), icon: Layers, tone: "indigo" },
      ]}
    />
  )
}

export function StockDetailPage() {
  const { id } = useParams()
  const { row, isPending, error, notFound } = useRowFromList("/api/v1/products/stock", id, {}, (entry) => entry.product?.id)
  const found = row || null
  return (
    <DetailState query={{ isPending, error: error || (notFound && !found ? new Error("Product not found in stock") : null), data: { data: found } }}>
      {(data) => {
        const product = data.product || data
        const lines = stockLines(product)
        return (
          <section className="space-y-5">
            <PageHeader back={<BackLink to="/stock" label="Stock" />} section={`Product #${product.id}`} title={product.title} description={`${product.sku || ""} · ${product.unit || ""}`} actions={<Badge value={worstStatus(lines)} />} />
            {lines.map((line) => (
              <DetailCard key={line.id ?? "product"} title={line.name ? `${line.name}` : "Stock"} hint={line.sku} icon={Warehouse}>
                <MiniTable
                  rowKey={(stock) => stock.location?.id}
                  columns={[
                    { key: "location", header: "Location", render: (stock) => stock.location?.name },
                    { key: "qty", header: "Qty", align: "right", render: (stock) => <span className="font-bold">{qty(stock.qty)}</span> },
                    { key: "packs", header: "Packs + loose", render: (stock) => (stock.pack_size ? `${stock.number_of_packs} × ${stock.pack_size} + ${stock.loose_items}` : "—") },
                    { key: "threshold", header: "Low at", render: (stock) => `${stock.low_stock_threshold ?? "—"} ${stock.low_stock_unit || ""}` },
                    { key: "status", header: "Status", render: (stock) => <Badge value={stock.stock_status} /> },
                    { key: "lots", header: "Lots", render: (stock) => <span className="flex flex-wrap gap-1">{(stock.lots || []).map((lot) => <Pill key={lot.id} tone={lot.expiry_status === "critical" || lot.expiry_status === "expired" ? "rose" : lot.expiry_status === "warning" ? "amber" : "zinc"} dot={false}>Lot {lot.id} · {qty(lot.qty)}{lot.expiry_date ? ` · ${lot.expiry_date}` : ""}</Pill>)}</span> },
                  ]}
                  rows={line.stock || []}
                  empty="No stock held."
                />
              </DetailCard>
            ))}
          </section>
        )
      }}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Weighted products

export function WeightedListPage() {
  const columns = [
    { key: "product", header: "Product", render: (row) => <ProductCell product={{ title: row.title, sku: row.sku, variant: row.variant }} /> },
    { key: "category", header: "Category", render: (row) => (row.category ? <Pill tone="teal" dot={false}>{row.category.name}</Pill> : "—") },
    { key: "price", header: "Price", align: "right", render: (row) => <span><Money value={row.price} /> <span className="text-xs text-slate-500">/ {row.unit}</span></span> },
    { key: "cost", header: "Cost", align: "right", render: (row) => (row.cost_price == null ? "—" : <span>{money(row.cost_price)} <span className="text-xs text-slate-500">/ {row.unit}</span></span>) },
    { key: "actions", header: "Actions", align: "right", render: () => <span className="text-sm font-semibold text-brand-700">View →</span> },
  ]
  return (
    <ListPage
      section="Catalog"
      title="Weighted Products"
      description="Products and variants sold by weight, with their price and cost per unit."
      path="/api/v1/products/weighted"
      columns={columns}
      rowKey={(row) => `${row.id}-${row.variant?.id ?? 0}`}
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

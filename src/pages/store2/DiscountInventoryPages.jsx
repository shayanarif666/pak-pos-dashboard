import { useState } from "react"
import { useAuth } from "../../auth/AuthContext.jsx"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, BadgePercent, Boxes, Gift, Layers, MapPin, Package, Plus, Truck, User } from "lucide-react"
import { ListPage } from "../../ui/ListPage.jsx"
import { PageHeader, StatCards } from "../../ui/PageHeader.jsx"
import { Tabs, useTabParam } from "../../ui/Tabs.jsx"
import { Button } from "../../ui/Button.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { ExportButton } from "../../ui/ExportButton.jsx"
import { useApiOne } from "../../lib/apiList.js"
import { rowsToTables } from "../../lib/exportFile.js"
import { RowActions, actionsColumn } from "../../ui/RowActions.jsx"
import { BackLink, DetailCard, DetailState, KeyValues, MiniTable } from "../../ui/Detail.jsx"
import { Badge, DateCell, IdChip, Pill, PersonCell, ProductCell, dateTime, money, qty, useRowFromList } from "../../ui/cells.jsx"
import { Spinner } from "../../ui/Spinner.jsx"
import { LOCATIONS_FILTER, useBulkPatch, useRemove } from "./common.jsx"
import { DISCOUNT_KINDS } from "./DiscountFormPage.jsx"

// ---------------------------------------------------------------- Discounts (one tab: order, bulk, bundle)

const valueText = (type, value) => (type === "fixed" ? money(value) : `${value}%`)
const windowText = (row) => (row.start_at || row.end_at ? `${row.start_at ? new Date(row.start_at).toLocaleDateString() : "…"} → ${row.end_at ? new Date(row.end_at).toLocaleDateString() : "…"}` : "Always")
const rewardText = (reward) =>
  reward?.type === "free_item" ? `Free: ${(reward.items || []).map((item) => `${item.qty} × ${item.product?.variant ? `${item.product.title} ${item.product.variant.name}` : item.product?.title}`).join(", ")}` : reward ? `${valueText(reward.type, reward.value)} off` : "—"
const API_OF = { order: "/api/v1/discounts", bulk: "/api/v1/bulk-discounts", bundle: "/api/v1/bundle-discounts" }

/** Add Discount: a menu of the three kinds, each opening its own form. */
function AddDiscountMenu() {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
      <Button onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-haspopup="menu">
        <Plus className="h-4 w-4" /> Add Discount
      </Button>
      {open ? (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_32px_-12px_rgba(16,24,40,0.25)]">
          {Object.entries(DISCOUNT_KINDS).map(([key, kind]) => {
            const Icon = kind.icon
            return (
              <Link key={key} role="menuitem" to={`/discounts/new/${key}`} onClick={() => setOpen(false)} className="flex items-start gap-3 rounded-lg px-3 py-2.5 hover:bg-brand-50">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900">{kind.label}</span>
                  <span className="block text-xs text-slate-500">{kind.about}</span>
                </span>
              </Link>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

export function DiscountsPage() {
  const navigate = useNavigate()
  const remove = useRemove()
  const patch = useBulkPatch()
  const [active, setActive] = useState("")
  const [editing, setEditing] = useState(null)
  const query = useApiOne("/api/v1/discounts/lists", active ? { active } : {})
  const data = query.data?.data || { discounts: [], bulk_discounts: [], bundle_discounts: [] }
  const tabs = [
    ["discounts", "Order discounts", data.discounts.length],
    ["bulk", "Bulk discounts", data.bulk_discounts.length],
    ["bundle", "Bundle discounts", data.bundle_discounts.length],
  ]
  const [tab, setTab] = useTabParam(tabs)
  const actions = (type, row) => (
    <RowActions
      onView={() => navigate(`/discounts/${type}/${row.id}`, { state: { row } })}
      // A bulk discount opens its full form (tiers, dates…); order and bundle keep the quick edit.
      onEdit={() => (type === "bulk" ? navigate(`/discounts/edit/bulk/${row.id}`) : setEditing({ type, row }))}
      onDelete={() => remove(`${API_OF[type]}/${row.id}`, `${type} discount #${row.id}`)}
    />
  )

  return (
    <section className="space-y-5">
      <PageHeader
        section="Discounts"
        title="Discounts"
        description="Order discounts, bulk (buy more, pay less) and bundle (buy together, get a reward) discounts in one place."
        actions={
          <>
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
              {[["", "All"], ["true", "Live"], ["false", "Not live"]].map(([value, label]) => (
                <button key={label} type="button" onClick={() => setActive(value)} className={["rounded-md px-3 py-1.5 text-sm font-medium transition", active === value ? "bg-brand-700 text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"].join(" ")}>
                  {label}
                </button>
              ))}
            </div>
            <ExportButton name="discounts" getTables={() => [...rowsToTables("Order discounts", data.discounts), ...rowsToTables("Bulk discounts", data.bulk_discounts), ...rowsToTables("Bundle discounts", data.bundle_discounts)]} />
            <AddDiscountMenu />
          </>
        }
      />
      <StatCards
        items={[
          { label: "Order discounts", value: data.discounts.length, icon: BadgePercent },
          { label: "Bulk discounts", value: data.bulk_discounts.length, icon: Layers, tone: "sky" },
          { label: "Bundle discounts", value: data.bundle_discounts.length, icon: Gift, tone: "violet" },
          { label: "Active", value: [...data.discounts, ...data.bulk_discounts, ...data.bundle_discounts].filter((row) => row.is_active).length, icon: Boxes, tone: "amber" },
        ]}
      />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {query.isPending ? (
        <div className="flex justify-center py-16"><Spinner /></div>
      ) : (
        <DetailCard bodyClassName="p-5">
          {tab === "discounts" ? (
            <MiniTable
              onRowClick={(row) => navigate(`/discounts/order/${row.id}`, { state: { row } })}
              columns={[
                { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
                { key: "name", header: "Name", render: (row) => <span className="font-semibold">{row.name}</span> },
                { key: "type", header: "Type", render: (row) => <Pill tone={row.discount_type === "fixed" ? "amber" : "emerald"} dot={false}>{row.discount_type}</Pill> },
                { key: "value", header: "Value", align: "right", render: (row) => <span className="font-bold">{valueText(row.discount_type, row.discount_value)}</span> },
                { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
                { key: "actions", header: "Actions", align: "right", render: (row) => actions("order", row) },
              ]}
              rows={data.discounts}
              empty="No order discounts."
            />
          ) : tab === "bulk" ? (
            <MiniTable
              onRowClick={(row) => navigate(`/discounts/bulk/${row.id}`, { state: { row } })}
              columns={[
                { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
                { key: "name", header: "Name", render: (row) => <span className="font-semibold">{row.name}</span> },
                { key: "product", header: "Product", render: (row) => <ProductCell product={row.product} /> },
                { key: "tiers", header: "Tiers", render: (row) => <span className="flex flex-wrap gap-1">{(row.tiers || []).map((tier, index) => <Pill key={index} tone="sky" dot={false}>{tier.min_qty}+ → {valueText(tier.discount_type, tier.discount_value)}</Pill>)}</span> },
                { key: "window", header: "When", render: (row) => windowText(row) },
                { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
                { key: "actions", header: "Actions", align: "right", render: (row) => actions("bulk", row) },
              ]}
              rows={data.bulk_discounts}
              empty="No bulk discounts."
            />
          ) : (
            <MiniTable
              onRowClick={(row) => navigate(`/discounts/bundle/${row.id}`, { state: { row } })}
              columns={[
                { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
                { key: "name", header: "Name", render: (row) => <span className="font-semibold">{row.name}</span> },
                { key: "products", header: "Buy", render: (row) => <span className="flex flex-wrap gap-1">{(row.products || []).map((product, index) => <Pill key={index} tone="indigo" dot={false}>{product.qty} × {product.title}{product.variant ? ` ${product.variant.name}` : ""}</Pill>)}</span> },
                { key: "reward", header: "Get", render: (row) => <Pill tone="violet">{rewardText(row.reward)}</Pill> },
                { key: "window", header: "When", render: (row) => windowText(row) },
                { key: "status", header: "Status", render: (row) => <Badge value={row.is_active ? "active" : "inactive"} /> },
                { key: "actions", header: "Actions", align: "right", render: (row) => actions("bundle", row) },
              ]}
              rows={data.bundle_discounts}
              empty="No bundle discounts."
            />
          )}
        </DetailCard>
      )}
      <FormModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Edit ${editing?.type} discount #${editing?.row.id ?? ""}`}
        description="Change the discount's name, value or status."
        submitLabel="Save changes"
        initial={editing ? { name: editing.row.name, discount_type: editing.row.discount_type, discount_value: editing.row.discount_value, is_active: Boolean(editing.row.is_active) } : {}}
        fields={[
          { key: "name", label: "Name", required: true, span: 2 },
          ...(editing?.type === "order"
            ? [
                { key: "discount_type", label: "Type", type: "select", options: [{ value: "percentage", label: "Percentage" }, { value: "fixed", label: "Fixed" }] },
                { key: "discount_value", label: "Value", type: "number" },
              ]
            : []),
          { key: "is_active", label: "Active", type: "switch" },
        ]}
        onSubmit={(values) => {
          const body = { name: values.name, is_active: Boolean(values.is_active) }
          if (editing.type === "order") Object.assign(body, { discount_type: values.discount_type, discount_value: Number(values.discount_value) })
          return patch(`${API_OF[editing.type]}/bulk`, { id: editing.row.id, ...body }, "Discount updated")
        }}
      />
    </section>
  )
}

export function DiscountDetailPage() {
  const { type, id } = useParams()
  const query = useApiOne("/api/v1/discounts/lists")
  const key = type === "bulk" ? "bulk_discounts" : type === "bundle" ? "bundle_discounts" : "discounts"
  const row = (query.data?.data?.[key] || []).find((entry) => String(entry.id) === String(id))
  return (
    <DetailState query={{ ...query, error: query.error || (!query.isPending && !row ? new Error("Discount not found") : null), data: { data: row } }}>
      {(discount) => (
        <section className="space-y-5">
          <PageHeader back={<BackLink to={`/discounts?tab=${type === "order" ? "discounts" : type}`} label="Discounts" />} section={`${type} discount #${discount.id}`} title={discount.name} description={windowText(discount)} actions={<Badge value={discount.is_active ? "active" : "inactive"} />} />
          <DetailCard title="Discount" icon={BadgePercent}>
            <KeyValues
              items={[
                ["Name", discount.name],
                ...(type === "order" ? [["Type", discount.discount_type], ["Value", valueText(discount.discount_type, discount.discount_value)]] : []),
                ...(type === "bulk" ? [["Product", discount.product ? `${discount.product.title}${discount.product.variant ? ` - ${discount.product.variant.name}` : ""}` : null], ["Sold as", discount.sale_unit]] : []),
                ...(type === "bundle" ? [["Reward", rewardText(discount.reward)]] : []),
                ["Starts", discount.start_at ? dateTime(discount.start_at) : "Now"],
                ["Ends", discount.end_at ? dateTime(discount.end_at) : "Never"],
                ["Created by", discount.staff?.name],
              ]}
            />
          </DetailCard>
          {type === "bulk" ? (
            <DetailCard title="Tiers" icon={Layers}>
              <MiniTable rowKey={(row, index) => index} columns={[{ key: "min_qty", header: "From qty", render: (row) => `${row.min_qty}+` }, { key: "discount_type", header: "Type" }, { key: "discount_value", header: "Off per unit", align: "right", render: (row) => valueText(row.discount_type, row.discount_value) }]} rows={discount.tiers} />
            </DetailCard>
          ) : null}
          {type === "bundle" ? (
            <DetailCard title="Products to buy" icon={Package}>
              <MiniTable rowKey={(row, index) => index} columns={[{ key: "product", header: "Product", render: (row) => <ProductCell product={row} /> }, { key: "barcode", header: "Barcode", render: (row) => <span className="font-mono text-xs">{row.variant?.barcode || row.barcode || "—"}</span> }, { key: "qty", header: "Qty", align: "center" }, { key: "sale_unit", header: "Unit" }]} rows={discount.products} />
            </DetailCard>
          ) : null}
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Stock movements

const MOVEMENT_TYPES = ["stock_in", "stock_out", "adjustment", "sale", "refund", "transfer_out", "transfer_in", "custom_sale"].map((value) => ({ value, label: value.replaceAll("_", " ") }))
const MOVEMENT_REASONS = ["purchase", "opening_balance", "return_to_supplier", "customer_return", "waste", "damage", "expiry", "theft", "count", "sale", "refund", "sync", "transfer", "custom_sale", "other"].map((value) => ({ value, label: value.replaceAll("_", " ") }))

// What a manual movement can be changed to (PATCH /stock-movements/bulk): its type and the reasons of each type.
const EDIT_TYPES = [
  { value: "stock_in", label: "Stock in" },
  { value: "stock_out", label: "Stock out" },
  { value: "adjustment", label: "Adjustment (count)" },
]
const EDIT_REASONS = {
  stock_in: ["purchase", "customer_return", "other"],
  stock_out: ["damage", "expiry", "waste", "theft", "return_to_supplier", "other"],
  adjustment: ["count", "other"],
}
const reasonOptions = (type, current) => {
  const list = EDIT_REASONS[type] || []
  // Keep the saved reason shown (e.g. opening_balance) even when it is not one to pick.
  const values = current && !list.includes(current) ? [current, ...list] : list
  return values.map((value) => ({ value, label: value.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase()) }))
}
const EDITABLE_MOVEMENTS = new Set(["stock_in", "stock_out", "adjustment"])

export function MovementsListPage() {
  const navigate = useNavigate()
  const remove = useRemove()
  const patch = useBulkPatch()
  const [editing, setEditing] = useState(null)
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "created_at", header: "Date", render: (row) => <DateCell value={row.created_at} /> },
    { key: "product", header: "Product", render: (row) => <ProductCell product={{ ...row.product, variant: row.variant }} sku={row.variant?.sku || row.product?.sku} image={row.variant?.image || row.product?.image || null} /> },
    { key: "type", header: "Type", render: (row) => <Badge value={row.movement_type} /> },
    { key: "reason", header: "Reason", render: (row) => <span className="capitalize text-slate-700">{String(row.reason || "—").replaceAll("_", " ")}</span> },
    { key: "qty", header: "Qty", align: "right", render: (row) => <span className={["inline-flex items-center gap-1 font-bold", Number(row.qty) < 0 ? "text-rose-700" : "text-emerald-700"].join(" ")}>{Number(row.qty) < 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownLeft className="h-3.5 w-3.5" />}{qty(row.qty)}</span> },
    { key: "location", header: "Location", render: (row) => row.location?.name || "—" },
    { key: "staff", header: "Staff", render: (row) => <PersonCell person={row.staff} /> },
    actionsColumn((row) => ({
      onView: () => navigate(`/movements/${row.id}`, { state: { row } }),
      // Sales, refunds and transfers come from their own records and are not edited here.
      onEdit: EDITABLE_MOVEMENTS.has(row.movement_type) ? () => setEditing(row) : null,
      onDelete: ["stock_in", "stock_out", "adjustment"].includes(row.movement_type) ? () => remove(`/api/v1/stock-movements/${row.id}`, `movement #${row.id}`) : null,
    })),
  ]
  const editType = editing?.movement_type
  return (
    <>
    <ListPage
      section="Inventories"
      title="Stock Movements"
      description="Every change to stock: stock in, losses, counts, sales, refunds and transfers."
      path="/api/v1/stock-movements"
      columns={columns}
      search={{ param: "q", placeholder: "Product, SKU, barcode or note" }}
      filters={[LOCATIONS_FILTER, { key: "type", label: "Type", type: "multi", options: MOVEMENT_TYPES }, { key: "reason", label: "Reason", type: "multi", options: MOVEMENT_REASONS }]}
      dateRange
      exportName="stock-movements"
      to={(row) => `/movements/${row.id}`}
      actions={<Link to="/movements/new"><Button><Plus className="h-4 w-4" /> Add Movement</Button></Link>}
      kpis={({ rows, pagination }) => [
        { label: "Movements", value: pagination?.total ?? rows.length, icon: ArrowLeftRight },
        { label: "Stock in", value: qty(rows.filter((row) => Number(row.qty) > 0).reduce((sum, row) => sum + Number(row.qty), 0)), hint: "Units on this page", icon: ArrowDownLeft, tone: "teal" },
        { label: "Stock out", value: qty(Math.abs(rows.filter((row) => Number(row.qty) < 0).reduce((sum, row) => sum + Number(row.qty), 0))), hint: "Units on this page", icon: ArrowUpRight, tone: "rose" },
        { label: "Adjustments", value: rows.filter((row) => row.movement_type === "adjustment").length, icon: Boxes, tone: "amber" },
      ]}
    />
    <FormModal
      open={Boolean(editing)}
      onClose={() => setEditing(null)}
      title={`Edit movement #${editing?.id ?? ""}`}
      description={[`${editing?.product?.title || ""}${editing?.variant ? ` - ${editing.variant.name}` : ""}`, editing?.location?.name].filter(Boolean).join(" · ")}
      submitLabel="Save movement"
      initial={
        editing
          ? {
              movement_type: editType,
              reason_stock_in: editType === "stock_in" ? editing.reason : EDIT_REASONS.stock_in[0],
              reason_stock_out: editType === "stock_out" ? editing.reason : EDIT_REASONS.stock_out[0],
              reason_adjustment: editType === "adjustment" ? editing.reason : EDIT_REASONS.adjustment[0],
              // In / out show the amount moved; an adjustment keeps its + / − sign.
              qty: String(editType === "adjustment" ? Number(editing.qty) : Math.abs(Number(editing.qty))),
              reason_note: editing.reason_note || "",
            }
          : {}
      }
      fields={[
        { key: "movement_type", label: "Type", type: "select", required: true, options: EDIT_TYPES },
        { key: "reason_stock_in", label: "Reason", type: "select", required: true, options: reasonOptions("stock_in", editType === "stock_in" ? editing?.reason : null), showIf: (values) => values.movement_type === "stock_in" },
        { key: "reason_stock_out", label: "Reason", type: "select", required: true, options: reasonOptions("stock_out", editType === "stock_out" ? editing?.reason : null), showIf: (values) => values.movement_type === "stock_out" },
        { key: "reason_adjustment", label: "Reason", type: "select", required: true, options: reasonOptions("adjustment", editType === "adjustment" ? editing?.reason : null), showIf: (values) => values.movement_type === "adjustment" },
        { key: "qty", label: "Qty (units)", type: "number", required: true, hint: "Stock in / out: the amount moved. Adjustment: + adds, − takes away." },
        { key: "reason_note", label: "Note", placeholder: "e.g. Bill #4521 was 12, not 10" },
      ]}
      onSubmit={(values) => {
        const type = values.movement_type
        const reason = values[`reason_${type}`]
        const amount = Number(values.qty)
        if (values.qty === "" || Number.isNaN(amount)) throw new Error("Enter a quantity")
        if (type !== "adjustment" && amount <= 0) throw new Error("A stock in / out moves more than 0")
        if (type === "adjustment" && amount === 0) throw new Error("An adjustment cannot be 0")
        const before = type === "adjustment" ? Number(editing.qty) : Math.abs(Number(editing.qty))
        const row = { id: editing.id }
        if (type !== editType) row.movement_type = type
        if (type !== editType || reason !== editing.reason) row.reason = reason
        // A new type moves the stock the other way, so the qty goes with it.
        if (type !== editType || amount !== before) row.stock = [{ qty: amount }]
        if ((values.reason_note || "") !== (editing.reason_note || "")) row.reason_note = values.reason_note.trim() || null
        if (Object.keys(row).length === 1) throw new Error("Nothing changed")
        return patch("/api/v1/stock-movements/bulk", row, "Movement updated")
      }}
    />
    </>
  )
}

export function MovementDetailPage() {
  const { id } = useParams()
  const { row, isPending, error, notFound } = useRowFromList("/api/v1/stock-movements", id)
  return (
    <DetailState query={{ isPending, error: error || (notFound ? new Error("Movement not found") : null), data: { data: row } }}>
      {(move) => (
        <section className="space-y-5">
          <PageHeader back={<BackLink to="/movements" label="Stock Movements" />} section={`Movement #${move.id}`} title={`${move.product?.title || ""}${move.variant ? ` - ${move.variant.name}` : ""}`} description={dateTime(move.created_at)} actions={<Badge value={move.movement_type} />} />
          <DetailCard title="Movement" icon={ArrowLeftRight}>
            <KeyValues items={[["Type", move.movement_type], ["Reason", move.reason], ["Note", move.reason_note], ["Qty", qty(move.qty)], ["Location", move.location?.name], ["Staff", move.staff?.name], ["Supplier", move.supplier?.name], ["Stock #", move.lot ? `#${move.lot.id}${move.lot.expiry_date ? ` · expires ${move.lot.expiry_date}` : ""}` : null], ["Product SKU", move.variant?.sku || move.product?.sku], ["Barcode", move.variant?.barcode || move.product?.barcode]]} />
          </DetailCard>
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Stock transfers

const TRANSFER_STATUS = ["pending", "on_the_way", "completed", "cancelled"].map((value) => ({ value, label: value.replaceAll("_", " ") }))

export function TransfersListPage() {
  const navigate = useNavigate()
  const remove = useRemove()
  // Making, changing and deleting a transfer is the store admin's (the API refuses a manager).
  const { user } = useAuth()
  const isAdmin = user?.role === "store_admin"
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "created_at", header: "Date", render: (row) => <DateCell value={row.created_at} /> },
    { key: "from", header: "From", render: (row) => <span className="inline-flex items-center gap-1 font-semibold"><MapPin className="h-3.5 w-3.5 text-slate-400" />{row.from_location?.name}</span> },
    { key: "to", header: "To", render: (row) => <span className="flex flex-wrap gap-1">{(row.destinations || []).map((dest) => <Pill key={dest.to_location?.id} tone="sky" dot={false}>{dest.to_location?.name}</Pill>)}</span> },
    { key: "items", header: "Items", align: "center", render: (row) => (row.destinations || []).reduce((sum, dest) => sum + (dest.products || []).length, 0) },
    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
    { key: "staff", header: "Staff", render: (row) => <PersonCell person={row.staff} /> },
    actionsColumn((row) => ({
      onView: () => navigate(`/transfers/${row.id}`, { state: { row } }),
      onEdit: isAdmin && (row.status === "pending" || row.status === "on_the_way") ? () => navigate(`/transfers/${row.id}/edit`) : null,
      onDelete: isAdmin && row.status !== "completed" ? () => remove(`/api/v1/stock-transfers/${row.id}`, `transfer #${row.id}`) : null,
    })),
  ]
  return (
    <ListPage
      section="Inventories"
      title="Stock Transfers"
      description="Stock sent from one location to others, and what arrived."
      path="/api/v1/stock-transfers"
      columns={columns}
      search={{ param: "q", placeholder: "Product, branch, note or #" }}
      filters={[LOCATIONS_FILTER, { key: "status", label: "Status", type: "multi", options: TRANSFER_STATUS }]}
      dateRange
      exportName="stock-transfers"
      to={(row) => `/transfers/${row.id}`}
      actions={isAdmin ? <Link to="/transfers/new"><Button><Plus className="h-4 w-4" /> New Transfer</Button></Link> : null}
      kpis={({ rows, pagination }) => [
        { label: "Transfers", value: pagination?.total ?? rows.length, icon: Truck },
        { label: "On the way", value: rows.filter((row) => row.status === "on_the_way").length, icon: Truck, tone: "amber" },
        { label: "Completed", value: rows.filter((row) => row.status === "completed").length, icon: Boxes, tone: "teal" },
        { label: "Cancelled", value: rows.filter((row) => row.status === "cancelled").length, icon: Boxes, tone: "rose" },
      ]}
    />
  )
}

export function TransferDetailPage() {
  const { id } = useParams()
  const { row, isPending, error, notFound } = useRowFromList("/api/v1/stock-transfers", id)
  return (
    <DetailState query={{ isPending, error: error || (notFound ? new Error("Transfer not found") : null), data: { data: row } }}>
      {(transfer) => (
        <section className="space-y-5">
          <PageHeader back={<BackLink to="/transfers" label="Stock Transfers" />} section={`Transfer #${transfer.id}`} title={`From ${transfer.from_location?.name}`} description={`${dateTime(transfer.created_at)}${transfer.note ? ` · ${transfer.note}` : ""}`} actions={<Badge value={transfer.status} />} />
          <DetailCard title="Transfer" icon={User}>
            <KeyValues items={[["From", transfer.from_location?.name], ["Staff", transfer.staff?.name], ["Status", transfer.status], ["Note", transfer.note]]} />
          </DetailCard>
          {(transfer.destinations || []).map((dest) => (
            <DetailCard key={dest.to_location?.id} title={`To ${dest.to_location?.name}`} icon={MapPin} actions={<Badge value={dest.status} />}>
              <MiniTable
                rowKey={(row, index) => index}
                columns={[
                  { key: "product", header: "Product", render: (row) => <ProductCell product={row.product} /> },
                  { key: "qty", header: "Sent", align: "right", render: (row) => qty(row.qty) },
                  { key: "received_qty", header: "Received", align: "right", render: (row) => (row.received_qty == null ? "—" : qty(row.received_qty)) },
                  { key: "loss", header: "Loss note", render: (row) => row.loss_reason_note || "—" },
                  { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
                ]}
                rows={dest.products}
              />
            </DetailCard>
          ))}
        </section>
      )}
    </DetailState>
  )
}

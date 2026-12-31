import { useState } from "react"
import { useAuth } from "../../auth/AuthContext.jsx"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, BadgePercent, Boxes, Layers, Package, Plus, Truck } from "lucide-react"
import { ListPage } from "../../ui/ListPage.jsx"
import { PageHeader } from "../../ui/PageHeader.jsx"
import { Button } from "../../ui/Button.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { LocationText } from "../../ui/LocationText.jsx"
import { TransferDetailModal } from "../../features/inventory/TransferDetailModal.jsx"
import { TransferStatusMenu, hasArrivals, isOpenTransfer } from "../../features/inventory/TransferStatusMenu.jsx"
import { useApiList, useApiOne } from "../../lib/apiList.js"
import { actionsColumn } from "../../ui/RowActions.jsx"
import { BackLink, DetailCard, DetailState, KeyValues, MiniTable } from "../../ui/Detail.jsx"
import { Badge, DateCell, IdChip, PersonCell, ProductCell, dateTime, qty, useRowFromList } from "../../ui/cells.jsx"
import { prettyStatus } from "../../ui/Pill.jsx"
import { unitText } from "../../ui/unitText.js"
import { LOCATIONS_FILTER, useBulkPatch, useRemove } from "./common.jsx"
import { rewardText, valueText } from "./discountText.js"

// ---------------------------------------------------------------- Discount detail (the list: DiscountsPage.jsx)

const windowText = (row) => (row.start_at || row.end_at ? `${row.start_at ? new Date(row.start_at).toLocaleDateString() : "…"} → ${row.end_at ? new Date(row.end_at).toLocaleDateString() : "…"}` : "Always")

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
                ...(type === "order" ? [["Type", prettyStatus(discount.discount_type)], ["Value", valueText(discount.discount_type, discount.discount_value)]] : []),
                ...(type === "bulk" ? [["Product", discount.product ? `${discount.product.title}${discount.product.variant ? ` - ${discount.product.variant.name}` : ""}` : null], ["Sold as", prettyStatus(discount.sale_unit)]] : []),
                ...(type === "bundle" ? [["Reward", rewardText(discount.reward)]] : []),
                ["Starts", discount.start_at ? dateTime(discount.start_at) : "Now"],
                ["Ends", discount.end_at ? dateTime(discount.end_at) : "Never"],
                ["Created by", discount.staff?.name],
              ]}
            />
          </DetailCard>
          {type === "bulk" ? (
            <DetailCard title="Tiers" icon={Layers}>
              <MiniTable rowKey={(row, index) => index} columns={[{ key: "min_qty", header: "From qty", render: (row) => `${row.min_qty}+` }, { key: "discount_type", header: "Type", render: (row) => prettyStatus(row.discount_type) }, { key: "discount_value", header: "Off the total", align: "right", render: (row) => valueText(row.discount_type, row.discount_value) }]} rows={discount.tiers} />
            </DetailCard>
          ) : null}
          {type === "bundle" ? (
            <DetailCard title="Products to buy" icon={Package}>
              <MiniTable rowKey={(row, index) => index} columns={[{ key: "product", header: "Product", render: (row) => <ProductCell product={row} /> }, { key: "barcode", header: "Barcode", render: (row) => <span className="font-mono text-xs">{row.variant?.barcode || row.barcode || "—"}</span> }, { key: "qty", header: "Qty", align: "center" }, { key: "sale_unit", header: "Unit", render: (row) => prettyStatus(row.sale_unit) || "—" }]} rows={discount.products} />
            </DetailCard>
          ) : null}
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Stock movements

const MOVEMENT_TYPES = ["stock_in", "stock_out", "adjustment", "sale", "refund", "transfer_out", "transfer_in", "custom_sale"].map((value) => ({ value, label: prettyStatus(value) }))
const MOVEMENT_REASONS = ["purchase", "opening_balance", "return_to_supplier", "customer_return", "waste", "damage", "expiry", "theft", "count", "sale", "refund", "sync", "transfer", "custom_sale", "other"].map((value) => ({ value, label: prettyStatus(value) }))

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
    { key: "staff", header: "Staff", render: (row) => <PersonCell person={row.staff} avatar={false} /> },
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
      title="Stock movements"
      description="Every change to stock: stock in, losses, counts, sales, refunds and transfers."
      path="/api/v1/stock-movements"
      columns={columns}
      search={{ param: "q", placeholder: "Product, SKU, barcode or note" }}
      filters={[LOCATIONS_FILTER, { key: "type", label: "Type", type: "multi", options: MOVEMENT_TYPES }, { key: "reason", label: "Reason", type: "multi", options: MOVEMENT_REASONS }]}
      dateRange
      exportName="stock-movements"
      to={(row) => `/movements/${row.id}`}
      actions={<Link to="/movements/new"><Button><Plus className="h-4 w-4" /> Add Movement</Button></Link>}
      totals
      kpis={({ summary }) => [
        { label: "Movements", value: qty(summary?.total ?? 0), icon: ArrowLeftRight },
        { label: "Stock in", value: qty(summary?.stock_in ?? 0), hint: "Units", icon: ArrowDownLeft, tone: "teal" },
        { label: "Stock out", value: qty(summary?.stock_out ?? 0), hint: "Units", icon: ArrowUpRight, tone: "rose" },
        { label: "Adjustments", value: qty(summary?.adjustments ?? 0), hint: "Counts and corrections", icon: Boxes, tone: "amber" },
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
          <PageHeader back={<BackLink to="/movements" label="Stock movements" />} section={`Movement #${move.id}`} title={`${move.product?.title || ""}${move.variant ? ` - ${move.variant.name}` : ""}`} description={dateTime(move.created_at)} actions={<Badge value={move.movement_type} />} />
          <DetailCard title="Movement" icon={ArrowLeftRight}>
            <KeyValues items={[["Type", prettyStatus(move.movement_type)], ["Reason", prettyStatus(move.reason)], ["Note", move.reason_note], ["Qty", unitText(move.qty, move.product?.unit)], ["Location", move.location?.name], ["Staff", move.staff?.name], ["Supplier", move.supplier?.name], ["Stock #", move.lot ? `#${move.lot.id}${move.lot.expiry_date ? ` · expires ${move.lot.expiry_date}` : ""}` : null], ["Product SKU", move.variant?.sku || move.product?.sku], ["Barcode", move.variant?.barcode || move.product?.barcode]]} />
          </DetailCard>
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Stock transfers

const TRANSFER_STATUS = ["pending", "on_the_way", "completed", "cancelled"].map((value) => ({ value, label: prettyStatus(value) }))

/** Stock Transfers; /transfers/:id opens the list with that transfer's details over it. */
export function TransfersListPage() {
  const navigate = useNavigate()
  const { id: linked } = useParams()
  const [viewing, setViewing] = useState(null)
  const link = useApiList("/api/v1/stock-transfers", { q: linked, limit: 200 }, { enabled: Boolean(linked) })
  const shown = viewing || (linked && link.data?.rows.find((row) => String(row.id) === linked)) || null
  const remove = useRemove()
  // Making, changing and deleting a transfer is the store admin's (the API refuses a manager).
  const { user, location } = useAuth()
  const isAdmin = user?.role === "store_admin"
  // A manager changes only what comes to their own location (sending a cancelled one again is the admin's).
  const ownPart = (row) => (isAdmin ? null : (row.destinations || []).find((dest) => dest.status !== "cancelled" && Number(dest.to_location?.id) === Number(location?.location_number)))
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "created_at", header: "Date", render: (row) => <DateCell value={row.created_at} /> },
    { key: "from", header: "From", primary: true, render: (row) => <LocationText name={row.from_location?.name} /> },
    { key: "to", header: "To", render: (row) => <LocationText name={(row.destinations || []).map((dest) => dest.to_location?.name)} /> },
    { key: "items", header: "Items", align: "center", render: (row) => (row.destinations || []).reduce((sum, dest) => sum + (dest.products || []).length, 0) },
    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
    { key: "staff", header: "Staff", render: (row) => <PersonCell person={row.staff} /> },
    actionsColumn((row) => ({
      children: isAdmin || ownPart(row) ? <TransferStatusMenu transfer={row} own={ownPart(row)} /> : null,
      onView: () => setViewing(row),
      onEdit: isAdmin && isOpenTransfer(row) && !hasArrivals(row) ? () => navigate(`/transfers/${row.id}/edit`) : null,
      onDelete: isAdmin && !hasArrivals(row) ? () => remove(`/api/v1/stock-transfers/${row.id}`, `transfer #${row.id}`) : null,
    })),
  ]
  return (
    <ListPage
      section="Inventories"
      title="Stock transfers"
      description="Stock sent from one location to others, and what arrived."
      path="/api/v1/stock-transfers"
      columns={columns}
      search={{ param: "q", placeholder: "Product, location, note or #" }}
      filters={[LOCATIONS_FILTER, { key: "status", label: "Status", type: "multi", options: TRANSFER_STATUS }]}
      dateRange
      exportName="stock-transfers"
      onRowClick={setViewing}
      actions={isAdmin ? <Link to="/transfers/new"><Button><Plus className="h-4 w-4" /> New Transfer</Button></Link> : null}
      totals
      kpis={({ summary }) => [
        { label: "Transfers", value: summary?.total ?? 0, icon: Truck },
        { label: "On the way", value: summary?.on_the_way ?? 0, icon: Truck, tone: "amber" },
        { label: "Completed", value: summary?.completed ?? 0, icon: Boxes, tone: "teal" },
        { label: "Cancelled", value: summary?.cancelled ?? 0, icon: Boxes, tone: "rose" },
      ]}
    >
      <TransferDetailModal
        open={Boolean(viewing || linked)}
        transfer={shown}
        loading={link.isPending}
        error={link.error?.message}
        onClose={() => {
          setViewing(null)
          if (linked) navigate("/transfers", { replace: true })
        }}
      />
    </ListPage>
  )
}

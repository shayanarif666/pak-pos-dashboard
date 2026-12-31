import { useParams, useNavigate } from "react-router-dom"
import { Banknote, BadgePercent, Boxes, CreditCard, Hash, Layers, Package, Receipt, RotateCcw, ShoppingBag, Tag, User, Wallet } from "lucide-react"
import { ListPage } from "../../ui/ListPage.jsx"
import { PageHeader, StatCards } from "../../ui/PageHeader.jsx"
import { useApiOne } from "../../lib/apiList.js"
import { BackLink, DetailCard, DetailState, KeyValues, MiniTable, TotalRow } from "../../ui/Detail.jsx"
import { Badge, DateCell, IdChip, MethodBadge, Money, OrderNumber, Pill, PersonCell, ProductCell, dateTime, money, qty, useRowFromList } from "../../ui/cells.jsx"
import { PAYMENT_METHOD_OPTIONS } from "../../ui/format.js"
import { orderNumber } from "../../ui/orderNumber.js"
import { chargedRate } from "../../ui/taxText.js"
import { actionsColumn } from "../../ui/RowActions.jsx"
import { LOCATIONS_FILTER } from "./common.jsx"

const ORDER_STATUS = [
  { value: "all", label: "All" },
  { value: "completed", label: "Completed" },
  { value: "partial_refunded", label: "Partly refunded" },
  { value: "refunded", label: "Refunded" },
  { value: "pending", label: "Pending" },
  { value: "cancelled", label: "Cancelled / voided" },
]

const PAYMENT_BADGE = { partial: ["Partly paid", "amber"], pending: ["Not paid", "amber"], failed: ["Payment failed", "rose"] }
/**
 * An order's status, and its payment only where that says something more (a sale that still stands):
 * a refunded, voided, cancelled or pending order would say the same thing twice. withPaid: "Paid" is shown too.
 */
function OrderBadges({ order, withPaid = false }) {
  const stands = ["completed", "partial_refunded"].includes(order.order_status)
  const [text, tone] = (stands && PAYMENT_BADGE[order.payment_status]) || []
  return (
    <>
      <Badge value={order.order_status} />
      {text ? <Pill tone={tone}>{text}</Pill> : stands && withPaid && order.payment_status === "paid" ? <Badge value="paid" /> : null}
    </>
  )
}

// ---------------------------------------------------------------- Orders History

export function OrdersListPage() {
  const navigate = useNavigate()
  const columns = [
    { key: "id", header: "Order #", render: (row) => <OrderNumber row={row} /> },
    { key: "placed_at", header: "Date", render: (row) => <DateCell value={row.placed_at} /> },
    { key: "staff", header: "Cashier", render: (row) => <PersonCell person={row.staff} /> },
    { key: "total_items", header: "Total Items", align: "center", render: (row) => <span className="font-semibold tabular-nums">{row.total_items}</span> },
    { key: "total_amount", header: "Total Amount", align: "right", render: (row) => <Money value={row.total_amount} currency={row.currency} /> },
    {
      key: "order_status",
      header: "Status",
      render: (row) => (
        <span className="flex flex-wrap gap-1.5">
          <OrderBadges order={row} />
        </span>
      ),
    },
    actionsColumn((row) => ({ onView: () => navigate(`/orders/${row.id}`, { state: { row } }) })),
  ]
  return (
    <ListPage
      section="Sales"
      title="Orders History"
      description="Every sale of the store, newest first. Open an order for its items, payments, transactions and refunds."
      path="/api/v1/orders/lists"
      columns={columns}
      search={{ param: "q", placeholder: "Order #, e.g. 8BFAE7" }}
      filters={[
        { key: "status", label: "Status", type: "select", options: ORDER_STATUS },
        LOCATIONS_FILTER,
        { key: "staffId", label: "Cashier", type: "staff" },
        { key: "batchId", label: "Batch #", type: "number", placeholder: "e.g. 1" },
      ]}
      dateRange
      exportName="orders"
      to={(row) => `/orders/${row.id}`}
      kpis={({ rows, pagination }) => [
        { label: "Orders", value: pagination?.total ?? rows.length, hint: "Matching the filters", icon: ShoppingBag },
        { label: "Sales on this page", value: money(rows.reduce((sum, row) => sum + Number(row.total_amount || 0), 0)), hint: `${rows.length} orders shown`, icon: Banknote },
        { label: "Items sold", value: rows.reduce((sum, row) => sum + Number(row.total_items || 0), 0), hint: "Lines on this page", icon: Package },
        { label: "Refunded", value: rows.filter((row) => ["refunded", "partial_refunded"].includes(row.order_status)).length, hint: "Orders on this page", icon: RotateCcw },
      ]}
      emptyText="No orders yet."
    />
  )
}

function discountBadges(list = []) {
  if (!list.length) return <span className="text-slate-400">—</span>
  return (
    <span className="flex flex-wrap gap-1">
      {list.map((entry, index) => (
        <Pill key={index} tone={entry.level === "bundle" ? "violet" : entry.level === "manual" ? "amber" : entry.level === "bulk" ? "sky" : "emerald"} dot={false}>
          {entry.name || entry.level} · {entry.type === "fixed" ? money(entry.value) : `${entry.value}%`}
        </Pill>
      ))}
    </span>
  )
}

function taxBadges(list = []) {
  if (!list.length) return <span className="text-slate-400">—</span>
  return (
    <span className="flex flex-wrap gap-1">
      {list.map((entry, index) => (
        <Pill key={index} tone="indigo" dot={false}>
          {entry.name || entry.level} · {chargedRate(entry)}
        </Pill>
      ))}
    </span>
  )
}

function RefundCards({ refunds }) {
  if (!refunds?.length) return <p className="py-6 text-center text-sm text-slate-500">Nothing has been refunded on this order.</p>
  return (
    <div className="space-y-4">
      {refunds.map((refund) => (
        <div key={refund.id} className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <IdChip value={refund.id} prefix="Refund #" />
              <Badge value={refund.refund_type} />
              <span className="text-sm text-slate-600">{dateTime(refund.refunded_at)} · {refund.staff?.name}</span>
            </div>
            <Money value={refund.total_refunded_amount} className="text-base text-violet-900" />
          </div>
          {refund.reason ? <p className="mt-2 text-sm text-slate-600">“{refund.reason}”</p> : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {(refund.payments || []).map((payment) => (
              <span key={payment.method} className="inline-flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-sm ring-1 ring-slate-200">
                <MethodBadge method={payment.method} /> <Money value={payment.return_amount} />
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export function OrderDetailPage() {
  const { id } = useParams()
  const query = useApiOne(`/api/v1/orders/${id}`)
  return (
    <DetailState query={query}>
      {(order) => {
        const summary = order.summary || {}
        const itemColumns = [
          { key: "id", header: "#", render: (row) => <IdChip value={row.id} prefix="" /> },
          { key: "product", header: "Item", render: (row) => <ProductCell product={row.product} name={row.name} /> },
          { key: "qty", header: "Qty", align: "center", render: (row) => <span className="font-semibold">{qty(row.qty)} {row.sale_unit === "pack" ? "pack" : ""}</span> },
          { key: "unit_price", header: "Price", align: "right", render: (row) => money(row.unit_price) },
          { key: "discount", header: "Discounts", render: (row) => discountBadges(row.discount) },
          { key: "subtotal", header: "Subtotal", align: "right", render: (row) => money(row.subtotal) },
          { key: "taxes", header: "Taxes", render: (row) => taxBadges(row.taxes) },
          { key: "total", header: "Total", align: "right", render: (row) => <Money value={row.total} /> },
          {
            key: "refund",
            header: "Refund",
            render: (row) => (row.is_refunded ? <Pill tone="violet">{qty(row.refund_qty)} back · {money(row.refund_total)}</Pill> : <span className="text-slate-400">—</span>),
          },
        ]
        return (
          <section className="space-y-5">
            <PageHeader
              back={<BackLink to="/orders" label="Orders History" />}
              section="Order"
              title={`Order ${orderNumber(order)}`}
              description={`${dateTime(order.placed_at)} · ${order.location?.name || ""}`}
              actions={
                <span className="flex flex-wrap gap-2">
                  <OrderBadges order={order} withPaid />
                  {order.is_custom ? <Pill tone="fuchsia">Custom sale</Pill> : null}
                </span>
              }
            />
            <StatCards
              items={[
                { label: "Total", value: money(summary.total_amount), hint: `${summary.total_items} lines`, icon: Banknote },
                { label: "Discounts", value: money(Number(summary.items_discount_amount || 0) + Number(summary.order_discount_amount || 0)), hint: "Lines + order", icon: BadgePercent },
                { label: "Taxes", value: money(summary.tax_amount), hint: Number(summary.surcharge_amount) ? `+ surcharge ${money(summary.surcharge_amount)}` : null, icon: Receipt },
                { label: "Refunded", value: money(order.refund_total), hint: `${order.refund_count} refunds`, icon: RotateCcw, tone: "violet" },
              ]}
            />
            <div className="grid gap-5 xl:grid-cols-3">
              <DetailCard title="Sale" icon={User} className="xl:col-span-2">
                <KeyValues
                  items={[
                    ["Cashier", order.staff?.name],
                    ["Customer", order.customer?.name || "Walk-in"],
                    ["Batch", order.batch ? `#${order.batch.id} · ${order.batch.status}` : null],
                    ["Location", order.location?.name],
                    ["Receipt #", order.receiptId],
                    ["Order number", order.client_local_id ? <span key="n" className="break-all font-mono text-xs">{order.client_local_id}</span> : null],
                    ["Server #", order.id],
                    ["Till (device)", order.device_uid ? <span key="d" className="break-all font-mono text-xs">{order.device_uid}</span> : null],
                    ["Payment method", order.payment_method],
                    ["Paid", money(order.amount_paid)],
                    ["Change", money(order.change_due)],
                  ]}
                />
              </DetailCard>
              <DetailCard title="Summary" icon={Wallet}>
                <TotalRow label="Gross" value={money(summary.gross_amount)} />
                <TotalRow label="Item discounts" value={`− ${money(summary.items_discount_amount)}`} />
                <TotalRow label="Subtotal" value={money(summary.subtotal)} />
                <TotalRow label={`Order discount${order.order_discount?.name ? ` (${order.order_discount.name})` : ""}`} value={`− ${money(summary.order_discount_amount)}`} />
                <TotalRow label="Taxes" value={money(summary.tax_amount)} />
                {Number(summary.surcharge_amount) ? <TotalRow label="Payment surcharges" value={money(summary.surcharge_amount)} /> : null}
                <TotalRow label="Total" value={money(summary.total_amount)} strong />
              </DetailCard>
            </div>
            <DetailCard title="Items" icon={Package} hint="Discounts, taxes and what came back of each line">
              <MiniTable columns={itemColumns} rows={order.order_items} />
            </DetailCard>
            {order.bundles?.length ? (
              <DetailCard title="Bundles" icon={Boxes}>
                <div className="flex flex-wrap gap-2">
                  {order.bundles.map((bundle) => (
                    <Pill key={bundle.id} tone="violet">
                      #{bundle.id} {bundle.name} · {bundle.reward_type === "free_item" ? "free item" : bundle.reward_type === "percentage" ? `${bundle.value}% off` : `${money(bundle.value)} off`}
                    </Pill>
                  ))}
                </div>
              </DetailCard>
            ) : null}
            <div className="grid gap-5 xl:grid-cols-2">
              <DetailCard title="Payments" icon={CreditCard}>
                <MiniTable
                  rowKey={(row) => row.method}
                  columns={[
                    { key: "method", header: "Method", render: (row) => <MethodBadge method={row.method} /> },
                    { key: "bill_amount", header: "Bill share", align: "right", render: (row) => money(row.bill_amount) },
                    { key: "tax_amount", header: "Tax", align: "right", render: (row) => (row.tax_amount == null ? <span className="text-slate-400">—</span> : money(row.tax_amount)) },
                    // Only a sale from before a tax had its own rate per method.
                    ...(order.payments || []).some((row) => row.surcharge_active || Number(row.surcharge_amount)) ? [{ key: "surcharge", header: "Surcharge", align: "right", render: (row) => (row.surcharge_active ? `${money(row.surcharge_amount)} (${row.type === "fixed" ? money(row.value) : `${row.value}%`})` : <span className="text-slate-400">Off</span>) }] : [],
                    { key: "amount", header: "Amount", align: "right", render: (row) => <Money value={row.amount} /> },
                    { key: "paid", header: "Paid", align: "right", render: (row) => money(row.paid) },
                  ]}
                  rows={order.payments}
                />
              </DetailCard>
              <DetailCard title="Transactions" icon={Hash}>
                <MiniTable
                  columns={[
                    { key: "id", header: "#", render: (row) => <OrderNumber row={row} /> },
                    { key: "method", header: "Method", render: (row) => <MethodBadge method={row.method} /> },
                    { key: "amount", header: "Amount", align: "right", render: (row) => <Money value={row.amount} /> },
                    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
                    { key: "paid_at", header: "Paid at", render: (row) => dateTime(row.paid_at) },
                  ]}
                  rows={order.transactions}
                  empty="No transactions."
                />
              </DetailCard>
            </div>
            <DetailCard title="Refunds" icon={RotateCcw} hint={order.refund_status === "none" ? "None" : `${order.refund_status} · ${money(order.refund_total)} given back`}>
              <RefundCards refunds={order.refunds} />
            </DetailCard>
          </section>
        )
      }}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Refunds

export function RefundsListPage() {
  const navigate = useNavigate()
  const columns = [
    { key: "id", header: "Refund #", render: (row) => <IdChip value={row.id} /> },
    { key: "order", header: "Order #", render: (row) => (row.order ? <button type="button" onClick={(event) => { event.stopPropagation(); navigate(`/orders/${row.order.id}`) }} className="font-semibold text-brand-700 hover:underline" title={row.order.client_local_id || undefined}>{orderNumber(row.order)}</button> : "—") },
    { key: "refunded_at", header: "Date", render: (row) => <DateCell value={row.refunded_at} /> },
    { key: "refund_type", header: "Type", render: (row) => <Badge value={row.refund_type} /> },
    { key: "items", header: "Items", align: "center", render: (row) => row.refund_items?.length ?? 0 },
    { key: "methods", header: "Paid back by", render: (row) => <span className="flex flex-wrap gap-1">{(row.payments || []).map((p) => <MethodBadge key={p.method} method={p.method} />)}</span> },
    { key: "total", header: "Refunded", align: "right", render: (row) => <Money value={row.total_refunded_amount} className="text-violet-900" /> },
    { key: "staff", header: "By", render: (row) => <PersonCell person={row.staff} /> },
    actionsColumn((row) => ({ onView: () => navigate(`/refunds/${row.id}`, { state: { row } }) })),
  ]
  return (
    <ListPage
      section="Sales"
      title="Refunds"
      description="Every refund, partial and complete, with what went back and how it was paid back."
      path="/api/v1/orders/refunds"
      columns={columns}
      filters={[
        { key: "type", label: "Type", type: "select", options: [{ value: "partial", label: "Partial" }, { value: "complete", label: "Complete" }] },
        LOCATIONS_FILTER,
        { key: "staffId", label: "Given back by", type: "staff" },
        { key: "orderId", label: "Order #", type: "text", placeholder: "e.g. 8BFAE7" },
        { key: "batchId", label: "Batch #", type: "number", placeholder: "e.g. 1" },
      ]}
      dateRange
      exportName="refunds"
      to={(row) => `/refunds/${row.id}`}
      kpis={({ rows, pagination }) => [
        { label: "Refunds", value: pagination?.total ?? rows.length, icon: RotateCcw, tone: "violet" },
        { label: "Given back (page)", value: money(rows.reduce((sum, row) => sum + Number(row.total_refunded_amount || 0), 0)), icon: Banknote, tone: "rose" },
        { label: "Complete", value: rows.filter((row) => row.refund_type === "complete").length, icon: Layers, tone: "amber" },
        { label: "Partial", value: rows.filter((row) => row.refund_type === "partial").length, icon: CreditCard, tone: "sky" },
      ]}
      emptyText="No refunds yet."
    />
  )
}

export function RefundDetailPage() {
  const { id } = useParams()
  const { row: refund, isPending, error, notFound } = useRowFromList("/api/v1/orders/refunds", id)
  return (
    <DetailState query={{ isPending, error: error || (notFound ? new Error("Refund not found") : null), data: { data: refund } }}>
      {(data) => (
        <section className="space-y-5">
          <PageHeader
            back={<BackLink to="/refunds" label="Refunds" />}
            section="Refund"
            title={`Refund #${data.id}`}
            description={`${dateTime(data.refunded_at)} · Order ${orderNumber(data.order)} · ${data.reason || ""}`}
            actions={<span className="flex gap-2"><Badge value={data.refund_type} /><Badge value={data.order?.status} /></span>}
          />
          <StatCards
            items={[
              { label: "Refunded", value: money(data.total_refunded_amount), icon: RotateCcw, tone: "violet" },
              { label: "Order discount back", value: money(data.order_discount_amount), icon: Tag, tone: "amber" },
              Number(data.total_payment_surcharge_refunded)
                ? { label: "Surcharge back", value: money(data.total_payment_surcharge_refunded), icon: CreditCard, tone: "sky" }
                : { label: "Tax back", value: money((data.refund_items || []).reduce((sum, item) => sum + Number(item.tax_amount || 0), 0)), icon: Receipt, tone: "sky" },
              { label: "Items", value: data.refund_items?.length ?? 0, icon: Package, tone: "emerald" },
            ]}
          />
          <DetailCard title="Refund" icon={User}>
            <KeyValues items={[["By", data.staff?.name], ["Location", data.location?.name], ["Batch", data.batch ? `#${data.batch.id}` : null], ["Customer", data.customer?.name || "Walk-in"], ["Receipt #", data.receiptId], ["Till id", data.client_local_id]]} />
          </DetailCard>
          <DetailCard title="Items given back" icon={Package}>
            <MiniTable
              rowKey={(row) => row.order_item_id}
              columns={[
                { key: "line", header: "Line", render: (row) => <IdChip value={row.order_item_id} prefix="" /> },
                { key: "product", header: "Item", render: (row) => <ProductCell product={row.product} name={row.name} /> },
                { key: "qty", header: "Qty", align: "center", render: (row) => `${qty(row.qty)} ${row.sale_unit === "pack" ? "pack" : ""}` },
                { key: "gross_amount", header: "Gross", align: "right", render: (row) => money(row.gross_amount) },
                { key: "discount_amount", header: "Discount", align: "right", render: (row) => money(row.discount_amount) },
                { key: "tax_amount", header: "Tax", align: "right", render: (row) => money(row.tax_amount) },
                { key: "total", header: "Total", align: "right", render: (row) => <Money value={row.total} /> },
                { key: "restocked", header: "Restocked", render: (row) => <Badge value={row.restocked ? "yes" : "no"} /> },
              ]}
              rows={data.refund_items}
            />
          </DetailCard>
          <DetailCard title="Paid back" icon={CreditCard}>
            <MiniTable rowKey={(row) => row.method} columns={[{ key: "method", header: "Method", render: (row) => <MethodBadge method={row.method} /> }, { key: "return_amount", header: "Amount", align: "right", render: (row) => <Money value={row.return_amount} /> }]} rows={data.payments} />
          </DetailCard>
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Transactions

export function TransactionsListPage() {
  const navigate = useNavigate()
  const columns = [
    { key: "id", header: "Transaction #", render: (row) => <OrderNumber row={row} /> },
    { key: "order", header: "Order #", render: (row) => (row.order ? <span className="font-semibold text-brand-700" title={row.order.client_local_id || undefined}>{orderNumber(row.order)}</span> : "—") },
    { key: "paid_at", header: "Date", render: (row) => <DateCell value={row.paid_at} /> },
    { key: "method", header: "Method", render: (row) => <MethodBadge method={row.method} /> },
    { key: "amount", header: "Amount", align: "right", render: (row) => <Money value={row.amount} currency={row.currency} /> },
    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
    actionsColumn((row) => ({ onView: () => navigate(`/transactions/${row.id}`) })),
  ]
  return (
    <ListPage
      section="Sales"
      title="Transactions"
      description="One transaction per payment of a sale."
      path="/api/v1/transactions/lists"
      columns={columns}
      filters={[
        { key: "method", label: "Method", type: "select", options: PAYMENT_METHOD_OPTIONS.filter((option) => option.value !== "mixed") },
        { key: "status", label: "Status", type: "select", options: [{ value: "success", label: "Success" }, { value: "initiated", label: "Initiated" }, { value: "failed", label: "Failed" }] },
        LOCATIONS_FILTER,
        { key: "orderId", label: "Order #", type: "text", placeholder: "e.g. 8BFAE7" },
      ]}
      dateRange
      exportName="transactions"
      to={(row) => `/transactions/${row.id}`}
      kpis={({ rows, pagination }) => [
        { label: "Transactions", value: pagination?.total ?? rows.length, icon: Hash },
        { label: "Collected (page)", value: money(rows.reduce((sum, row) => sum + Number(row.amount || 0), 0)), icon: Banknote, tone: "teal" },
        { label: "Cash", value: rows.filter((row) => row.method === "cash").length, icon: Wallet, tone: "amber" },
        { label: "Card / wallet", value: rows.filter((row) => row.method !== "cash").length, icon: CreditCard, tone: "indigo" },
      ]}
      emptyText="No transactions yet."
    />
  )
}

export function TransactionDetailPage() {
  const { id } = useParams()
  const query = useApiOne(`/api/v1/transactions/${id}`)
  return (
    <DetailState query={query}>
      {(row) => (
        <section className="space-y-5">
          <PageHeader back={<BackLink to="/transactions" label="Transactions" />} section="Transaction" title={`Transaction ${orderNumber(row)}`} description={dateTime(row.paid_at)} actions={<Badge value={row.status} />} />
          <StatCards
            items={[
              { label: "Amount", value: money(row.amount), icon: Banknote },
              Number(row.surcharge_amount)
                ? { label: "Surcharge", value: money(row.surcharge_amount), icon: CreditCard, tone: "sky" }
                : { label: "Tax in it", value: row.tax_amount == null ? "—" : money(row.tax_amount), icon: Receipt, tone: "sky" },
              { label: "Method", value: row.method, icon: Wallet, tone: "amber" },
              { label: "Order", value: orderNumber(row.order), hint: row.order?.status, icon: ShoppingBag, tone: "violet" },
            ]}
          />
          <DetailCard title="Details" icon={Hash}>
            <KeyValues items={[["Transaction number", row.client_local_id], ["Server #", row.id], ["Order number", row.order?.client_local_id || row.order?.id], ["Order status", row.order?.status], ["Location", row.location?.name], ["Method", <MethodBadge key="m" method={row.method} />], ["Amount", money(row.amount)], ["Tax in it", row.tax_amount == null ? null : money(row.tax_amount)], ...(Number(row.surcharge_amount) ? [["Surcharge", money(row.surcharge_amount)]] : []), ["Currency", row.currency], ["Status", <Badge key="s" value={row.status} />], ["Reference", row.reference], ["Paid at", dateTime(row.paid_at)]]} />
          </DetailCard>
        </section>
      )}
    </DetailState>
  )
}

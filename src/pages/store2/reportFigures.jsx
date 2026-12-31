import { KpiCard, StatCards } from "../../ui/PageHeader.jsx"

/** The figures of a report that matter most, by its keys or labels: they are the big cards, in this order. */
const HEADLINE = {
  sales: ["total_sales", "net_sales", "gross_profit", "orders", "refunds"],
  payments: ["amount", "net_amount", "refunds", "transactions"],
  refunds_cancelled: ["refunded_amount", "refunds", "cancelled_amount", "cancelled_orders"],
  tax: ["tax_collected", "sales_with_tax", "net_sales", "orders"],
  batches: ["Total sales", "Cash sales", "Counted cash", "Variance"],
  inventory: ["Stock lines", "Current stock", "Low stock", "Out of stock"],
  customers: ["customers", "repeat_customers", "sales_to_customers", "udhaar_owed"],
  suppliers: ["suppliers", "received_cost", "units_received", "returned_cost"],
  variance: ["cash_short", "cash_over", "loss_value", "batches_with_variance"],
}
const MOST = 5

/**
 * A report's figures: up to five as big cards, the rest as a quiet list under them, so the eye has a place to
 * start. items = [{ key?, label, value, hint?, tone? }].
 */
export function ReportFigures({ section, items }) {
  if (!items.length) return null
  const named = (HEADLINE[section] || []).map((name) => items.find((item) => item.key === name || item.label === name)).filter(Boolean)
  const big = items.length <= MOST ? items : named.length ? named : items.slice(0, 4)
  const rest = items.filter((item) => !big.includes(item))
  return (
    <div className="space-y-3">
      {big.length === 1 ? <KpiCard {...big[0]} /> : <StatCards items={big.map(({ key: _key, ...item }) => item)} />}
      {rest.length ? (
        <dl className="grid gap-x-8 rounded-xl border border-slate-200 bg-white px-4 py-2 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:grid-cols-2 xl:grid-cols-3">
          {rest.map((item) => (
            <div key={item.label} className="flex items-baseline justify-between gap-4 py-2 text-sm">
              <dt className="min-w-0 text-slate-600">{item.label}</dt>
              <dd className="shrink-0 font-semibold tabular-nums text-slate-900">{item.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  )
}

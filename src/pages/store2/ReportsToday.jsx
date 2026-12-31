import { Link } from "react-router-dom"
import { Banknote, HandCoins, TrendingUp, Warehouse } from "lucide-react"
import { useApiList, useApiOne } from "../../lib/apiList.js"
import { KpiCard } from "../../ui/PageHeader.jsx"
import { money } from "../../ui/cells.jsx"
import { unitText } from "../../ui/unitText.js"

/** The day at a glance above the report library: sales, profit, udhaar and stock, each a way to its page. */
export function ReportsToday({ today }) {
  const day = { from: today, to: today }
  const sales = useApiOne("/api/v1/reporting/sales", { ...day, locations: "all" })
  const customers = useApiOne("/api/v1/reporting/customers", { ...day, locations: "all" })
  const stock = useApiList("/api/v1/products/stock", { with: "summary", limit: 1 })
  const sold = sales.data?.data?.summary
  const owed = customers.data?.data?.summary
  const left = stock.data?.summary
  // "…" while it loads; a figure the plan does not give (or that failed) is left out.
  const show = (query, ready, text) => (ready ? text() : query.isPending ? "…" : null)
  const dates = `?from=${today}&to=${today}`
  const cards = [
    { label: "Sales today", value: show(sales, sold, () => money(sold.total_sales)), hint: sold ? unitText(sold.orders, "order") : " ", icon: Banknote, tone: "emerald", to: `/reports/sales${dates}` },
    { label: "Gross profit today", value: show(sales, sold, () => money(sold.gross_profit)), hint: "Net sales less cost", icon: TrendingUp, tone: "teal", to: `/reports/profit${dates}` },
    { label: "Udhaar owed", value: show(customers, owed, () => money(owed.udhaar_owed)), hint: "By every customer, now", icon: HandCoins, tone: "amber", to: "/customers" },
    { label: "Low or out of stock", value: show(stock, left, () => unitText(left.low + left.out, "product")), hint: left ? `${left.low} low, ${left.out} out of stock` : " ", icon: Warehouse, tone: "rose", to: "/stock" },
  ].filter((card) => card.value !== null)
  if (!cards.length) return null
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map(({ to, ...card }) => (
        <Link key={card.label} to={to} className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-brand-400">
          <KpiCard {...card} className="h-full transition group-hover:border-brand-300" />
        </Link>
      ))}
    </div>
  )
}

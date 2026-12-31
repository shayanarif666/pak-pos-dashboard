import { AreaChart, BarList, CHART_COLORS, CenterText, Donut, DonutLegend, compactMoney } from "../../ui/charts.jsx"
import { money } from "../../ui/cells.jsx"
import { PAYMENT_METHOD_LABEL } from "../../ui/format.js"
import { taxRate } from "../../ui/taxText.js"
import { formatNumber } from "../../ui/Currency.jsx"

/*
 * KPIs and charts of each report section, worked out from the section's own reply (GET /reporting/:section:
 * summary + tables) — nothing new is asked of the API. Categorical colours come in CHART_COLORS order;
 * status colours (ok / low / out, over / short) are only used for stock and cash status, always with a label.
 */

const num = (value) => Number(value || 0)
const sum = (rows, key) => rows.reduce((total, row) => total + num(row[key]), 0)
const round2 = (value) => Math.round(value * 100) / 100
const label = (text) => String(text ?? "—").replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase())
const STATUS = { ok: "#16a34a", good: "#16a34a", warning: "#d97706", low: "#d97706", critical: "#ea580c", out: "#dc2626", short: "#dc2626" }

const dayOf = (text) => new Date(`${text}T00:00:00`)
/** "2026-12-25" as "25 Dec" on an axis and "Fri, 25 Dec 2026" in its tooltip. */
const shortDay = (text) => dayOf(text).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
const longDay = (text) => dayOf(text).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })

/** Rows of a table of the reply (empty when missing). */
const rowsOf = (data, name) => data?.tables?.[name]?.rows || []
/** "On this page" when the table holds more rows than this page shows. */
const pageHint = (data, name) => {
  const pagination = data?.tables?.[name]?.pagination
  return pagination && pagination.total > (data?.tables?.[name]?.rows || []).length ? "On this page" : null
}

/** Group rows by a key and add a value up: [{ label, value }], biggest first. */
function groupSum(rows, by, key) {
  const totals = new Map()
  for (const row of rows) {
    const name = typeof by === "function" ? by(row) : row[by]
    totals.set(name, (totals.get(name) || 0) + num(key ? row[key] : 1))
  }
  return [...totals.entries()].map(([name, value]) => ({ label: String(name ?? "—"), value: round2(value) })).sort((a, b) => b.value - a.value)
}

/** The biggest few slices and the rest as "Other" (never more than 6 colours + Other). */
function topSlices(list, keep = 6) {
  const positive = list.filter((row) => row.value > 0)
  if (positive.length <= keep + 1) return positive.map((row, index) => ({ ...row, color: CHART_COLORS[index % CHART_COLORS.length] }))
  const head = positive.slice(0, keep).map((row, index) => ({ ...row, color: CHART_COLORS[index] }))
  const rest = positive.slice(keep).reduce((total, row) => total + row.value, 0)
  return [...head, { label: "Other", value: round2(rest), color: "#94a3b8" }]
}

/** A chart card: title, a one-line subtitle, the chart. */
export function ChartCard({ title, subtitle, children, className = "" }) {
  return (
    <div className={`flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${className}`}>
      <div className="px-5 pt-4">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
      </div>
      <div className="min-w-0 flex-1 overflow-hidden px-5 py-4">{children}</div>
    </div>
  )
}

const Empty = ({ text = "Nothing in these dates." }) => <p className="flex min-h-[9rem] items-center justify-center text-sm text-slate-400">{text}</p>

/** A donut with its legend beside it (stacked on narrow cards). */
function DonutCard({ title, subtitle, slices, format = (value) => money(value), centerLabel = "Total" }) {
  const total = slices.reduce((sum2, slice) => sum2 + slice.value, 0)
  return (
    <ChartCard title={title} subtitle={subtitle}>
      {slices.length ? (
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <Donut
            slices={slices}
            format={format}
            center={
              <>
                <CenterText>{format === money ? compactMoney(total) : format(total)}</CenterText>
                <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{centerLabel}</span>
              </>
            }
          />
          <DonutLegend slices={slices} format={format} />
        </div>
      ) : (
        <Empty />
      )}
    </ChartCard>
  )
}

/** Ranked bars with their values written beside them. */
function BarsCard({ title, subtitle, rows, empty }) {
  return <ChartCard title={title} subtitle={subtitle}>{rows.length ? <BarList rows={rows} /> : <Empty text={empty} />}</ChartCard>
}

const moneyBars = (list, { sub } = {}) => list.map((row) => ({ label: row.label, value: Math.abs(row.value), valueText: money(row.value), sub: sub ? sub(row) : undefined, color: row.color }))

/**
 * The KPIs and charts of one section: { kpis?: [{ label, value, hint, tone }], charts: [node] }.
 * kpis is left out when the section's own summary already is its KPIs.
 */
export function sectionVisuals(section, data, trend = []) {
  const summary = data?.summary || {}
  switch (section) {
    case "sales": {
      const points = trend.map((row) => ({ label: shortDay(row.date), hint: longDay(row.date), value: num(row.total_sales) }))
      const flow = [
        { label: "Gross sales", value: num(summary.gross_sales), color: CHART_COLORS[1] },
        { label: "Discounts", value: num(summary.discounts), color: CHART_COLORS[2] },
        { label: "Net sales", value: num(summary.net_sales), color: CHART_COLORS[0] },
        { label: "Tax", value: num(summary.tax), color: CHART_COLORS[3] },
        { label: "Total sales", value: num(summary.total_sales), color: CHART_COLORS[0] },
        { label: "Refunds", value: num(summary.refunds), color: CHART_COLORS[5] },
      ]
      return {
        charts: [
          <ChartCard key="trend" title="Daily sales" subtitle="Total sales per day in these dates" className="lg:col-span-2">
            {points.some((point) => point.value > 0) ? <AreaChart points={points} format={(value) => money(value)} /> : <Empty />}
          </ChartCard>,
          <BarsCard key="flow" title="From gross to total" subtitle="Gross sales, what came off, tax added, and refunds" rows={moneyBars(flow.filter((row) => row.value))} />,
          <DonutCard
            key="split"
            title="Gross sales split"
            subtitle="What was kept as net sales and what went in discounts"
            centerLabel="Gross sales"
            slices={[
              { label: "Net sales", value: num(summary.net_sales), color: CHART_COLORS[0] },
              { label: "Item discounts", value: num(summary.items_discounts), color: CHART_COLORS[2] },
              { label: "Order discounts", value: num(summary.order_discounts), color: CHART_COLORS[4] },
            ].filter((slice) => slice.value > 0)}
          />,
        ],
      }
    }
    case "profit": {
      const net = num(summary.net_sales)
      const margin = net ? (num(summary.gross_profit) / net) * 100 : 0
      const points = trend.map((row) => ({ label: shortDay(row.date), hint: longDay(row.date), value: num(row.total_sales) }))
      return {
        extraKpis: [{ label: "Gross margin", value: `${margin.toFixed(1)}%`, hint: "Gross profit ÷ net sales", tone: "teal" }],
        charts: [
          <DonutCard
            key="split"
            title="Net sales split"
            subtitle="What the goods cost and what was left as gross profit"
            centerLabel="Net sales"
            slices={[
              { label: "Cost", value: num(summary.cost), color: CHART_COLORS[2] },
              { label: "Gross profit", value: Math.max(0, num(summary.gross_profit)), color: CHART_COLORS[0] },
            ].filter((slice) => slice.value > 0)}
          />,
          <ChartCard key="trend" title="Daily sales" subtitle="Total sales per day in these dates">
            {points.some((point) => point.value > 0) ? <AreaChart points={points} format={(value) => money(value)} /> : <Empty />}
          </ChartCard>,
        ],
      }
    }
    case "payments": {
      const rows = rowsOf(data, "payments")
      return {
        charts: [
          <DonutCard key="share" title="Collected by method" subtitle="What each payment method took, tax included" slices={topSlices(rows.map((row) => ({ label: PAYMENT_METHOD_LABEL[row.method] || label(row.method), value: num(row.amount) })))} />,
          <BarsCard key="net" title="Net by method" subtitle="Collected less refunds, with the number of payments" rows={moneyBars(rows.map((row) => ({ label: PAYMENT_METHOD_LABEL[row.method] || label(row.method), value: num(row.net_amount), transactions: row.transactions, color: num(row.net_amount) < 0 ? CHART_COLORS[5] : undefined })).sort((a, b) => b.value - a.value), { sub: (row) => `${formatNumber(row.transactions)} payments` })} empty="No payments in these dates." />,
        ],
      }
    }
    case "batches": {
      const rows = rowsOf(data, "batches")
      const hint = pageHint(data, "batches")
      const variance = sum(rows, "variance")
      return {
        kpis: [
          { label: "Batches", value: formatNumber(rows.length), hint, tone: "emerald" },
          { label: "Open", value: formatNumber(rows.filter((row) => row.status === "open").length), hint: "Still counting", tone: "sky" },
          { label: "Total sales", value: money(sum(rows, "total_sales")), hint, tone: "violet" },
          { label: "Cash sales", value: money(sum(rows, "cash_sales")), hint, tone: "amber" },
          { label: "Expected cash", value: money(sum(rows, "expected_cash")), hint, tone: "teal" },
          { label: "Counted cash", value: money(sum(rows, "counted_cash")), hint, tone: "indigo" },
          { label: "Variance", value: money(variance), hint: variance < 0 ? "Cash short" : variance > 0 ? "Cash over" : "Balanced", tone: "rose" },
        ],
        charts: [
          <DonutCard
            key="takings"
            title="Takings by method"
            subtitle="Sales booked into these batches, per payment method"
            slices={topSlices([
              { label: "Cash", value: sum(rows, "cash_sales") },
              { label: "Card", value: sum(rows, "card_sales") },
              { label: "JazzCash", value: sum(rows, "jazzcash_sales") },
              { label: "Easypaisa", value: sum(rows, "easypaisa_sales") },
            ])}
          />,
          <BarsCard
            key="variance"
            title="Cash variance by batch"
            subtitle="Counted − expected: green over, red short"
            rows={rows
              .filter((row) => row.variance != null && num(row.variance) !== 0)
              .map((row) => ({ label: `#${row.id} · ${row.cashier || "—"}`, value: Math.abs(num(row.variance)), valueText: money(row.variance), sub: num(row.variance) < 0 ? "short" : "over", color: num(row.variance) < 0 ? STATUS.short : STATUS.ok }))}
            empty="Every closed batch balanced."
          />,
        ],
      }
    }
    case "sessions": {
      const rows = rowsOf(data, "sessions")
      return {
        charts: [
          <BarsCard key="hours" title="Hours worked by staff" subtitle="Clocked-in hours in these dates" rows={groupSum(rows, "staff", "hours_worked").map((row) => ({ label: row.label, value: row.value, valueText: `${row.value.toFixed(1)} h` }))} empty="No sessions in these dates." />,
          <DonutCard key="where" title="Sessions by location" subtitle="Where the shifts were worked" format={(value) => formatNumber(value)} centerLabel="Sessions" slices={topSlices(groupSum(rows, "location"))} />,
        ],
      }
    }
    case "top_products": {
      const rows = rowsOf(data, "products")
      const hint = pageHint(data, "products")
      const name = (row) => [row.product, row.variant].filter(Boolean).join(" ")
      return {
        kpis: [
          { label: "Products sold", value: formatNumber(rows.length), hint, tone: "emerald" },
          { label: "Units sold", value: formatNumber(sum(rows, "units_sold")), hint, tone: "sky" },
          { label: "Total sales", value: money(sum(rows, "total_sales")), hint, tone: "violet" },
          { label: "Discounts", value: money(sum(rows, "discounts")), hint, tone: "amber" },
          { label: "Gross profit", value: money(sum(rows, "gross_profit")), hint, tone: "teal" },
        ],
        charts: [
          <BarsCard key="top" title="Best sellers" subtitle="Top products by total sales" rows={moneyBars(rows.slice().sort((a, b) => num(b.total_sales) - num(a.total_sales)).slice(0, 8).map((row) => ({ label: name(row), value: num(row.total_sales), units: row.units_sold })), { sub: (row) => `${formatNumber(row.units)} sold` })} empty="No products sold in these dates." />,
          <DonutCard key="share" title="Share of sales" subtitle="Each product's part of total sales" slices={topSlices(rows.map((row) => ({ label: name(row), value: num(row.total_sales) })).sort((a, b) => b.value - a.value))} />,
        ],
      }
    }
    case "top_categories": {
      const rows = rowsOf(data, "categories")
      const hint = pageHint(data, "categories")
      return {
        kpis: [
          { label: "Categories", value: formatNumber(rows.length), hint, tone: "emerald" },
          { label: "Units sold", value: formatNumber(sum(rows, "units_sold")), hint, tone: "sky" },
          { label: "Total sales", value: money(sum(rows, "total_sales")), hint, tone: "violet" },
          { label: "Discounts", value: money(sum(rows, "discounts")), hint, tone: "amber" },
          { label: "Gross profit", value: money(sum(rows, "gross_profit")), hint, tone: "teal" },
        ],
        charts: [
          <DonutCard key="share" title="Sales by category" subtitle="Each category's part of total sales" slices={topSlices(rows.map((row) => ({ label: row.category || "—", value: num(row.total_sales) })).sort((a, b) => b.value - a.value))} />,
          <BarsCard key="profit" title="Gross profit by category" subtitle="Net sales less cost" rows={moneyBars(rows.map((row) => ({ label: row.category || "—", value: num(row.gross_profit), units: row.units_sold })).sort((a, b) => b.value - a.value), { sub: (row) => `${formatNumber(row.units)} sold` })} empty="No categories sold in these dates." />,
        ],
      }
    }
    case "inventory": {
      const rows = rowsOf(data, "inventory")
      const hint = pageHint(data, "inventory")
      const statusCount = (status) => rows.filter((row) => row.stock_status === status).length
      const name = (row) => [row.product, row.variant].filter(Boolean).join(" ")
      return {
        kpis: [
          { label: "Stock lines", value: formatNumber(rows.length), hint: hint || "Product × location", tone: "emerald" },
          { label: "Stock in", value: formatNumber(sum(rows, "stock_in")), hint, tone: "sky" },
          { label: "Stock out", value: formatNumber(sum(rows, "stock_out")), hint, tone: "amber" },
          { label: "Current stock", value: formatNumber(sum(rows, "current_stock")), hint, tone: "violet" },
          { label: "Low stock", value: formatNumber(statusCount("low")), hint: hint || "Lines at or under their level", tone: "amber" },
          { label: "Out of stock", value: formatNumber(statusCount("out")), hint: hint || "Lines with none left", tone: "rose" },
        ],
        charts: [
          <DonutCard
            key="status"
            title="Stock status"
            subtitle="How many stock lines are fine, low or out"
            format={(value) => formatNumber(value)}
            centerLabel="Lines"
            slices={groupSum(rows, "stock_status").map((row) => ({ label: label(row.label), value: row.value, color: STATUS[row.label] || "#94a3b8" }))}
          />,
          <BarsCard key="most" title="Most in stock" subtitle="Current stock per product and location" rows={rows.slice().sort((a, b) => num(b.current_stock) - num(a.current_stock)).slice(0, 8).map((row) => ({ label: `${name(row)} · ${row.location}`, value: num(row.current_stock), valueText: `${formatNumber(row.current_stock)} ${row.unit || ""}`, sub: row.stock_status ? label(row.stock_status) : undefined }))} empty="No stock in these locations." />,
        ],
      }
    }
    case "refunds_cancelled": {
      const rows = rowsOf(data, "orders")
      return {
        charts: [
          <DonutCard key="types" title="By type" subtitle="Complete and partial refunds, voided and cancelled orders" format={(value) => formatNumber(value)} centerLabel="Orders" slices={topSlices(groupSum(rows, (row) => label(row.type)))} />,
          <BarsCard key="reasons" title="Amount by reason" subtitle="What was given back, per reason" rows={moneyBars(groupSum(rows, (row) => row.reason || "No reason", "amount"))} empty="No refunds or cancellations in these dates." />,
        ],
      }
    }
    case "cashiers": {
      const rows = rowsOf(data, "cashiers")
      const hint = pageHint(data, "cashiers")
      return {
        kpis: [
          { label: "Cashiers", value: formatNumber(rows.length), hint, tone: "emerald" },
          { label: "Orders", value: formatNumber(sum(rows, "orders")), hint, tone: "sky" },
          { label: "Total sales", value: money(sum(rows, "total_sales")), hint, tone: "violet" },
          { label: "Discounts", value: money(sum(rows, "discounts")), hint, tone: "amber" },
          { label: "Refunds", value: money(sum(rows, "refunds")), hint, tone: "rose" },
        ],
        charts: [
          <BarsCard key="sales" title="Sales by cashier" subtitle="Total sales, highest first" rows={moneyBars(rows.map((row) => ({ label: row.cashier || "—", value: num(row.total_sales), orders: row.orders })).sort((a, b) => b.value - a.value), { sub: (row) => `${formatNumber(row.orders)} orders` })} empty="No sales in these dates." />,
          <DonutCard key="orders" title="Orders by cashier" subtitle="Each cashier's share of the orders" format={(value) => formatNumber(value)} centerLabel="Orders" slices={topSlices(rows.map((row) => ({ label: row.cashier || "—", value: num(row.orders) })).sort((a, b) => b.value - a.value))} />,
        ],
      }
    }
    case "offers": {
      const rows = rowsOf(data, "discounts")
      return {
        charts: [
          <BarsCard key="given" title="Discount given" subtitle="Per discount, highest first" rows={moneyBars(rows.map((row) => ({ label: row.discount || "—", value: num(row.discount_given), orders: row.orders })).sort((a, b) => b.value - a.value).slice(0, 8), { sub: (row) => `${formatNumber(row.orders)} orders` })} empty="No discounts given in these dates." />,
          <DonutCard key="levels" title="By level" subtitle="Discount given per level (product, category, bulk, bundle…)" slices={topSlices(groupSum(rows, (row) => label(row.level), "discount_given"))} />,
        ],
      }
    }
    case "tax": {
      const rows = rowsOf(data, "taxes")
      return {
        charts: [
          <DonutCard
            key="levels"
            title="Tax by level"
            subtitle="Store, category, product and variant taxes"
            slices={topSlices([
              { label: "Store", value: num(summary.store_tax) },
              { label: "Category", value: num(summary.category_tax) },
              { label: "Product", value: num(summary.product_tax) },
              { label: "Variant", value: num(summary.variant_tax) },
            ])}
          />,
          <BarsCard key="taxes" title="Collected per tax" subtitle="Each tax with its rate and the sales it was on" rows={moneyBars(rows.map((row) => ({ label: `${row.tax || "—"} · ${label(row.level)}`, value: num(row.tax_collected), rate: row.rate, by_method: row.by_method, type: row.type, taxable: row.taxable_amount })).sort((a, b) => b.value - a.value), { sub: (row) => `${row.rate == null ? "Rate by payment method" : taxRate(row.type, row.rate)} on ${money(row.taxable)}` })} empty="No tax in these dates." />,
        ],
      }
    }
    case "locations": {
      const rows = rowsOf(data, "rows")
      return {
        charts: [
          <BarsCard key="sales" title="Sales by location" subtitle="Total sales, with the number of orders" rows={moneyBars(rows.map((row) => ({ label: row.location, value: num(row.total_sales), orders: row.orders })).sort((a, b) => b.value - a.value), { sub: (row) => `${formatNumber(row.orders)} orders` })} />,
          <DonutCard key="share" title="Share of sales" subtitle="Each location's part of total sales" slices={topSlices(rows.map((row) => ({ label: row.location, value: num(row.total_sales) })).sort((a, b) => b.value - a.value))} />,
        ],
      }
    }
    case "comparison": {
      const rows = rowsOf(data, "rows")
      const of = (metric) => rows.find((row) => row.metric === metric) || {}
      const before = `${shortDay(summary.previous_from)} to ${shortDay(summary.previous_to)}`
      const kpi = (metric, tone, format = money) => {
        const row = of(metric)
        const change = num(row.change_percent)
        return { label: metric, value: format(num(row.current)), hint: num(row.previous) ? `${change > 0 ? "+" : ""}${formatNumber(change)}% · was ${format(num(row.previous))}` : `Was ${format(0)}`, tone }
      }
      const pair = (metric) => [
        { label: `${metric}: now`, value: num(of(metric).current), color: CHART_COLORS[0] },
        { label: `${metric}: before`, value: num(of(metric).previous), color: "#94a3b8" },
      ]
      return {
        kpis: [kpi("Total sales", "emerald"), kpi("Orders", "sky", formatNumber), kpi("Average order", "violet"), kpi("Gross profit", "teal"), kpi("Refunds", "rose")],
        charts: [
          <BarsCard key="sales" title="Sales, now and before" subtitle={`Before: ${before}`} rows={moneyBars([...pair("Total sales"), ...pair("Net sales")])} />,
          <BarsCard key="profit" title="Profit and discounts, now and before" subtitle={`Before: ${before}`} rows={moneyBars([...pair("Gross profit"), ...pair("Discounts")])} />,
        ],
      }
    }
    case "peak_hours": {
      const hours = rowsOf(data, "by_hour")
      const days = rowsOf(data, "by_weekday")
      const busy = hours.some((row) => num(row.orders) > 0)
      const orders = sum(days, "orders")
      return {
        kpis: [
          { label: "Busiest hour", value: summary.busiest_hour || "—", hint: "Most orders started in this hour", tone: "amber" },
          { label: "Busiest day", value: summary.busiest_day || "—", hint: "Most orders on this weekday", tone: "rose" },
          { label: "Orders", value: formatNumber(orders), tone: "sky" },
          { label: "Sales", value: money(sum(days, "sales")), tone: "emerald" },
        ],
        charts: [
          <ChartCard key="hours" title="Orders by hour" subtitle="All days of these dates together" className="lg:col-span-2">
            {busy ? <AreaChart whole points={hours.map((row) => ({ label: row.hour, hint: row.hour, value: num(row.orders) }))} format={(value) => formatNumber(round2(value))} /> : <Empty />}
          </ChartCard>,
          <BarsCard key="days" title="Orders by weekday" subtitle="With the sales of that day" rows={busy ? days.map((row) => ({ label: row.weekday, value: num(row.orders), valueText: `${formatNumber(row.orders)} orders`, sub: money(row.sales) })) : []} />,
          <DonutCard key="sales" title="Sales by weekday" subtitle="Each weekday's part of the sales" slices={topSlices(days.map((row) => ({ label: row.weekday, value: num(row.sales) })), 7)} />,
        ],
      }
    }
    case "variance": {
      const batches = rowsOf(data, "batches")
      const reasons = Object.entries(summary.loss_value_by_reason || {}).map(([reason, value]) => ({ label: label(reason), value: num(value) }))
      return {
        charts: [
          <BarsCard
            key="cash"
            title="Cash short or over by batch"
            subtitle="Counted − expected: green over, red short"
            rows={batches.slice().sort((a, b) => Math.abs(num(b.variance)) - Math.abs(num(a.variance))).slice(0, 8).map((row) => ({ label: `#${row.batch} · ${row.cashier || "—"}`, value: Math.abs(num(row.variance)), valueText: money(row.variance), sub: num(row.variance) < 0 ? "short" : "over", color: num(row.variance) < 0 ? STATUS.short : STATUS.ok }))}
            empty="Every closed batch balanced."
          />,
          <DonutCard key="losses" title="Stock lost by reason" subtitle="At the products' cost price" centerLabel="Lost" slices={topSlices(reasons)} />,
        ],
      }
    }
    case "forecast": {
      const rows = rowsOf(data, "rows")
      const all = num(summary.products)
      const status = [
        { label: "Out of stock", value: num(summary.out_of_stock), color: STATUS.out },
        { label: "7 days or less", value: num(summary.critical_7_days), color: STATUS.critical },
        { label: "8 to 14 days", value: num(summary.low_14_days), color: STATUS.low },
      ]
      const rest = { label: "More, or no sales", value: Math.max(0, all - sum(status, "value")), color: STATUS.ok }
      return {
        kpis: [
          { label: "Products", value: formatNumber(all), tone: "sky" },
          { label: "Out of stock", value: formatNumber(summary.out_of_stock), hint: "None left", tone: "rose" },
          { label: "7 days or less", value: formatNumber(summary.critical_7_days), hint: "Order now", tone: "amber" },
          { label: "8 to 14 days", value: formatNumber(summary.low_14_days), hint: "Order soon", tone: "violet" },
        ],
        charts: [
          <BarsCard key="soon" title="Runs out first" subtitle="Days left at the average daily sale of these dates" rows={rows.filter((row) => row.days_left != null).slice(0, 8).map((row) => ({ label: row.product, value: num(row.days_left), valueText: `${formatNumber(row.days_left)} days`, sub: `${formatNumber(row.stock)} ${row.unit || ""} left`, color: STATUS[row.status] }))} empty="Nothing sold in these dates, so there is no forecast." />,
          <DonutCard key="status" title="Stock left" subtitle="How many products run out, and how soon" format={(value) => formatNumber(value)} centerLabel="Products" slices={[...status, rest].filter((slice) => slice.value > 0)} />,
        ],
      }
    }
    case "dead_stock": {
      const rows = rowsOf(data, "rows")
      const hint = pageHint(data, "rows")
      return {
        kpis: [
          { label: "Stock lines", value: formatNumber(summary.products), hint: "Product × location, not sold", tone: "rose" },
          { label: "Money stuck", value: money(summary.stock_value), hint: "At the products' cost price", tone: "amber" },
          { label: "Units in stock", value: formatNumber(summary.units_in_stock), tone: "sky" },
          { label: "Never sold", value: formatNumber(summary.never_sold), hint: "No sale up to the last date", tone: "violet" },
        ],
        charts: [
          <BarsCard key="value" title="Most money stuck" subtitle={hint || "Stock at cost price"} rows={moneyBars(rows.map((row) => ({ label: `${row.product} · ${row.location}`, value: num(row.stock_value), stock: `${formatNumber(row.stock)} ${row.unit || ""}` })).sort((a, b) => b.value - a.value).slice(0, 8), { sub: (row) => row.stock })} empty="Everything in stock sold in these dates." />,
          <DonutCard key="where" title="Money stuck by location" subtitle={hint || "Stock at cost price"} slices={topSlices(groupSum(rows, "location", "stock_value"))} />,
        ],
      }
    }
    case "customers": {
      const top = rowsOf(data, "top_customers")
      const udhaar = rowsOf(data, "udhaar")
      return {
        charts: [
          <BarsCard key="top" title="Top customers" subtitle="Most spent in these dates" rows={moneyBars(top.map((row) => ({ label: row.customer || `#${row.customer_number}`, value: num(row.total_spent), orders: row.orders })).sort((a, b) => b.value - a.value).slice(0, 8), { sub: (row) => `${formatNumber(row.orders)} orders` })} empty="No sale had a customer on it in these dates." />,
          <BarsCard key="udhaar" title="Most udhaar owed" subtitle="Still owed today, whatever the dates" rows={moneyBars(udhaar.slice(0, 8).map((row) => ({ label: row.customer || `#${row.customer_number}`, value: num(row.remaining_debt), color: STATUS.low })))} empty="Nobody owes udhaar." />,
        ],
      }
    }
    case "suppliers": {
      const rows = rowsOf(data, "rows")
      return {
        charts: [
          <BarsCard key="received" title="Received by supplier" subtitle="At the products' cost price" rows={moneyBars(rows.filter((row) => num(row.received_cost)).slice(0, 8).map((row) => ({ label: row.supplier, value: num(row.received_cost), units: row.units_received })), { sub: (row) => `${formatNumber(row.units)} units` })} empty="No stock received from a supplier in these dates." />,
          <BarsCard key="returned" title="Returned to supplier" subtitle="At the products' cost price" rows={moneyBars(rows.filter((row) => num(row.returned_cost)).map((row) => ({ label: row.supplier, value: num(row.returned_cost), units: row.units_returned })).sort((a, b) => b.value - a.value).slice(0, 8), { sub: (row) => `${formatNumber(row.units)} units` })} empty="Nothing returned in these dates." />,
        ],
      }
    }
    default:
      return { charts: [] }
  }
}

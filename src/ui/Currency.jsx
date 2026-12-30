import { currencyByCode, storeCurrency, withSymbol } from "../lib/currency.js"

/** Plain number (no currency) — qty, units, stock, etc. */
export function formatNumber(value, options = {}) {
  const { fallback = "—", maximumFractionDigits = 2 } = options
  const n = Number(value)
  if (Number.isNaN(n)) return fallback
  return n.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  })
}

/**
 * An amount in the store's currency: its symbol, side and decimal places (see lib/currency.js).
 * @param {unknown} value
 * @param {{ currency?: string, fallback?: string, signed?: boolean }} [options] currency: another currency's code (e.g. a bill in PKR)
 */
export function formatCurrency(value, options = {}) {
  const { fallback = "—" } = options
  const currency = options.currency ? currencyByCode(options.currency) : storeCurrency()
  const n = Number(value)
  if (Number.isNaN(n)) return fallback
  const formatted = formatNumber(Math.abs(n), { fallback, maximumFractionDigits: Number(currency.decimal_places) })
  if (formatted === fallback) return fallback
  // A negative amount always keeps its minus: without it a loss (gross profit −3,759) read as a
  // profit and a short cash count as an over count. (options.signed is no longer needed.)
  const sign = n < 0 && Number(formatted.replace(/[^0-9.]/g, "")) !== 0 ? "−" : ""
  return `${sign}${withSymbol(formatted, currency)}`
}

/**
 * An amount on the page, in the store's currency.
 *
 * @example
 * <Currency value={order.total_amount} />
 * <Currency value={discount} signed />
 */
export function Currency({
  value,
  currency,
  fallback = "—",
  signed = false,
  className = "",
}) {
  return (
    <span className={["tabular-nums", className].filter(Boolean).join(" ")}>
      {formatCurrency(value, { currency, fallback, signed })}
    </span>
  )
}

export default Currency

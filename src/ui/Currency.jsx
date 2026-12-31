import { currencyByCode, storeCurrency, withSymbol } from "../lib/currency.js"

/** Plain number (no currency) — qty, units, stock, etc. */
export function formatNumber(value, options = {}) {
  const { fallback = "—", minimumFractionDigits = 0, maximumFractionDigits = 2 } = options
  const n = Number(value)
  if (Number.isNaN(n)) return fallback
  return n.toLocaleString(undefined, {
    minimumFractionDigits,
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
  // A whole amount is shown whole; one with paisa or cents shows all their digits (464,132.50, never 464,132.5).
  const places = Number(currency.decimal_places)
  const whole = Number(Math.abs(n).toFixed(places)) % 1 === 0
  const formatted = formatNumber(Math.abs(n), { fallback, minimumFractionDigits: whole ? 0 : places, maximumFractionDigits: places })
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

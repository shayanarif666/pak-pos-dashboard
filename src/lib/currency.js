/*
 * The currency the whole dashboard shows money in: the store's own (Settings → Currency), PKR until it
 * is known and for the Super Admin. AppShell sets it before a page is drawn and draws the page again
 * when it changes, so money() and the "(Rs)" labels need no prop for it. Amounts are never converted.
 */
export const PKR = { code: "PKR", name: "Pakistani Rupee", symbol: "Rs", decimal_places: 2, symbol_position: "before" }

/** The currencies to pick from; any other is typed in. Symbols are plain letters or signs every till can print. */
export const CURRENCIES = [
  PKR,
  { code: "USD", name: "US Dollar", symbol: "$" },
  { code: "EUR", name: "Euro", symbol: "€" },
  { code: "GBP", name: "British Pound", symbol: "£" },
  { code: "AED", name: "UAE Dirham", symbol: "AED" },
  { code: "SAR", name: "Saudi Riyal", symbol: "SAR" },
  { code: "QAR", name: "Qatari Riyal", symbol: "QAR" },
  { code: "OMR", name: "Omani Rial", symbol: "OMR" },
  { code: "KWD", name: "Kuwaiti Dinar", symbol: "KWD" },
  { code: "BHD", name: "Bahraini Dinar", symbol: "BHD" },
  { code: "INR", name: "Indian Rupee", symbol: "₹" },
  { code: "BDT", name: "Bangladeshi Taka", symbol: "Tk" },
  { code: "AFN", name: "Afghan Afghani", symbol: "Af" },
  { code: "LKR", name: "Sri Lankan Rupee", symbol: "LKR" },
  { code: "MYR", name: "Malaysian Ringgit", symbol: "RM" },
  { code: "TRY", name: "Turkish Lira", symbol: "₺" },
  { code: "CNY", name: "Chinese Yuan", symbol: "¥" },
  { code: "CAD", name: "Canadian Dollar", symbol: "CA$" },
  { code: "AUD", name: "Australian Dollar", symbol: "A$" },
].map((row) => ({ decimal_places: 2, symbol_position: "before", ...row }))

let active = PKR

/** Makes this the dashboard's currency (null = PKR); returns a text that changes only when the currency does. */
export function setStoreCurrency(currency) {
  active = currency?.symbol ? { ...PKR, ...currency } : PKR
  return [active.code, active.symbol, active.decimal_places, active.symbol_position].join("|")
}

export const storeCurrency = () => active
export const currencySymbol = () => active.symbol

/** A currency by its code: the store's own, PKR, or any other one shown by its code. */
export function currencyByCode(code) {
  if (!code || code === active.code) return active
  return code === "PKR" ? PKR : { ...PKR, code, symbol: code }
}

/** "Rs 1,250" / "1,250 kr": a written number with the currency's symbol on its side. */
export const withSymbol = (text, currency = active) => (currency.symbol_position === "after" ? `${text} ${currency.symbol}` : `${currency.symbol} ${text}`)

/** Is it a real currency (ISO 4217)? A browser without the list takes any 3 letters. */
export function isCurrencyCode(code) {
  const known = Intl.supportedValuesOf?.("currency")
  return known ? known.includes(code) || CURRENCIES.some((row) => row.code === code) : /^[A-Z]{3}$/.test(code)
}

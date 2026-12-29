import { money } from "./cells.jsx"
import { PAYMENT_METHOD_LABEL } from "./format.js"

export const methodLabel = (method) => (method === "credit" ? "Udhaar" : PAYMENT_METHOD_LABEL[method] || method)

/** A tax's rate as text: 15% or, for a fixed one, Rs 20. */
export const taxRate = (type, value) => (type === "fixed" ? money(value) : `${Number(value)}%`)

/**
 * The methods of a tax that pay another rate than its value, methods with the same rate together:
 * { card: 8, raast: 8, online: 5 } → ["Card, Raast 8%", "Online payment 5%"].
 */
export function methodRates(tax) {
  const groups = new Map()
  for (const [method, value] of Object.entries(tax?.method_values || {})) {
    if (Number(value) === Number(tax.value)) continue
    groups.set(value, [...(groups.get(value) || []), methodLabel(method)])
  }
  return [...groups].map(([value, methods]) => `${methods.join(", ")} ${taxRate(tax.type, value)}`)
}

/** What a sale was charged: "15%", or on a split payment each method's rate: "Cash 15% + Card 8%". */
export const chargedRate = (tax) =>
  tax.by_method?.length ? tax.by_method.map((row) => `${methodLabel(row.method)} ${taxRate(tax.type, row.value ?? row.rate)}`).join(" + ") : taxRate(tax.type, tax.value)

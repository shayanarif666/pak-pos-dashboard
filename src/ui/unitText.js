import { formatNumber } from "./Currency.jsx"

const PLURAL = { box: "boxes", dozen: "dozen", piece: "pieces" }
// Counted things take an s; a measure (kg, gram, litre, ml…) stays as it is.
const COUNTED = new Set(["packet", "pack", "bottle", "can", "carton", "bag", "jar", "roll", "strip", "tablet", "unit", "item", "sachet", "pouch", "bar", "tin", "tube", "pair", "set", "line", "location", "product", "order", "refund", "payment", "variant", "day"])

/** "1 piece", "5 pieces", "2.5 kg", "1 line": a number with its word, in the plural when there is more than one. */
export function unitText(value, unit) {
  const word = String(unit || "").trim()
  const n = Number(value)
  const shown = Math.abs(n) === 1 ? word : PLURAL[word.toLowerCase()] || (COUNTED.has(word.toLowerCase()) ? `${word}s` : word)
  return [formatNumber(value, { maximumFractionDigits: 3 }), shown].filter(Boolean).join(" ")
}

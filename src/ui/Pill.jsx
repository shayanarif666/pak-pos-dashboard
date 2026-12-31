/*
 * Badges: a pill in a soft 100 tint with bold 700 text (rose 600), no border. No dot unless asked.
 */
const TONES = {
  emerald: { wrap: "bg-green-100 text-green-700", dot: "bg-green-500" },
  teal: { wrap: "bg-teal-100 text-teal-700", dot: "bg-teal-500" },
  amber: { wrap: "bg-amber-100 text-amber-700", dot: "bg-amber-500" },
  orange: { wrap: "bg-orange-100 text-orange-700", dot: "bg-orange-500" },
  sky: { wrap: "bg-sky-100 text-sky-700", dot: "bg-sky-500" },
  brand: { wrap: "bg-brand-100 text-brand-700", dot: "bg-brand-600" },
  violet: { wrap: "bg-violet-100 text-violet-700", dot: "bg-violet-500" },
  indigo: { wrap: "bg-indigo-100 text-indigo-700", dot: "bg-indigo-500" },
  rose: { wrap: "bg-rose-100 text-rose-600", dot: "bg-rose-500" },
  blue: { wrap: "bg-blue-100 text-blue-700", dot: "bg-blue-500" },
  fuchsia: { wrap: "bg-fuchsia-100 text-fuchsia-700", dot: "bg-fuchsia-500" },
  cyan: { wrap: "bg-cyan-100 text-cyan-700", dot: "bg-cyan-500" },
  zinc: { wrap: "bg-slate-100 text-slate-600", dot: "bg-slate-400" },
}

/** "stock_out" -> "Stock out", "clock_in" -> "Clock in". */
export function prettyStatus(value) {
  const text = String(value ?? "").replaceAll("_", " ").trim()
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : ""
}

export function Pill({ tone = "zinc", label, children, className = "", dot = false }) {
  const style = TONES[tone] || TONES.zinc
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold leading-4",
        style.wrap,
        className,
      ].join(" ")}
    >
      {dot ? <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} aria-hidden="true" /> : null}
      {label ? <span className="font-semibold opacity-75">{label}:</span> : null}
      <span className="inline-flex items-center gap-1">{typeof children === "string" ? prettyStatus(children) : children}</span>
    </span>
  )
}

/** Badge for any status-like value; colour comes from statusTone() unless a tone is given. */
export function StatusBadge({ value, tone, label, children, className = "" }) {
  return (
    <Pill tone={tone || statusTone(value)} label={label} className={className}>
      {children ?? prettyStatus(value)}
    </Pill>
  )
}

const GREEN = [
  "live", "active", "paid", "enabled", "yes", "completed", "complete", "success", "approved",
  "ok", "in stock", "stock_in", "transfer_in", "credit", "published", "open", "balanced",
  "delivered", "valid", "clock_in",
]
const AMBER = [
  "pending", "draft", "monthly", "warning", "initiated", "low", "low stock", "partial", "partial_refunded",
  "adjustment", "count", "processing", "unpublished", "partial_refund", "on_the_way",
]
const RED = [
  "failed", "login_failed", "revoked", "off", "no", "inactive", "cancelled", "canceled", "voided", "void",
  "expired", "rejected", "critical", "out of stock", "stock_out", "transfer_out",
  "debit", "suspended", "damage", "theft", "waste", "out",
]
const VIOLET = ["yearly", "web", "refunded", "refund", "complete_refund", "custom", "mixed", "superadmin"]
const BRAND = ["pos", "store_admin", "default", "sale"]
// Finished, not wrong: a closed batch, a staff member off shift.
const SLATE = ["none", "closed", "clock_out", "clocked_out"]
const WALLETS = ["jazzcash", "easypaisa", "cod", "bank_transfer", "raast", "sadapay", "nayapay", "upaisa", "digital_wallet", "cheque", "online"]

export function statusTone(value) {
  const key = String(value || "").toLowerCase()
  if (GREEN.includes(key)) return "emerald"
  if (AMBER.includes(key)) return "amber"
  if (RED.includes(key)) return "rose"
  if (VIOLET.includes(key)) return "violet"
  if (BRAND.includes(key)) return "brand"
  if (SLATE.includes(key)) return "zinc"
  if (key === "cash") return "teal"
  if (key === "card") return "indigo"
  if (WALLETS.includes(key)) return "sky"
  if (key === "cashier") return "cyan"
  if (key === "manager") return "fuchsia"
  if (["grocery", "supermarket", "convenience"].includes(key)) return "brand"
  if (["boutique", "fashion", "clothing", "beauty", "jewelry"].includes(key)) return "fuchsia"
  if (["retail", "electronics", "wholesale"].includes(key)) return "blue"
  if (["pharmacy", "cafe", "bakery", "restaurant"].includes(key)) return "cyan"
  if (["furniture", "hardware", "sports", "books", "other"].includes(key)) return "violet"
  return "zinc"
}

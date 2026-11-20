/*
 * Badges: a small rounded label in a soft tint with its 700 / 800 text (readable on white). No dot unless asked.
 */
const TONES = {
  emerald: { wrap: "bg-emerald-50 text-emerald-800 ring-emerald-200", dot: "bg-emerald-500" },
  teal: { wrap: "bg-teal-50 text-teal-800 ring-teal-200", dot: "bg-teal-500" },
  amber: { wrap: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500" },
  orange: { wrap: "bg-orange-50 text-orange-800 ring-orange-200", dot: "bg-orange-500" },
  sky: { wrap: "bg-sky-50 text-sky-800 ring-sky-200", dot: "bg-sky-500" },
  brand: { wrap: "bg-brand-50 text-brand-800 ring-brand-200", dot: "bg-brand-600" },
  violet: { wrap: "bg-violet-50 text-violet-800 ring-violet-200", dot: "bg-violet-500" },
  indigo: { wrap: "bg-indigo-50 text-indigo-800 ring-indigo-200", dot: "bg-indigo-500" },
  rose: { wrap: "bg-rose-50 text-rose-800 ring-rose-200", dot: "bg-rose-500" },
  blue: { wrap: "bg-blue-50 text-blue-800 ring-blue-200", dot: "bg-blue-500" },
  fuchsia: { wrap: "bg-fuchsia-50 text-fuchsia-800 ring-fuchsia-200", dot: "bg-fuchsia-500" },
  cyan: { wrap: "bg-cyan-50 text-cyan-800 ring-cyan-200", dot: "bg-cyan-500" },
  zinc: { wrap: "bg-slate-100 text-slate-700 ring-slate-200", dot: "bg-slate-400" },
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
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-[3px] text-xs font-medium leading-4 ring-1 ring-inset",
        style.wrap,
        className,
      ].join(" ")}
    >
      {dot ? <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} aria-hidden="true" /> : null}
      {label ? <span className="font-medium opacity-70">{label}:</span> : null}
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
  "failed", "revoked", "off", "no", "inactive", "cancelled", "canceled", "voided", "void",
  "expired", "rejected", "critical", "out of stock", "stock_out", "transfer_out",
  "debit", "suspended", "damage", "theft", "waste", "out", "clock_out", "clocked_out",
]
const VIOLET = ["yearly", "web", "refunded", "refund", "complete_refund", "custom", "mixed", "superadmin"]
const BRAND = ["pos", "store_admin", "default", "sale"]
const SLATE = ["closed", "none"]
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

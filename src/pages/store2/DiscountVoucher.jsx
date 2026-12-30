import { Link, useNavigate } from "react-router-dom"
import { CalendarClock, Gift } from "lucide-react"
import { Pill } from "../../ui/Pill.jsx"
import { RowActions } from "../../ui/RowActions.jsx"
import { Switch } from "../../ui/Switch.jsx"
import { formatDate } from "../../ui/format.js"
import { rewardText, valueText } from "./discountText.js"

/** The colours of the three kinds. */
export const TONES = {
  order: { chip: "bg-emerald-50 text-emerald-700", stub: "bg-emerald-50 text-emerald-700" },
  bulk: { chip: "bg-sky-50 text-sky-700", stub: "bg-sky-50 text-sky-700" },
  bundle: { chip: "bg-violet-50 text-violet-700", stub: "bg-violet-50 text-violet-700" },
}

/** live | scheduled | ended | off: what the till does with it now. */
export function stateOf(row, now = Date.now()) {
  if (!row.is_active) return "off"
  if (row.end_at && new Date(row.end_at).getTime() < now) return "ended"
  if (row.start_at && new Date(row.start_at).getTime() > now) return "scheduled"
  return "live"
}
const STATES = { live: ["Live", "emerald"], scheduled: ["Scheduled", "amber"], ended: ["Ended", "rose"], off: ["Off", "zinc"] }

function periodText(row) {
  if (row.start_at && row.end_at) return `${formatDate(row.start_at)} to ${formatDate(row.end_at)}`
  if (row.start_at) return `From ${formatDate(row.start_at)}`
  if (row.end_at) return `Until ${formatDate(row.end_at)}`
  return "No end date"
}
export const productText = (product) => (product ? `${product.title}${product.variant ? ` ${product.variant.name}` : ""}` : "Deleted product")

/** The big figure of a voucher: { top?, value, bottom }. */
function headline(type, row) {
  if (type === "order") return { value: valueText(row.discount_type, row.discount_value), bottom: "off the bill" }
  if (type === "bundle") return row.reward?.type === "free_item" ? { value: "Free", bottom: "item" } : { value: row.reward ? valueText(row.reward.type, row.reward.value) : "—", bottom: "off" }
  // The tier for the greatest quantity gives the most.
  const best = [...(row.tiers || [])].sort((a, b) => Number(b.min_qty) - Number(a.min_qty))[0]
  return best ? { top: row.tiers.length > 1 ? "Up to" : null, value: valueText(best.discount_type, best.discount_value), bottom: "off" } : { value: "—", bottom: "" }
}

/** What the customer has to do for it. */
function Terms({ type, row }) {
  if (type === "order") return <p className="text-sm text-slate-600">Picked at the till, for the whole bill.</p>
  if (type === "bulk") {
    return (
      <div className="space-y-2">
        <p className="truncate text-sm text-slate-600" title={productText(row.product)}>On <span className="font-medium text-slate-900">{productText(row.product)}</span></p>
        <ul className="flex flex-wrap gap-1.5">
          {[...(row.tiers || [])].sort((a, b) => a.min_qty - b.min_qty).map((tier, index) => (
            <li key={index} className="rounded-md bg-slate-100 px-2 py-1 text-xs tabular-nums text-slate-700">
              {Number(tier.min_qty)}+ {row.sale_unit === "pack" ? "packs" : "units"}: <span className="font-semibold text-slate-900">{valueText(tier.discount_type, tier.discount_value)} off</span>
            </li>
          ))}
        </ul>
      </div>
    )
  }
  return (
    <div className="space-y-1 text-sm text-slate-600">
      <p>Buy <span className="font-medium text-slate-900">{(row.products || []).map((product) => `${Number(product.qty)} × ${productText(product)}`).join(" + ")}</span></p>
      <p className="flex items-start gap-1.5">
        <Gift className="mt-0.5 h-4 w-4 shrink-0 text-violet-700" aria-hidden="true" />
        <span className="font-medium text-slate-900">{rewardText(row.reward)}</span>
      </p>
    </div>
  )
}

/**
 * One discount as a voucher: the stub with what it gives, a tear line, then the rest.
 * example / preview = only to look at (preview: the discount being typed in, with its own state and dates).
 */
export function Voucher({ type, row, example = false, preview = false, busy = false, onToggle, onEdit, onDelete }) {
  const navigate = useNavigate()
  const still = example || preview
  const state = example ? "live" : stateOf(row)
  const { top, value, bottom } = headline(type, row)
  const to = `/discounts/${type}/${row.id}`
  const notch = "absolute left-28 h-4 w-4 -translate-x-1/2 sm:left-32 rounded-full border border-slate-200 bg-[var(--color-canvas)]"
  return (
    <article className={`group relative flex overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${still ? "" : "transition duration-150 hover:border-brand-300 hover:shadow-[0_8px_24px_-12px_rgba(16,24,40,0.25)]"}`}>
      <div className={`flex w-28 shrink-0 flex-col items-center justify-center px-2 py-5 text-center sm:w-32 ${state === "live" || state === "scheduled" ? TONES[type].stub : "bg-slate-100 text-slate-500"}`}>
        {top ? <span className="text-xs font-medium">{top}</span> : null}
        <span className={`max-w-full break-words font-bold leading-tight tracking-tight tabular-nums ${value.length > 8 ? "text-base" : value.length > 5 ? "text-xl" : "text-3xl"}`}>{value}</span>
        <span className="text-xs font-medium">{bottom}</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col border-l-2 border-dashed border-slate-200 p-4">
        <span className={`${notch} -top-2`} aria-hidden="true" />
        <span className={`${notch} -bottom-2`} aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 text-base font-semibold leading-6 text-slate-900">
            {still ? <span className="line-clamp-2 break-words">{row.name}</span> : (
              // The whole card opens the discount; its buttons lie above this link.
              <Link to={to} className="line-clamp-2 break-words outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline">{row.name}</Link>
            )}
          </h3>
          {example ? <Pill>Example</Pill> : <Pill tone={STATES[state][1]}>{STATES[state][0]}</Pill>}
        </div>
        <div className="mt-1.5 flex-1"><Terms type={type} row={row} /></div>
        {preview && type !== "order" ? <p className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500"><CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {periodText(row)}</p> : null}
        {still ? null : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-slate-100 pt-3">
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
              {type === "order" ? `#${row.id}` : <><CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {periodText(row)}</>}
            </span>
            <span className="relative z-10 ml-auto flex items-center gap-2">
              <RowActions onView={() => navigate(to)} onEdit={onEdit} onDelete={onDelete} />
              <Switch checked={Boolean(row.is_active)} disabled={busy} onChange={onToggle} label={`${row.name}: on or off`} />
            </span>
          </div>
        )}
      </div>
    </article>
  )
}

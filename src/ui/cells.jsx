import { orderNumber } from "./orderNumber.js"
import { useLocation } from "react-router-dom"
import { useApiList } from "../lib/apiList.js"
import { formatCurrency, formatNumber } from "./Currency.jsx"
import { formatDate, formatDateTime, PAYMENT_METHOD_LABEL } from "./format.js"
import { Pill, StatusBadge } from "./Pill.jsx"

/** Money in the store's currency; currency: the code of another one (a bill in PKR). */
export const money = (value, currency) => formatCurrency(value, { currency })
/** A +/− amount (variance, change): keeps the minus sign that money() leaves out. */
export const signedMoney = (value) => formatCurrency(value, { signed: true })
export const Money = ({ value, currency, className = "" }) => <span className={`font-semibold tabular-nums text-slate-900 ${className}`}>{money(value, currency)}</span>
export const qty = (value) => formatNumber(value, { maximumFractionDigits: 3 })

/** "06 Nov 2026" over "1:10 PM". */
export function DateCell({ value, dateOnly = false }) {
  if (!value) return <span className="text-slate-400">—</span>
  if (dateOnly) return <span className="tabular-nums text-slate-700">{formatDate(value)}</span>
  const date = new Date(value)
  return (
    <span className="flex flex-col leading-tight">
      <span className="font-medium tabular-nums text-slate-800">{formatDate(value)}</span>
      <span className="text-xs tabular-nums text-slate-500">{date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</span>
    </span>
  )
}
export const dateTime = formatDateTime

/** A "#12" number chip. */
export const IdChip = ({ value, prefix = "#" }) => (
  <span className="font-mono text-xs font-medium tabular-nums text-slate-500">
    {prefix}
    {value ?? "—"}
  </span>
)

/** The number of a sale or a transaction, as on its receipt; the whole till number shows on hover. */
export const OrderNumber = ({ row }) => (
  <span title={row?.client_local_id || undefined} className="whitespace-nowrap font-mono text-xs font-semibold tabular-nums text-slate-700">
    {orderNumber(row)}
  </span>
)

/** A product (and its variant): an initials tile (or its image), the name and the SKU under it. */
export function ProductCell({ product, name = null, sku = undefined, image = undefined }) {
  if (!product) return <span className="font-medium text-slate-900">{name || "—"}</span>
  const variant = product.variant
  const title = variant && !String(product.title).includes(variant.name) ? `${product.title} - ${variant.name}` : product.title
  const code = sku === undefined ? product.sku : sku
  const picture = image === undefined ? product.image_url || product.image : image
  const initials = String(title || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase()
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      {picture ? (
        <img src={picture} alt="" className="h-8 w-8 shrink-0 rounded-md border border-slate-200 object-cover" />
      ) : (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">{initials}</span>
      )}
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate font-medium text-slate-900">{title}</span>
        {code ? <span className="truncate font-mono text-[11px] text-slate-500">{code}</span> : null}
      </span>
    </span>
  )
}

/** A person { name, role } with an initials avatar. showRole false: the table has a Role column. avatar false: a table short of width. */
export function PersonCell({ person, showRole = true, avatar = true }) {
  if (!person) return <span className="text-slate-400">—</span>
  const initials = String(person.name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase()
  return (
    <span className="inline-flex items-center gap-2.5">
      {avatar ? <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-semibold text-brand-800 ring-1 ring-inset ring-brand-100">{initials}</span> : null}
      <span className="flex flex-col leading-tight">
        <span className="font-semibold text-slate-900">{person.name}</span>
        {showRole && person.role ? <span className="text-xs capitalize text-slate-500">{String(person.role).replaceAll("_", " ")}</span> : null}
      </span>
    </span>
  )
}

export const MethodBadge = ({ method }) => <StatusBadge value={method}>{PAYMENT_METHOD_LABEL[method] || method}</StatusBadge>
export const Badge = StatusBadge
export { Pill }

/**
 * One row of a list the API has no GET /…/:id for: the row handed over by the list page (router state),
 * else found by its id in the list (up to 200 rows).
 */
export function useRowFromList(path, id, params = {}, idOf = (row) => row.id) {
  const location = useLocation()
  const given = location.state?.row && String(idOf(location.state.row)) === String(id) ? location.state.row : null
  const query = useApiList(path, { limit: 200, ...params }, { enabled: !given })
  const row = given || (query.data?.rows || []).find((entry) => String(idOf(entry)) === String(id)) || null
  return { row, isPending: !given && query.isPending, error: query.error, notFound: !given && !query.isPending && !row }
}

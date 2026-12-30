import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { ArrowRight, CalendarClock, Gift, Plus, Search, X } from "lucide-react"
import { useApiOne } from "../../lib/apiList.js"
import { rowsToTables } from "../../lib/exportFile.js"
import { Button } from "../../ui/Button.jsx"
import { ExportButton } from "../../ui/ExportButton.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { PageHeader } from "../../ui/PageHeader.jsx"
import { Pill } from "../../ui/Pill.jsx"
import { RowActions } from "../../ui/RowActions.jsx"
import { Spinner } from "../../ui/Spinner.jsx"
import { Switch } from "../../ui/Switch.jsx"
import { useTabParam } from "../../ui/Tabs.jsx"
import { useToast } from "../../ui/Toast.jsx"
import { formatDate } from "../../ui/format.js"
import { useBulkPatch, useRemove } from "./common.jsx"
import { DISCOUNT_KINDS } from "./DiscountFormPage.jsx"
import { rewardText, valueText } from "./discountText.js"

/*
 * Discounts: pick one of the three kinds, and see its discounts as vouchers (what the customer gets, on
 * what, when, on / off). Everything is loaded once; search and Live / Not live filter what is loaded, so
 * the counts of the kinds stay the real ones.
 */

const API_OF = { order: "/api/v1/discounts", bulk: "/api/v1/bulk-discounts", bundle: "/api/v1/bundle-discounts" }
const ROWS_OF = { order: "discounts", bulk: "bulk_discounts", bundle: "bundle_discounts" }
const KINDS = Object.entries(DISCOUNT_KINDS).map(([type, kind]) => ({ type, ...kind }))
const TONES = {
  order: { chip: "bg-emerald-50 text-emerald-700", stub: "bg-emerald-50 text-emerald-700" },
  bulk: { chip: "bg-sky-50 text-sky-700", stub: "bg-sky-50 text-sky-700" },
  bundle: { chip: "bg-violet-50 text-violet-700", stub: "bg-violet-50 text-violet-700" },
}
const EXAMPLES = {
  order: { name: "Azadi Sale", discount_type: "percentage", discount_value: 10 },
  bulk: { name: "Buy more Pepsi", product: { title: "Pepsi 1.5 L" }, sale_unit: "unit", tiers: [{ min_qty: 6, discount_type: "percentage", discount_value: 5 }, { min_qty: 12, discount_type: "percentage", discount_value: 10 }] },
  bundle: { name: "Burger deal", products: [{ qty: 2, title: "Burger" }, { qty: 1, title: "Fries" }], reward: { type: "free_item", items: [{ qty: 1, product: { title: "Pepsi" } }] } },
}

/** live | scheduled | ended | off: what the till does with it now. */
function stateOf(row, now = Date.now()) {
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
const productText = (product) => (product ? `${product.title}${product.variant ? ` ${product.variant.name}` : ""}` : "Deleted product")
const searchText = (row) => [row.id, row.name, row.product && productText(row.product), ...(row.products || []).map(productText), row.reward && rewardText(row.reward)].filter(Boolean).join(" ").toLowerCase()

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
          {[...(row.tiers || [])].sort((a, b) => a.min_qty - b.min_qty).map((tier) => (
            <li key={tier.min_qty} className="rounded-md bg-slate-100 px-2 py-1 text-xs tabular-nums text-slate-700">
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

/** One discount as a voucher: the stub with what it gives, a tear line, then the rest. example = only to look at. */
function Voucher({ type, row, example = false, busy = false, onToggle, onEdit, onDelete }) {
  const navigate = useNavigate()
  const state = example ? "live" : stateOf(row)
  const { top, value, bottom } = headline(type, row)
  const to = `/discounts/${type}/${row.id}`
  const notch = "absolute left-28 h-4 w-4 -translate-x-1/2 sm:left-32 rounded-full border border-slate-200 bg-[var(--color-canvas)]"
  return (
    <article className={`group relative flex overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${example ? "" : "transition duration-150 hover:border-brand-300 hover:shadow-[0_8px_24px_-12px_rgba(16,24,40,0.25)]"}`}>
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
            {example ? row.name : (
              // The whole card opens the discount; its buttons lie above this link.
              <Link to={to} className="line-clamp-2 break-words outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline">{row.name}</Link>
            )}
          </h3>
          {example ? <Pill>Example</Pill> : <Pill tone={STATES[state][1]}>{STATES[state][0]}</Pill>}
        </div>
        <div className="mt-1.5 flex-1"><Terms type={type} row={row} /></div>
        {example ? null : (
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

/** Add Discount: a menu of the three kinds, each opening its own form. */
function AddDiscountMenu() {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative" onKeyDown={(event) => { if (event.key === "Escape") setOpen(false) }} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
      <Button onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-haspopup="menu">
        <Plus className="h-4 w-4" /> Add Discount
      </Button>
      {open ? (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_32px_-12px_rgba(16,24,40,0.25)]">
          {KINDS.map(({ type, label, about, icon: Icon }) => (
            <Link key={type} role="menuitem" to={`/discounts/new/${type}`} onClick={() => setOpen(false)} className="flex items-start gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-100">
              <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${TONES[type].chip}`}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900">{label}</span>
                <span className="block text-xs text-slate-500">{about}</span>
              </span>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  )
}

/** The three kinds: what each one does, how many there are, and which one is shown below. */
function KindPicker({ value, onChange, data }) {
  return (
    <div role="tablist" aria-label="Kind of discount" className="grid grid-cols-3 gap-2 sm:gap-3">
      {KINDS.map(({ type, label, about, tab, icon: Icon }) => {
        const on = value === tab
        const rows = data[ROWS_OF[type]] || []
        const live = rows.filter((row) => stateOf(row) === "live").length
        return (
          <button
            key={type}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(tab)}
            className={`flex min-w-0 flex-col rounded-xl border bg-white p-3 text-left outline-none transition focus-visible:ring-4 focus-visible:ring-brand-500/25 sm:p-4 ${on ? "border-brand-600 ring-1 ring-brand-600" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"}`}
          >
            <span className="flex w-full items-center justify-between gap-2">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-10 sm:w-10 ${TONES[type].chip}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-2xl font-semibold leading-none tabular-nums text-slate-900">{rows.length}</span>
            </span>
            <span className="mt-3 block text-sm font-semibold text-slate-900">{label.replace(" discount", "")}<span className="max-sm:hidden"> discounts</span></span>
            <span className="mt-1 hidden text-sm text-slate-600 sm:block">{about}</span>
            <span className={`mt-auto pt-1.5 text-xs font-medium sm:pt-2.5 ${live ? "text-emerald-700" : "text-slate-500"}`}>{live ? `${live} live now` : "None live"}</span>
          </button>
        )
      })}
    </div>
  )
}

export function DiscountsListPage() {
  const navigate = useNavigate()
  const remove = useRemove()
  const patch = useBulkPatch()
  const { toast } = useToast()
  const [show, setShow] = useState("")
  const [text, setText] = useState("")
  const [editing, setEditing] = useState(null)
  // The discount being switched on or off: "bulk-3".
  const [busy, setBusy] = useState("")
  const query = useApiOne("/api/v1/discounts/lists")
  const data = query.data?.data || { discounts: [], bulk_discounts: [], bundle_discounts: [] }
  const [tab, setTab] = useTabParam(KINDS.map((kind) => [kind.tab]))
  const kind = KINDS.find((row) => row.tab === tab)
  const { type } = kind
  const noun = `${kind.label.toLowerCase()}s`
  const all = data[ROWS_OF[type]] || []
  const words = text.trim().toLowerCase()
  const rows = all.filter((row) => (!show || (stateOf(row) === "live") === (show === "live")) && (!words || searchText(row).includes(words)))

  async function toggle(row, is_active) {
    setBusy(`${type}-${row.id}`)
    try {
      await patch(`${API_OF[type]}/bulk`, { id: row.id, is_active }, `${row.name} is ${is_active ? "on" : "off"}`)
    } catch (err) {
      toast(err?.message || "Could not change the discount", "error")
    } finally {
      setBusy("")
    }
  }

  return (
    <section className="space-y-5">
      <PageHeader
        title="Discounts"
        description="Money off the bill, cheaper by quantity, or a reward for buying together."
        actions={
          <>
            <ExportButton name="discounts" getTables={() => [...rowsToTables("Order discounts", data.discounts), ...rowsToTables("Bulk discounts", data.bulk_discounts), ...rowsToTables("Bundle discounts", data.bundle_discounts)]} />
            <AddDiscountMenu />
          </>
        }
      />
      {query.isPending ? (
        <div className="flex justify-center py-16"><Spinner /></div>
      ) : query.error ? (
        <div className="card px-6 py-10 text-center text-sm text-rose-700">{query.error.message || "Could not load the discounts."}</div>
      ) : (
        <>
          <KindPicker value={tab} onChange={setTab} data={data} />
          {!all.length ? (
            <div className="card grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-2">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">No {noun} yet</h2>
                <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">{kind.about} Add the first one and it is ready at the till.</p>
                <Button className="mt-5" onClick={() => navigate(`/discounts/new/${type}`)}>
                  <Plus className="h-4 w-4" aria-hidden="true" /> Add {kind.label.toLowerCase()} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
              <div className="w-full max-w-md justify-self-center lg:justify-self-end"><Voucher type={type} row={EXAMPLES[type]} example /></div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <label className="relative min-w-0 flex-1 basis-60 sm:max-w-sm">
                  <span className="sr-only">Search {noun}</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <input value={text} onChange={(event) => setText(event.target.value)} placeholder={type === "order" ? "Search by name" : "Search by name or product"} className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-9 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:border-brand-400" />
                  {text ? <button type="button" aria-label="Clear search" onClick={() => setText("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-900"><X className="h-4 w-4" aria-hidden="true" /></button> : null}
                </label>
                <div role="group" aria-label="Show" className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
                  {[["", "All"], ["live", "Live"], ["not", "Not live"]].map(([value, label]) => (
                    <button key={label} type="button" aria-pressed={show === value} onClick={() => setShow(value)} className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${show === value ? "bg-brand-700 text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {rows.length ? (
                <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                  {rows.map((row) => (
                    <Voucher
                      key={`${type}-${row.id}`}
                      type={type}
                      row={row}
                      busy={busy === `${type}-${row.id}`}
                      onToggle={(next) => toggle(row, next)}
                      // A bulk discount opens its full form (tiers, dates…); order and bundle keep the quick edit.
                      onEdit={() => (type === "bulk" ? navigate(`/discounts/edit/bulk/${row.id}`) : setEditing({ type, row }))}
                      onDelete={() => remove(`${API_OF[type]}/${row.id}`, `${type} discount #${row.id}`)}
                    />
                  ))}
                </div>
              ) : (
                <div className="card px-6 py-10 text-center">
                  <p className="text-sm text-slate-600">No {show === "live" ? "live " : show ? "switched off, scheduled or ended " : ""}{noun}{words ? ` match “${text.trim()}”` : ""}.</p>
                  <Button variant="ghost" className="mt-4" onClick={() => { setText(""); setShow("") }}>Show all {all.length}</Button>
                </div>
              )}
            </>
          )}
        </>
      )}
      <FormModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Edit ${editing?.type} discount #${editing?.row.id ?? ""}`}
        description="Change the discount's name, value or status."
        submitLabel="Save changes"
        initial={editing ? { name: editing.row.name, discount_type: editing.row.discount_type, discount_value: editing.row.discount_value, is_active: Boolean(editing.row.is_active) } : {}}
        fields={[
          { key: "name", label: "Name", required: true, span: 2 },
          ...(editing?.type === "order"
            ? [
                { key: "discount_type", label: "Type", type: "select", options: [{ value: "percentage", label: "Percentage" }, { value: "fixed", label: "Fixed" }] },
                { key: "discount_value", label: "Value", type: "number" },
              ]
            : []),
          { key: "is_active", label: "Active", type: "switch" },
        ]}
        onSubmit={(values) => {
          const body = { name: values.name, is_active: Boolean(values.is_active) }
          if (editing.type === "order") Object.assign(body, { discount_type: values.discount_type, discount_value: Number(values.discount_value) })
          return patch(`${API_OF[editing.type]}/bulk`, { id: editing.row.id, ...body }, "Discount updated")
        }}
      />
    </section>
  )
}

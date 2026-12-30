import { useRef, useState } from "react"
import { Link } from "react-router-dom"
import { Banknote, HandCoins, MapPin, Smartphone, Wallet } from "lucide-react"
import { ListPage } from "../../ui/ListPage.jsx"
import { DataTable } from "../../ui/DataTable.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { Button } from "../../ui/Button.jsx"
import { useToast } from "../../ui/Toast.jsx"
import { PAYMENT_METHODS } from "../../ui/format.js"
import { Badge, DateCell, IdChip, MethodBadge, Money, Pill, PersonCell, dateTime, money } from "../../ui/cells.jsx"
import { useApiList } from "../../lib/apiList.js"
import { apiDelete, apiPost, sessionStoreId } from "../../lib/http.js"
import { useAuth } from "../../auth/AuthContext.jsx"
import { LOCATIONS_FILTER, compact, useRefreshAll } from "./common.jsx"

const PATH = "/api/v1/customers/payments"
const auth = { auth: true }
// Udhaar is not paid "on delivery".
const METHODS = PAYMENT_METHODS.filter((method) => method.value !== "cod")
const dash = <span className="text-slate-400">—</span>
const methodLabel = (value) => METHODS.find((method) => method.value === value)?.label || value

/** A date as the value of a datetime-local input (local time, to the minute). */
const localDateTime = (date) => {
  const pad = (n) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** An id of our own for a payment (randomUUID needs https or localhost). */
const newLocalId = () => `web-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`

/** What a customer owes: the amount, their advance, or Settled. */
export function Owed({ customer }) {
  if (Number(customer.remaining_debt) > 0) return <span className="font-semibold tabular-nums text-rose-700">{money(customer.remaining_debt)}</span>
  if (Number(customer.advance) > 0) return <span className="font-semibold tabular-nums text-sky-700">Advance {money(customer.advance)}</span>
  return <span className="font-semibold text-emerald-700">Settled</span>
}

/** The "Receive payment" button of a customer who owes something. */
export function ReceiveButton({ onClick, compact: small = false }) {
  return (
    <Button
      variant={small ? "soft" : "primary"}
      className={small ? "min-h-8 px-2.5 py-1 text-xs" : ""}
      onClick={(event) => {
        event.stopPropagation()
        onClick()
      }}
    >
      <HandCoins className="h-4 w-4" aria-hidden="true" /> {small ? "Receive" : "Receive payment"}
    </Button>
  )
}

const batchLabel = (batch) => [`Batch #${batch.id}`, batch.staff?.name, batch.location?.name].filter(Boolean).join(" · ")

/** A batch in the dropdown: its number and staff member, where and when, open or closed. */
function BatchLine({ batch }) {
  return (
    <span className="flex items-center justify-between gap-3">
      <span className="min-w-0">
        <span className="block truncate font-medium text-slate-900">{[`Batch #${batch.id}`, batch.staff?.name].filter(Boolean).join(" · ")}</span>
        <span className="block truncate text-xs text-slate-500">{[batch.location?.name, dateTime(batch.opening_at)].filter(Boolean).join(" · ")}</span>
      </span>
      <Badge value={batch.status} />
    </span>
  )
}

/** What the picked batch means for this payment. */
function batchHint({ batch, method }) {
  if (!batch) return `If none is selected: your own open batch, received by you.${method === "cash" ? " If you have no open batch, the cash is not counted in any drawer." : ""}`
  const by = batch.staff?.name ? `Received by ${batch.staff.name}.` : ""
  if (method !== "cash") return `${by} Not cash, so the drawer does not change.`
  return batch.status === "closed" ? `${by} This batch is closed: the cash changes its expected cash and variance.` : `${by} The cash goes into this drawer.`
}

/** Takes an udhaar payment. customer: { id (number), name, remaining_debt }, null = closed. */
export function ReceivePaymentModal({ customer, onClose }) {
  const { user } = useAuth()
  const isAdmin = user?.role === "store_admin"
  const { toast } = useToast()
  const refresh = useRefreshAll()
  const open = Boolean(customer)
  const locations = useApiList("/api/v1/locations/lists", { limit: 200 }, { enabled: open && isAdmin })
  const locationOptions = (locations.data?.rows || []).map((row) => ({ value: String(row.id), label: row.name }))
  const owed = Number(customer?.remaining_debt || 0)

  // One id per opened form: pressing Save again after a lost reply never takes the money twice.
  const attempt = useRef({ customer: null, id: null, paidAt: "" })
  if (attempt.current.customer !== customer) attempt.current = { customer, id: customer ? newLocalId() : null, paidAt: localDateTime(new Date()) }
  const { id: localId, paidAt } = attempt.current

  async function save(values) {
    const amount = Math.round(Number(values.amount) * 100) / 100
    if (!(amount > 0)) throw new Error("Amount must be above 0")
    if (amount > owed) throw new Error(`${customer.name} owes only ${money(owed)}`)
    const at = new Date(values.paid_at)
    if (Number.isNaN(at.getTime())) throw new Error("Pick a valid date and time")
    if (at.getTime() > Date.now() + 60000) throw new Error("The time cannot be in the future")
    const batch = values.batch || null
    const storeId = sessionStoreId()
    const json = await apiPost(
      `${PATH}/bulk`,
      {
        ...(storeId != null ? { storeId } : {}),
        // A batch has its own location.
        ...(values.location_id && !batch ? { locationId: Number(values.location_id) } : {}),
        items: [
          compact({
            local_id: localId,
            customer_id: customer.id,
            amount,
            method: values.method,
            // Untouched = now, as the server sees it.
            paid_at: values.paid_at === paidAt ? null : at.toISOString(),
            // Taken in a batch: by the staff member whose batch it is.
            batch_id: batch?.id ?? null,
            staff_id: batch?.staff?.id ?? null,
            note: String(values.note || "").trim(),
          }),
        ],
      },
      auth
    )
    if (json?.failed?.length) throw new Error(json.failed[0].message)
    const saved = json.data[0]
    await refresh()
    // The first try did reach the server, and the form was changed after it.
    if (Number(saved.amount) !== amount || saved.method !== values.method) {
      throw new Error(`This payment was already saved as ${money(saved.amount)} (${methodLabel(saved.method)}). Close this form and check the khata.`)
    }
    const left = Number(saved.customer?.remaining_debt ?? saved.remaining_debt)
    toast(`${money(saved.amount)} received from ${customer.name}. ${left > 0 ? `Still owed: ${money(left)}` : "Udhaar settled"}`)
  }

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title="Receive payment"
      description={customer ? `${customer.name} owes ${money(owed)}.` : ""}
      submitLabel="Save payment"
      initial={{ method: "cash", paid_at: paidAt }}
      sections={[
        {
          key: "payment",
          icon: HandCoins,
          title: "Payment",
          description: "How much the customer paid back, and how.",
          fields: [
            { key: "amount", label: "Amount (Rs)", type: "number", required: true, placeholder: "0", hint: `Up to ${money(owed)}` },
            { key: "method", label: "Payment method", type: "select", required: true, options: METHODS, hint: "Paid in two ways? Save two payments." },
            { key: "paid_at", label: "When", type: "datetime-local", required: true, hint: "Now, unless you change it" },
            { key: "note", label: "Note", placeholder: "e.g. Rest on Friday" },
          ],
        },
        {
          key: "place",
          icon: MapPin,
          title: "Received at",
          description: "The batch (shift) the money was taken in. Cash also goes into its drawer.",
          fields: [
            { key: "batch", label: "Batch", type: "paged", path: "/api/v1/batches", placeholder: "Select Batch", span: 2, labelOf: batchLabel, renderRow: (row) => <BatchLine batch={row} />, hint: batchHint },
            ...(isAdmin ? [{ key: "location_id", label: "Location", type: "select", options: locationOptions, placeholder: "Default location", span: 2, showIf: (values) => !values.batch }] : []),
          ],
        },
      ]}
      summary={(values) => {
        const amount = Number(values.amount)
        return amount > 0 && amount <= owed ? `Still owed after this payment: ${money(owed - amount)}` : null
      }}
      onSubmit={save}
    />
  )
}

/** Cancels a payment after a confirm: cancel({ id, amount, method }, customer name). */
export function useCancelPayment() {
  const { toast, confirmToast } = useToast()
  const refresh = useRefreshAll()
  return async (payment, name) => {
    const ok = await confirmToast({
      title: `Cancel payment #${payment.id}?`,
      message: `${name} will owe ${money(payment.amount)} again${payment.method === "cash" ? ", and the cash comes off its batch" : ""}. The payment stays in the history as cancelled.`,
      confirmLabel: "Cancel payment",
      cancelLabel: "Keep it",
    })
    if (!ok) return
    try {
      await apiDelete(`${PATH}/${payment.id}`, auth)
      toast(`Payment #${payment.id} cancelled`)
      await refresh()
    } catch (err) {
      toast(err?.message || "Could not cancel the payment", "error")
    }
  }
}

function CancelButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation()
        onClick()
      }}
      className="rounded-md px-2 py-1 text-sm font-medium text-red-600 transition hover:bg-red-50"
    >
      Cancel
    </button>
  )
}

// ---------------------------------------------------------------- Khata

/** What a ledger entry is, in words. */
function entryTitle(row) {
  if (row.kind === "payment") return `Payment #${row.payment_number}`
  if (row.kind === "payment_cancel") return "Payment cancelled"
  if (row.kind === "debt_adjustment") return "Udhaar corrected"
  if (row.kind === "paid_adjustment") return "Paid amount corrected"
  if (row.order_number != null) return row.entry_type === "debit" ? `Sale #${row.order_number}` : `Returned from sale #${row.order_number}`
  return row.entry_type === "debit" ? "Udhaar added" : "Udhaar paid"
}

// Entries saved in the same second: what was given, then what was paid, then a cancel.
const step = (row) => (row.kind === "payment_cancel" ? 2 : row.entry_type === "debit" ? 0 : 1)

/** The entries newest first, each with the balance after it (counted back from what is owed now). */
function withBalance(rows, balanceNow) {
  let balance = balanceNow
  return [...rows]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || step(b) - step(a) || (b.payment_number || 0) - (a.payment_number || 0))
    .map((row) => {
      const after = Math.round(balance * 100) / 100
      balance -= row.entry_type === "debit" ? Number(row.amount) : -Number(row.amount)
      return { ...row, after }
    })
}

/** A customer's khata: every sale on udhaar, payment and correction, with the running balance. */
export function CustomerLedger({ customer }) {
  const cancel = useCancelPayment()
  const list = useApiList(`/api/v1/customers/${customer.id}/credit`)
  const rows = withBalance(list.data?.rows || [], Number(customer.remaining_debt || 0) - Number(customer.advance || 0))
  const columns = [
    { key: "date", header: "Date", sortable: false, render: (row) => <DateCell value={row.paid_at || row.created_at} /> },
    {
      key: "what",
      header: "Entry",
      sortable: false,
      render: (row) => (
        <span className="flex flex-col items-start gap-1 leading-tight">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-900">{entryTitle(row)}</span>
            {row.kind === "payment" ? <MethodBadge method={row.method} /> : null}
            {row.cancelled_at ? <Badge value="cancelled" /> : null}
          </span>
          {row.note ? <span className="line-clamp-2 max-w-72 text-xs text-slate-500" title={row.note}>{row.note}</span> : null}
        </span>
      ),
    },
    { key: "given", header: "Udhaar", align: "right", sortable: false, render: (row) => (row.entry_type === "debit" ? <span className="font-semibold tabular-nums text-rose-700">+ {money(row.amount)}</span> : dash) },
    { key: "paid", header: "Paid", align: "right", sortable: false, render: (row) => (row.entry_type === "credit" ? <span className="font-semibold tabular-nums text-emerald-700">− {money(row.amount)}</span> : dash) },
    { key: "after", header: "Balance", align: "right", sortable: false, render: (row) => (row.after < 0 ? <span className="tabular-nums text-sky-700">Advance {money(-row.after)}</span> : <Money value={row.after} />) },
    { key: "staff", header: "By", sortable: false, render: (row) => (row.staff ? <PersonCell person={row.staff} /> : dash) },
    { key: "batch", header: "Batch", sortable: false, render: (row) => (row.batch_number != null ? <IdChip value={row.batch_number} /> : dash) },
    { key: "__actions", header: "", align: "right", sortable: false, render: (row) => (row.kind === "payment" && !row.cancelled_at ? <CancelButton onClick={() => cancel({ id: row.payment_number, amount: row.amount, method: row.method }, customer.name)} /> : null) },
  ]
  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Khata</h2>
        <p className="text-sm text-slate-500">Every sale on udhaar, payment and correction, newest first.</p>
      </div>
      <DataTable columns={columns} rows={rows} loading={list.isPending} error={list.error} emptyText="No udhaar yet." />
    </div>
  )
}

// ---------------------------------------------------------------- Every payment

/** Udhaar Payments: what customers paid back, by day, staff member and method. */
export function CustomerPaymentsPage() {
  const cancel = useCancelPayment()
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "paid_at", header: "Date", render: (row) => <DateCell value={row.paid_at} /> },
    {
      key: "customer",
      header: "Customer",
      render: (row) => (
        <span className="flex flex-col items-start leading-tight">
          {row.customer ? <Link to={`/customers/${row.customer.id}`} className="font-medium text-slate-900 hover:text-brand-700 hover:underline">{row.customer.name}</Link> : dash}
          {row.note ? <span className="line-clamp-2 max-w-48 text-xs text-slate-500" title={row.note}>{row.note}</span> : null}
        </span>
      ),
    },
    { key: "amount", header: "Amount", align: "right", render: (row) => <span className={`font-semibold tabular-nums ${row.status === "cancelled" ? "text-slate-400 line-through" : "text-emerald-700"}`}>{money(row.amount)}</span> },
    { key: "method", header: "Method", render: (row) => <MethodBadge method={row.method} /> },
    { key: "after", header: "Owed after it", align: "right", render: (row) => (Number(row.advance) > 0 ? <span className="tabular-nums text-sky-700">Advance {money(row.advance)}</span> : money(row.remaining_debt)) },
    { key: "staff", header: "Received by", render: (row) => <PersonCell person={row.staff} /> },
    {
      key: "location",
      header: "Location",
      render: (row) => (
        <span className="flex flex-col leading-tight">
          <span>{row.location?.name || dash}</span>
          {row.batch_id != null ? <span className="text-xs text-slate-500">Batch #{row.batch_id}</span> : null}
        </span>
      ),
    },
    { key: "status", header: "Status", render: (row) => <Pill tone={row.status === "cancelled" ? "rose" : "emerald"}>{row.status}</Pill> },
    { key: "__actions", header: "Actions", align: "right", render: (row) => (row.status === "paid" ? <CancelButton onClick={() => cancel(row, row.customer?.name || "The customer")} /> : dash) },
  ]
  return (
    <ListPage
      section="Contacts"
      title="Udhaar Payments"
      description="What customers paid back. To take a new payment, open the customer and press Receive payment."
      path={PATH}
      columns={columns}
      search={{ param: "q", placeholder: "Name, phone, note or #" }}
      quickFilters={3}
      filters={[
        { key: "method", label: "Method", type: "select", options: METHODS },
        { key: "status", label: "Status", type: "select", options: [{ value: "paid", label: "Paid" }, { value: "cancelled", label: "Cancelled" }] },
        LOCATIONS_FILTER,
        { key: "staffId", label: "Received by", type: "staff" },
      ]}
      dateRange
      exportName="udhaar-payments"
      kpis={({ summary }) => {
        const total = Number(summary?.total || 0)
        const cash = Number(summary?.by_method?.cash || 0)
        return [
          { label: "Received", value: money(total), hint: "Without cancelled ones", icon: HandCoins },
          { label: "In cash", value: money(cash), hint: "Cash payments", icon: Banknote, tone: "teal" },
          { label: "Other methods", value: money(total - cash), hint: "Card, wallets, bank", icon: Smartphone, tone: "sky" },
          { label: "Payments", value: summary?.count ?? 0, hint: "Matching the filters", icon: Wallet, tone: "violet" },
        ]
      }}
      emptyText="No udhaar payments yet."
    />
  )
}

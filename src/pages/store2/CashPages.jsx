import { useState } from "react"
import { Link } from "react-router-dom"
import { ArrowDownLeft, ArrowUpRight, HandCoins, RotateCcw, ShoppingBag } from "lucide-react"
import { ListPage } from "../../ui/ListPage.jsx"
import { Button } from "../../ui/Button.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { useApiList } from "../../lib/apiList.js"
import { useAuth } from "../../auth/AuthContext.jsx"
import { actionsColumn } from "../../ui/RowActions.jsx"
import { DateCell, IdChip, Pill, PersonCell, dateTime, money } from "../../ui/cells.jsx"
import { PAYMENT_METHOD_LABEL } from "../../ui/format.js"
import { LOCATIONS_FILTER, useBulkPatch, usePost, useRemove } from "./common.jsx"

const PATH = "/api/v1/cash-movements"
const HISTORY = `${PATH}/history`
const TYPE_OPTIONS = [
  { value: "pay_in", label: "Pay In (cash put in)" },
  { value: "pay_out", label: "Pay Out (cash taken out)" },
]
const PARTY_OPTIONS = [
  { value: "supplier", label: "Supplier" },
  { value: "customer", label: "Customer" },
  { value: "staff", label: "Staff member" },
  { value: "other", label: "Someone else (type a name)" },
]
const PARTY_LABEL = { supplier: "Supplier", customer: "Customer", staff: "Staff", other: "Other" }
// One select per kind of party, so switching the kind never keeps the other kind's pick.
const PARTY_KEY = { supplier: "party_supplier", customer: "party_customer", staff: "party_staff" }

/** A date as the value of a datetime-local input (local time, to the minute). */
const localDateTime = (date) => {
  const pad = (n) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function useOptions(path, label = (row) => row.name, enabled = true) {
  const query = useApiList(path, { limit: 200 }, { enabled })
  return (query.data?.rows || []).map((row) => ({ value: String(row.id), label: label(row) }))
}

/** What a line of the history is. */
const KINDS = {
  opening: { label: "Batch opened", tone: "zinc" },
  sale: { label: "Sale", tone: "brand" },
  refund: { label: "Refund", tone: "violet" },
  void: { label: "Voided", tone: "rose" },
  udhaar: { label: "Udhaar paid", tone: "amber" },
  pay_in: { label: "Pay In", tone: "teal" },
  pay_out: { label: "Pay Out", tone: "orange" },
}
const KIND_OPTIONS = Object.entries(KINDS).map(([value, kind]) => ({ value, label: kind.label }))

const dash = <span className="text-slate-400">—</span>
const nameOf = (method) => (method === "credit" ? "Udhaar" : PAYMENT_METHOD_LABEL[method] || method)

/** The words of a line: [what it is, the details under it]. */
function wordsOf(row) {
  const notCash = (row.payments || []).filter((part) => part.method !== "cash" && part.amount > 0).map((part) => `${nameOf(part.method)} ${money(part.amount)}`)
  const party = row.party?.name || null
  if (row.type === "opening") return [`Batch #${row.number} opened`, row.typed_on_batch ? `Cash in / out typed on the batch: ${row.typed_on_batch < 0 ? "−" : "+"} ${money(Math.abs(row.typed_on_batch))}` : null]
  if (row.type === "sale") {
    const details = [
      party,
      row.cash_given != null ? `${money(row.cash_given)} given, ${money(row.change_given)} change` : null,
      ...notCash,
      row.on_credit > 0 ? `Udhaar ${money(row.on_credit)}` : null,
    ]
    return [`Order #${row.order?.id}`, details.filter(Boolean).join(" · ")]
  }
  if (row.type === "refund") return [`Refund #${row.number} of order #${row.order?.id}`, [row.reason, ...notCash].filter(Boolean).join(" · ")]
  if (row.type === "void") return [`Order #${row.order?.id} voided`, [row.reason, ...notCash, row.drawer == null && row.cash_out > 0 ? "After its batch was closed" : null].filter(Boolean).join(" · ")]
  if (row.type === "udhaar") return [party || "Customer", [row.reason, ...notCash].filter(Boolean).join(" · ")]
  const hands = row.movement?.from_user || row.movement?.to_user ? `${row.movement.from_user?.name || "—"} → ${row.movement.to_user?.name || "—"}` : null
  return [row.reason, [party ? `${PARTY_LABEL[row.party.type] || ""}: ${party}` : null, hands].filter(Boolean).join(" · ")]
}

function DetailsCell({ row }) {
  const [title, details] = wordsOf(row)
  return (
    <span className="flex min-w-48 max-w-80 flex-col leading-tight">
      {row.order ? (
        <Link to={`/orders/${row.order.id}`} className="font-medium text-slate-900 hover:text-brand-700 hover:underline">{title}</Link>
      ) : (
        <span className="line-clamp-2 font-medium text-slate-900" title={title}>{title}</span>
      )}
      {details ? <span className="mt-0.5 line-clamp-2 text-xs text-slate-500" title={details}>{details}</span> : null}
      {row.movement?.attachment_url ? (
        <a href={row.movement.attachment_url} target="_blank" rel="noreferrer" className="mt-0.5 text-xs font-medium text-brand-700 hover:underline">View receipt</a>
      ) : null}
    </span>
  )
}

const cash = (value, sign, tone) => (value > 0 ? <span className={`whitespace-nowrap font-semibold tabular-nums ${tone}`}>{sign} {money(value)}</span> : dash)

/** The rows of the export: the same words and figures as on screen. */
const exportRows = (rows) =>
  rows.map((row) => {
    const [title, details] = wordsOf(row)
    return {
      date: dateTime(row.occurred_at),
      type: KINDS[row.type]?.label || row.type,
      what: title,
      details: details || "",
      amount: row.amount,
      cash_in: row.cash_in,
      cash_out: row.cash_out,
      in_drawer: row.drawer ?? "",
      staff: row.staff?.name || "",
      location: row.location?.name || "",
      batch: row.batch?.id ?? "",
    }
  })

/** The form's values for a movement (edit) or a new one of a type. */
function formValues(row, type) {
  if (!row) return { type, occurred_at: localDateTime(new Date()) }
  const party = row.party
  return {
    type: row.type,
    amount: String(row.amount),
    reason: row.reason || "",
    party_type: party?.type || "",
    ...(party && PARTY_KEY[party.type] && party.id != null ? { [PARTY_KEY[party.type]]: String(party.id) } : {}),
    party_name: party?.type === "other" || (party && party.id == null) ? party.name || "" : "",
    from_user: row.from_user ? String(row.from_user.id) : "",
    to_user: row.to_user ? String(row.to_user.id) : "",
    device_id: row.device_id != null ? String(row.device_id) : "",
    occurred_at: row.occurred_at ? localDateTime(new Date(row.occurred_at)) : "",
    attachment_url: row.attachment_url || "",
  }
}

/** The form's values → the POST / PATCH fields (empty = left out on create, cleared on edit). */
function bodyOf(values, { editing }) {
  const empty = editing ? null : undefined
  const num = (value) => (value === "" || value == null ? empty : Number(value))
  const amount = Number(values.amount)
  if (!(amount > 0)) throw new Error("Amount must be above 0")
  const at = values.occurred_at ? new Date(values.occurred_at) : new Date()
  if (Number.isNaN(at.getTime())) throw new Error("Pick a valid date and time")
  if (at.getTime() > Date.now() + 60000) throw new Error("The time cannot be in the future")
  const partyType = values.party_type || null
  const idKey = PARTY_KEY[partyType]
  if (idKey && !values[idKey]) throw new Error(`Pick the ${PARTY_LABEL[partyType].toLowerCase()}`)
  if (partyType === "other" && !String(values.party_name || "").trim()) throw new Error("Type the name of who it went to / came from")
  const body = {
    type: values.type,
    amount,
    reason: String(values.reason || "").trim(),
    party_type: partyType ?? empty,
    party_id: idKey ? Number(values[idKey]) : empty,
    party_name: partyType === "other" ? String(values.party_name).trim() : empty,
    from_user: num(values.from_user),
    to_user: num(values.to_user),
    deviceId: num(values.device_id),
    occurred_at: at.toISOString(),
    attachment_url: String(values.attachment_url || "").trim() || empty,
  }
  return Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined))
}

/**
 * Cash Movements: the history of the drawers. Sales, refunds, voids and udhaar payments are there by
 * themselves (read from the orders, never entered twice); Pay In / Pay Out are added, edited and deleted here.
 */
export function CashMovementsPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === "store_admin"
  const post = usePost()
  const patch = useBulkPatch()
  const remove = useRemove()
  // form: { type } to add one, { row } to edit one.
  const [form, setForm] = useState(null)
  const open = Boolean(form)
  const staffOptions = useOptions("/api/v1/staff", (row) => `${row.name} (${String(row.role || "").replace("_", " ")})`, open)
  const supplierOptions = useOptions("/api/v1/suppliers", (row) => row.name, open)
  const customerOptions = useOptions("/api/v1/customers", (row) => `${row.name}${row.phone ? ` · ${row.phone}` : ""}`, open)
  const deviceOptions = useOptions("/api/v1/devices", (row) => `#${row.id}`, open)
  const locationOptions = useOptions("/api/v1/locations/lists", (row) => row.name, open && isAdmin)
  const editing = form?.row || null

  const columns = [
    { key: "occurred_at", header: "Date", render: (row) => <DateCell value={row.occurred_at} /> },
    { key: "type", header: "Type", render: (row) => <Pill tone={KINDS[row.type]?.tone}>{KINDS[row.type]?.label || row.type}</Pill> },
    { key: "details", header: "Details", render: (row) => <DetailsCell row={row} /> },
    { key: "amount", header: "Amount", align: "right", render: (row) => <span className="whitespace-nowrap tabular-nums text-slate-700">{money(row.amount)}</span> },
    { key: "cash_in", header: "Cash in", align: "right", render: (row) => cash(row.cash_in, "+", "text-emerald-700") },
    { key: "cash_out", header: "Cash out", align: "right", render: (row) => cash(row.cash_out, "−", "text-rose-700") },
    { key: "drawer", header: "In drawer", align: "right", render: (row) => (row.drawer == null ? dash : <span className="whitespace-nowrap font-semibold tabular-nums text-slate-900">{row.drawer < 0 ? "− " : ""}{money(Math.abs(row.drawer))}</span>) },
    { key: "staff", header: "Staff", render: (row) => (row.staff ? <PersonCell person={row.staff} /> : dash) },
    { key: "location", header: "Location", render: (row) => row.location?.name || dash },
    { key: "batch", header: "Batch", render: (row) => (row.batch ? <IdChip value={row.batch.id} /> : dash) },
    // Only what was entered by hand can be changed here; a sale, refund or udhaar payment is changed where it was made.
    actionsColumn((row) =>
      row.type === "pay_in" || row.type === "pay_out"
        ? { onEdit: () => setForm({ row: row.movement }), onDelete: () => remove(`${PATH}/${row.movement.id}`, `cash movement #${row.movement.id}`) }
        : {}
    ),
  ]

  const fields = [
    { key: "type", label: "Type", type: "select", required: true, options: TYPE_OPTIONS, placeholder: "Pay In or Pay Out" },
    { key: "amount", label: "Amount (Rs)", type: "number", required: true, placeholder: "0" },
    { key: "reason", label: "Reason", required: true, span: 2, placeholder: "e.g. Milk bill #88, Chai, Change for the drawer" },
    { key: "party_type", label: "Paid to / received from", type: "select", options: PARTY_OPTIONS, placeholder: "Nobody in particular", span: 2 },
    { key: "party_supplier", label: "Supplier", type: "select", required: true, options: supplierOptions, placeholder: "Choose the supplier", span: 2, showIf: (values) => values.party_type === "supplier" },
    { key: "party_customer", label: "Customer", type: "select", required: true, options: customerOptions, placeholder: "Choose the customer", span: 2, showIf: (values) => values.party_type === "customer" },
    { key: "party_staff", label: "Staff member", type: "select", required: true, options: staffOptions, placeholder: "Choose the staff member", span: 2, showIf: (values) => values.party_type === "staff" },
    { key: "party_name", label: "Name", required: true, span: 2, placeholder: "e.g. Chai wala", showIf: (values) => values.party_type === "other" },
    { key: "from_user", label: "Given by (staff)", type: "select", options: staffOptions, placeholder: "Not a staff member", hint: "Who handed the cash over" },
    { key: "to_user", label: "Taken by (staff)", type: "select", options: staffOptions, placeholder: "Not a staff member", hint: "Who received the cash" },
    ...(isAdmin && !editing ? [{ key: "location_id", label: "Location", type: "select", options: locationOptions, placeholder: "Default location", hint: "Whose drawer the cash moved in" }] : []),
    { key: "device_id", label: "Device", type: "select", options: deviceOptions, placeholder: "No device", hint: "The till; its open batch takes the movement" },
    { key: "occurred_at", label: "When", type: "datetime-local", required: true, hint: "Now unless you change it; an earlier time goes on the batch open then" },
    { key: "attachment_url", label: "Receipt photo link", span: 2, placeholder: "https://…" },
  ]

  async function save(values) {
    if (editing) {
      return patch(`${PATH}/bulk`, { id: editing.id, ...bodyOf(values, { editing: true }) }, `Cash movement #${editing.id} updated`)
    }
    const item = bodyOf(values, { editing: false })
    return post(
      `${PATH}/bulk`,
      { ...(values.location_id ? { locationId: Number(values.location_id) } : {}), items: [item] },
      item.type === "pay_in" ? "Pay In saved" : "Pay Out saved"
    )
  }

  return (
    <>
      <ListPage
        section="Sales"
        title="Cash Movements"
        description="Everything that moved the cash drawers. Sales, refunds and udhaar payments come in by themselves; add a Pay In or Pay Out only for other cash."
        path={HISTORY}
        columns={columns}
        search={{ param: "q", placeholder: "Order #, reason or name" }}
        filters={[
          { key: "types", label: "Type", type: "multi", options: KIND_OPTIONS },
          { key: "drawer", label: "Show", type: "select", options: [{ value: "true", label: "Only cash" }] },
          LOCATIONS_FILTER,
          { key: "batchId", label: "Batch #", type: "number" },
          { key: "staffId", label: "Staff", type: "staff" },
        ]}
        dateRange
        exportName="cash-movements"
        exportRows={exportRows}
        actions={
          <>
            <Button variant="soft" onClick={() => setForm({ type: "pay_in" })}>
              <ArrowDownLeft className="h-4 w-4" /> Pay In
            </Button>
            <Button onClick={() => setForm({ type: "pay_out" })}>
              <ArrowUpRight className="h-4 w-4" /> Pay Out
            </Button>
          </>
        }
        kpis={({ summary }) => [
          { label: "Cash from sales", value: money(summary?.sales ?? 0), hint: "Cash only, after change", icon: ShoppingBag, tone: "emerald" },
          { label: "Udhaar + Pay In", value: money((summary?.udhaar ?? 0) + (summary?.pay_in ?? 0)), hint: `Udhaar ${money(summary?.udhaar ?? 0)} · Pay In ${money(summary?.pay_in ?? 0)}`, icon: HandCoins, tone: "teal" },
          { label: "Cash refunds", value: money(summary?.refunds ?? 0), hint: "Refunds and voided sales", icon: RotateCcw, tone: "violet" },
          { label: "Pay Out", value: money(summary?.pay_out ?? 0), hint: "Suppliers, expenses, owner", icon: ArrowUpRight, tone: "rose" },
        ]}
        emptyText="No cash movements yet."
      />
      <FormModal
        open={open}
        onClose={() => setForm(null)}
        title={editing ? `Edit cash movement #${editing.id}` : form?.type === "pay_in" ? "Pay In" : "Pay Out"}
        description={
          editing
            ? "Its batch's cash in / out and expected cash change with it."
            : form?.type === "pay_in"
              ? "Cash put into a drawer that is not from a sale: the owner's cash, extra change. Sales are counted by themselves."
              : "Cash taken out of a drawer: a supplier paid, an expense, the owner's withdrawal. Change and refunds of a sale are counted by themselves."
        }
        submitLabel={editing ? "Save changes" : "Save"}
        initial={formValues(editing, form?.type)}
        fields={fields}
        onSubmit={save}
      />
    </>
  )
}

import { useState } from "react"
import { ArrowDownLeft, ArrowUpRight, Scale, Wallet } from "lucide-react"
import { ListPage } from "../../ui/ListPage.jsx"
import { Button } from "../../ui/Button.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { useApiList } from "../../lib/apiList.js"
import { useAuth } from "../../auth/AuthContext.jsx"
import { actionsColumn } from "../../ui/RowActions.jsx"
import { DateCell, IdChip, Pill, PersonCell, money } from "../../ui/cells.jsx"
import { LOCATIONS_FILTER, useBulkPatch, usePost, useRemove } from "./common.jsx"

const PATH = "/api/v1/cash-movements"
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

const TypePill = ({ type }) =>
  type === "pay_in" ? (
    <Pill tone="emerald">
      <ArrowDownLeft className="h-3 w-3" aria-hidden="true" /> Pay In
    </Pill>
  ) : (
    <Pill tone="rose">
      <ArrowUpRight className="h-3 w-3" aria-hidden="true" /> Pay Out
    </Pill>
  )

const dash = <span className="text-slate-400">—</span>

function PartyCell({ party }) {
  if (!party) return dash
  return (
    <span className="flex flex-col leading-tight">
      <span className="font-medium text-slate-900">{party.name || (party.id != null ? `#${party.id}` : "—")}</span>
      <span className="text-xs text-slate-500">{PARTY_LABEL[party.type] || party.type}{party.id != null ? ` #${party.id}` : ""}</span>
    </span>
  )
}

function HandsCell({ row }) {
  if (!row.from_user && !row.to_user) return dash
  return (
    <span className="text-sm text-slate-700">
      {row.from_user?.name || "—"} <span className="text-slate-400">→</span> {row.to_user?.name || "—"}
    </span>
  )
}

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

/** Cash Movements: every Pay In / Pay Out of the tills' drawers, with add, edit and delete. */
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
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "occurred_at", header: "Date", render: (row) => <DateCell value={row.occurred_at} /> },
    { key: "type", header: "Type", render: (row) => <TypePill type={row.type} /> },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      render: (row) => (
        <span className={`font-semibold tabular-nums ${row.type === "pay_in" ? "text-emerald-700" : "text-rose-700"}`}>
          {row.type === "pay_in" ? "+ " : "− "}
          {money(row.amount)}
        </span>
      ),
    },
    { key: "reason", header: "Reason", render: (row) => <span className="line-clamp-2 max-w-64 text-slate-800" title={row.reason}>{row.reason}</span> },
    { key: "party", header: "To / from", render: (row) => <PartyCell party={row.party} /> },
    { key: "hands", header: "Given → taken by", render: (row) => <HandsCell row={row} /> },
    { key: "staff", header: "Entered by", render: (row) => (row.staff ? <PersonCell person={row.staff} /> : dash) },
    { key: "location", header: "Location", render: (row) => row.location?.name || dash },
    { key: "batch", header: "Batch", render: (row) => (row.batch ? <IdChip value={row.batch.id} /> : dash) },
    {
      key: "attachment",
      header: "Receipt",
      render: (row) =>
        row.attachment_url ? (
          <a href={row.attachment_url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} className="text-sm font-medium text-brand-700 hover:underline">
            View
          </a>
        ) : (
          dash
        ),
    },
    actionsColumn((row) => ({
      onEdit: () => setForm({ row }),
      onDelete: () => remove(`${PATH}/${row.id}`, `cash movement #${row.id}`),
    })),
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
        description="Every Pay In and Pay Out of the tills' cash drawers: who put cash in or took it out, how much, and why."
        path={PATH}
        columns={columns}
        search={{ param: "q", placeholder: "Reason, name or #" }}
        filters={[
          { key: "type", label: "Type", type: "select", options: [{ value: "pay_in", label: "Pay In" }, { value: "pay_out", label: "Pay Out" }] },
          { key: "partyType", label: "To / from", type: "select", options: PARTY_OPTIONS.map((option) => ({ value: option.value, label: PARTY_LABEL[option.value] })) },
          LOCATIONS_FILTER,
          { key: "staffId", label: "Entered by", type: "staff" },
        ]}
        dateRange
        exportName="cash-movements"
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
        kpis={({ rows, pagination, summary }) => [
          { label: "Pay In", value: money(summary?.pay_in ?? 0), hint: "Cash put into the drawers", icon: ArrowDownLeft, tone: "teal" },
          { label: "Pay Out", value: money(summary?.pay_out ?? 0), hint: "Cash taken out", icon: ArrowUpRight, tone: "rose" },
          { label: "Net", value: money(summary?.net ?? 0), hint: "Pay In − Pay Out", icon: Scale, tone: "sky" },
          { label: "Movements", value: summary?.count ?? pagination?.total ?? rows.length, hint: "Matching the filters", icon: Wallet },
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
              ? "Cash put into a drawer: change, the owner's cash, money collected."
              : "Cash taken out of a drawer: a supplier paid, an expense, the owner's withdrawal."
        }
        submitLabel={editing ? "Save changes" : "Save"}
        initial={formValues(editing, form?.type)}
        fields={fields}
        onSubmit={save}
      />
    </>
  )
}

import { useRef, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { Banknote, Clock, HandCoins, Handshake, KeyRound, Layers, LogIn, LogOut, MapPin, Monitor, Phone, Plus, User, UserCircle, UserCog, Users, Wallet } from "lucide-react"
import { ListPage } from "../../ui/ListPage.jsx"
import { DataTable } from "../../ui/DataTable.jsx"
import { PageHeader, StatCards } from "../../ui/PageHeader.jsx"
import { Button } from "../../ui/Button.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { useApiList, useApiOne } from "../../lib/apiList.js"
import { apiGet } from "../../lib/http.js"
import { useToast } from "../../ui/Toast.jsx"
import { useAuth } from "../../auth/AuthContext.jsx"
import { RowActions, actionsColumn } from "../../ui/RowActions.jsx"
import { BackLink, DetailCard, DetailState, KeyValues, MiniTable } from "../../ui/Detail.jsx"
import { Badge, DateCell, IdChip, Money, Pill, PersonCell, dateTime, money, signedMoney, useRowFromList } from "../../ui/cells.jsx"
import { LocationBadges } from "./CatalogPages.jsx"
import { CustomerLedger, Owed, ReceiveButton, ReceivePaymentModal } from "./CustomerPayments.jsx"
import { ACTIVE_OPTIONS, LOCATIONS_FILTER, ROLE_OPTIONS, changed, compact, useBulkPatch, usePatch, usePost, useRemove } from "./common.jsx"

/** A date as the value of a datetime-local input (local time, to the minute): "2026-11-20T14:05". */
const localDateTime = (date) => {
  const pad = (n) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function useOptions(path, label = (row) => row.name) {
  const query = useApiList(path, { limit: 200 })
  return (query.data?.rows || []).map((row) => ({ value: String(row.id), label: label(row) }))
}
const useLocationOptions = () => useOptions("/api/v1/locations/lists")
const useStaffOptions = () => useOptions("/api/v1/staff", (row) => `${row.name} (${row.role})`)
// The till (device number) a staff member clocked in / out on; a dash when none was recorded.
const deviceCell = (number) => (number == null ? <span className="text-slate-400">—</span> : <IdChip value={number} />)
const DEVICE_COLUMNS = [
  { key: "clock_in_device_id", header: "In device", render: (row) => deviceCell(row.clock_in_device_id) },
  { key: "clock_out_device_id", header: "Out device", render: (row) => deviceCell(row.clock_out_device_id) },
]
// A device is shown by its number only (#1), never its name.
const deviceLabel = (row) => `#${row.id}`
const useDeviceOptions = () => useOptions("/api/v1/devices", deviceLabel)
/**
 * The tills a session at one location can use, as select options: the ones at that location and the
 * ones with no location yet (the backend accepts those anywhere). The devices already on the session
 * always stay in the list so the edit form shows them.
 */
function useLocationDeviceOptions(locationId, keep = []) {
  const query = useApiList("/api/v1/devices", { limit: 200 })
  const kept = new Set(keep.filter((id) => id != null).map(String))
  return (query.data?.rows || [])
    .filter((row) => locationId == null || !row.location?.id || row.location.id === locationId || kept.has(String(row.id)))
    .map((row) => ({ value: String(row.id), label: deviceLabel(row) }))
}

// ---------------------------------------------------------------- Suppliers

/** The supplier form: its details and where it supplies (every location, or the ones picked). */
const supplierFields = (locations) => [
  { key: "name", label: "Name", required: true, span: 2 },
  { key: "phone", label: "Phone" },
  { key: "email", label: "Email", type: "email" },
  { key: "payment_terms", label: "Payment terms", placeholder: "e.g. Net 30" },
  { key: "address", label: "Address" },
  {
    key: "location_scope",
    label: "Supplied to",
    type: "select",
    required: true,
    options: [
      { value: "all", label: "All locations" },
      { value: "selected", label: "Selected locations" },
    ],
  },
  { key: "is_active", label: "Active", type: "switch" },
  { key: "location_ids", label: "Locations", type: "multi", required: true, options: locations, showIf: (values) => values.location_scope === "selected", hint: "The branches this supplier delivers to." },
]

export function SuppliersListPage() {
  const navigate = useNavigate()
  const remove = useRemove()
  const post = usePost()
  const patch = useBulkPatch()
  const locations = useLocationOptions()
  const [form, setForm] = useState(null)
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "name", header: "Name", render: (row) => <span className="font-semibold text-slate-900">{row.name}</span> },
    { key: "phone", header: "Phone", render: (row) => row.phone || "—" },
    { key: "email", header: "Email", render: (row) => row.email || "—" },
    { key: "payment_terms", header: "Payment terms", render: (row) => (row.payment_terms ? <Pill tone="sky" dot={false}>{row.payment_terms}</Pill> : "—") },
    { key: "locations", header: "Locations", render: (row) => (row.location_scope === "selected" ? <LocationBadges names={(row.locations || []).map((loc) => loc.name)} /> : <Pill tone="emerald" dot={false}>All</Pill>) },
    { key: "status", header: "Status", render: (row) => <Badge value={row.is_active ? "active" : "inactive"} /> },
    actionsColumn((row) => ({
      onView: () => navigate(`/suppliers/${row.id}`, { state: { row } }),
      onEdit: () =>
        setForm({
          id: row.id,
          initial: { ...row, location_scope: row.location_scope || "all", location_ids: (row.locations || []).map((loc) => String(loc.id)) },
        }),
      onDelete: () => remove(`/api/v1/suppliers/${row.id}`, `supplier #${row.id}`),
    })),
  ]
  return (
    <>
      <ListPage
        section="Suppliers"
        title="Suppliers"
        description="Who the store buys stock from."
        path="/api/v1/suppliers"
        columns={columns}
        search={{ param: "q", placeholder: "Name, phone or email" }}
        filters={[{ key: "isActive", label: "Status", type: "select", options: ACTIVE_OPTIONS }, LOCATIONS_FILTER]}
        dateRange
        exportName="suppliers"
        to={(row) => `/suppliers/${row.id}`}
        actions={<Button onClick={() => setForm({ id: null, initial: { is_active: true, location_scope: "all", location_ids: [] } })}><Plus className="h-4 w-4" /> Add Supplier</Button>}
        kpis={({ rows, pagination }) => [
          { label: "Suppliers", value: pagination?.total ?? rows.length, icon: Handshake },
          { label: "Active", value: rows.filter((row) => row.is_active).length, icon: Handshake, tone: "teal" },
          { label: "With terms", value: rows.filter((row) => row.payment_terms).length, icon: Wallet, tone: "amber" },
          { label: "All locations", value: rows.filter((row) => row.location_scope !== "selected").length, icon: MapPin, tone: "sky" },
        ]}
      />
      <FormModal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? `Edit supplier #${form.id}` : "Add Supplier"}
        description={form?.id ? "Change the supplier's details." : "A supplier the store buys stock from."}
        submitLabel={form?.id ? "Save changes" : "Create supplier"}
        initial={form?.initial || {}}
        fields={supplierFields(locations)}
        onSubmit={(values) => {
          const scope = values.location_scope === "selected" ? "selected" : "all"
          const body = {
            ...compact({ name: values.name, phone: values.phone, email: values.email, payment_terms: values.payment_terms, address: values.address }),
            location_scope: scope,
            ...(scope === "selected" ? { location_ids: (values.location_ids || []).map(Number) } : {}),
            isActive: Boolean(values.is_active),
          }
          return form.id ? patch("/api/v1/suppliers/bulk", { id: form.id, ...body }, "Supplier updated") : post("/api/v1/suppliers/bulk", { items: [body] }, "Supplier created")
        }}
      />
    </>
  )
}

export function SupplierDetailPage() {
  const { id } = useParams()
  const { row, isPending, error, notFound } = useRowFromList("/api/v1/suppliers", id)
  return (
    <DetailState query={{ isPending, error: error || (notFound ? new Error("Supplier not found") : null), data: { data: row } }}>
      {(supplier) => (
        <section className="space-y-5">
          <PageHeader back={<BackLink to="/suppliers" label="Suppliers" />} section={`Supplier #${supplier.id}`} title={supplier.name} description={supplier.address} actions={<Badge value={supplier.is_active ? "active" : "inactive"} />} />
          <DetailCard title="Supplier" icon={Handshake}>
            <KeyValues items={[["Name", supplier.name], ["Phone", supplier.phone], ["Email", supplier.email], ["Payment terms", supplier.payment_terms], ["Address", supplier.address], ["Locations", supplier.location_scope === "selected" ? (supplier.locations || []).map((loc) => loc.name).join(", ") : "All locations"]]} />
          </DetailCard>
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Customers

/** The customer form: who they are, apart from the udhaar they owe. */
const customerSections = (editing) => [
  {
    key: "customer",
    icon: UserCircle,
    title: "Customer information",
    description: "Who the customer is and how to reach them.",
    fields: [
      { key: "name", label: "Name", required: true, span: 2 },
      { key: "phone", label: "Phone" },
      { key: "email", label: "Email", type: "email" },
    ],
  },
  {
    key: "debt",
    icon: Wallet,
    title: "Udhaar (debt) information",
    description: editing ? "What the customer took on credit and still has to pay." : "Only if the customer already owes the store. Otherwise leave it empty.",
    fields: [
      { key: "total_debt", label: "Udhaar given (total)", type: "number", placeholder: "0", hint: "Everything taken on credit." },
      { key: "remaining_debt", label: "Still owed", type: "number", placeholder: "0", hint: editing ? "To correct a mistake. For money paid back, use Receive payment." : "What is left to pay. Empty = all of it." },
      { key: "debt_notes", label: "Udhaar notes", type: "textarea", placeholder: "e.g. Pays on the 1st of every month" },
    ],
  },
]

/** The body of the customer form. An edit sends only what changed, so a sale made meanwhile keeps its udhaar. */
function customerBody(values, initial, editing) {
  const amount = (key) => (values[key] === undefined || values[key] === null || values[key] === "" ? null : Number(values[key]))
  const total = amount("total_debt") ?? 0
  const owed = amount("remaining_debt") ?? (editing ? 0 : total)
  if (total < 0 || owed < 0) throw new Error("Udhaar cannot be less than 0")
  if (owed > total) throw new Error("Still owed cannot be more than the udhaar given")
  if (!editing) return compact({ name: values.name, phone: values.phone, email: values.email, debt_notes: values.debt_notes, total_debt: values.total_debt, remaining_debt: values.remaining_debt }, ["total_debt", "remaining_debt"])
  const debt = changed(values, initial, ["total_debt", "remaining_debt"])
  return {
    name: values.name,
    ...changed(values, initial, ["phone", "email", "debt_notes"]),
    ...(Object.keys(debt).length ? { total_debt: total, remaining_debt: owed } : {}),
  }
}

export function CustomersListPage() {
  const navigate = useNavigate()
  const remove = useRemove()
  const post = usePost()
  const patch = useBulkPatch()
  const [form, setForm] = useState(null)
  const [paying, setPaying] = useState(null)
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "name", header: "Name", render: (row) => <PersonCell person={{ name: row.name }} /> },
    { key: "phone", header: "Phone", render: (row) => row.phone || "—" },
    { key: "email", header: "Email", render: (row) => row.email || "—" },
    { key: "total_debt", header: "Udhaar given", align: "right", render: (row) => money(row.total_debt) },
    { key: "remaining_debt", header: "Still owed", align: "right", render: (row) => <Owed customer={row} /> },
    { key: "status", header: "Status", render: (row) => <Badge value={row.is_active ? "active" : "inactive"} /> },
    actionsColumn((row) => ({
      onView: () => navigate(`/customers/${row.id}`, { state: { row } }),
      onEdit: () => setForm({ id: row.id, initial: { ...row } }),
      // Soft delete: the customer leaves the lists; their sales and udhaar ledger stay.
      onDelete: () => remove(`/api/v1/customers/${row.id}`, `customer #${row.id}`),
      children: Number(row.remaining_debt) > 0 ? <ReceiveButton compact onClick={() => setPaying(row)} /> : null,
    })),
  ]
  return (
    <>
      <ListPage
        section="Customers"
        title="Customers"
        description="The store's customers and their udhaar (credit)."
        path="/api/v1/customers"
        columns={columns}
        search={{ param: "q", placeholder: "Name, phone or email" }}
        dateRange
        exportName="customers"
        to={(row) => `/customers/${row.id}`}
        actions={<Button onClick={() => setForm({ id: null, initial: {} })}><Plus className="h-4 w-4" /> Add Customer</Button>}
        kpis={({ rows, pagination }) => [
          { label: "Customers", value: pagination?.total ?? rows.length, icon: UserCircle },
          { label: "Owing", value: rows.filter((row) => Number(row.remaining_debt) > 0).length, icon: Wallet, tone: "rose" },
          { label: "Still owed", value: money(rows.reduce((sum, row) => sum + Number(row.remaining_debt || 0), 0)), hint: "On this page", icon: Banknote, tone: "amber" },
          { label: "Udhaar given", value: money(rows.reduce((sum, row) => sum + Number(row.total_debt || 0), 0)), hint: "On this page", icon: Banknote, tone: "sky" },
        ]}
      />
      <FormModal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? `Edit customer #${form.id}` : "Add Customer"}
        description={form?.id ? "Change the customer's details or udhaar." : "A customer, with any udhaar they already owe."}
        submitLabel={form?.id ? "Save changes" : "Create customer"}
        initial={form?.initial || {}}
        sections={customerSections(Boolean(form?.id))}
        onSubmit={(values) => {
          const body = customerBody(values, form.initial, Boolean(form.id))
          return form.id ? patch("/api/v1/customers/bulk", { id: form.id, ...body }, "Customer updated") : post("/api/v1/customers/bulk", { items: [body] }, "Customer created")
        }}
      />
      <ReceivePaymentModal customer={paying} onClose={() => setPaying(null)} />
    </>
  )
}

export function CustomerDetailPage() {
  const { id } = useParams()
  // Always read fresh: the balance changes with every payment.
  const query = useApiOne(`/api/v1/customers/${id}`)
  const [paying, setPaying] = useState(null)
  return (
    <DetailState query={query}>
      {(record) => {
        const customer = { ...record, id: record.customer_number, location_id: record.location_number }
        const owes = Number(customer.remaining_debt) > 0
        return (
          <section className="space-y-5">
            <PageHeader
              back={<BackLink to="/customers" label="Customers" />}
              section={`Customer #${customer.id}`}
              title={customer.name}
              description={customer.phone}
              badge={<Badge value={customer.is_active ? "active" : "inactive"} />}
              actions={owes ? <ReceiveButton onClick={() => setPaying(customer)} /> : null}
            />
            <StatCards
              columns={3}
              items={[
                { label: "Still owed", value: money(customer.remaining_debt), hint: owes ? "Left to pay" : "Nothing to pay", icon: Wallet, tone: owes ? "rose" : "emerald" },
                { label: "Udhaar given", value: money(customer.total_debt), hint: "Everything taken on credit", icon: Banknote, tone: "sky" },
                { label: "Advance", value: money(customer.advance), hint: "Paid more than owed; the next udhaar uses it", icon: HandCoins, tone: "teal" },
              ]}
            />
            <DetailCard title="Customer" icon={UserCircle}>
              <KeyValues items={[["Name", customer.name], ["Phone", customer.phone], ["Email", customer.email], ["Location", customer.location_id ? `#${customer.location_id}` : "Every location"], ["Notes", customer.debt_notes]]} />
            </DetailCard>
            <CustomerLedger customer={customer} />
            <ReceivePaymentModal customer={paying} onClose={() => setPaying(null)} />
          </section>
        )
      }}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Locations

const LOCATION_KEYS = ["name", "address_line", "city", "postal_code", "phone"]
const MANAGER_KEYS = ["manager_name", "manager_email", "manager_phone", "manager_pin", "manager_password"]

/**
 * The location form: the branch, apart from its manager (store admin only; the switch adds one).
 * hasManager: the branch already has one, whose details are shown.
 */
const locationSections = ({ editing, admin, hasManager }) => [
  {
    key: "location",
    icon: MapPin,
    title: "Location information",
    description: "The branch, its address and phone.",
    fields: [
      { key: "name", label: "Location name", required: true, span: 2 },
      { key: "address_line", label: "Address", required: true, span: 2 },
      { key: "city", label: "City", required: true },
      { key: "postal_code", label: "Postal code" },
      { key: "phone", label: "Location phone", span: editing ? undefined : 2 },
      ...(editing ? [{ key: "is_active", label: "Location active", type: "switch" }] : []),
    ],
  },
  ...(admin
    ? [
        {
          key: "manager",
          icon: UserCog,
          title: "Manager information",
          description: hasManager ? "The person who runs this location, and their sign-in." : "Optional. Turn on to add a manager for this location.",
          ...(hasManager ? {} : { toggle: { key: "with_manager", label: "Add a manager" } }),
          fields: [
            { key: "manager_name", label: "Manager name", required: true },
            { key: "manager_phone", label: "Manager phone" },
            { key: "manager_email", label: "Manager email", type: "email", required: true, hint: "Used to sign in to the dashboard.", span: 2 },
            { key: "manager_password", label: hasManager ? "New password" : "Manager password", type: "password", required: !hasManager, placeholder: hasManager ? "Leave empty to keep the old one" : undefined, hint: "At least 6 characters." },
            { key: "manager_pin", label: "Manager PIN", required: !hasManager, placeholder: "4 to 6 digits", hint: "Used to sign in to the till." },
            ...(hasManager ? [{ key: "manager_is_active", label: "Manager active", hint: "Off = the manager cannot sign in.", type: "switch", span: 2 }] : []),
          ],
        },
      ]
    : []),
]

/** The location form's values from GET /locations/:id. */
const locationInitial = (row) => ({
  name: row.name,
  address_line: row.address,
  city: row.city,
  postal_code: row.postal_code,
  phone: row.phone,
  is_active: row.is_active,
  ...(row.manager
    ? { manager_name: row.manager.name, manager_email: row.manager.email, manager_phone: row.manager.phone, manager_pin: row.manager.pin, manager_is_active: row.manager.is_active }
    : {}),
})

/** The body of the location form: an edit sends what changed; the manager only when there is one or it is added. */
function locationBody(values, { id, initial, hasManager }) {
  const manager = hasManager || values.with_manager
  if (manager && values.manager_password && values.manager_password.length < 6) throw new Error("The manager password needs at least 6 characters")
  if (manager && values.manager_pin && !/^\d{4,6}$/.test(String(values.manager_pin).trim())) throw new Error("The manager PIN must be 4 to 6 digits")
  const pick = (keys) => compact(Object.fromEntries(keys.map((key) => [key, values[key]])))
  if (!id) return { ...pick(LOCATION_KEYS), ...(manager ? pick(MANAGER_KEYS) : {}) }
  const edits = hasManager ? changed(values, initial, MANAGER_KEYS) : manager ? pick(MANAGER_KEYS) : {}
  // Emptied = left as it is: a manager keeps a PIN and a password.
  if (edits.manager_pin === null) delete edits.manager_pin
  if (edits.manager_password === null) delete edits.manager_password
  if (hasManager && Boolean(values.manager_is_active) !== Boolean(initial.manager_is_active)) edits.manager_is_active = Boolean(values.manager_is_active)
  return { ...changed(values, initial, LOCATION_KEYS), isActive: Boolean(values.is_active), ...edits }
}

export function LocationsListPage() {
  const navigate = useNavigate()
  const remove = useRemove()
  const post = usePost()
  const patch = useBulkPatch()
  const { user } = useAuth()
  const { toast } = useToast()
  const admin = user?.role === "store_admin"
  const [form, setForm] = useState(null)
  // The list has no address, phone or PIN: the edit form opens with the whole location.
  async function openEdit(id) {
    try {
      const { data } = await apiGet(`/api/v1/locations/${id}`, { auth: true })
      setForm({ id, hasManager: Boolean(data.manager), initial: locationInitial(data) })
    } catch (err) {
      toast(err?.message || "Could not load the location", "error")
    }
  }
  const columns = [
    { key: "id", header: "Location #", render: (row) => <IdChip value={row.id} /> },
    { key: "name", header: "Name", render: (row) => <span className="font-semibold text-slate-900">{row.name}</span> },
    { key: "city", header: "City", render: (row) => row.city || "—" },
    { key: "manager", header: "Manager Info", render: (row) => (row.manager ? <span className="flex flex-col leading-tight"><span className="font-semibold">{row.manager.name}</span><span className="text-xs text-slate-500">{row.manager.phone || row.manager.email}</span></span> : <Pill tone="amber" dot={false}>No manager</Pill>) },
    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
    actionsColumn((row) => ({
      onView: () => navigate(`/locations/${row.id}`),
      onEdit: () => openEdit(row.id),
      onDelete: admin ? () => remove(`/api/v1/locations/${row.id}`, `location #${row.id}`) : null,
    })),
  ]
  return (
    <>
      <ListPage
        section="Locations"
        title="Locations"
        description="The store's branches, each with its manager."
        path="/api/v1/locations/lists"
        columns={columns}
        exportName="locations"
        to={(row) => `/locations/${row.id}`}
        actions={admin ? <Button onClick={() => setForm({ id: null, initial: {} })}><Plus className="h-4 w-4" /> Add Location</Button> : null}
        kpis={({ rows, pagination }) => [
          { label: "Locations", value: pagination?.total ?? rows.length, icon: MapPin },
          { label: "With a manager", value: rows.filter((row) => row.manager).length, icon: UserCog, tone: "teal" },
          { label: "Without a manager", value: rows.filter((row) => !row.manager).length, icon: User, tone: "amber" },
          { label: "Active", value: rows.filter((row) => row.status === "active").length, icon: MapPin, tone: "sky" },
        ]}
      />
      <FormModal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? `Edit location #${form.id}` : "Add Location"}
        description={form?.id ? (admin ? "Change the branch or its manager." : "Change the branch's details.") : "A new branch. Adding its manager is optional."}
        submitLabel={form?.id ? "Save changes" : "Create location"}
        initial={form?.initial || {}}
        sections={locationSections({ editing: Boolean(form?.id), admin, hasManager: Boolean(form?.hasManager) })}
        onSubmit={(values) => {
          const body = locationBody(values, form)
          if (form.id) return patch("/api/v1/locations/bulk", { id: form.id, ...body }, "Location updated")
          return post("/api/v1/locations", body, "Location created")
        }}
      />
    </>
  )
}

export function LocationDetailPage() {
  const { id } = useParams()
  const query = useApiOne(`/api/v1/locations/${id}`)
  return (
    <DetailState query={query}>
      {(location) => (
        <section className="space-y-5">
          <PageHeader back={<BackLink to="/locations" label="Locations" />} section={`Location #${location.id}`} title={location.name} description={[location.address, location.city].filter(Boolean).join(", ")} actions={<span className="flex gap-2">{location.is_default ? <Pill tone="brand">Default</Pill> : null}<Badge value={location.status} /></span>} />
          <StatCards items={[{ label: "Staff", value: (location.users || []).length, icon: Users }, { label: "Manager", value: location.manager?.name || "None", icon: UserCog, tone: "teal" }, { label: "Phone", value: location.phone || "—", icon: Phone, tone: "sky" }, { label: "City", value: location.city || "—", icon: MapPin, tone: "amber" }]} />
          <DetailCard title="Location" icon={MapPin}>
            <KeyValues items={[["Name", location.name], ["Address", location.address], ["City", location.city], ["Country", location.country], ["Postal code", location.postal_code], ["Phone", location.phone], ["Created", dateTime(location.created_at)]]} />
          </DetailCard>
          <DetailCard title="Staff at this location" icon={Users}>
            <MiniTable
              columns={[
                { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
                { key: "name", header: "Name", render: (row) => <PersonCell person={row} /> },
                { key: "email", header: "Email" },
                { key: "phone", header: "Phone", render: (row) => row.phone || "—" },
                ...(location.users?.some((row) => row.pin) ? [{ key: "pin", header: "PIN", render: (row) => <span className="font-mono">{row.pin || "—"}</span> }] : []),
                { key: "status", header: "Status", render: (row) => <Badge value={row.is_active ? "active" : "inactive"} /> },
              ]}
              rows={location.users}
              empty="No staff at this location yet."
            />
          </DetailCard>
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Staff

export function StaffListPage() {
  const navigate = useNavigate()
  const remove = useRemove()
  const post = usePost()
  const patch = useBulkPatch()
  const [form, setForm] = useState(null)
  const locations = useLocationOptions()
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "name", header: "Name", render: (row) => <PersonCell person={row} /> },
    { key: "email", header: "Email" },
    { key: "location", header: "Location", render: (row) => row.location?.name || "—" },
    { key: "role", header: "Role", render: (row) => <Badge value={row.role} /> },
    { key: "status", header: "Shift", render: (row) => <Badge value={row.status} /> },
    { key: "active", header: "Status", render: (row) => <Badge value={row.is_active ? "active" : "inactive"} /> },
    actionsColumn((row) => ({
      onView: () => navigate(`/staff/${row.id}`, { state: { row } }),
      onEdit: () => setForm({ id: row.id, initial: { name: row.name, email: row.email, phone: row.phone, role: row.role, pin: row.pin, locationId: row.location ? String(row.location.id) : "", is_active: row.is_active } }),
      onDelete: () => remove(`/api/v1/staff/${row.id}`, `staff member #${row.id}`),
    })),
  ]
  return (
    <>
      <ListPage
        section="Staff"
        title="Staff"
        description="Managers and cashiers, their location and whether they are on shift."
        path="/api/v1/staff"
        columns={columns}
        search={{ param: "q", placeholder: "Name, email or phone" }}
        filters={[LOCATIONS_FILTER, { key: "roles", label: "Role", type: "multi", options: ROLE_OPTIONS }, { key: "isActive", label: "Status", type: "select", options: ACTIVE_OPTIONS }]}
        dateRange
        exportName="staff"
        to={(row) => `/staff/${row.id}`}
        actions={<Button onClick={() => setForm({ id: null, initial: { role: "cashier" } })}><Plus className="h-4 w-4" /> Add Staff</Button>}
        kpis={({ rows, pagination }) => [
          { label: "Staff", value: pagination?.total ?? rows.length, icon: Users },
          { label: "On shift", value: rows.filter((row) => row.status === "clock_in").length, icon: Clock, tone: "teal" },
          { label: "Managers", value: rows.filter((row) => row.role === "manager").length, icon: UserCog, tone: "violet" },
          { label: "Cashiers", value: rows.filter((row) => row.role === "cashier").length, icon: User, tone: "sky" },
        ]}
      />
      <FormModal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? `Edit staff member #${form.id}` : "Add Staff"}
        description={form?.id ? "Change the staff member's details, role or location." : "A manager or cashier, with the PIN they sign in to the till with."}
        submitLabel={form?.id ? "Save changes" : "Create staff member"}
        initial={form?.initial || {}}
        fields={[
          { key: "name", label: "Name", required: true },
          { key: "role", label: "Role", type: "select", required: true, options: ROLE_OPTIONS },
          { key: "email", label: "Email", type: "email", required: true },
          // A cashier signs in to the till with the PIN only: no password. A manager needs one for the dashboard.
          ...(form?.id ? [] : [{ key: "password", label: "Password", type: "password", required: true, hint: "At least 6 characters", showIf: (values) => values.role !== "cashier" }]),
          { key: "pin", label: "PIN", required: !form?.id, placeholder: "4 digits" },
          { key: "locationId", label: "Location", type: "select", required: true, options: locations },
          { key: "phone", label: "Phone" },
          ...(form?.id ? [{ key: "is_active", label: "Active", type: "switch" }] : []),
        ]}
        onSubmit={(values) => {
          if (form.id) {
            const body = { ...compact({ name: values.name, email: values.email, phone: values.phone, role: values.role, pin: values.pin }), locationId: Number(values.locationId), isActive: Boolean(values.is_active) }
            return patch("/api/v1/staff/bulk", { id: form.id, ...body }, "Staff member updated")
          }
          const { password, ...rest } = values
          return post("/api/v1/staff/bulk", { items: [{ ...compact(rest), ...(values.role === "cashier" ? {} : { password }), locationId: Number(values.locationId) }] }, "Staff member created")
        }}
      />
    </>
  )
}

/** A staff member (GET /staff/:id) with their sessions history, paged in a table. */
export function StaffDetailPage() {
  const { id } = useParams()
  const [paging, setPaging] = useState({ page: 1, limit: 10 })
  const query = useApiOne(`/api/v1/staff/${id}`, paging)
  // Keep the last reply on screen while the next page of sessions loads.
  const last = useRef(null)
  if (query.data) last.current = query.data
  const shown = query.data || last.current
  const pagination = shown?.pagination
  const sessionColumns = [
    { key: "id", header: "Session #", render: (row) => <IdChip value={row.id} /> },
    { key: "location", header: "Location", render: (row) => row.location?.name || "—" },
    ...DEVICE_COLUMNS,
    { key: "opening_at", header: "Clock in", render: (row) => <DateCell value={row.opening_at} /> },
    { key: "closing_at", header: "Clock out", render: (row) => (row.closing_at ? <DateCell value={row.closing_at} /> : <span className="text-slate-400">On shift</span>) },
    { key: "hours_worked", header: "Hours", align: "right", render: (row) => `${Number(row.hours_worked || 0).toFixed(1)} h` },
    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
  ]
  return (
    <DetailState query={{ isPending: !shown && query.isPending, error: !shown ? query.error : null, data: shown }}>
      {(staff) => (
        <section className="space-y-5">
          <PageHeader back={<BackLink to="/staff" label="Staff" />} section={`Staff #${staff.id}`} title={staff.name} description={staff.email} actions={<span className="flex gap-2"><Badge value={staff.role} /><Badge value={staff.status} /></span>} />
          <StatCards
            items={[
              { label: "Sessions", value: staff.sessions_total ?? 0, hint: "Every clock in", icon: Clock },
              { label: "Right now", value: staff.status === "clock_in" ? "On shift" : "Clocked out", icon: LogIn, tone: staff.status === "clock_in" ? "teal" : "amber" },
              { label: "Location", value: staff.location?.name || "—", icon: MapPin, tone: "sky" },
              { label: "Role", value: String(staff.role || "—").replaceAll("_", " "), hint: staff.is_active ? "Active" : "Inactive", icon: UserCog, tone: "violet" },
            ]}
          />
          <DetailCard title="Staff member" icon={UserCog}>
            <KeyValues items={[["Name", staff.name], ["Email", staff.email], ["Phone", staff.phone], ["Role", staff.role], ["Location", staff.location?.name], ["PIN", staff.pin], ["Shift", staff.status === "clock_in" ? "On shift" : "Clocked out"], ["Status", staff.is_active ? "Active" : "Inactive"]]} />
          </DetailCard>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">Sessions history</h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">{staff.sessions_total ?? 0}</span>
            </div>
            <DataTable
              columns={sessionColumns}
              rows={staff.sessions || []}
              loading={query.isFetching && !query.data}
              defaultPageSize={paging.limit}
              server={{
                total: pagination?.total ?? (staff.sessions || []).length,
                onChange: (next) => setPaging((current) => (current.page === next.page && current.limit === next.limit ? current : { page: next.page, limit: next.limit })),
              }}
              emptyText="No sessions yet — this staff member has not clocked in."
            />
          </div>
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Staff sessions (clock in / clock out)

const SESSION_ROLES = [{ value: "store_admin", label: "Store admin" }, ...ROLE_OPTIONS]

export function SessionsListPage() {
  const navigate = useNavigate()
  const remove = useRemove()
  const post = usePost()
  const staffOptions = useStaffOptions()
  const deviceOptions = useDeviceOptions()
  const patch = useBulkPatch()
  // clock: "in" (the header button) or { out: session } (a row's Clock out: that staff member's shift).
  const [clock, setClock] = useState(null)
  const clockOut = clock && clock !== "in" ? clock.out : null
  const outDeviceOptions = useLocationDeviceOptions(clockOut?.location?.id ?? null)
  const [editing, setEditing] = useState(null)
  const editDeviceOptions = useLocationDeviceOptions(editing?.location?.id ?? null, [editing?.clock_in_device_id, editing?.clock_out_device_id])
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "staff", header: "Staff", render: (row) => <PersonCell person={row.staff} /> },
    { key: "location", header: "Location", render: (row) => row.location?.name || "—" },
    ...DEVICE_COLUMNS,
    { key: "opening_at", header: "Clock in", render: (row) => <DateCell value={row.opening_at} /> },
    { key: "closing_at", header: "Clock out", render: (row) => <DateCell value={row.closing_at} /> },
    { key: "hours", header: "Hours", align: "right", render: (row) => (row.opening_at ? `${(((row.closing_at ? new Date(row.closing_at) : new Date()) - new Date(row.opening_at)) / 3600000).toFixed(1)} h` : "—") },
    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
    actionsColumn((row) => ({
      onView: () => navigate(`/sessions/${row.id}`, { state: { row } }),
      onEdit: () => setEditing(row),
      onDelete: () => remove(`/api/v1/staff-sessions/${row.id}`, `session #${row.id}`),
      // Still on shift: end it from its own row.
      children:
        row.status === "clock_in" && row.staff?.id != null ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              setClock({ out: row })
            }}
            className="mr-1 inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" /> Clock out
          </button>
        ) : null,
    })),
  ]
  return (
    <>
      <ListPage
        section="Staff"
        title="Staff Sessions"
        description="When each staff member clocked in and out."
        path="/api/v1/staff-sessions"
        columns={columns}
        search={{ param: "q", placeholder: "Staff name or #" }}
        filters={[LOCATIONS_FILTER, { key: "roles", label: "Role", type: "multi", options: SESSION_ROLES }, { key: "status", label: "Status", type: "select", options: [{ value: "clock_in", label: "Clocked in" }, { value: "clock_out", label: "Clocked out" }] }]}
        dateRange
        exportName="staff-sessions"
        to={(row) => `/sessions/${row.id}`}
        actions={
          <>
            <Button variant="soft" onClick={() => setClock("in")}><LogIn className="h-4 w-4" /> Clock in</Button>
          </>
        }
        kpis={({ rows, pagination }) => [
          { label: "Sessions", value: pagination?.total ?? rows.length, icon: Clock },
          { label: "On shift now", value: rows.filter((row) => row.status === "clock_in").length, icon: Clock, tone: "teal" },
          { label: "Staff", value: new Set(rows.map((row) => row.staff?.id)).size, icon: Users, tone: "violet" },
          { label: "Locations", value: new Set(rows.map((row) => row.location?.id)).size, icon: MapPin, tone: "sky" },
        ]}
      />
      <FormModal
        open={Boolean(clock)}
        onClose={() => setClock(null)}
        title={clock === "in" ? "Clock in" : "Clock out"}
        description={clock === "in" ? "Start a shift for a staff member. The time is now unless you change it." : `End ${clockOut?.staff?.name || "this"}'s shift (session #${clockOut?.id ?? ""}). The time is now unless you change it.`}
        submitLabel={clock === "in" ? "Clock in" : "Clock out"}
        initial={{ clocked_at: localDateTime(new Date()) }}
        fields={[
          ...(clock === "in" ? [{ key: "staffId", label: "Staff member", type: "select", required: true, options: staffOptions, span: 2 }] : []),
          { key: "deviceId", label: "Device", type: "select", options: clock === "in" ? deviceOptions : outDeviceOptions, placeholder: "No device", span: 2, hint: clock === "in" ? "The till they clock in on. It must be at their location." : "The till they clock out on. It must be at the shift's location." },
          { key: "clocked_at", label: clock === "in" ? "Clock in time" : "Clock out time", type: "datetime-local", required: true, span: 2, hint: "Change it to record a shift that started or ended earlier." },
        ]}
        onSubmit={(values) => {
          const at = new Date(values.clocked_at)
          if (Number.isNaN(at.getTime())) throw new Error("Pick a valid date and time")
          if (at.getTime() > Date.now() + 60000) throw new Error("The time cannot be in the future")
          const mode = clock === "in" ? "in" : "out"
          const staffId = mode === "in" ? Number(values.staffId) : Number(clockOut.staff.id)
          return post(`/api/v1/staff-sessions/clock-${mode}`, { staffId, ...(values.deviceId ? { deviceId: Number(values.deviceId) } : {}), items: [{ clocked_at: at.toISOString() }] }, mode === "in" ? "Clocked in" : `${clockOut.staff?.name || "Staff"} clocked out`)
        }}
      />
      <FormModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Edit session #${editing?.id ?? ""}`}
        description={[editing?.staff?.name, editing?.location?.name].filter(Boolean).join(" · ")}
        submitLabel="Save changes"
        initial={
          editing
            ? {
                clock_in_at: editing.opening_at ? localDateTime(new Date(editing.opening_at)) : "",
                clock_out_at: editing.closing_at ? localDateTime(new Date(editing.closing_at)) : "",
                clock_in_device_id: editing.clock_in_device_id == null ? "" : String(editing.clock_in_device_id),
                clock_out_device_id: editing.clock_out_device_id == null ? "" : String(editing.clock_out_device_id),
              }
            : {}
        }
        fields={[
          { key: "clock_in_at", label: "Clock in time", type: "datetime-local", required: true },
          { key: "clock_in_device_id", label: "Clock in device", type: "select", options: editDeviceOptions, placeholder: "No device" },
          { key: "clock_out_at", label: "Clock out time", type: "datetime-local", hint: editing?.closing_at ? undefined : "Set it to close the shift (they are still clocked in)." },
          { key: "clock_out_device_id", label: "Clock out device", type: "select", options: editDeviceOptions, placeholder: "No device" },
        ]}
        onSubmit={(values) => {
          const start = new Date(values.clock_in_at)
          const end = values.clock_out_at ? new Date(values.clock_out_at) : null
          if (Number.isNaN(start.getTime()) || (end && Number.isNaN(end.getTime()))) throw new Error("Pick a valid date and time")
          if (start.getTime() > Date.now() + 60000 || (end && end.getTime() > Date.now() + 60000)) throw new Error("The time cannot be in the future")
          if (end && end <= start) throw new Error("Clock out must be after clock in")
          if (!end && editing.closing_at) throw new Error("A closed shift needs a clock out time")
          const device = (value) => (value ? Number(value) : null)
          return patch(
            "/api/v1/staff-sessions/bulk",
            {
              id: editing.id,
              clock_in_at: start.toISOString(),
              ...(end ? { clock_out_at: end.toISOString() } : {}),
              clock_in_device_id: device(values.clock_in_device_id),
              clock_out_device_id: device(values.clock_out_device_id),
            },
            "Session updated"
          )
        }}
      />
    </>
  )
}

export function SessionDetailPage() {
  const { id } = useParams()
  const query = useApiOne(`/api/v1/staff-sessions/${id}`)
  return (
    <DetailState query={query}>
      {(session) => (
        <section className="space-y-5">
          <PageHeader back={<BackLink to="/sessions" label="Staff Sessions" />} section={`Session #${session.id}`} title={session.staff?.name} description={session.location?.name} actions={<Badge value={session.status} />} />
          <DetailCard title="Session" icon={Clock}>
            <KeyValues items={[["Staff", session.staff?.name], ["Role", session.staff?.role], ["Location", session.location?.name], ["Clock in", dateTime(session.opening_at)], ["Clock in device", session.clock_in_device_id == null ? "—" : `#${session.clock_in_device_id}`], ["Clock out", session.closing_at ? dateTime(session.closing_at) : "Still on shift"], ["Clock out device", session.clock_out_device_id == null ? "—" : `#${session.clock_out_device_id}`]]} />
          </DetailCard>
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Batches (open / close)

export function BatchesListPage() {
  const navigate = useNavigate()
  const remove = useRemove()
  const post = usePost()
  const staffOptions = useStaffOptions()
  const deviceOptions = useDeviceOptions()
  const [opening, setOpening] = useState(false)
  const [closing, setClosing] = useState(null)
  const [editing, setEditing] = useState(null)
  const patchBatch = useBulkPatch()
  const columns = [
    { key: "id", header: "Batch #", render: (row) => <IdChip value={row.id} /> },
    { key: "staff", header: "Staff", render: (row) => <PersonCell person={row.staff} /> },
    { key: "location", header: "Location", render: (row) => row.location?.name || "—" },
    { key: "opening_at", header: "Opened", render: (row) => <DateCell value={row.opening_at} /> },
    { key: "closing_at", header: "Closed", render: (row) => (row.closing_at ? <DateCell value={row.closing_at} /> : <span className="text-slate-400">Still open</span>) },
    // The tills (device numbers) it was opened and closed on.
    { key: "opening_device_id", header: "In device", render: (row) => deviceCell(row.opening_device_id) },
    { key: "closing_device_id", header: "Out device", render: (row) => deviceCell(row.closing_device_id) },
    { key: "opening_amount", header: "Opening", align: "right", render: (row) => money(row.opening_amount) },
    { key: "cash_sales", header: "Cash sales", align: "right", render: (row) => <Money value={row.cash_sales} /> },
    { key: "total_cash", header: "Counted", align: "right", render: (row) => (row.total_cash == null ? "—" : money(row.total_cash)) },
    { key: "variance", header: "Variance", align: "right", render: (row) => (row.cash_variance == null ? "—" : <span className={Number(row.cash_variance) < 0 ? "font-bold text-rose-700" : "font-bold text-emerald-700"}>{signedMoney(row.cash_variance)}</span>) },
    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
    {
      key: "__actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <RowActions onView={() => navigate(`/batches/${row.id}`, { state: { row } })} onEdit={() => setEditing(row)} onDelete={() => remove(`/api/v1/batches/${row.id}`, `batch #${row.id}`)}>
          {row.status === "open" ? (
            <Button variant="soft" className="min-h-9 px-3 py-1.5" onClick={(event) => { event.stopPropagation(); setClosing(row) }}>
              <KeyRound className="h-3.5 w-3.5" /> Close
            </Button>
          ) : null}
        </RowActions>
      ),
    },
  ]
  return (
    <>
      <ListPage
        section="Staff"
        title="Batch History"
        description="Every cash drawer batch: opening cash, cash sales, what was counted and the variance."
        path="/api/v1/batches"
        columns={columns}
        search={{ param: "q", placeholder: "Staff name or batch #" }}
        filters={[LOCATIONS_FILTER, { key: "roles", label: "Role", type: "multi", options: SESSION_ROLES }, { key: "status", label: "Status", type: "select", options: [{ value: "open", label: "Open" }, { value: "closed", label: "Closed" }] }]}
        dateRange
        exportName="batches"
        to={(row) => `/batches/${row.id}`}
        actions={
          <>
            <Button onClick={() => setOpening(true)}><Plus className="h-4 w-4" /> Open Batch</Button>
          </>
        }
        kpis={({ rows, pagination }) => [
          { label: "Batches", value: pagination?.total ?? rows.length, icon: Layers },
          { label: "Open", value: rows.filter((row) => row.status === "open").length, icon: KeyRound, tone: "teal" },
          { label: "Cash sales", value: money(rows.reduce((sum, row) => sum + Number(row.cash_sales || 0), 0)), hint: "On this page", icon: Banknote, tone: "amber" },
          { label: "Variance", value: signedMoney(rows.reduce((sum, row) => sum + Number(row.cash_variance || 0), 0)), hint: "On this page", icon: Wallet, tone: "rose" },
        ]}
      />
      <FormModal
        open={opening}
        onClose={() => setOpening(false)}
        title="Open Batch"
        description="Start a cash drawer batch with the cash already in the drawer."
        submitLabel="Open batch"
        initial={{ opened_at: localDateTime(new Date()) }}
        fields={[
          { key: "staffId", label: "Staff member", type: "select", required: true, options: staffOptions, span: 2 },
          { key: "opening_amount", label: "Opening cash", type: "number", required: true },
          { key: "opened_at", label: "Opened at", type: "datetime-local", required: true, hint: "Change it to record a batch opened earlier." },
          { key: "deviceId", label: "Device", type: "select", options: deviceOptions, placeholder: "No device", hint: "The till the batch is on. One till holds one open batch." },
        ]}
        onSubmit={(values) => {
          const at = new Date(values.opened_at)
          if (Number.isNaN(at.getTime())) throw new Error("Pick a valid date and time")
          if (at.getTime() > Date.now() + 60000) throw new Error("The time cannot be in the future")
          return post("/api/v1/batches/open", { staffId: Number(values.staffId), ...(values.deviceId ? { deviceId: Number(values.deviceId) } : {}), items: [{ opening_amount: Number(values.opening_amount), opening_at: at.toISOString() }] }, "Batch opened")
        }}
      />
      {/* Edit batch (PATCH /batches/bulk): the open / close fields; cash in / out and the note only change when filled.
          Expected cash and the variance are worked out again by the API. */}
      <FormModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Edit batch #${editing?.id ?? ""}`}
        description={[editing?.staff?.name, editing?.location?.name].filter(Boolean).join(" · ")}
        submitLabel="Save changes"
        initial={
          editing
            ? {
                opening_amount: editing.opening_amount == null ? "" : String(editing.opening_amount),
                opened_at: editing.opening_at ? localDateTime(new Date(editing.opening_at)) : "",
                total_cash: editing.total_cash == null ? "" : String(editing.total_cash),
                closed_at: editing.closing_at ? localDateTime(new Date(editing.closing_at)) : "",
                cash_in: "",
                cash_out: "",
                note: "",
              }
            : {}
        }
        fields={[
          { key: "opening_amount", label: "Opening cash", type: "number", required: true },
          { key: "opened_at", label: "Opened at", type: "datetime-local", required: true },
          ...(editing?.status === "closed"
            ? [
                { key: "total_cash", label: "Total cash counted", type: "number", required: true },
                { key: "closed_at", label: "Closed at", type: "datetime-local", required: true },
              ]
            : []),
          { key: "cash_in", label: "Cash in", type: "number", hint: "Cash put in during the batch. Empty = unchanged." },
          { key: "cash_out", label: "Cash out", type: "number", hint: "Cash taken out during the batch. Empty = unchanged." },
          { key: "note", label: "Note", type: "textarea", placeholder: "e.g. Float topped up", hint: "Empty = unchanged." },
        ]}
        onSubmit={(values) => {
          const opened = new Date(values.opened_at)
          if (Number.isNaN(opened.getTime())) throw new Error("Pick a valid open time")
          if (opened.getTime() > Date.now() + 60000) throw new Error("The open time cannot be in the future")
          const row = { id: editing.id }
          const amount = Number(values.opening_amount)
          if (values.opening_amount === "" || Number.isNaN(amount) || amount < 0) throw new Error("Opening cash must be 0 or more")
          if (amount !== Number(editing.opening_amount)) row.opening_amount = amount
          if (opened.getTime() !== new Date(localDateTime(new Date(editing.opening_at))).getTime()) row.opening_at = opened.toISOString()
          if (editing.status === "closed") {
            const closed = new Date(values.closed_at)
            if (Number.isNaN(closed.getTime())) throw new Error("Pick a valid close time")
            if (closed.getTime() > Date.now() + 60000) throw new Error("The close time cannot be in the future")
            if (closed < opened) throw new Error("The batch cannot close before it opened")
            const counted = Number(values.total_cash)
            if (values.total_cash === "" || Number.isNaN(counted) || counted < 0) throw new Error("Total cash must be 0 or more")
            if (counted !== Number(editing.total_cash)) row.total_cash = counted
            if (closed.getTime() !== new Date(localDateTime(new Date(editing.closing_at))).getTime()) row.closing_at = closed.toISOString()
          }
          for (const key of ["cash_in", "cash_out"]) {
            if (values[key] === "" || values[key] == null) continue
            const value = Number(values[key])
            if (Number.isNaN(value) || value < 0) throw new Error(`${key === "cash_in" ? "Cash in" : "Cash out"} must be 0 or more`)
            row[key] = value
          }
          if (values.note?.trim()) row.note = values.note.trim()
          if (Object.keys(row).length === 1) throw new Error("Nothing changed")
          return patchBatch("/api/v1/batches/bulk", row, "Batch updated")
        }}
      />
      {/* Close Batch: from the header (pick the staff member and the till) or a row's Close (that batch, filled in).
          The API closes batch_id when sent, else the staff member's open batch on that till, else their only one. */}
      <FormModal
        open={Boolean(closing)}
        onClose={() => setClosing(null)}
        title={closing?.id ? `Close batch #${closing.id}` : "Close Batch"}
        description="Count the cash in the drawer to close the batch."
        submitLabel="Close batch"
        initial={
          closing?.id
            ? { staffId: closing.staff?.id != null ? String(closing.staff.id) : "", deviceId: closing.opening_device_id != null ? String(closing.opening_device_id) : "", closed_at: localDateTime(new Date()) }
            : { closed_at: localDateTime(new Date()) }
        }
        fields={[
          { key: "staffId", label: "Staff member", type: "select", required: true, options: staffOptions, span: 2 },
          { key: "total_cash", label: "Total cash counted", type: "number", required: true },
          { key: "closed_at", label: "Closed at", type: "datetime-local", required: true, hint: "Change it to record a batch closed earlier." },
          // From the header the till picks the batch (and is the till it is closed on); a row's Close names its
          // batch, so the till only says where it was closed.
          closing?.id
            ? { key: "deviceId", label: "Closed on device", type: "select", options: deviceOptions, placeholder: "No device", hint: "The till the drawer is counted and closed on." }
            : { key: "deviceId", label: "Device", type: "select", options: deviceOptions, placeholder: "Their only open batch", hint: "The till the batch is on. Needed when they have open batches on several tills." },
        ]}
        onSubmit={(values) => {
          const at = new Date(values.closed_at)
          if (Number.isNaN(at.getTime())) throw new Error("Pick a valid date and time")
          if (at.getTime() > Date.now() + 60000) throw new Error("The time cannot be in the future")
          if (closing?.opening_at && at < new Date(closing.opening_at)) throw new Error("The batch cannot close before it opened")
          const item = { total_cash: Number(values.total_cash), closing_at: at.toISOString(), ...(closing?.id ? { batch_id: String(closing.id) } : {}) }
          return post("/api/v1/batches/close", { staffId: Number(values.staffId), ...(values.deviceId ? { deviceId: Number(values.deviceId) } : {}), items: [item] }, "Batch closed").catch((err) => {
            // The API's words name its fields; say it the owner's way.
            if (/several open batches/i.test(err.message)) throw new Error("This staff member has open batches on several tills: pick the Device of the one to close.")
            if (/no open batch on this device/i.test(err.message)) throw new Error("This staff member has no open batch on that till.")
            throw err
          })
        }}
      />
    </>
  )
}

export function BatchDetailPage() {
  const { id } = useParams()
  const { row, isPending, error, notFound } = useRowFromList("/api/v1/batches", id)
  return (
    <DetailState query={{ isPending, error: error || (notFound ? new Error("Batch not found") : null), data: { data: row } }}>
      {(batch) => (
        <section className="space-y-5">
          <PageHeader back={<BackLink to="/batches" label="Batch History" />} section={`Batch #${batch.id}`} title={batch.staff?.name} description={batch.location?.name} actions={<Badge value={batch.status} />} />
          <StatCards items={[{ label: "Opening", value: money(batch.opening_amount), icon: Wallet }, { label: "Cash sales", value: money(batch.cash_sales), icon: Banknote, tone: "teal" }, { label: "Counted", value: batch.total_cash == null ? "—" : money(batch.total_cash), icon: Wallet, tone: "amber" }, { label: "Variance", value: batch.cash_variance == null ? "—" : signedMoney(batch.cash_variance), icon: Wallet, tone: "rose" }]} />
          <DetailCard title="Batch" icon={Layers}>
            <KeyValues items={[["Staff", batch.staff?.name], ["Location", batch.location?.name], ["Opened", dateTime(batch.opening_at)], ["In device", batch.opening_device_id == null ? "—" : `#${batch.opening_device_id}`], ["Closed", batch.closing_at ? dateTime(batch.closing_at) : "Still open"], ["Out device", batch.closing_device_id == null ? "—" : `#${batch.closing_device_id}`]]} />
          </DetailCard>
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Devices (edit only)

export function DevicesListPage() {
  const patch = usePatch()
  const [editing, setEditing] = useState(null)
  const locations = useLocationOptions()
  const columns = [
    { key: "id", header: "Device #", render: (row) => <IdChip value={row.id} /> },
    { key: "device_id", header: "Device Id", render: (row) => <span className="font-mono text-xs font-semibold text-slate-800">{row.device_id}</span> },
    { key: "location", header: "Location", render: (row) => row.location?.name || <Pill tone="amber" dot={false}>Not assigned</Pill> },
    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
    actionsColumn((row) => ({ onEdit: () => setEditing(row) })),
  ]
  return (
    <>
      <ListPage
        section="Staff"
        title="Devices"
        description="The tills (PCs) registered to the store."
        path="/api/v1/devices"
        columns={columns}
        exportName="devices"
        kpis={({ rows, pagination }) => [
          { label: "Devices", value: pagination?.total ?? rows.length, icon: Monitor },
          { label: "Active", value: rows.filter((row) => row.status === "active").length, icon: Monitor, tone: "teal" },
          { label: "Inactive", value: rows.filter((row) => row.status !== "active").length, icon: Monitor, tone: "rose" },
          { label: "Locations", value: new Set(rows.map((row) => row.location?.id).filter(Boolean)).size, icon: MapPin, tone: "sky" },
        ]}
      />
      <FormModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Edit device #${editing?.id ?? ""}`}
        description={editing?.device_id}
        submitLabel="Save changes"
        initial={editing ? { name: editing.name, location_id: editing.location ? String(editing.location.id) : "", is_active: editing.status === "active" } : {}}
        fields={[
          { key: "name", label: "Name", required: true, span: 2 },
          { key: "location_id", label: "Location", type: "select", options: locations },
          { key: "is_active", label: "Active", type: "switch", hint: "An inactive till cannot sign in" },
        ]}
        onSubmit={(values) => patch(`/api/v1/devices/${editing.id}`, { name: values.name, is_active: Boolean(values.is_active), ...(values.location_id ? { location_id: String(values.location_id) } : {}) }, "Device updated")}
      />
    </>
  )
}

import { useState } from "react"
import { useParams } from "react-router-dom"
import { useQueryClient } from "@tanstack/react-query"
import { Banknote, Clock, Handshake, KeyRound, Layers, MapPin, Monitor, Pencil, Phone, Plus, User, UserCircle, UserCog, Users, Wallet } from "lucide-react"
import { ListPage } from "../../ui/ListPage.jsx"
import { PageHeader, StatCards } from "../../ui/PageHeader.jsx"
import { Button } from "../../ui/Button.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { useApiList, useApiOne } from "../../lib/apiList.js"
import { apiPatch, apiPost } from "../../lib/http.js"
import { useToast } from "../../ui/Toast.jsx"
import { useAuth } from "../../auth/AuthContext.jsx"
import { BackLink, DetailCard, DetailState, KeyValues, MiniTable } from "../../ui/Detail.jsx"
import { Badge, DateCell, IdChip, Money, Pill, PersonCell, dateTime, money, useRowFromList } from "../../ui/cells.jsx"

const auth = { auth: true }

/** POST a one-row bulk request; a row the API refused throws its message. */
async function postOne(path, row, top = {}) {
  const json = await apiPost(path, { ...top, items: [row] }, auth)
  if (json?.failed?.length) throw new Error(json.failed[0].message)
  return json
}

function useRefresh(path) {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: ["api", path] })
}

function useLocationOptions() {
  const query = useApiList("/api/v1/locations/lists", { limit: 200 })
  return (query.data?.rows || []).map((row) => ({ value: String(row.id), label: row.name }))
}

const ACTIVE = [
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" },
]

// ---------------------------------------------------------------- Suppliers

export function SuppliersListPage() {
  const [adding, setAdding] = useState(false)
  const refresh = useRefresh("/api/v1/suppliers")
  const { toast } = useToast()
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "name", header: "Name", render: (row) => <span className="font-semibold text-slate-900">{row.name}</span> },
    { key: "phone", header: "Phone", render: (row) => row.phone || "—" },
    { key: "email", header: "Email", render: (row) => row.email || "—" },
    { key: "payment_terms", header: "Payment terms", render: (row) => (row.payment_terms ? <Pill tone="sky" dot={false}>{row.payment_terms}</Pill> : "—") },
    { key: "locations", header: "Locations", render: (row) => (row.location_scope === "selected" ? (row.locations || []).map((loc) => loc.name).join(", ") : <Pill tone="emerald" dot={false}>All</Pill>) },
    { key: "status", header: "Status", render: (row) => <Badge value={row.is_active ? "active" : "inactive"} /> },
  ]
  return (
    <>
      <ListPage
        section="Suppliers"
        title="Suppliers"
        description="Who the store buys stock from."
        path="/api/v1/suppliers"
        columns={columns}
        searchParam="q"
        filters={[{ key: "isActive", label: "Status", options: ACTIVE }]}
        to={(row) => `/suppliers/${row.id}`}
        actions={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add Supplier</Button>}
        kpis={({ rows, pagination }) => [
          { label: "Suppliers", value: pagination?.total ?? rows.length, icon: Handshake },
          { label: "Active", value: rows.filter((row) => row.is_active).length, icon: Handshake, tone: "teal" },
          { label: "With terms", value: rows.filter((row) => row.payment_terms).length, icon: Wallet, tone: "amber" },
          { label: "All locations", value: rows.filter((row) => row.location_scope !== "selected").length, icon: MapPin, tone: "sky" },
        ]}
      />
      <FormModal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add Supplier"
        description="POST /api/v1/suppliers/bulk"
        submitLabel="Create supplier"
        fields={[
          { key: "name", label: "Name", required: true, span: 2 },
          { key: "phone", label: "Phone" },
          { key: "email", label: "Email", type: "email" },
          { key: "payment_terms", label: "Payment terms", placeholder: "e.g. Net 30" },
          { key: "address", label: "Address" },
        ]}
        onSubmit={async (values) => {
          await postOne("/api/v1/suppliers/bulk", { ...values, location_scope: "all" })
          toast("Supplier created")
          await refresh()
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

export function CustomersListPage() {
  const [adding, setAdding] = useState(false)
  const refresh = useRefresh("/api/v1/customers")
  const { toast } = useToast()
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "name", header: "Name", render: (row) => <PersonCell person={{ name: row.name }} /> },
    { key: "phone", header: "Phone", render: (row) => row.phone || "—" },
    { key: "email", header: "Email", render: (row) => row.email || "—" },
    { key: "total_debt", header: "Udhaar given", align: "right", render: (row) => money(row.total_debt) },
    { key: "remaining_debt", header: "Still owed", align: "right", render: (row) => (Number(row.remaining_debt) > 0 ? <Money value={row.remaining_debt} className="text-rose-700" /> : <span className="text-emerald-700">Settled</span>) },
    { key: "status", header: "Status", render: (row) => <Badge value={row.is_active ? "active" : "inactive"} /> },
  ]
  return (
    <>
      <ListPage
        section="Customers"
        title="Customers"
        description="The store's customers and their udhaar (credit)."
        path="/api/v1/customers"
        columns={columns}
        searchParam="q"
        dateRange
        to={(row) => `/customers/${row.id}`}
        actions={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add Customer</Button>}
        kpis={({ rows, pagination }) => [
          { label: "Customers", value: pagination?.total ?? rows.length, icon: UserCircle },
          { label: "Owing", value: rows.filter((row) => Number(row.remaining_debt) > 0).length, icon: Wallet, tone: "rose" },
          { label: "Still owed", value: money(rows.reduce((sum, row) => sum + Number(row.remaining_debt || 0), 0)), hint: "On this page", icon: Banknote, tone: "amber" },
          { label: "Udhaar given", value: money(rows.reduce((sum, row) => sum + Number(row.total_debt || 0), 0)), hint: "On this page", icon: Banknote, tone: "sky" },
        ]}
      />
      <FormModal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add Customer"
        description="POST /api/v1/customers/bulk"
        submitLabel="Create customer"
        fields={[
          { key: "name", label: "Name", required: true, span: 2 },
          { key: "phone", label: "Phone" },
          { key: "email", label: "Email", type: "email" },
          { key: "total_debt", label: "Udhaar given", type: "number" },
          { key: "remaining_debt", label: "Still owed", type: "number" },
          { key: "debt_notes", label: "Notes", type: "textarea" },
        ]}
        onSubmit={async (values) => {
          const row = { name: values.name, phone: values.phone || undefined, email: values.email || undefined, debt_notes: values.debt_notes || undefined }
          if (values.total_debt !== undefined && values.total_debt !== "") row.total_debt = Number(values.total_debt)
          if (values.remaining_debt !== undefined && values.remaining_debt !== "") row.remaining_debt = Number(values.remaining_debt)
          await postOne("/api/v1/customers/bulk", row)
          toast("Customer created")
          await refresh()
        }}
      />
    </>
  )
}

export function CustomerDetailPage() {
  const { id } = useParams()
  const { row, isPending, error, notFound } = useRowFromList("/api/v1/customers", id)
  return (
    <DetailState query={{ isPending, error: error || (notFound ? new Error("Customer not found") : null), data: { data: row } }}>
      {(customer) => (
        <section className="space-y-5">
          <PageHeader back={<BackLink to="/customers" label="Customers" />} section={`Customer #${customer.id}`} title={customer.name} description={customer.phone} actions={<Badge value={customer.is_active ? "active" : "inactive"} />} />
          <StatCards items={[{ label: "Udhaar given", value: money(customer.total_debt), icon: Banknote, tone: "sky" }, { label: "Still owed", value: money(customer.remaining_debt), icon: Wallet, tone: "rose" }]} />
          <DetailCard title="Customer" icon={UserCircle}>
            <KeyValues items={[["Name", customer.name], ["Phone", customer.phone], ["Email", customer.email], ["Location", customer.location_id ? `#${customer.location_id}` : "Every location"], ["Notes", customer.debt_notes]]} />
          </DetailCard>
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Locations

export function LocationsListPage() {
  const [adding, setAdding] = useState(false)
  const refresh = useRefresh("/api/v1/locations/lists")
  const { toast } = useToast()
  const { user } = useAuth()
  const columns = [
    { key: "id", header: "Location #", render: (row) => <IdChip value={row.id} /> },
    { key: "name", header: "Name", render: (row) => <span className="font-semibold text-slate-900">{row.name}</span> },
    { key: "city", header: "City", render: (row) => row.city || "—" },
    { key: "manager", header: "Manager Info", render: (row) => (row.manager ? <span className="flex flex-col leading-tight"><span className="font-semibold">{row.manager.name}</span><span className="text-xs text-slate-500">{row.manager.phone || row.manager.email}</span></span> : <Pill tone="amber" dot={false}>No manager</Pill>) },
    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
    { key: "actions", header: "Actions", align: "right", render: () => <span className="text-sm font-semibold text-brand-700">View →</span> },
  ]
  return (
    <>
      <ListPage
        section="Locations"
        title="Locations"
        description="The store's branches, each with its manager."
        path="/api/v1/locations/lists"
        withLocation={false}
        columns={columns}
        to={(row) => `/locations/${row.id}`}
        actions={user?.role === "store_admin" ? <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add Location</Button> : null}
        kpis={({ rows, pagination }) => [
          { label: "Locations", value: pagination?.total ?? rows.length, icon: MapPin },
          { label: "With a manager", value: rows.filter((row) => row.manager).length, icon: UserCog, tone: "teal" },
          { label: "Without a manager", value: rows.filter((row) => !row.manager).length, icon: User, tone: "amber" },
          { label: "Active", value: rows.filter((row) => row.status === "active").length, icon: MapPin, tone: "sky" },
        ]}
      />
      <FormModal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add Location"
        description="POST /api/v1/locations — the manager is optional"
        submitLabel="Create location"
        fields={[
          { key: "name", label: "Name", required: true, span: 2 },
          { key: "address_line", label: "Address", required: true, span: 2 },
          { key: "city", label: "City", required: true },
          { key: "phone", label: "Phone" },
          { key: "postal_code", label: "Postal code" },
          { key: "manager_name", label: "Manager name", hint: "Optional — fill all four to add a manager" },
          { key: "manager_email", label: "Manager email", type: "email" },
          { key: "manager_password", label: "Manager password", type: "password" },
          { key: "manager_pin", label: "Manager PIN", placeholder: "4 digits" },
          { key: "manager_phone", label: "Manager phone" },
        ]}
        onSubmit={async (values) => {
          const body = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined && value !== ""))
          await apiPost("/api/v1/locations", body, auth)
          toast("Location created")
          await refresh()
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
  const [adding, setAdding] = useState(false)
  const refresh = useRefresh("/api/v1/staff")
  const { toast } = useToast()
  const locations = useLocationOptions()
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "name", header: "Name", render: (row) => <PersonCell person={row} /> },
    { key: "email", header: "Email" },
    { key: "location", header: "Location", render: (row) => row.location?.name || "—" },
    { key: "role", header: "Role", render: (row) => <Badge value={row.role} /> },
    { key: "status", header: "Shift", render: (row) => <Badge value={row.status} /> },
    { key: "active", header: "Status", render: (row) => <Badge value={row.is_active ? "active" : "inactive"} /> },
  ]
  return (
    <>
      <ListPage
        section="Staff"
        title="Staff"
        description="Managers and cashiers, their location and whether they are on shift."
        path="/api/v1/staff"
        columns={columns}
        searchParam="q"
        filters={[{ key: "role", label: "Role", options: [{ value: "manager", label: "Manager" }, { value: "cashier", label: "Cashier" }] }]}
        to={(row) => `/staff/${row.id}`}
        actions={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add Staff</Button>}
        kpis={({ rows, pagination }) => [
          { label: "Staff", value: pagination?.total ?? rows.length, icon: Users },
          { label: "On shift", value: rows.filter((row) => row.status === "clock_in").length, icon: Clock, tone: "teal" },
          { label: "Managers", value: rows.filter((row) => row.role === "manager").length, icon: UserCog, tone: "violet" },
          { label: "Cashiers", value: rows.filter((row) => row.role === "cashier").length, icon: User, tone: "sky" },
        ]}
      />
      <FormModal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add Staff"
        description="POST /api/v1/staff/bulk"
        submitLabel="Create staff member"
        fields={[
          { key: "name", label: "Name", required: true },
          { key: "role", label: "Role", type: "select", required: true, options: [{ value: "cashier", label: "Cashier" }, { value: "manager", label: "Manager" }] },
          { key: "email", label: "Email", type: "email", required: true },
          { key: "password", label: "Password", type: "password", required: true, hint: "At least 6 characters" },
          { key: "pin", label: "PIN", required: true, placeholder: "4 digits" },
          { key: "locationId", label: "Location", type: "select", required: true, options: locations },
          { key: "phone", label: "Phone" },
        ]}
        onSubmit={async (values) => {
          await postOne("/api/v1/staff/bulk", { ...values, locationId: Number(values.locationId) })
          toast("Staff member created")
          await refresh()
        }}
      />
    </>
  )
}

export function StaffDetailPage() {
  const { id } = useParams()
  const { row, isPending, error, notFound } = useRowFromList("/api/v1/staff", id)
  return (
    <DetailState query={{ isPending, error: error || (notFound ? new Error("Staff member not found") : null), data: { data: row } }}>
      {(staff) => (
        <section className="space-y-5">
          <PageHeader back={<BackLink to="/staff" label="Staff" />} section={`Staff #${staff.id}`} title={staff.name} description={staff.email} actions={<span className="flex gap-2"><Badge value={staff.role} /><Badge value={staff.status} /></span>} />
          <DetailCard title="Staff member" icon={UserCog}>
            <KeyValues items={[["Name", staff.name], ["Email", staff.email], ["Phone", staff.phone], ["Role", staff.role], ["Location", staff.location?.name], ["PIN", staff.pin], ["Shift", staff.status], ["Status", staff.is_active ? "Active" : "Inactive"]]} />
          </DetailCard>
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Staff sessions

export function SessionsListPage() {
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "staff", header: "Staff", render: (row) => <PersonCell person={row.staff} /> },
    { key: "location", header: "Location", render: (row) => row.location?.name || "—" },
    { key: "opening_at", header: "Clock in", render: (row) => <DateCell value={row.opening_at} /> },
    { key: "closing_at", header: "Clock out", render: (row) => <DateCell value={row.closing_at} /> },
    { key: "hours", header: "Hours", align: "right", render: (row) => (row.opening_at ? `${(((row.closing_at ? new Date(row.closing_at) : new Date()) - new Date(row.opening_at)) / 3600000).toFixed(1)} h` : "—") },
    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
  ]
  return (
    <ListPage
      section="Staff"
      title="Staff Sessions"
      description="When each staff member clocked in and out."
      path="/api/v1/staff-sessions"
      columns={columns}
      dateRange
      to={(row) => `/sessions/${row.id}`}
      kpis={({ rows, pagination }) => [
        { label: "Sessions", value: pagination?.total ?? rows.length, icon: Clock },
        { label: "On shift now", value: rows.filter((row) => row.status === "clock_in").length, icon: Clock, tone: "teal" },
        { label: "Staff", value: new Set(rows.map((row) => row.staff?.id)).size, icon: Users, tone: "violet" },
        { label: "Locations", value: new Set(rows.map((row) => row.location?.id)).size, icon: MapPin, tone: "sky" },
      ]}
    />
  )
}

export function SessionDetailPage() {
  const { id } = useParams()
  const { row, isPending, error, notFound } = useRowFromList("/api/v1/staff-sessions", id)
  return (
    <DetailState query={{ isPending, error: error || (notFound ? new Error("Session not found") : null), data: { data: row } }}>
      {(session) => (
        <section className="space-y-5">
          <PageHeader back={<BackLink to="/sessions" label="Staff Sessions" />} section={`Session #${session.id}`} title={session.staff?.name} description={session.location?.name} actions={<Badge value={session.status} />} />
          <DetailCard title="Session" icon={Clock}>
            <KeyValues items={[["Staff", session.staff?.name], ["Role", session.staff?.role], ["Location", session.location?.name], ["Clock in", dateTime(session.opening_at)], ["Clock out", session.closing_at ? dateTime(session.closing_at) : "Still on shift"]]} />
          </DetailCard>
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Batches

export function BatchesListPage() {
  const columns = [
    { key: "id", header: "Batch #", render: (row) => <IdChip value={row.id} /> },
    { key: "staff", header: "Staff", render: (row) => <PersonCell person={row.staff} /> },
    { key: "location", header: "Location", render: (row) => row.location?.name || "—" },
    { key: "opening_at", header: "Opened", render: (row) => <DateCell value={row.opening_at} /> },
    { key: "opening_amount", header: "Opening", align: "right", render: (row) => money(row.opening_amount) },
    { key: "cash_sales", header: "Cash sales", align: "right", render: (row) => <Money value={row.cash_sales} /> },
    { key: "total_cash", header: "Counted", align: "right", render: (row) => (row.total_cash == null ? "—" : money(row.total_cash)) },
    { key: "variance", header: "Variance", align: "right", render: (row) => (row.cash_variance == null ? "—" : <span className={Number(row.cash_variance) < 0 ? "font-bold text-rose-700" : "font-bold text-emerald-700"}>{money(row.cash_variance)}</span>) },
    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
  ]
  return (
    <ListPage
      section="Staff"
      title="Batch History"
      description="Every cash drawer batch: opening cash, cash sales, what was counted and the variance."
      path="/api/v1/batches"
      columns={columns}
      filters={[{ key: "status", label: "Status", options: [{ value: "open", label: "Open" }, { value: "closed", label: "Closed" }] }]}
      dateRange
      to={(row) => `/batches/${row.id}`}
      kpis={({ rows, pagination }) => [
        { label: "Batches", value: pagination?.total ?? rows.length, icon: Layers },
        { label: "Open", value: rows.filter((row) => row.status === "open").length, icon: KeyRound, tone: "teal" },
        { label: "Cash sales", value: money(rows.reduce((sum, row) => sum + Number(row.cash_sales || 0), 0)), hint: "On this page", icon: Banknote, tone: "amber" },
        { label: "Variance", value: money(rows.reduce((sum, row) => sum + Number(row.cash_variance || 0), 0)), hint: "On this page", icon: Wallet, tone: "rose" },
      ]}
    />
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
          <StatCards items={[{ label: "Opening", value: money(batch.opening_amount), icon: Wallet }, { label: "Cash sales", value: money(batch.cash_sales), icon: Banknote, tone: "teal" }, { label: "Counted", value: batch.total_cash == null ? "—" : money(batch.total_cash), icon: Wallet, tone: "amber" }, { label: "Variance", value: batch.cash_variance == null ? "—" : money(batch.cash_variance), icon: Wallet, tone: "rose" }]} />
          <DetailCard title="Batch" icon={Layers}>
            <KeyValues items={[["Staff", batch.staff?.name], ["Location", batch.location?.name], ["Opened", dateTime(batch.opening_at)], ["Closed", batch.closing_at ? dateTime(batch.closing_at) : "Still open"]]} />
          </DetailCard>
        </section>
      )}
    </DetailState>
  )
}

// ---------------------------------------------------------------- Devices

export function DevicesListPage() {
  const [editing, setEditing] = useState(null)
  const refresh = useRefresh("/api/v1/devices")
  const { toast } = useToast()
  const locations = useLocationOptions()
  const columns = [
    { key: "id", header: "Device #", render: (row) => <IdChip value={row.id} /> },
    { key: "device_id", header: "Device Id", render: (row) => <span className="flex flex-col leading-tight"><span className="font-mono text-xs font-semibold text-slate-800">{row.device_id}</span><span className="text-xs text-slate-500">{row.name}</span></span> },
    { key: "location", header: "Location", render: (row) => row.location?.name || <Pill tone="amber" dot={false}>Not assigned</Pill> },
    { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <Button variant="ghost" className="min-h-8 px-3 py-1.5" onClick={(event) => { event.stopPropagation(); setEditing(row) }}>
          <Pencil className="h-3.5 w-3.5" /> Edit
        </Button>
      ),
    },
  ]
  return (
    <>
      <ListPage
        section="Staff"
        title="Devices"
        description="The tills (PCs) registered to the store."
        path="/api/v1/devices"
        columns={columns}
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
        onSubmit={async (values) => {
          const body = { name: values.name, is_active: Boolean(values.is_active) }
          if (values.location_id) body.location_id = String(values.location_id)
          await apiPatch(`/api/v1/devices/${editing.id}`, body, auth)
          toast("Device updated")
          await refresh()
        }}
      />
    </>
  )
}

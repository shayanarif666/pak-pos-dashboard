import { useState } from "react"
import { Link } from "react-router-dom"
import { Building2, Clock, MapPin, Monitor, Pencil, Phone, Receipt, Store, Users } from "lucide-react"
import { useAuth } from "../../auth/AuthContext.jsx"
import { BUSINESS_TYPES } from "../../features/stores/storeForm.js"
import { useLocationsQuery } from "../../features/catalog/catalogQuery.jsx"
import { useUpdateMyStore } from "../../features/settings/settingsQuery.js"
import { useApiOne } from "../../lib/apiList.js"
import { Button } from "../../ui/Button.jsx"
import { DetailCard, DetailState, InfoRows } from "../../ui/Detail.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { PageHeader } from "../../ui/PageHeader.jsx"
import { useToast } from "../../ui/Toast.jsx"
import { Badge } from "../../ui/cells.jsx"
import { formatDate } from "../../ui/format.js"
import { useRefreshAll } from "./common.jsx"

const capital = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text)
const days = (n) => (n === null || n === undefined ? null : `${n} day${Number(n) === 1 ? "" : "s"} before`)

/** Every time zone the browser knows, and the store's own when it is not one of them. */
function timezoneOptions(current) {
  const zones = Intl.supportedValuesOf?.("timeZone") || []
  return [...new Set(["Asia/Karachi", current, ...zones].filter(Boolean))].map((value) => ({ value, label: value.replaceAll("_", " ") }))
}

const TEXT_KEYS = ["name", "legal_name", "owner_name", "address", "city", "contact_email", "contact_phone", "ntn", "strn", "receipt_footer"]

function formValues(store) {
  return {
    ...Object.fromEntries(TEXT_KEYS.map((key) => [key, store[key] ?? ""])),
    business_type: store.business_type || "",
    default_location_id: store.default_location?.id ?? "",
    timezone: store.timezone || "Asia/Karachi",
    fbr_invoice_enabled: Boolean(store.fbr_invoice_enabled),
    expiry_warning_days: store.expiry_warning_days ?? "",
    expiry_critical_days: store.expiry_critical_days ?? "",
    logo: { file: null, url: store.logo_url || "" },
    favicon: { file: null, url: store.favicon_url || "" },
  }
}

const formSections = (store, locations) => [
  {
    key: "business",
    icon: Building2,
    title: "Business",
    description: "Who you are and where the store is.",
    fields: [
      { key: "name", label: "Store name", required: true },
      { key: "legal_name", label: "Legal name" },
      { key: "owner_name", label: "Owner name" },
      { key: "business_type", label: "Business type", type: "select", required: true, options: BUSINESS_TYPES.map((value) => ({ value, label: capital(value) })) },
      { key: "address", label: "Address", required: true, span: 2 },
      { key: "city", label: "City" },
      { key: "default_location_id", label: "Main location", type: "select", placeholder: "No main location", options: locations.map((row) => ({ value: row.id, label: row.name })) },
      { key: "logo", label: "Logo", type: "image", hint: "Up to 5 MB" },
      { key: "favicon", label: "Website icon", type: "image", hint: "The small picture in the browser tab" },
    ],
  },
  {
    key: "contact",
    icon: Phone,
    title: "Contact",
    description: "How customers and support reach the store.",
    fields: [
      { key: "contact_email", label: "Email", type: "email", required: true },
      { key: "contact_phone", label: "Phone", type: "phone", required: true },
    ],
  },
  {
    key: "tax",
    icon: Receipt,
    title: "Tax numbers & receipt",
    description: "Tax rates are set on the Taxes page.",
    fields: [
      { key: "ntn", label: "NTN" },
      { key: "strn", label: "STRN" },
      { key: "fbr_invoice_enabled", label: "FBR invoices", type: "switch", span: 2 },
      { key: "receipt_footer", label: "Receipt footer", type: "textarea", placeholder: "e.g. Thank you for shopping with us" },
    ],
  },
  {
    key: "time",
    icon: Clock,
    title: "Time & expiry alerts",
    description: "When batches count as close to their expiry date.",
    fields: [
      { key: "timezone", label: "Time zone", type: "select", required: true, span: 2, options: timezoneOptions(store.timezone) },
      { key: "expiry_warning_days", label: "First alert (days before)", type: "number", required: true },
      { key: "expiry_critical_days", label: "Urgent alert (days before)", type: "number", required: true },
    ],
  },
]

/** What the form changed, as PATCH /stores/me takes it (an emptied text is sent as ""). */
function changedFields(values, store) {
  const before = formValues(store)
  const body = {}
  for (const key of TEXT_KEYS) {
    const value = String(values[key]).trim()
    if (value !== String(before[key]).trim()) body[key] = value
  }
  for (const key of ["business_type", "timezone", "fbr_invoice_enabled"]) if (values[key] !== before[key]) body[key] = values[key]
  if (String(values.default_location_id) !== String(before.default_location_id)) body.default_location_id = values.default_location_id || null
  for (const key of ["expiry_warning_days", "expiry_critical_days"]) if (Number(values[key]) !== Number(before[key]) || before[key] === "") body[key] = Number(values[key])
  for (const key of ["logo", "favicon"]) if (!values[key].file && values[key].url !== before[key].url) body[`${key}_url`] = values[key].url
  return body
}

function check(values) {
  for (const [key, label] of [["name", "Store name"], ["address", "Address"], ["contact_phone", "Phone"]]) {
    if (!String(values[key]).trim()) throw new Error(`${label} is required`)
  }
  const first = Number(values.expiry_warning_days)
  const urgent = Number(values.expiry_critical_days)
  if (![first, urgent].every((n) => Number.isInteger(n) && n >= 0 && n <= 365)) throw new Error("Alert days must be whole numbers from 0 to 365")
  if (urgent > first) throw new Error("The urgent alert cannot come before the first alert")
}

/** How much of the plan is in use: "3 of 5" with a bar. Opens the page of that list. */
function Usage({ to, icon: Icon, label, used, limit }) {
  const full = limit > 0 && used >= limit
  return (
    <Link to={to} className="block px-5 py-4 transition hover:bg-slate-50 sm:px-6">
      <span className="flex items-center gap-2 text-sm text-slate-500"><Icon className="h-4 w-4" aria-hidden="true" />{label}</span>
      <span className="mt-1 block text-lg font-semibold tabular-nums text-slate-900">
        {used}
        {limit ? <span className="text-sm font-normal text-slate-500"> of {limit} on your plan</span> : null}
      </span>
      {limit ? (
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-100">
          <span className={`block h-full rounded-full ${full ? "bg-amber-500" : "bg-brand-600"}`} style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} />
        </span>
      ) : null}
    </Link>
  )
}

function StoreLogo({ url }) {
  const [broken, setBroken] = useState(null)
  return (
    <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-slate-500">
      {url && broken !== url ? <img src={url} alt="" className="h-full w-full object-contain p-1.5" onError={() => setBroken(url)} /> : <Store className="h-7 w-7" aria-hidden="true" />}
    </span>
  )
}

/** Settings → Store information (store admin): what the store is, and the form that edits it. */
export function StoreInfoPage() {
  const { toast } = useToast()
  const { refreshSession } = useAuth()
  const query = useApiOne("/api/v1/stores/detail")
  const locations = useLocationsQuery()
  const update = useUpdateMyStore()
  const refresh = useRefreshAll()
  const [editing, setEditing] = useState(false)

  async function save(values) {
    check(values)
    const body = changedFields(values, query.data.data)
    // Pictures go first and on their own: if one is refused, nothing else is saved yet.
    if (values.logo.file || values.favicon.file) {
      const files = new FormData()
      if (values.logo.file) files.append("logo", values.logo.file)
      if (values.favicon.file) files.append("favicon", values.favicon.file)
      await update.mutateAsync(files)
    }
    if (Object.keys(body).length) await update.mutateAsync(body)
    refresh()
    refreshSession().catch(() => {})
    toast("Store information saved")
  }

  return (
    <DetailState query={query}>
      {(store) => (
        <section className="space-y-5">
          <PageHeader
            title="Store information"
            description="Your business details, contact and receipt settings."
            actions={
              <Button type="button" onClick={() => setEditing(true)} disabled={locations.isPending}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit store
              </Button>
            }
          />

          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-4 px-5 py-5 sm:px-6">
              <StoreLogo url={store.logo_url} />
              <div className="min-w-0 flex-1 basis-52">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="break-words text-xl font-semibold tracking-tight text-slate-900">{store.name}</h2>
                  <Badge value={store.status} />
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {[`Store #${store.id}`, capital(store.business_type), store.status === "trial" && store.trial_ends_at ? `Trial ends ${formatDate(store.trial_ends_at)}` : `Since ${formatDate(store.created_at)}`].filter(Boolean).join(" · ")}
                </p>
              </div>
              {store.plan ? (
                <div className="text-sm sm:text-right">
                  <p className="text-slate-500">Plan</p>
                  <p className="font-semibold text-slate-900">{store.plan.name}</p>
                  <Link to="/billing" className="font-medium text-brand-700 hover:underline">View billing</Link>
                </div>
              ) : null}
            </div>
            <div className="grid divide-y divide-slate-100 border-t border-slate-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <Usage to="/locations" icon={MapPin} label="Locations" used={store.counts?.locations ?? 0} limit={store.plan?.max_locations} />
              <Usage to="/devices" icon={Monitor} label="Devices" used={store.counts?.devices ?? 0} limit={store.plan?.max_devices} />
              <Usage to="/staff" icon={Users} label="Staff" used={store.counts?.staff ?? 0} />
            </div>
          </div>

          <div className="grid items-start gap-5 xl:grid-cols-2">
            <div className="space-y-5">
              <DetailCard title="Business" icon={Building2}>
                <InfoRows items={[["Legal name", store.legal_name], ["Owner", store.owner_name], ["Address", store.address], ["City", store.city], ["Main location", store.default_location?.name]]} />
              </DetailCard>
              <DetailCard title="Contact" icon={Phone}>
                <InfoRows
                  items={[
                    ["Email", store.contact_email],
                    ["Phone", store.contact_phone],
                    store.account_manager ? ["Your account manager", store.account_manager.name, store.account_manager.phone] : null,
                  ]}
                />
              </DetailCard>
            </div>
            <div className="space-y-5">
              <DetailCard title="Tax numbers & receipt" icon={Receipt}>
                <InfoRows
                  items={[
                    ["NTN", store.ntn],
                    ["STRN", store.strn],
                    ["FBR invoices", store.fbr_invoice_enabled ? "On" : "Off"],
                    ["Receipt footer", store.receipt_footer ? <span className="whitespace-pre-line">{store.receipt_footer}</span> : null],
                  ]}
                />
              </DetailCard>
              <DetailCard title="Time, currency & expiry alerts" icon={Clock}>
                <InfoRows
                  items={[
                    ["Time zone", store.timezone?.replaceAll("_", " ")],
                    ["Currency", <span key="currency" className="flex flex-wrap gap-x-3">{store.currency}<Link to="/settings/currency" className="text-brand-700 hover:underline">Change</Link></span>],
                    ["First expiry alert", days(store.expiry_warning_days)],
                    ["Urgent expiry alert", days(store.expiry_critical_days)],
                  ]}
                />
              </DetailCard>
            </div>
          </div>

          <FormModal
            open={editing}
            onClose={() => setEditing(false)}
            title="Edit store information"
            sections={formSections(store, locations.data || [])}
            initial={formValues(store)}
            submitLabel="Save changes"
            onSubmit={save}
          />
        </section>
      )}
    </DetailState>
  )
}

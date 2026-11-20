import { useState } from "react"
import { Banknote, Building2, Copy, CreditCard, Crown, Globe2, Hash, KeyRound, MapPin, Monitor, Percent, Plus, Receipt, ShieldCheck, Store, Users } from "lucide-react"
import { useToast } from "../../ui/Toast.jsx"
import { ListPage } from "../../ui/ListPage.jsx"
import { PageHeader, StatCards } from "../../ui/PageHeader.jsx"
import { Button } from "../../ui/Button.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { useApiOne } from "../../lib/apiList.js"
import { DetailCard, DetailState, KeyValues, MiniTable } from "../../ui/Detail.jsx"
import { Badge, DateCell, IdChip, Money, Pill, dateTime, money } from "../../ui/cells.jsx"
import { PAYMENT_METHODS } from "../../ui/format.js"

import { actionsColumn } from "../../ui/RowActions.jsx"
import { useBulkPatch, usePost, useRemove } from "./common.jsx"

// ---------------------------------------------------------------- Billings

const PLAN_TONES = ["emerald", "violet", "amber", "sky", "rose", "indigo"]
function PlanBadge({ plan }) {
  if (!plan) return "—"
  const tone = PLAN_TONES[String(plan.name).length % PLAN_TONES.length]
  return (
    <Pill tone={tone} className="px-3 py-1.5 text-[13px]">
      <Crown className="h-3.5 w-3.5" aria-hidden="true" />
      {plan.name}
      {plan.type ? <span className="opacity-70">· {plan.type}</span> : null}
    </Pill>
  )
}

const DAY_MS = 86400000
const shortDay = (value) => (value ? new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—")

/** "in 18 days" / "today" / "3 days ago" for an expiry date, with its tone. */
function expiryText(value) {
  if (!value) return { text: "—", tone: "text-slate-500" }
  const days = Math.ceil((new Date(value).getTime() - Date.now()) / DAY_MS)
  if (days < 0) return { text: `Expired ${Math.abs(days)} ${Math.abs(days) === 1 ? "day" : "days"} ago`, tone: "text-red-600" }
  if (days === 0) return { text: "Expires today", tone: "text-red-600" }
  return { text: `${days} ${days === 1 ? "day" : "days"} left`, tone: days <= 7 ? "text-amber-700" : "text-slate-500" }
}

/** The store's current license (GET /api/v1/licenses/me): key, status, plan, dates, tills bound. */
function LicenseCard() {
  const { toast } = useToast()
  const query = useApiOne("/api/v1/licenses/me")
  const license = query.data?.data
  if (query.isPending) {
    return <div className="h-[132px] animate-pulse rounded-xl border border-slate-200 bg-white" />
  }
  if (!license) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white px-5 py-4 text-sm text-slate-600">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><KeyRound className="h-[18px] w-[18px]" /></span>
        <span>
          <span className="block font-medium text-slate-900">No license yet</span>
          {query.error?.message && query.error.status !== 404 ? query.error.message : "Your store gets its license key when the plan is activated. Contact support to activate it."}
        </span>
      </div>
    )
  }
  const expiry = expiryText(license.expires_at)
  const bound = Number(license.device_count || 0)
  const limit = Number(license.plan?.max_devices || 0)
  const notice =
    license.status === "suspended"
      ? { tone: "border-red-200 bg-red-50 text-red-700", text: `License suspended${license.suspended_reason ? `: ${license.suspended_reason}` : ""}. The tills cannot sell until it is active again.` }
      : license.status === "revoked"
        ? { tone: "border-red-200 bg-red-50 text-red-700", text: `License revoked${license.revoked_reason ? `: ${license.revoked_reason}` : ""}.` }
        : license.status === "expired"
          ? { tone: "border-red-200 bg-red-50 text-red-700", text: "License expired. Renew the plan to keep the tills selling." }
          : expiry.tone === "text-amber-700"
            ? { tone: "border-amber-200 bg-amber-50 text-amber-800", text: `License ends on ${shortDay(license.expires_at)} — renew the plan before then.` }
            : null
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(license.license_key)
      toast("License key copied")
    } catch {
      toast("Could not copy the key", "error")
    }
  }
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><ShieldCheck className="h-[18px] w-[18px]" /></span>
          <h2 className="text-sm font-semibold text-slate-900">License</h2>
          <Badge value={license.status} />
        </div>
        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 py-1 pl-3 pr-1">
          <KeyRound className="h-4 w-4 shrink-0 text-slate-400" />
          <code className="truncate font-mono text-sm text-slate-900">{license.license_key}</code>
          <button type="button" onClick={copy} title="Copy license key" aria-label="Copy license key" className="rounded-md p-1.5 text-slate-500 transition hover:bg-white hover:text-brand-700">
            <Copy className="h-4 w-4" />
          </button>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 px-5 py-4 md:grid-cols-3 xl:grid-cols-5">
        <div>
          <dt className="text-xs font-medium text-slate-500">Plan</dt>
          <dd className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-slate-900"><Crown className="h-3.5 w-3.5 text-amber-500" />{license.plan?.name || "—"}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">Started</dt>
          <dd className="mt-0.5 text-sm font-medium text-slate-900">{shortDay(license.starts_at)}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">Expires</dt>
          <dd className="mt-0.5 text-sm font-medium text-slate-900">{shortDay(license.expires_at)}</dd>
          <dd className={`text-xs ${expiry.tone}`}>{expiry.text}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">Tills bound</dt>
          <dd className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-slate-900"><Monitor className="h-3.5 w-3.5 text-slate-400" />{limit ? `${bound} of ${limit}` : bound}</dd>
          {limit ? (
            <dd className="mt-1.5 h-1.5 w-full max-w-[9rem] rounded-full bg-slate-100">
              <span className={`block h-1.5 rounded-full ${bound >= limit ? "bg-amber-500" : "bg-brand-600"}`} style={{ width: `${Math.min(100, (bound / limit) * 100)}%` }} />
            </dd>
          ) : null}
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">Grace period</dt>
          <dd className="mt-0.5 text-sm font-medium text-slate-900">{license.grace_days ? `${license.grace_days} days` : "None"}</dd>
        </div>
      </dl>
      {notice ? <p className={`mx-5 mb-4 rounded-lg border px-3.5 py-2.5 text-sm ${notice.tone}`}>{notice.text}</p> : null}
    </div>
  )
}

export function BillingsPage() {
  const query = useApiOne("/api/v1/billings")
  const rows = query.data?.data || []
  return (
    <section className="space-y-5">
      <PageHeader section="Billings" title="Billings" description="The store's plan payments: which plan, the period it covers and how it was paid." />
      <LicenseCard />
      <StatCards
        items={[
          { label: "Payments", value: rows.length, icon: Receipt },
          { label: "Paid", value: money(rows.filter((row) => row.status === "paid").reduce((sum, row) => sum + Number(row.amount || 0), 0)), icon: Banknote, tone: "teal" },
          { label: "Pending", value: rows.filter((row) => row.status === "pending").length, icon: CreditCard, tone: "amber" },
          { label: "Current plan", value: rows[0]?.plan?.name || "—", hint: rows[0] ? `Until ${new Date(rows[0].period_end).toLocaleDateString()}` : null, icon: Crown, tone: "violet" },
        ]}
      />
      <DetailState query={query}>
        {() => (
          <DetailCard bodyClassName="p-5">
            <MiniTable
              columns={[
                { key: "id", header: "Billing #", render: (row) => <IdChip value={row.id} /> },
                { key: "plan", header: "Plan Purchase", render: (row) => <PlanBadge plan={row.plan} /> },
                { key: "period_start", header: "From", render: (row) => <DateCell value={row.period_start} dateOnly /> },
                { key: "period_end", header: "To", render: (row) => <DateCell value={row.period_end} dateOnly /> },
                { key: "method", header: "Method", render: (row) => row.method || "—" },
                { key: "amount", header: "Amount", align: "right", render: (row) => <Money value={row.amount} currency={row.currency} /> },
                { key: "status", header: "Status", render: (row) => <Badge value={row.status} /> },
              ]}
              rows={rows}
              empty="No billing yet."
            />
          </DetailCard>
        )}
      </DetailState>
    </section>
  )
}

// ---------------------------------------------------------------- Settings → Taxes

const TYPE_OPTIONS = [{ value: "percentage", label: "Percentage" }, { value: "fixed", label: "Fixed (per unit)" }]

export function TaxesPage() {
  const [form, setForm] = useState(null)
  const remove = useRemove()
  const post = usePost()
  const patch = useBulkPatch()
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "name", header: "Name", render: (row) => <span className="font-semibold">{row.name}</span> },
    { key: "value", header: "Rate", align: "right", render: (row) => <span className="font-bold">{row.type === "fixed" ? money(row.value) : `${row.value}%`}</span> },
    { key: "type", header: "Type", render: (row) => <Pill tone={row.type === "fixed" ? "amber" : "indigo"} dot={false}>{row.type}</Pill> },
    { key: "scope", header: "Applies to", render: (row) => (row.product_scope === "selected" ? `${(row.product_ids || []).length} products` : <Pill tone="emerald" dot={false}>All products</Pill>) },
    { key: "status", header: "Status", render: (row) => <Badge value={row.is_active ? "active" : "inactive"} /> },
    actionsColumn((row) => ({
      onEdit: () => setForm({ id: row.id, initial: { name: row.name, type: row.type, value: row.value, is_active: row.is_active } }),
      onDelete: () => remove(`/api/v1/taxes/${row.id}`, `tax ${row.name}`),
    })),
  ]
  return (
    <>
      <ListPage
        section="Settings"
        title="Taxes"
        description="The store taxes charged on sales."
        path="/api/v1/taxes"
        columns={columns}
        exportName="taxes"
        actions={<Button onClick={() => setForm({ id: null, initial: { type: "percentage", is_active: true } })}><Plus className="h-4 w-4" /> Add Tax</Button>}
        kpis={({ rows }) => [
          { label: "Taxes", value: rows.length, icon: Percent },
          { label: "Active", value: rows.filter((row) => row.is_active).length, icon: Percent, tone: "teal" },
          { label: "Percentage", value: rows.filter((row) => row.type !== "fixed").length, icon: Percent, tone: "indigo" },
          { label: "Fixed", value: rows.filter((row) => row.type === "fixed").length, icon: Banknote, tone: "amber" },
        ]}
      />
      <FormModal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? `Edit tax #${form.id}` : "Add Tax"}
        description={form?.id ? "Change the tax's name, rate or status." : "A new tax is charged on every product."}
        submitLabel={form?.id ? "Save changes" : "Create tax"}
        initial={form?.initial || {}}
        fields={[
          { key: "name", label: "Name", required: true, placeholder: "e.g. GST" },
          { key: "type", label: "Type", type: "select", required: true, options: TYPE_OPTIONS },
          { key: "value", label: "Value", type: "number", required: true },
          { key: "is_active", label: "Active", type: "switch" },
        ]}
        onSubmit={(values) => {
          const body = { name: values.name, type: values.type, value: Number(values.value), isActive: Boolean(values.is_active) }
          return form.id ? patch("/api/v1/taxes/bulk", { id: form.id, ...body }, "Tax updated") : post("/api/v1/taxes/bulk", { items: [{ ...body, product_scope: "all" }] }, "Tax created")
        }}
      />
    </>
  )
}

// ---------------------------------------------------------------- Settings → Payment surcharges

export function SurchargesPage() {
  const [form, setForm] = useState(null)
  const remove = useRemove()
  const post = usePost()
  const patch = useBulkPatch()
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "method", header: "Method", render: (row) => <Badge value={row.method} /> },
    { key: "charges", header: "Charges", align: "right", render: (row) => <span className="font-bold">{row.type === "fixed" ? money(row.charges) : `${row.charges}%`}</span> },
    { key: "type", header: "Type", render: (row) => <Pill tone={row.type === "fixed" ? "amber" : "indigo"} dot={false}>{row.type}</Pill> },
    { key: "status", header: "Status", render: (row) => <Badge value={row.is_active ? "active" : "inactive"} /> },
    actionsColumn((row) => ({
      onEdit: () => setForm({ id: row.id, initial: { method: row.method, type: row.type, charges: row.charges, is_active: row.is_active } }),
      onDelete: () => remove(`/api/v1/payment-surcharges/${row.id}`, `${row.method} surcharge`),
    })),
  ]
  return (
    <>
      <ListPage
        section="Settings"
        title="Payment Surcharges"
        description="What each payment method adds to the bill."
        path="/api/v1/payment-surcharges"
        columns={columns}
        exportName="payment-surcharges"
        actions={<Button onClick={() => setForm({ id: null, initial: { type: "percentage", is_active: true } })}><Plus className="h-4 w-4" /> Add Surcharge</Button>}
        kpis={({ rows }) => [
          { label: "Surcharges", value: rows.length, icon: CreditCard },
          { label: "Active", value: rows.filter((row) => row.is_active).length, icon: CreditCard, tone: "teal" },
          { label: "Percentage", value: rows.filter((row) => row.type !== "fixed").length, icon: Percent, tone: "indigo" },
          { label: "Fixed", value: rows.filter((row) => row.type === "fixed").length, icon: Banknote, tone: "amber" },
        ]}
      />
      <FormModal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? `Edit surcharge #${form.id}` : "Add Payment Surcharge"}
        description={form?.id ? "Change what this payment method adds to the bill." : "What a payment method adds on top of its part of the bill."}
        submitLabel={form?.id ? "Save changes" : "Create surcharge"}
        initial={form?.initial || {}}
        fields={[
          { key: "method", label: "Method", type: "select", required: true, options: PAYMENT_METHODS },
          { key: "type", label: "Type", type: "select", required: true, options: TYPE_OPTIONS.map((option) => ({ ...option, label: option.value === "fixed" ? "Fixed" : option.label })) },
          { key: "charges", label: "Charges", type: "number", required: true },
          { key: "is_active", label: "Active", type: "switch" },
        ]}
        onSubmit={(values) => {
          const body = { method: values.method, type: values.type, charges: Number(values.charges), isActive: Boolean(values.is_active) }
          return form.id ? patch("/api/v1/payment-surcharges/bulk", { id: form.id, ...body }, "Surcharge updated") : post("/api/v1/payment-surcharges/bulk", { items: [body] }, "Surcharge created")
        }}
      />
    </>
  )
}

// ---------------------------------------------------------------- Settings → Currency

export function CurrencyPage() {
  const query = useApiOne("/api/v1/currency")
  return (
    <section className="space-y-5">
      <PageHeader section="Settings" title="Currency" description="The currency the store sells in." />
      <DetailState query={query}>
        {(currency) => (
          <>
            <div className="card fade-up relative overflow-hidden p-6">
              <div className="relative flex items-center gap-5">
                <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-brand-700 text-2xl font-semibold text-white">{currency.symbol}</span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500">{currency.code}</p>
                  <p className="text-xl font-semibold text-slate-900">{currency.name}</p>
                  <p className="text-sm text-slate-500">Example: {currency.symbol_position === "after" ? `1,250.00 ${currency.symbol}` : `${currency.symbol} 1,250.00`}</p>
                </div>
              </div>
            </div>
            <DetailCard title="Details" icon={Banknote}>
              <KeyValues items={[["Code", currency.code], ["Name", currency.name], ["Symbol", currency.symbol], ["Decimal places", currency.decimal_places], ["Symbol position", currency.symbol_position]]} />
            </DetailCard>
          </>
        )}
      </DetailState>
    </section>
  )
}

// ---------------------------------------------------------------- Settings → Store information (store admin)

export function StoreInfoPage() {
  const query = useApiOne("/api/v1/stores/detail")
  return (
    <DetailState query={query}>
      {(store) => (
        <section className="space-y-5">
          <PageHeader section="Settings" title={store.name} description={store.legal_name || "Store information"} actions={<span className="flex gap-2"><Badge value={store.status} />{store.plan ? <Pill tone="violet"><Crown className="h-3.5 w-3.5" />{store.plan.name}</Pill> : null}</span>} />
          <StatCards
            items={[
              { label: "Locations", value: store.counts?.locations ?? 0, hint: store.plan ? `Plan allows ${store.plan.max_locations}` : null, icon: MapPin },
              { label: "Devices", value: store.counts?.devices ?? 0, hint: store.plan ? `Plan allows ${store.plan.max_devices}` : null, icon: Monitor, tone: "sky" },
              { label: "Staff", value: store.counts?.staff ?? 0, icon: Users, tone: "violet" },
              { label: "Store #", value: store.id, icon: Hash, tone: "amber" },
            ]}
          />
          <div className="grid gap-5 xl:grid-cols-2">
            <DetailCard title="Business" icon={Building2}>
              <KeyValues columns={2} items={[["Name", store.name], ["Legal name", store.legal_name], ["Owner", store.owner_name], ["Business type", store.business_type], ["Address", store.address], ["City", store.city], ["Default location", store.default_location?.name]]} />
            </DetailCard>
            <DetailCard title="Contact" icon={Store}>
              <KeyValues columns={2} items={[["Email", store.contact_email], ["Phone", store.contact_phone], ["Account manager", store.account_manager?.name], ["Manager phone", store.account_manager?.phone]]} />
            </DetailCard>
            <DetailCard title="Tax & invoices" icon={Receipt}>
              <KeyValues columns={2} items={[["NTN", store.ntn], ["STRN", store.strn], ["FBR invoices", store.fbr_invoice_enabled ? "On" : "Off"], ["Receipt footer", store.receipt_footer]]} />
            </DetailCard>
            <DetailCard title="Region & plan" icon={Globe2}>
              <KeyValues columns={2} items={[["Currency", store.currency], ["Timezone", store.timezone], ["Plan", store.plan?.name], ["Reporting", store.plan?.reporting_level], ["Expiry warning", `${store.expiry_warning_days} days`], ["Expiry critical", `${store.expiry_critical_days} days`], ["Trial ends", store.trial_ends_at ? dateTime(store.trial_ends_at) : "—"], ["Since", dateTime(store.created_at)]]} />
            </DetailCard>
          </div>
        </section>
      )}
    </DetailState>
  )
}


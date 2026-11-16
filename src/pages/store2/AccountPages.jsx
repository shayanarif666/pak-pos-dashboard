import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Banknote, Building2, CreditCard, Crown, Globe2, Hash, MapPin, Monitor, Percent, Plus, Receipt, Store, Users } from "lucide-react"
import { ListPage } from "../../ui/ListPage.jsx"
import { PageHeader, StatCards } from "../../ui/PageHeader.jsx"
import { Button } from "../../ui/Button.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { useApiOne } from "../../lib/apiList.js"
import { apiPost } from "../../lib/http.js"
import { useToast } from "../../ui/Toast.jsx"
import { DetailCard, DetailState, KeyValues, MiniTable } from "../../ui/Detail.jsx"
import { Badge, DateCell, IdChip, Money, Pill, dateTime, money } from "../../ui/cells.jsx"
import { PAYMENT_METHODS } from "../../ui/format.js"

const auth = { auth: true }
async function postOne(path, row) {
  const json = await apiPost(path, { items: [row] }, auth)
  if (json?.failed?.length) throw new Error(json.failed[0].message)
}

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

export function BillingsPage() {
  const query = useApiOne("/api/v1/billings")
  const rows = query.data?.data || []
  return (
    <section className="space-y-5">
      <PageHeader section="Billings" title="Billings" description="The store's plan payments: which plan, the period it covers and how it was paid." />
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

export function TaxesPage() {
  const [adding, setAdding] = useState(false)
  const client = useQueryClient()
  const { toast } = useToast()
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "name", header: "Name", render: (row) => <span className="font-semibold">{row.name}</span> },
    { key: "value", header: "Rate", align: "right", render: (row) => <span className="font-bold">{row.type === "fixed" ? money(row.value) : `${row.value}%`}</span> },
    { key: "type", header: "Type", render: (row) => <Pill tone={row.type === "fixed" ? "amber" : "indigo"} dot={false}>{row.type}</Pill> },
    { key: "scope", header: "Applies to", render: (row) => (row.product_scope === "selected" ? `${(row.product_ids || []).length} products` : <Pill tone="emerald" dot={false}>All products</Pill>) },
    { key: "status", header: "Status", render: (row) => <Badge value={row.is_active ? "active" : "inactive"} /> },
    { key: "updated_at", header: "Updated", render: (row) => <DateCell value={row.updated_at} /> },
  ]
  return (
    <>
      <ListPage
        section="Settings"
        title="Taxes"
        description="The store taxes charged on sales (GET / POST /api/v1/taxes)."
        path="/api/v1/taxes"
        withLocation={false}
        columns={columns}
        searchParam="q"
        actions={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add Tax</Button>}
        kpis={({ rows }) => [
          { label: "Taxes", value: rows.length, icon: Percent },
          { label: "Active", value: rows.filter((row) => row.is_active).length, icon: Percent, tone: "teal" },
          { label: "Percentage", value: rows.filter((row) => row.type !== "fixed").length, icon: Percent, tone: "indigo" },
          { label: "Fixed", value: rows.filter((row) => row.type === "fixed").length, icon: Banknote, tone: "amber" },
        ]}
      />
      <FormModal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add Tax"
        description="POST /api/v1/taxes/bulk — on every product"
        submitLabel="Create tax"
        initial={{ type: "percentage" }}
        fields={[
          { key: "name", label: "Name", required: true, placeholder: "e.g. GST" },
          { key: "type", label: "Type", type: "select", required: true, options: [{ value: "percentage", label: "Percentage" }, { value: "fixed", label: "Fixed (per unit)" }] },
          { key: "value", label: "Value", type: "number", required: true },
        ]}
        onSubmit={async (values) => {
          await postOne("/api/v1/taxes/bulk", { name: values.name, type: values.type, value: Number(values.value), product_scope: "all" })
          toast("Tax created")
          await client.invalidateQueries({ queryKey: ["api", "/api/v1/taxes"] })
        }}
      />
    </>
  )
}

// ---------------------------------------------------------------- Settings → Payment surcharges

export function SurchargesPage() {
  const [adding, setAdding] = useState(false)
  const client = useQueryClient()
  const { toast } = useToast()
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "method", header: "Method", render: (row) => <Badge value={row.method} /> },
    { key: "charges", header: "Charges", align: "right", render: (row) => <span className="font-bold">{row.type === "fixed" ? money(row.charges) : `${row.charges}%`}</span> },
    { key: "type", header: "Type", render: (row) => <Pill tone={row.type === "fixed" ? "amber" : "indigo"} dot={false}>{row.type}</Pill> },
    { key: "status", header: "Status", render: (row) => <Badge value={row.is_active ? "active" : "inactive"} /> },
    { key: "updated_at", header: "Updated", render: (row) => <DateCell value={row.updated_at} /> },
  ]
  return (
    <>
      <ListPage
        section="Settings"
        title="Payment Surcharges"
        description="What each payment method adds to the bill (GET / POST /api/v1/payment-surcharges)."
        path="/api/v1/payment-surcharges"
        withLocation={false}
        columns={columns}
        actions={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add Surcharge</Button>}
        kpis={({ rows }) => [
          { label: "Surcharges", value: rows.length, icon: CreditCard },
          { label: "Active", value: rows.filter((row) => row.is_active).length, icon: CreditCard, tone: "teal" },
          { label: "Percentage", value: rows.filter((row) => row.type !== "fixed").length, icon: Percent, tone: "indigo" },
          { label: "Fixed", value: rows.filter((row) => row.type === "fixed").length, icon: Banknote, tone: "amber" },
        ]}
      />
      <FormModal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add Payment Surcharge"
        description="POST /api/v1/payment-surcharges/bulk"
        submitLabel="Create surcharge"
        initial={{ type: "percentage" }}
        fields={[
          { key: "method", label: "Method", type: "select", required: true, options: PAYMENT_METHODS },
          { key: "type", label: "Type", type: "select", required: true, options: [{ value: "percentage", label: "Percentage" }, { value: "fixed", label: "Fixed" }] },
          { key: "charges", label: "Charges", type: "number", required: true },
        ]}
        onSubmit={async (values) => {
          await postOne("/api/v1/payment-surcharges/bulk", { method: values.method, type: values.type, charges: Number(values.charges) })
          toast("Surcharge created")
          await client.invalidateQueries({ queryKey: ["api", "/api/v1/payment-surcharges"] })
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
      <PageHeader section="Settings" title="Currency" description="The currency the store sells in (GET /api/v1/currency)." />
      <DetailState query={query}>
        {(currency) => (
          <>
            <div className="card fade-up relative overflow-hidden p-6">
              <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-brand-100 blur-2xl" aria-hidden="true" />
              <div className="relative flex items-center gap-5">
                <span className="font-display flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-500 to-teal-600 text-3xl font-extrabold text-white shadow-lg">{currency.symbol}</span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-700">{currency.code}</p>
                  <p className="font-display text-2xl font-extrabold text-slate-950">{currency.name}</p>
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


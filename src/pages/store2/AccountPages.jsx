import { useState } from "react"
import { AlertTriangle, Banknote, Building2, Copy, CreditCard, Crown, Globe2, Hash, KeyRound, MapPin, Monitor, Percent, Plus, Receipt, ShieldCheck, Store, Users } from "lucide-react"
import { useAuth } from "../../auth/AuthContext.jsx"
import { useToast } from "../../ui/Toast.jsx"
import { ListPage } from "../../ui/ListPage.jsx"
import { PageHeader, StatCards } from "../../ui/PageHeader.jsx"
import { Button } from "../../ui/Button.jsx"
import { FormModal } from "../../ui/FormModal.jsx"
import { useApiList, useApiOne } from "../../lib/apiList.js"
import { DetailCard, DetailState, KeyValues, MiniTable } from "../../ui/Detail.jsx"
import { Badge, DateCell, IdChip, Money, Pill, dateTime, money } from "../../ui/cells.jsx"
import { PAYMENT_METHODS } from "../../ui/format.js"
import { methodLabel, methodRates, taxRate } from "../../ui/taxText.js"

import { actionsColumn } from "../../ui/RowActions.jsx"
import { Input } from "../../ui/Input.jsx"
import { Select } from "../../ui/Select.jsx"
import { formatNumber } from "../../ui/Currency.jsx"
import { CURRENCIES, currencySymbol, withSymbol } from "../../lib/currency.js"
import { apiPut } from "../../lib/http.js"
import { useBulkPatch, usePost, useRefreshAll, useRemove } from "./common.jsx"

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
          { label: "Paid", value: money(rows.filter((row) => row.status === "paid").reduce((sum, row) => sum + Number(row.amount || 0), 0), rows[0]?.currency || "PKR"), icon: Banknote, tone: "teal" },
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

const TYPE_OPTIONS = [{ value: "percentage", label: "Percentage (%)" }, { value: "fixed", get label() { return `Fixed (${currencySymbol()} per unit)` } }]

// The till's methods first; the rest open with "Other payment methods". Cash is the tax's own rate.
const MAIN_METHODS = ["card", "easypaisa", "jazzcash", "raast"]
const OTHER_METHODS = PAYMENT_METHODS.map((method) => method.value).filter((method) => method !== "cash" && !MAIN_METHODS.includes(method))
const rateKey = (method) => `rate_${method}`

/** One rate field per payment method: blank = the cash rate. */
const rateField = (method, showIf) => ({ key: rateKey(method), label: methodLabel(method), type: "number", placeholder: "Same as cash", showIf })

/** products: how many picked products the tax being edited is on (off keeps it on them). */
const taxFields = (products = 0) => [
  { key: "name", label: "Tax name", required: true, placeholder: "e.g. GST" },
  { key: "type", label: "Tax type", type: "select", required: true, options: TYPE_OPTIONS },
  { key: "value", label: "Cash rate", type: "number", required: true, span: 2, hint: "Charged on cash, on udhaar, and on every payment method without a rate of its own." },
  { key: "by_method", label: "Different rate by payment method", type: "switch", span: 2, hint: "e.g. 15% on cash but 8% on card. Leave a method blank to use the cash rate; 0 = no tax." },
  ...MAIN_METHODS.map((method) => rateField(method, (values) => values.by_method)),
  { key: "others", label: "Other payment methods", type: "switch", span: 2, hint: "Bank transfer, cheque, SadaPay, NayaPay…", showIf: (values) => values.by_method },
  ...OTHER_METHODS.map((method) => rateField(method, (values) => values.by_method && values.others)),
  {
    key: "all_products", label: "Apply to all products", type: "switch", span: 2,
    hint: `On: every product gets this tax, new products too. Off: ${products ? `it stays only on its ${products} picked product${products === 1 ? "" : "s"}` : "the tax is only saved, no product gets it"}.`,
  },
  { key: "is_active", label: "Active", type: "switch", span: 2 },
]

/** What the form opens with for a tax. */
function taxForm(tax) {
  const rates = tax.method_values || {}
  return {
    name: tax.name, type: tax.type, value: tax.value, is_active: tax.is_active, all_products: tax.product_scope !== "selected",
    by_method: Object.keys(rates).length > 0,
    others: OTHER_METHODS.some((method) => rates[method] != null),
    ...Object.fromEntries(Object.entries(rates).map(([method, value]) => [rateKey(method), value])),
  }
}

/** The form's method rates as the API takes them, or null when every method pays the cash rate. */
function methodValues(values) {
  if (!values.by_method) return null
  const out = {}
  for (const method of [...MAIN_METHODS, ...(values.others ? OTHER_METHODS : [])]) {
    const sent = values[rateKey(method)]
    if (sent !== undefined && sent !== null && sent !== "") out[method] = Number(sent)
  }
  return Object.keys(out).length ? out : null
}

function checkRates(values, rates) {
  for (const [label, value] of [["Cash rate", Number(values.value)], ...Object.entries(rates || {}).map(([method, rate]) => [methodLabel(method), rate])]) {
    if (!(value >= 0)) throw new Error(`${label} cannot be below 0`)
    if (values.type === "percentage" && value > 100) throw new Error(`${label} cannot be more than 100%`)
  }
}

/**
 * Payment surcharges set before a tax had a rate per method: a till that is not updated adds them on
 * top of the tax. Shown until they are switched off.
 */
function OldSurcharges() {
  const { user } = useAuth()
  const { confirmToast, toast } = useToast()
  const query = useApiList("/api/v1/payment-surcharges")
  const patch = useBulkPatch()
  const [saving, setSaving] = useState(false)
  const active = (query.data?.rows || []).filter((row) => row.is_active)
  if (!active.length) return null
  const turnOff = async () => {
    const ok = await confirmToast({ title: "Turn off the old surcharges?", message: "The tills stop adding them to new bills. Sales already made do not change.", confirmLabel: "Turn off" })
    if (!ok) return
    setSaving(true)
    try {
      await patch("/api/v1/payment-surcharges/bulk/status", active.map((row) => ({ id: row.id, is_active: false })), "Old surcharges turned off")
    } catch (err) {
      toast(err?.message || "Could not turn them off", "error")
    } finally {
      setSaving(false)
    }
  }
  return (
    <div role="status" className="mb-5 flex flex-wrap items-center gap-4 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-800">
      <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-72">
        <p className="font-semibold">Old payment surcharges are still on: {active.map((row) => `${methodLabel(row.method)} ${taxRate(row.type, row.charges)}`).join(", ")}</p>
        <p className="mt-0.5">Some tills may add these on top of the tax, so the customer pays both. Set each method's rate in the tax below, then turn the old ones off.</p>
      </div>
      {user?.role === "store_admin" ? <Button variant="ghost" onClick={turnOff} disabled={saving}>{saving ? "Saving…" : "Turn off"}</Button> : null}
    </div>
  )
}

export function TaxesPage() {
  const [form, setForm] = useState(null)
  const remove = useRemove()
  const post = usePost()
  const patch = useBulkPatch()
  const columns = [
    { key: "id", header: "#", render: (row) => <IdChip value={row.id} /> },
    { key: "name", header: "Name", render: (row) => <span className="font-semibold">{row.name}</span> },
    { key: "value", header: "Cash rate", align: "right", render: (row) => <span className="font-bold">{taxRate(row.type, row.value)}</span> },
    {
      key: "method_values",
      header: "Other methods",
      render: (row) => {
        const rates = methodRates(row)
        return rates.length ? <span className="flex flex-wrap gap-1">{rates.map((text) => <Pill key={text} tone="sky" dot={false}>{text}</Pill>)}</span> : <span className="text-slate-500">Same rate</span>
      },
    },
    { key: "type", header: "Type", render: (row) => <Pill tone={row.type === "fixed" ? "amber" : "indigo"} dot={false}>{row.type}</Pill> },
    { key: "scope", header: "Applies to", render: (row) => (row.product_scope === "selected" ? (row.product_ids?.length ? `${row.product_ids.length} product${row.product_ids.length === 1 ? "" : "s"}` : <Pill tone="zinc" dot={false}>No products</Pill>) : <Pill tone="emerald" dot={false}>All products</Pill>) },
    { key: "status", header: "Status", render: (row) => <Badge value={row.is_active ? "active" : "inactive"} /> },
    actionsColumn((row) => ({
      onEdit: () => setForm({ id: row.id, scope: row.product_scope, products: (row.product_ids || []).length, initial: taxForm(row) }),
      onDelete: () => remove(`/api/v1/taxes/${row.id}`, `tax ${row.name}`),
    })),
  ]
  return (
    <>
      <OldSurcharges />
      <ListPage
        section="Settings"
        title="Taxes"
        description="The store taxes charged on sales. A tax can have another rate for each payment method; only one rate is charged, the one of the method that pays."
        path="/api/v1/taxes"
        columns={columns}
        exportName="taxes"
        actions={<Button onClick={() => setForm({ id: null, initial: { type: "percentage", all_products: true, is_active: true } })}><Plus className="h-4 w-4" /> Add Tax</Button>}
        kpis={({ rows }) => [
          { label: "Taxes", value: rows.length, icon: Percent },
          { label: "Active", value: rows.filter((row) => row.is_active).length, icon: Percent, tone: "teal" },
          { label: "Rate by payment method", value: rows.filter((row) => methodRates(row).length).length, icon: CreditCard, tone: "indigo" },
          { label: "Fixed", value: rows.filter((row) => row.type === "fixed").length, icon: Banknote, tone: "amber" },
        ]}
      />
      <FormModal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? `Edit tax #${form.id}` : "Add Tax"}
        description={form?.id ? "Change the tax's name, rates, products or status. Sales already made keep the rate they were charged." : "Charged on every product, or only saved for now."}
        submitLabel={form?.id ? "Save changes" : "Create tax"}
        initial={form?.initial || {}}
        fields={taxFields(form?.products)}
        onSubmit={async (values) => {
          const method_values = methodValues(values)
          checkRates(values, method_values)
          // "selected" without products = on no product. A tax that already has picked products keeps them.
          const product_scope = values.all_products ? "all" : "selected"
          const body = { name: values.name, type: values.type, value: Number(values.value), method_values, isActive: Boolean(values.is_active), ...(product_scope === form.scope ? {} : { product_scope }) }
          return form.id ? patch("/api/v1/taxes/bulk", { id: form.id, ...body }, "Tax updated") : post("/api/v1/taxes/bulk", { items: [body] }, "Tax created")
        }}
      />
    </>
  )
}

// ---------------------------------------------------------------- Settings → Currency

const OTHER = "other"
const CURRENCY_FIELDS = ["code", "name", "symbol", "decimal_places", "symbol_position"]

/** One currency for the whole store. Only the way amounts are shown changes: none is converted. */
function CurrencyForm({ saved }) {
  const { toast, confirmToast } = useToast()
  const refresh = useRefreshAll()
  const [form, setForm] = useState(saved)
  const [other, setOther] = useState(!CURRENCIES.some((row) => row.code === saved.code))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const set = (patch) => {
    setError("")
    setForm((current) => ({ ...current, ...patch }))
  }
  const pick = (code) => {
    setOther(code === OTHER)
    if (code === saved.code) set(saved)
    else set(code === OTHER ? { code: "", name: "", symbol: "" } : CURRENCIES.find((row) => row.code === code))
  }
  const changed = CURRENCY_FIELDS.some((key) => String(form[key]) !== String(saved[key]))
  const reset = () => {
    setOther(!CURRENCIES.some((row) => row.code === saved.code))
    set(saved)
  }

  async function submit(event) {
    event.preventDefault()
    const body = { code: form.code.trim().toUpperCase(), name: form.name.trim(), symbol: form.symbol.trim(), decimal_places: Number(form.decimal_places), symbol_position: form.symbol_position }
    if (!/^[A-Z]{3}$/.test(body.code)) return setError("The code is 3 letters, e.g. PKR")
    if (!body.name) return setError("Enter the currency's name")
    if (!body.symbol) return setError("Enter the symbol")
    if (body.code !== saved.code) {
      const ok = await confirmToast({
        title: `Change the currency to ${body.code}?`,
        message: `Amounts are not converted: ${withSymbol("140", saved)} becomes ${withSymbol("140", body)}, on old sales and prices too.`,
        confirmLabel: `Use ${body.code}`,
      })
      if (!ok) return undefined
    }
    setSaving(true)
    try {
      await apiPut("/api/v1/currency", body, { auth: true })
      toast("Currency saved")
      await refresh()
    } catch (err) {
      setError(err?.message || "Could not save the currency")
    } finally {
      setSaving(false)
    }
    return undefined
  }

  return (
    <form onSubmit={submit}>
      <DetailCard title="Store currency" icon={Banknote}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Currency" className="sm:col-span-2" value={other ? OTHER : form.code} onChange={(event) => pick(event.target.value)}>
            {CURRENCIES.map((row) => (
              <option key={row.code} value={row.code}>{row.code} — {row.name}</option>
            ))}
            <option value={OTHER}>Another currency…</option>
          </Select>
          {other ? (
            <>
              <Input label="Code" value={form.code} maxLength={3} placeholder="e.g. NOK" hint="Its 3-letter code" onChange={(event) => set({ code: event.target.value.toUpperCase() })} />
              <Input label="Name" value={form.name} maxLength={64} placeholder="e.g. Norwegian Krone" onChange={(event) => set({ name: event.target.value })} />
            </>
          ) : null}
          <Input label="Symbol" value={form.symbol} maxLength={8} placeholder="e.g. Rs" hint="Shown next to every amount" onChange={(event) => set({ symbol: event.target.value })} />
          <Select label="Symbol position" value={form.symbol_position} onChange={(event) => set({ symbol_position: event.target.value })}>
            <option value="before">Before the amount</option>
            <option value="after">After the amount</option>
          </Select>
          <Select label="Decimal places" value={String(form.decimal_places)} hint="The most shown; an amount without paisa or cents is shown whole" onChange={(event) => set({ decimal_places: Number(event.target.value) })}>
            {[...new Set([0, 1, 2, Number(saved.decimal_places)])].map((places) => (
              <option key={places} value={places}>{places}</option>
            ))}
          </Select>
          <div>
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">Example</span>
            <p className="flex h-10 items-center rounded-lg bg-slate-50 px-3 text-sm font-semibold tabular-nums text-slate-900" aria-live="polite">
              {withSymbol(formatNumber(1250.75, { maximumFractionDigits: Number(form.decimal_places) }), { ...form, symbol: form.symbol.trim() })}
            </p>
          </div>
        </div>
        {error ? <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <p className="text-xs text-slate-500">Used for prices, sales, receipts and reports of every location. Amounts are not converted.</p>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" disabled={!changed || saving} onClick={reset}>Reset</Button>
            <Button type="submit" disabled={!changed || saving}>{saving ? "Saving…" : "Save currency"}</Button>
          </div>
        </div>
      </DetailCard>
    </form>
  )
}

export function CurrencyPage() {
  const { user } = useAuth()
  const query = useApiOne("/api/v1/currency")
  return (
    <section className="space-y-5">
      <PageHeader section="Settings" title="Currency" description="The currency the whole store sells in." />
      <DetailState query={query}>
        {(currency) => (
          <>
            <div className="card fade-up relative overflow-hidden p-6">
              <div className="relative flex items-center gap-5">
                <span className={`flex h-16 min-w-16 items-center justify-center rounded-xl bg-brand-700 px-3 font-semibold text-white ${currency.symbol.length > 3 ? "text-base" : "text-2xl"}`}>{currency.symbol}</span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500">{currency.code}</p>
                  <p className="text-xl font-semibold text-slate-900">{currency.name}</p>
                  <p className="text-sm text-slate-500">Example: {money(1250)}</p>
                </div>
              </div>
            </div>
            {user?.role === "store_admin" ? (
              <CurrencyForm key={CURRENCY_FIELDS.map((key) => currency[key]).join("|")} saved={currency} />
            ) : (
              <DetailCard title="Details" icon={Banknote}>
                <KeyValues items={[["Code", currency.code], ["Name", currency.name], ["Symbol", currency.symbol], ["Decimal places", currency.decimal_places], ["Symbol position", currency.symbol_position]]} />
              </DetailCard>
            )}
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


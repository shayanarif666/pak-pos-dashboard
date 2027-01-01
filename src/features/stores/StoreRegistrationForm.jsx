import { useRef, useState } from "react"
import { CreditCard, MapPin, Store, UserCog, UserRound } from "lucide-react"
import { Button } from "../../ui/Button.jsx"
import { FormSection } from "../../ui/FormSection.jsx"
import { ImageField } from "../../ui/ImageField.jsx"
import { Input } from "../../ui/Input.jsx"
import { PhoneField } from "../../ui/PhoneField.jsx"
import { Select } from "../../ui/Select.jsx"
import { Spinner } from "../../ui/Spinner.jsx"
import { Switch } from "../../ui/Switch.jsx"
import { PIN_LENGTH, pinDigits } from "../../ui/pin.js"
import { ADMIN_PAIRS, BILLING_STATUSES, BUSINESS_TYPES, LOCATION_PAIRS, STORE_STATUSES, storeFormProblems, switchSame } from "./storeForm.js"

// Two fields a row, four on a wide screen.
const Grid = ({ children }) => <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">{children}</div>

function SwitchRow({ label, hint, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 px-4 py-3">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-700">{label}</span>
        {hint ? <span className="mt-0.5 block break-words text-xs text-slate-500">{hint}</span> : null}
      </span>
      <Switch label={label} checked={checked} onChange={onChange} />
    </div>
  )
}

const capital = (word) => word.charAt(0).toUpperCase() + word.slice(1)
const joined = (...parts) => parts.map((part) => String(part || "").trim()).filter(Boolean).join(" · ")
const rupees = (value) => `Rs. ${Number(value).toLocaleString()}`

/** The Super Admin's store form, on one page: register a store, or (saved given) edit one. See storeForm.js. */
export function StoreRegistrationForm({ form, saved = null, hasBill = false, onChange, plans, submitting, error, onSubmit, onCancel }) {
  const isEdit = Boolean(saved)
  const formRef = useRef(null)
  // A problem is said once its field was left, or all of them after Save was pressed.
  const [left, setLeft] = useState({})
  const [tried, setTried] = useState(false)
  const problems = storeFormProblems(form, saved)
  const problemOf = (key) => (tried || (left[key] && String(form[key] || "").trim()) ? problems[key] : undefined)

  const set = (key, value) => onChange({ ...form, [key]: value })
  const input = (key, clean = (value) => value) => ({
    value: form[key],
    error: problemOf(key),
    onChange: (event) => set(key, clean(event.target.value)),
    onFocus: () => setLeft((now) => ({ ...now, [key]: false })),
    onBlur: () => setLeft((now) => ({ ...now, [key]: true })),
  })
  const phone = (key) => ({ value: form[key], error: problemOf(key), onChange: (value) => set(key, value) })

  const plan = plans.find((row) => row.id === form.plan_id)
  const trial = !isEdit && form.status === "trial"
  // Editing changes the store's latest bill; a store on trial has none.
  const showBill = isEdit ? hasBill : !trial

  function submit(event) {
    event.preventDefault()
    setTried(true)
    if (!Object.keys(problems).length) return onSubmit()
    // Once the messages are on screen: go to the first one.
    requestAnimationFrame(() => {
      const first = formRef.current?.querySelector("[aria-invalid=true]")
      first?.scrollIntoView({ block: "center" })
      first?.focus({ preventScroll: true })
    })
  }

  return (
    <form ref={formRef} noValidate onSubmit={submit} className="space-y-5">
      <FormSection icon={Store} title="Store" description="What the shop is called and what it sells.">
        <Grid>
          <Input label="Store name *" {...input("name")} />
          <Select label="Business type" value={form.business_type} onChange={(event) => set("business_type", event.target.value)}>
            {BUSINESS_TYPES.map((type) => (
              <option key={type} value={type}>{capital(type)}</option>
            ))}
          </Select>
          <Input label="Legal name" {...input("legal_name")} />
          <Input label="Custom domain" placeholder="www.shop.com" {...input("domain")} />
          {/* The store admin changes them later under Store information. */}
          {isEdit ? null : (
            <>
              <Input label="NTN" placeholder="1234567-8" {...input("ntn")} />
              <Input label="STRN" placeholder="3277876123456" {...input("strn")} />
            </>
          )}
          <ImageField label="Logo" file={form.logo_file} url={form.logo_url} onFile={(file) => set("logo_file", file)} onClear={() => onChange({ ...form, logo_file: null, logo_url: "" })} />
          <ImageField label="Favicon" file={form.favicon_file} url={form.favicon_url} onFile={(file) => set("favicon_file", file)} onClear={() => onChange({ ...form, favicon_file: null, favicon_url: "" })} />
        </Grid>
      </FormSection>

      <FormSection icon={UserRound} title="Owner and contact" description="Who owns the store and how to reach it.">
        <Grid>
          <Input label="Owner name *" {...input("owner_name")} />
          <Input label="Email *" type="email" {...input("contact_email")} />
          <PhoneField label="Phone *" {...phone("contact_phone")} />
          <Input label="City" {...input("city")} />
          <Input className="sm:col-span-full" label="Address *" {...input("address")} />
        </Grid>
      </FormSection>

      <FormSection icon={MapPin} title={isEdit ? "Main location" : "First location"} description="The branch the store starts with. The store admin adds the others.">
        <div className="space-y-4">
          <Grid>
            <Input label="Location name *" placeholder="e.g. Main branch" {...input("location_name")} />
          </Grid>
          <SwitchRow
            label="Same address and phone as the store"
            hint={form.location_same ? joined(form.address, form.city, form.contact_phone) : null}
            checked={form.location_same}
            onChange={(same) => onChange(switchSame(form, "location_same", LOCATION_PAIRS, same))}
          />
          {form.location_same ? null : (
            <Grid>
              <Input label="Location city" {...input("location_city")} />
              <PhoneField label="Location phone" {...phone("location_phone")} />
              <Input className="sm:col-span-2" label="Location address" {...input("location_address")} />
            </Grid>
          )}
        </div>
      </FormSection>

      <FormSection icon={UserCog} title="Store admin" description="The login that runs the store. Managers and cashiers are added by the store admin under Staff.">
        <div className="space-y-4">
          <SwitchRow
            label="The owner is the admin"
            hint={form.admin_same ? (form.contact_email.trim() ? `Signs in with ${form.contact_email.trim()}` : "Signs in with the email above") : null}
            checked={form.admin_same}
            onChange={(same) => onChange(switchSame(form, "admin_same", ADMIN_PAIRS, same))}
          />
          <Grid>
            {form.admin_same ? null : (
              <>
                <Input label="Admin name *" {...input("admin_name")} />
                <Input label="Admin email *" type="email" hint="The admin signs in with it." {...input("admin_email")} />
                <PhoneField label="Admin phone" className="sm:col-span-2 2xl:col-span-1" {...phone("admin_phone")} />
              </>
            )}
            <Input
              label={isEdit ? "New password" : "Password *"}
              type="password"
              autoComplete="new-password"
              placeholder={isEdit ? "Leave empty to keep the old one" : "At least 6 characters"}
              {...input("admin_password")}
            />
            <Input label="Till PIN *" inputMode="numeric" autoComplete="off" maxLength={PIN_LENGTH} placeholder={`${PIN_LENGTH} digits`} {...input("admin_pin", pinDigits)} />
          </Grid>
        </div>
      </FormSection>

      <FormSection icon={CreditCard} title="Plan and payment" description={isEdit ? "The plan, its latest bill and where the store can sell." : "The plan, its first bill and where the store can sell."}>
        <div className="space-y-4">
          <Grid>
            <Select
              label="Plan *"
              value={form.plan_id}
              error={problemOf("plan_id")}
              hint={plan ? `${rupees(plan.price_pkr)} a month or ${rupees(plan.yearly_price_pkr)} a year` : null}
              onChange={(event) => set("plan_id", event.target.value)}
            >
              <option value="">Select a plan</option>
              {plans.map((row) => (
                <option key={row.id} value={row.id}>{row.name} ({row.code})</option>
              ))}
            </Select>
            {isEdit ? null : (
              <Select label="Status" value={form.status} hint={trial ? "Free for 3 days: no bill is made." : null} onChange={(event) => set("status", event.target.value)}>
                {STORE_STATUSES.map((row) => (
                  <option key={row.value} value={row.value}>{row.label}</option>
                ))}
              </Select>
            )}
            {showBill ? (
              <>
                <Select label="Payment status" value={form.billing_status} onChange={(event) => set("billing_status", event.target.value)}>
                  {BILLING_STATUSES.map((status) => (
                    <option key={status} value={status}>{capital(status)}</option>
                  ))}
                </Select>
                <Input label="Amount (Rs.)" type="number" min="0" step="any" placeholder={plan ? `${Number(plan.price_pkr)} (one month)` : "The plan's monthly price"} {...input("amount")} />
                <Input label="Paid by" placeholder="Easypaisa, JazzCash, bank transfer…" {...input("method_note")} />
                <Input label="Payment note" placeholder="Anything to remember about it" {...input("billing_note")} />
              </>
            ) : null}
            <SwitchRow label="POS enabled" hint="Tills can sign in and sell." checked={form.pos_enabled} onChange={(value) => set("pos_enabled", value)} />
            <SwitchRow label="Web enabled" hint="The store's online shop." checked={form.web_enabled} onChange={(value) => set("web_enabled", value)} />
          </Grid>
        </div>
      </FormSection>

      {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" type="button" onClick={onCancel} disabled={submitting}>Cancel</Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? <><Spinner size={16} /> Saving…</> : isEdit ? "Save store" : "Register store"}
        </Button>
      </div>
    </form>
  )
}

export default StoreRegistrationForm

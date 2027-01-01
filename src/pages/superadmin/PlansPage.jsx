import { useState } from "react"
import { PageHeader } from "../../ui/PageHeader.jsx"
import { Pencil, Plus, X } from "lucide-react"
import { useDeletePlan, usePlansQuery, useSavePlan } from "../../features/admin/adminQuery.js"
import { Button } from "../../ui/Button.jsx"
import { Modal } from "../../ui/Modal.jsx"
import { Checkbox } from "../../ui/Checkbox.jsx"
import { Currency } from "../../ui/Currency.jsx"
import { Input } from "../../ui/Input.jsx"
import { Select } from "../../ui/Select.jsx"
import { PageLoader } from "../../ui/Spinner.jsx"
import { useToast } from "../../ui/Toast.jsx"
import { Pill } from "../../ui/Pill.jsx"

// The plan's feature switches (own columns on the plan), as POST /plans takes them.
const FEATURE_FLAGS = [
  { key: "import_export", label: "Import / export" },
  { key: "staff_attendance", label: "Staff attendance" },
  { key: "email_integration", label: "Email integration" },
  { key: "whatsapp_integration", label: "WhatsApp integration" },
  { key: "receipt_customization", label: "Receipt customization" },
  { key: "barcode_scanning", label: "Barcode scanning" },
  { key: "batch_management", label: "Batch management" },
  { key: "remote_access", label: "Remote access" },
]
const REPORTING_LEVELS = ["basic", "standard", "advanced", "custom"]

const empty = {
  code: "",
  name: "",
  price_pkr: "",
  yearly_price_pkr: "",
  max_devices: "1",
  max_locations: "1",
  max_users: "",
  reporting_level: "basic",
  ...Object.fromEntries(FEATURE_FLAGS.map(({ key }) => [key, false])),
  features: "",
  is_active: true,
}

export function PlansPage() {
  const { toast, confirmToast } = useToast()
  const plansQuery = usePlansQuery()
  const savePlan = useSavePlan()
  const deletePlanMutation = useDeletePlan()
  const rows = plansQuery.data || []
  const [form, setForm] = useState(empty)
  const [editingId, setEditingId] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState("")
  const loading = plansQuery.isPending

  function payload() {
    return {
      code: form.code.trim(),
      name: form.name.trim(),
      price_pkr: Number(form.price_pkr),
      yearly_price_pkr: Number(form.yearly_price_pkr),
      max_devices: Number(form.max_devices),
      max_locations: Number(form.max_locations),
      // Blank = no limit.
      max_users: String(form.max_users ?? "").trim() === "" ? null : Number(form.max_users),
      reporting_level: form.reporting_level,
      ...Object.fromEntries(FEATURE_FLAGS.map(({ key }) => [key, Boolean(form[key])])),
      features: form.features
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      is_active: form.is_active,
    }
  }

  function closeForm() {
    setShowForm(false)
    setEditingId(null)
    setForm(empty)
    setError("")
  }

  async function save(event) {
    event.preventDefault()
    setError("")
    try {
      if (editingId) {
        const body = payload()
        delete body.code
        await savePlan.mutateAsync({ id: editingId, body })
        toast("Plan updated")
      } else {
        await savePlan.mutateAsync({ body: payload() })
        toast("Plan created")
      }
      closeForm()
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(plan) {
    const ok = await confirmToast({
      title: "Delete plan?",
      message: `Remove ${plan.name} (${plan.code})? Stores using it cannot be deleted.`,
      confirmLabel: "Delete",
    })
    if (!ok) return
    try {
      await deletePlanMutation.mutateAsync(plan.id)
      toast("Plan deleted")
    } catch (err) {
      toast(err.message, "error")
    }
  }

  function startCreate() {
    setEditingId(null)
    setForm(empty)
    setShowForm(true)
  }

  function startEdit(plan) {
    setEditingId(plan.id)
    setForm({
      code: plan.code,
      name: plan.name,
      price_pkr: plan.price_pkr,
      yearly_price_pkr: plan.yearly_price_pkr ?? "",
      max_devices: plan.max_devices,
      max_locations: plan.max_locations,
      max_users: plan.max_users ?? "",
      reporting_level: plan.reporting_level || "basic",
      ...Object.fromEntries(FEATURE_FLAGS.map(({ key }) => [key, Boolean(plan[key])])),
      features: (plan.features || []).join(", "),
      is_active: plan.is_active,
    })
    setShowForm(true)
  }

  return (
    <section className="space-y-6">
      <PageHeader
        section="Super Admin"
        title="Plans"
        actions={<>
          {!showForm ? (
            <Button onClick={startCreate}>
              <Plus className="h-4 w-4" />
              Create plan
            </Button>
          ) : null}
        </>}
      />

      <Modal open={showForm} onClose={closeForm} size="xl">
        <form
          onSubmit={save}
          className="rounded-[28px] border border-slate-200 bg-white p-6 max-h-[85vh] overflow-y-auto shadow-[0_24px_80px_rgba(15,23,42,0.18)]"
        >
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">
              {editingId ? "Edit plan" : "Create plan"}
            </h2>
            <Button variant="icon" type="button" onClick={closeForm} aria-label="Close form">
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Input
              label="Code"
              required={!editingId}
              disabled={Boolean(editingId)}
              value={form.code}
              onChange={(event) => setForm({ ...form, code: event.target.value })}
            />
            <Input
              label="Name"
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
            <Input
              label="Monthly price (Rs.)"
              type="number"
              min="0"
              step="any"
              required
              value={form.price_pkr}
              onChange={(event) => setForm({ ...form, price_pkr: event.target.value })}
            />
            <Input
              label="Yearly price (Rs.)"
              type="number"
              min="0"
              step="any"
              required
              value={form.yearly_price_pkr}
              onChange={(event) => setForm({ ...form, yearly_price_pkr: event.target.value })}
            />
            <Input
              label="Max devices"
              type="number"
              min="1"
              required
              value={form.max_devices}
              onChange={(event) => setForm({ ...form, max_devices: event.target.value })}
            />
            <Input
              label="Max locations"
              type="number"
              min="1"
              required
              value={form.max_locations}
              onChange={(event) => setForm({ ...form, max_locations: event.target.value })}
            />
            <Input
              label="Max users"
              type="number"
              min="1"
              placeholder="Blank = no limit"
              value={form.max_users}
              onChange={(event) => setForm({ ...form, max_users: event.target.value })}
            />
            <Select
              label="Reporting level"
              value={form.reporting_level}
              onChange={(event) => setForm({ ...form, reporting_level: event.target.value })}
            >
              {REPORTING_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </Select>
            <Input
              className="sm:col-span-2"
              label="Features (comma separated)"
              placeholder="Extra feature labels shown on the plan"
              value={form.features}
              onChange={(event) => setForm({ ...form, features: event.target.value })}
            />
          </div>
          <p className="mt-5 mb-2 text-sm font-medium text-slate-600">Included features</p>
          <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURE_FLAGS.map(({ key, label }) => (
              <Checkbox
                key={key}
                label={label}
                checked={Boolean(form[key])}
                onChange={(event) => setForm({ ...form, [key]: event.target.checked })}
              />
            ))}
          </div>
          <Checkbox
            className="mt-4"
            label="Active"
            checked={form.is_active}
            onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
          />
          {error || plansQuery.error?.message ? (
            <p className="mt-4 text-sm text-rose-700">{error || plansQuery.error?.message}</p>
          ) : null}
          <div className="mt-5 flex gap-2">
            <Button type="submit">{editingId ? "Update plan" : "Create plan"}</Button>
            <Button type="button" variant="ghost" onClick={closeForm}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      {loading ? <PageLoader label="Loading plans…" /> : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((plan) => (
          <article
            key={plan.id}
            className="flex flex-col rounded-[28px] border border-slate-200 bg-white p-5 shadow-[0_16px_50px_rgba(15,23,42,0.08)] backdrop-blur-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{plan.name}</h2>
                <p className="mt-1 font-mono text-xs text-slate-500">{plan.code}</p>
              </div>
              <div className="flex flex-wrap justify-end gap-1.5">
                <Pill tone={plan.is_active ? "emerald" : "zinc"}>
                  {plan.is_active ? "Active" : "Inactive"}
                </Pill>
              </div>
            </div>
            <p className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">
              <Currency value={plan.price_pkr} />
              <span className="text-base font-normal tracking-normal text-slate-500"> / month</span>
            </p>
            <p className="mt-1 text-lg font-semibold text-slate-900">
              <Currency value={plan.yearly_price_pkr} />
              <span className="text-sm font-normal text-slate-500"> / year</span>
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Pill tone="sky">{plan.max_devices} devices</Pill>
              <Pill tone="violet">{plan.max_locations} locations</Pill>
              <Pill tone="amber">{plan.max_users == null ? "Unlimited users" : `${plan.max_users} users`}</Pill>
              <Pill tone="zinc">{plan.reporting_level || "basic"} reports</Pill>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {FEATURE_FLAGS.filter(({ key }) => plan[key]).map(({ key, label }) => (
                <Pill key={key} tone="emerald" className="normal-case tracking-normal">
                  {label}
                </Pill>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {(plan.features || []).slice(0, 6).map((feature) => (
                <Pill key={feature} tone="zinc" className="normal-case tracking-normal">
                  {feature}
                </Pill>
              ))}
            </div>
            <div className="mt-auto flex gap-2 pt-5">
              <Button variant="ghost" onClick={() => startEdit(plan)}>
                <Pencil className="h-4 w-4" />
                Edit
              </Button>
              <Button variant="danger" onClick={() => remove(plan)}>
                Delete
              </Button>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

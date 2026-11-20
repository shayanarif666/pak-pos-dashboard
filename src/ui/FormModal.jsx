import { useEffect, useState } from "react"
import { Check, X } from "lucide-react"
import { Modal } from "./Modal.jsx"
import { Button } from "./Button.jsx"
import { Input, Textarea } from "./Input.jsx"
import { Select } from "./Select.jsx"
import { Switch } from "./Switch.jsx"

/**
 * An add / edit form in a dialog, built from fields:
 *   [{ key, label, type?: text | email | password | number | textarea | select | switch | multi, options?, required?, hint?, placeholder?, span?, showIf?(values) }]
 * multi: several of options (a list of values), shown as tick chips. showIf: the field shows (and is checked) only when it returns true.
 * onSubmit(values) returns a promise; its error message shows above the buttons and the form stays filled.
 */
export function FormModal({ open, onClose, title, description, fields, initial = {}, submitLabel = "Save", onSubmit }) {
  const [values, setValues] = useState(initial)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setValues(initial)
      setError("")
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const set = (key, value) => setValues((current) => ({ ...current, [key]: value }))

  async function submit(event) {
    event.preventDefault()
    const empty = (value) => value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length)
    const missing = fields.find((field) => field.required && (!field.showIf || field.showIf(values)) && empty(values[field.key]))
    if (missing) {
      setError(`${missing.label} is required`)
      return
    }
    setSaving(true)
    setError("")
    try {
      await onSubmit(values)
      onClose()
    } catch (err) {
      setError(err?.message || "Could not save")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} size="lg">
      <form onSubmit={submit} className="max-h-[88vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-[0_24px_48px_-12px_rgba(16,24,40,0.25)]">
        <div className="sticky top-0 z-[1] flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {description ? <p className="mt-0.5 text-sm text-slate-500">{description}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 px-6 py-5 sm:grid-cols-2">
          {fields.map((field) => {
            if (field.showIf && !field.showIf(values)) return null
            const span = field.span === 2 || field.type === "textarea" || field.type === "multi" ? "sm:col-span-2" : ""
            const label = field.required ? `${field.label} *` : field.label
            const common = { label, hint: field.hint, className: span }
            if (field.type === "select") {
              return (
                <Select key={field.key} {...common} value={values[field.key] ?? ""} onChange={(event) => set(field.key, event.target.value)}>
                  <option value="">{field.placeholder || "Choose…"}</option>
                  {(field.options || []).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              )
            }
            if (field.type === "multi") {
              const list = Array.isArray(values[field.key]) ? values[field.key].map(String) : []
              const toggle = (value) => set(field.key, list.includes(value) ? list.filter((item) => item !== value) : [...list, value])
              return (
                <div key={field.key} className={span}>
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
                  <div className="flex flex-wrap gap-2">
                    {(field.options || []).map((option) => {
                      const value = String(option.value)
                      const on = list.includes(value)
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => toggle(value)}
                          aria-pressed={on}
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm transition ${on ? "bg-brand-50 font-medium text-brand-800 ring-1 ring-inset ring-brand-300" : "bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50"}`}
                        >
                          <span className={`flex h-4 w-4 items-center justify-center rounded border ${on ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white"}`}>{on ? <Check className="h-3 w-3" /> : null}</span>
                          {option.label}
                        </button>
                      )
                    })}
                    {!(field.options || []).length ? <span className="text-sm text-slate-400">Nothing to choose from yet.</span> : null}
                  </div>
                  {field.hint ? <span className="mt-1 block text-xs text-slate-500">{field.hint}</span> : null}
                </div>
              )
            }
            if (field.type === "switch") {
              return (
                <div key={field.key} className={`flex items-center justify-between gap-4 rounded-lg border border-slate-200 px-4 py-3 ${span}`}>
                  <span>
                    <span className="block text-sm font-medium text-slate-700">{field.label}</span>
                    {field.hint ? <span className="block text-xs text-slate-500">{field.hint}</span> : null}
                  </span>
                  <Switch checked={Boolean(values[field.key])} onChange={(next) => set(field.key, next)} label={field.label} />
                </div>
              )
            }
            if (field.type === "textarea") {
              return <Textarea key={field.key} {...common} placeholder={field.placeholder} value={values[field.key] ?? ""} onChange={(event) => set(field.key, event.target.value)} />
            }
            return (
              <Input
                key={field.key}
                {...common}
                type={field.type || "text"}
                placeholder={field.placeholder}
                value={values[field.key] ?? ""}
                onChange={(event) => set(field.key, event.target.value)}
                step={field.type === "number" ? "any" : undefined}
              />
            )
          })}
        </div>
        {error ? <p className="mx-6 mb-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700">{error}</p> : null}
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-200 bg-white px-6 py-4">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

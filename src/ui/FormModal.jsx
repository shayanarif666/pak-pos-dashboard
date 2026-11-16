import { useEffect, useState } from "react"
import { X } from "lucide-react"
import { Modal } from "./Modal.jsx"
import { Button } from "./Button.jsx"
import { Input, Textarea } from "./Input.jsx"
import { Select } from "./Select.jsx"
import { Switch } from "./Switch.jsx"

/**
 * An add / edit form in a dialog, built from fields:
 *   [{ key, label, type?: text | email | password | number | textarea | select | switch, options?, required?, hint?, placeholder?, span? }]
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
    const missing = fields.find((field) => field.required && (values[field.key] === undefined || values[field.key] === ""))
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
      <form onSubmit={submit} className="max-h-[88vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-[0_24px_80px_rgba(15,23,42,0.2)]">
        <div className="sticky top-0 z-[1] flex items-start justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-brand-50 to-white px-6 py-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-950">{title}</h2>
            {description ? <p className="mt-0.5 text-sm text-slate-500">{description}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-xl p-2 text-slate-500 transition hover:bg-white hover:text-slate-900">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 px-6 py-5 sm:grid-cols-2">
          {fields.map((field) => {
            const span = field.span === 2 || field.type === "textarea" ? "sm:col-span-2" : ""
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
            if (field.type === "switch") {
              return (
                <div key={field.key} className={`flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 ${span}`}>
                  <span>
                    <span className="block text-sm font-semibold text-slate-700">{field.label}</span>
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
        {error ? <p className="mx-6 mb-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">{error}</p> : null}
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-100 bg-white px-6 py-4">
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

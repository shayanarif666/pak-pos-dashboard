import { Suspense, lazy, useEffect, useState } from "react"
import { X } from "lucide-react"
import { TickChips } from "./TickChips.jsx"
import { Modal } from "./Modal.jsx"
import { Button } from "./Button.jsx"
import { ImageField } from "./ImageField.jsx"
import { Input, Textarea } from "./Input.jsx"
import { Select } from "./Select.jsx"
import { Switch } from "./Switch.jsx"
import { PagedSelect } from "./PagedSelect.jsx"
import { PIN_LENGTH, pinDigits } from "./pin.js"
import { EMAIL_PROBLEM, PHONE_PROBLEM, isEmail } from "../lib/contact.js"
import { ClearButton, FormSection, SectionSwitch } from "./FormSection.jsx"

// The editor is only loaded by a form that has one.
const RichTextEditor = lazy(() => import("./RichTextEditor.jsx"))
const PhoneField = lazy(() => import("./PhoneField.jsx"))

/**
 * An add / edit form in a dialog, built from fields:
 *   [{ key, label, type?: text | email | phone | password | number | textarea | select | switch | multi | lookup | pin | editor | paged | image, options?, required?, hint?, placeholder?, span?, showIf?(values) }]
 * lookup: a searched dropdown over an API list that loads as it is scrolled ({ lookup: "suppliers", params?, multi?, hide? }, see
 *   PagedSelect); its value is the picked id as text (multi: a list of them). With options in place of lookup: a list the page holds.
 * multi: several of options (a list of values), shown as tick chips. showIf: the field shows (and is checked) only when it returns true.
 * email / phone: checked when it was changed (one saved before may stay). phone: with a country dropdown.
 * pin: digits only, PIN_LENGTH at most. editor: a small text editor (see richText.js). hint may be a function of the values.
 * paged: a dropdown over a long API list ({ path, params, labelOf, renderRow }, see PagedSelect); its value is the picked row or null.
 * image: a picture; its value is { file, url } (file = newly picked, url = the saved one).
 * sections: in place of fields, the fields in titled cards: [{ key, icon, title, description, fields, toggle? }].
 *   clear: { label, keys } puts a button in the title bar that empties those fields.
 *   toggle: { key, label } puts an On / Off switch in the title bar; off = its fields are hidden and not checked.
 * summary(values): a line of text under the fields (e.g. a total).
 * panel(values): a block under the fields that is more than a line of text.
 * onSubmit(values) returns a promise; its error message shows above the buttons and the form stays filled.
 */
export function FormModal({ open, onClose, title, description, fields = [], sections = null, initial = {}, submitLabel = "Save", summary = null, panel = null, onSubmit }) {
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

  const isOn = (section) => !section.toggle || Boolean(values[section.toggle.key])
  const shownFields = (sections ? sections.filter(isOn).flatMap((section) => section.fields) : fields).filter((field) => !field.showIf || field.showIf(values))

  async function submit(event) {
    event.preventDefault()
    // Opened from inside another form: this submit is not that form's.
    event.stopPropagation()
    const empty = (value) => value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length)
    const missing = shownFields.find((field) => field.required && empty(values[field.key]))
    if (missing) {
      setError(`${missing.label} is required`)
      return
    }
    setSaving(true)
    setError("")
    try {
      for (const field of shownFields) {
        const value = values[field.key]
        if (empty(value) || value === initial[field.key]) continue
        if (field.type === "email" && !isEmail(value)) throw new Error(`${field.label}: ${EMAIL_PROBLEM}`)
        if (field.type === "phone" && !(await import("../lib/phone.js")).isPhone(value)) throw new Error(`${field.label}: ${PHONE_PROBLEM}`)
      }
      await onSubmit(values)
      onClose()
    } catch (err) {
      setError(err?.message || "Could not save")
    } finally {
      setSaving(false)
    }
  }

  function renderField(field) {
    if (field.showIf && !field.showIf(values)) return null
    const span = field.span === 2 || field.multi || ["textarea", "multi", "editor"].includes(field.type) ? "sm:col-span-2" : ""
    const label = field.required ? `${field.label} *` : field.label
    const common = { label, hint: typeof field.hint === "function" ? field.hint(values) : field.hint, className: span }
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
      return (
        <div key={field.key} className={span}>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
          <TickChips options={field.options || []} value={list} onChange={(next) => set(field.key, next)} />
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
    if (field.type === "editor") {
      return (
        <Suspense key={field.key} fallback={<div className={`h-40 animate-pulse rounded-lg bg-slate-100 ${span}`} />}>
          <RichTextEditor {...common} placeholder={field.placeholder} value={values[field.key] ?? ""} onChange={(next) => set(field.key, next)} />
        </Suspense>
      )
    }
    if (field.type === "phone") {
      return (
        <Suspense key={field.key} fallback={<div className={`h-16 animate-pulse rounded-lg bg-slate-100 ${span}`} />}>
          <PhoneField {...common} value={values[field.key] ?? ""} onChange={(next) => set(field.key, next)} />
        </Suspense>
      )
    }
    if (field.type === "lookup") {
      return <PagedSelect key={field.key} {...common} required={field.required} lookup={field.lookup} params={field.params} options={field.options} multi={field.multi} hide={field.hide} emptyText={field.emptyText} placeholder={field.placeholder} value={values[field.key]} onChange={(next) => set(field.key, next)} />
    }
    if (field.type === "paged") {
      return <PagedSelect key={field.key} {...common} required={field.required} emptyText={field.emptyText} path={field.path} params={field.params} placeholder={field.placeholder} labelOf={field.labelOf} renderRow={field.renderRow} row={values[field.key] || null} onPick={(row) => set(field.key, row)} />
    }
    if (field.type === "image") {
      const image = values[field.key] || {}
      return <ImageField key={field.key} {...common} file={image.file || null} url={image.url || ""} onFile={(file) => set(field.key, { ...image, file })} onClear={() => set(field.key, { file: null, url: "" })} />
    }
    if (field.type === "pin") {
      return (
        <Input
          key={field.key}
          {...common}
          inputMode="numeric"
          autoComplete="off"
          maxLength={PIN_LENGTH}
          placeholder={field.placeholder || `${PIN_LENGTH} digits`}
          value={values[field.key] ?? ""}
          onChange={(event) => set(field.key, pinDigits(event.target.value))}
        />
      )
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
        autoComplete={field.autoComplete || (field.type === "password" ? "new-password" : undefined)}
      />
    )
  }

  return (
    <Modal open={open} onClose={onClose} size="lg">
      <form onSubmit={submit} className="max-h-[88vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-[0_24px_48px_-12px_rgba(16,24,40,0.25)]">
        <div className="sticky top-0 z-[1] flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <h2 className={`${sections ? "text-xl" : "text-base"} font-semibold text-slate-900`}>{title}</h2>
            {description ? <p className="mt-0.5 text-sm text-slate-500">{description}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900">
            <X className="h-5 w-5" />
          </button>
        </div>
        {sections ? (
          <div className="space-y-5 px-4 py-5 sm:px-6">
            {sections.map((section) => (
              <FormSection
                key={section.key}
                icon={section.icon}
                title={section.title}
                description={section.description}
                actions={section.toggle ? <SectionSwitch label={section.toggle.label} checked={isOn(section)} onChange={(on) => set(section.toggle.key, on)} /> : section.clear ? (
                  <ClearButton
                    label={section.clear.label}
                    show={section.clear.keys.some((key) => (values[key] ?? "") !== "")}
                    onClick={() => setValues((current) => ({ ...current, ...Object.fromEntries(section.clear.keys.map((key) => [key, ""])) }))}
                  />
                ) : null}
              >
                {isOn(section) ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{section.fields.map(renderField)}</div> : null}
              </FormSection>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 px-6 py-5 sm:grid-cols-2">{fields.map(renderField)}</div>
        )}
        {panel ? <div className="px-6 pb-5">{panel(values)}</div> : null}
        {summary?.(values) ? <p className="px-6 pb-4 text-sm font-semibold tabular-nums text-slate-900" aria-live="polite">{summary(values)}</p> : null}
        <div className="sticky bottom-0 border-t border-slate-200 bg-white px-6 py-4">
          {error ? <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : submitLabel}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

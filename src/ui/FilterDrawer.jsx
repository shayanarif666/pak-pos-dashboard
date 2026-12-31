import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { CalendarRange, Check, ListFilter, RotateCcw, X } from "lucide-react"
import { rangeProblem } from "../lib/dateRange.js"
import { useApiList } from "../lib/apiList.js"
import { useAuth } from "../auth/AuthContext.jsx"

/*
 * The filters of a list, in a drawer that slides in from the right (over the page, never inside the table).
 *
 * A filter: { key, label, type, options?, param?, placeholder?, adminOnly? }
 *   type: select (one value) | multi (several, sent as a list: a,b) | text | number
 *         | locations (several locations, store admin only) | categories (several categories) | staff (one staff member)
 *   allLabel: the text of "nothing picked" (default All)
 * values = { [key]: string | string[] }, plus from / to when dates are on.
 */

/** Options of the lookups (locations, categories, staff), loaded once and shared. */
export function useLookup(type, enabled) {
  const path = type === "locations" ? "/api/v1/locations/lists" : type === "categories" ? "/api/v1/categories/lists" : type === "staff" ? "/api/v1/staff" : null
  const query = useApiList(path || "/none", { limit: 200 }, { enabled: Boolean(path) && enabled })
  return (query.data?.rows || []).map((row) => ({ value: String(row.id), label: row.name }))
}

function Chip({ active, children, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={[
        "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition duration-150",
        active ? "bg-brand-50 text-brand-800 ring-1 ring-inset ring-brand-300" : "bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50",
      ].join(" ")}
    >
      {active ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
      {children}
    </button>
  )
}

function FilterField({ filter, value, onChange }) {
  const lookup = useLookup(filter.type, true)
  const options = filter.options || lookup
  if (filter.type === "multi" || filter.type === "locations" || filter.type === "categories") {
    const list = Array.isArray(value) ? value : value ? String(value).split(",") : []
    const toggle = (option) => onChange(list.includes(option) ? list.filter((item) => item !== option) : [...list, option])
    return (
      <div className="flex flex-wrap gap-2">
        {options.length ? options.map((option) => <Chip key={option.value} active={list.includes(String(option.value))} onClick={() => toggle(String(option.value))}>{option.label}</Chip>) : <span className="text-sm text-slate-400">Nothing to choose from yet.</span>}
      </div>
    )
  }
  if (filter.type === "select" || filter.type === "staff") {
    return (
      <div className="flex flex-wrap gap-2">
        <Chip active={!value} onClick={() => onChange("")}>{filter.allLabel || "All"}</Chip>
        {options.map((option) => <Chip key={option.value} active={String(value) === String(option.value)} onClick={() => onChange(String(option.value))}>{option.label}</Chip>)}
      </div>
    )
  }
  return (
    <input
      type={filter.type === "number" ? "number" : "text"}
      value={value || ""}
      placeholder={filter.placeholder || ""}
      onChange={(event) => onChange(event.target.value)}
      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition hover:border-brand-300 focus:border-brand-400"
    />
  )
}

export function FilterDrawer({ open, onClose, title = "Filters", filters, dates = false, values, onApply }) {
  const { user } = useAuth()
  const shown = filters.filter((filter) => !(filter.type === "locations" || filter.adminOnly) || user?.role === "store_admin")
  const [draft, setDraft] = useState(values)
  const [visible, setVisible] = useState(false)
  const [problem, setProblem] = useState("")
  const dateInputs = useRef(null)

  useEffect(() => {
    if (!open) {
      setVisible(false)
      return undefined
    }
    setDraft(values)
    setProblem("")
    const frame = window.requestAnimationFrame(() => setVisible(true))
    const onKey = (event) => event.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener("keydown", onKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (!open) return null
  const set = (key, value) => {
    setProblem("")
    setDraft((current) => ({ ...current, [key]: value }))
  }

  return createPortal(
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close filters" onClick={onClose} className={["absolute inset-0 bg-slate-900/30 transition-opacity duration-200", visible ? "opacity-100" : "opacity-0"].join(" ")} />
      <aside className={["absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-[-16px_0_40px_-16px_rgba(16,24,40,0.25)] transition-transform duration-300 ease-out", visible ? "translate-x-0" : "translate-x-full"].join(" ")}>
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-brand-50 text-brand-700"><ListFilter className="h-4 w-4" /></span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">{title}</h2>
              <p className="text-xs text-slate-500">Pick what to show, then apply.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"><X className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {dates ? (
            <section>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700"><CalendarRange className="h-4 w-4 text-slate-400" /> Date</h3>
              <div ref={dateInputs} className="grid grid-cols-2 gap-3">
                {[["from", "From"], ["to", "To"]].map(([key, label]) => (
                  <label key={key} className="block">
                    <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
                    <input type="date" value={draft[key] || ""} onChange={(event) => set(key, event.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none hover:border-brand-300 focus:border-brand-400" />
                  </label>
                ))}
              </div>
              {problem ? <p role="alert" className="mt-1.5 text-xs font-medium text-rose-700">{problem}</p> : null}
            </section>
          ) : null}
          {shown.map((filter) => (
            <section key={filter.key}>
              <h3 className="mb-2 text-sm font-medium text-slate-700">{filter.label}</h3>
              <FilterField filter={filter} value={draft[filter.key]} onChange={(next) => set(filter.key, next)} />
            </section>
          ))}
        </div>
        <div className="flex gap-3 border-t border-slate-200 px-5 py-4">
          <button type="button" onClick={() => setDraft({})} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
            <RotateCcw className="h-4 w-4" /> Reset
          </button>
          <button type="button" onClick={() => {
              const wrong = dates ? rangeProblem(draft.from, draft.to, dateInputs.current) : ""
              setProblem(wrong)
              if (wrong) return
              onApply(draft)
              onClose()
            }} className="h-10 flex-[1.4] rounded-lg bg-brand-700 text-sm font-semibold text-white transition hover:bg-brand-800">
            Apply filters
          </button>
        </div>
      </aside>
    </div>,
    document.body
  )
}

/** The applied filters as removable chips: [{ id, label, clear }]. */
export function filterChips(filters, values, lookups = {}) {
  const chips = []
  if (values.from || values.to) chips.push({ id: "dates", label: `Date: ${values.from || "…"} → ${values.to || "…"}`, clear: ["from", "to"] })
  for (const filter of filters) {
    const value = values[filter.key]
    const list = Array.isArray(value) ? value : value ? [value] : []
    if (!list.length) continue
    const names = list.map((item) => (filter.options || lookups[filter.type] || []).find((option) => String(option.value) === String(item))?.label || item)
    chips.push({ id: filter.key, label: `${filter.label}: ${names.join(", ")}`, clear: [filter.key] })
  }
  return chips
}

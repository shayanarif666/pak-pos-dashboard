import { Check } from "lucide-react"

/**
 * Several choices as tick chips (the locations of a supplier, a category, a product…):
 * options = [{ value, label }], value = the picked values (strings), onChange(nextValues).
 */
export function TickChips({ options, value = [], onChange, empty = "Nothing to choose from yet." }) {
  const list = (value || []).map(String)
  const toggle = (next) => onChange(list.includes(next) ? list.filter((item) => item !== next) : [...list, next])
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => {
        const key = String(option.value)
        const on = list.includes(key)
        return (
          <button
            key={key}
            type="button"
            onClick={() => toggle(key)}
            aria-pressed={on}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm transition ${on ? "bg-brand-50 font-medium text-brand-800 ring-1 ring-inset ring-brand-300" : "bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50"}`}
          >
            <span className={`flex h-4 w-4 items-center justify-center rounded border ${on ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white"}`}>{on ? <Check className="h-3 w-3" /> : null}</span>
            {option.label}
          </button>
        )
      })}
      {!options.length ? <span className="text-sm text-slate-400">{empty}</span> : null}
    </div>
  )
}

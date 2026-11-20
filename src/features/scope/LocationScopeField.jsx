import { ChevronDown, MapPin } from "lucide-react"
import { TickChips } from "../../ui/TickChips.jsx"
import { Pill } from "../../ui/Pill.jsx"

/** The body fields for a scope: location_ids only when "selected". */
export function scopePayload(value) {
  const scope = value.location_scope || "all"
  return { location_scope: scope, location_ids: scope === "selected" ? value.location_ids || [] : [] }
}

/**
 * Where something applies, in the supplier form's look: a "<title> *" dropdown (All locations /
 * Selected locations) and, for Selected, the "Locations *" tick chips. value = { location_scope,
 * location_ids }; onChange gets the next value. locations = [{ id, name }].
 */
export function LocationScopeField({ title, value, onChange, locations, allHint = "Every location, including new ones", hint = null }) {
  const ids = value.location_ids || []
  const selected = value.location_scope === "selected"
  // The chips speak strings; the ids keep the type the locations have (number or UUID).
  const byKey = new Map(locations.map((row) => [String(row.id), row.id]))
  return (
    <div className="space-y-4">
      <label className="block text-sm text-slate-700">
        <span className="mb-1.5 block text-sm font-medium text-slate-700">{title} *</span>
        <span className="relative block">
          <select
            value={selected ? "selected" : "all"}
            onChange={(event) => onChange({ ...value, location_scope: event.target.value })}
            className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-slate-300 bg-white px-3 pr-10 text-sm text-slate-900 shadow-[0_1px_2px_rgba(16,24,40,0.04)] outline-none transition hover:border-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15"
          >
            <option value="all">All locations</option>
            <option value="selected">Selected locations</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        </span>
        {!selected && allHint ? <span className="mt-1 block text-xs text-slate-500">{allHint}</span> : null}
      </label>
      {selected ? (
        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Locations *</span>
          <TickChips
            options={locations.map((row) => ({ value: String(row.id), label: row.name }))}
            value={ids.map(String)}
            onChange={(next) => onChange({ ...value, location_ids: next.map((key) => (byKey.has(key) ? byKey.get(key) : key)) })}
            empty="No active locations yet."
          />
          <span className="mt-1 block text-xs text-slate-500">{hint || `${ids.length} of ${locations.length} selected`}</span>
        </div>
      ) : null}
    </div>
  )
}

/** "All locations" or one pill per selected location. */
export function LocationScopePills({ row }) {
  if (row?.location_scope !== "selected") {
    return (
      <Pill tone="brand" dot={false}>
        <span className="flex items-center gap-1">
          <MapPin className="h-3 w-3" aria-hidden="true" />
          All locations
        </span>
      </Pill>
    )
  }
  return (
    <span className="inline-flex flex-wrap gap-1">
      {(row.locations || []).map((location) => (
        <Pill key={location.id} tone="sky" dot={false}>
          <span className="flex items-center gap-1">
            <MapPin className="h-3 w-3" aria-hidden="true" />
            {location.name}
          </span>
        </Pill>
      ))}
    </span>
  )
}

import { MapPin } from "lucide-react"

/** A branch as an icon and its name; several branches one under the other. */
export function LocationText({ name }) {
  const names = (Array.isArray(name) ? name : [name]).filter(Boolean)
  if (!names.length) return "—"
  return (
    <span className="inline-flex flex-col gap-1">
      {names.map((text, index) => (
        <span key={index} className="inline-flex items-center gap-1 font-semibold">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          {text}
        </span>
      ))}
    </span>
  )
}

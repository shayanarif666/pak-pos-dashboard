import { useState } from "react"
import { Eye, EyeOff } from "lucide-react"

/** A staff PIN: dots until Show is pressed, so nobody reads it over a shoulder. */
export function HiddenPin({ value }) {
  const [shown, setShown] = useState(false)
  if (!value) return <span className="text-slate-400">—</span>
  const Icon = shown ? EyeOff : Eye
  return (
    <span className="inline-flex items-center gap-2">
      <span className="min-w-10 font-mono tabular-nums">{shown ? value : "••••"}</span>
      <button
        type="button"
        aria-label={shown ? "Hide the PIN" : "Show the PIN"}
        onClick={(event) => {
          event.stopPropagation()
          setShown(!shown)
        }}
        className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
      >
        <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {shown ? "Hide" : "Show"}
      </button>
    </span>
  )
}

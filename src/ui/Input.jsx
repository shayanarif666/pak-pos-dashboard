import { useState } from "react"
import { Eye, EyeOff } from "lucide-react"

export const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-[inset_0_1px_1px_rgba(15,23,42,0.03)] outline-none placeholder:text-slate-400 transition hover:border-slate-300 focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60"

const errorRing = " border-rose-400 focus:border-rose-500 focus:ring-rose-500/15"

/** A labelled field: the label is always visible; the hint or the error sits right under it. */
export function Input({ label, error, hint, className = "", type = "text", ...props }) {
  const [showPassword, setShowPassword] = useState(false)
  const isPassword = type === "password"
  const inputType = isPassword ? (showPassword ? "text" : "password") : type
  const classes = `${fieldClass}${error ? errorRing : ""}`

  return (
    <label className={`block text-sm text-slate-700 ${className}`}>
      {label ? <span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</span> : null}
      {isPassword ? (
        <span className="relative block">
          <input className={`${classes} pr-12`} type={inputType} aria-invalid={Boolean(error)} {...props} />
          <button
            type="button"
            className="absolute inset-y-0 right-3 text-slate-500 transition hover:text-brand-700"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            tabIndex={-1}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </span>
      ) : (
        <input className={classes} type={inputType} aria-invalid={Boolean(error)} {...props} />
      )}
      {hint && !error ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
      {error ? <span className="mt-1 block text-xs font-medium text-rose-700">{error}</span> : null}
    </label>
  )
}

export function Textarea({ label, error, hint, className = "", ...props }) {
  return (
    <label className={`block text-sm text-slate-700 ${className}`}>
      {label ? <span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</span> : null}
      <textarea className={`${fieldClass} min-h-24 resize-y${error ? errorRing : ""}`} aria-invalid={Boolean(error)} {...props} />
      {hint && !error ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
      {error ? <span className="mt-1 block text-xs font-medium text-rose-700">{error}</span> : null}
    </label>
  )
}

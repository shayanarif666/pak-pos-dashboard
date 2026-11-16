import { ChevronDown } from "lucide-react"

const fieldClass =
  "h-11 w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-white px-3.5 pr-10 text-sm font-medium text-slate-900 shadow-[inset_0_1px_1px_rgba(15,23,42,0.03)] outline-none transition hover:border-slate-300 focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60"

export function Select({ label, error, hint, children, className = "", ...props }) {
  return (
    <label className={`block text-sm text-slate-700 ${className}`}>
      {label ? <span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</span> : null}
      <span className="relative block">
        <select className={`${fieldClass}${error ? " border-rose-400" : ""}`} aria-invalid={Boolean(error)} {...props}>
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-700" aria-hidden="true" />
      </span>
      {hint && !error ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
      {error ? <span className="mt-1 block text-xs font-medium text-rose-700">{error}</span> : null}
    </label>
  )
}

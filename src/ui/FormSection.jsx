import { X } from "lucide-react"
import { Button } from "./Button.jsx"
import { Switch } from "./Switch.jsx"

/**
 * One part of the form: a card with a tinted title bar (icon, title, what it is for) and its fields below.
 * Without children (its switch is off) only the title bar is shown.
 */
export function FormSection({ id, icon: Icon, title, description, children, actions = null }) {
  return (
    <section id={id} className="scroll-mt-[calc(var(--page-top,3.5rem)+4.5rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(16,24,40,0.08)]">
      <div className={`flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-4 py-3.5 sm:px-6 ${children ? "border-b border-slate-200" : ""}`}>
        <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-700 text-white">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold leading-6 text-slate-950">{title}</h2>
            {description ? <p className="mt-0.5 text-sm text-slate-600">{description}</p> : null}
          </div>
        </div>
        {actions}
      </div>
      {children ? <div className="p-4 sm:p-6">{children}</div> : null}
    </section>
  )
}

/** Removes what is filled in (a discount, the taxes…) in one click; only shown while there is something to remove. */
export function ClearButton({ label, show, onClick }) {
  return show ? (
    <Button variant="ghost" type="button" onClick={onClick}>
      <X className="h-4 w-4" aria-hidden="true" /> {label}
    </Button>
  ) : null
}

/** The On / Off switch of a section, for its title bar (FormSection actions). */
export function SectionSwitch({ label, checked, onChange, disabled = false }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className={`text-sm font-semibold ${checked ? "text-brand-700" : "text-slate-600"}`} aria-hidden="true">{checked ? "On" : "Off"}</span>
      <Switch label={label} checked={checked} onChange={onChange} disabled={disabled} className={disabled ? "!cursor-not-allowed" : ""} />
    </span>
  )
}

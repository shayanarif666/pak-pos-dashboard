import { ArrowDownRight, ArrowUpRight } from "lucide-react"

/** The look of the round-cornered icon buttons in a header or toolbar (search, filters…). */
export const headerIconButton = (active = false) =>
  [
    "relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition",
    active ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900",
  ].join(" ")

/**
 * The top of a page: an optional back link, the title (with an optional badge next to it) and one line
 * on what the page is for; the page's tools on the right (Export, the primary action…). No card: the
 * title sits on the canvas, the cards below carry the content.
 * `section` is kept for older pages (the top bar shows where the page is).
 */
export function PageHeader({ section: _section, title, description, actions = null, children = null, back = null, badge = null, className = "" }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-4 ${className}`}>
      <div className="min-w-[14rem] flex-1">
        {back ? <div className="mb-1.5">{back}</div> : null}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          {badge}
        </div>
        {description ? <p className="mt-1 max-w-3xl text-sm text-slate-500">{description}</p> : null}
        {children}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span data-table-search className="contents" />
        <span data-table-filters className="contents" />
        {actions}
      </div>
    </div>
  )
}

/* A KPI's icon sits in a soft tint of its tone; the card itself stays white. */
const KPI_TONES = {
  emerald: "bg-emerald-50 text-emerald-700",
  sky: "bg-sky-50 text-sky-700",
  amber: "bg-amber-50 text-amber-700",
  violet: "bg-violet-50 text-violet-700",
  rose: "bg-rose-50 text-rose-700",
  teal: "bg-teal-50 text-teal-700",
  indigo: "bg-indigo-50 text-indigo-700",
}
const KPI_ORDER = ["emerald", "sky", "amber", "violet", "rose", "teal", "indigo"]

/**
 * A KPI card: a small uppercase label, the value, and under it either a change against the previous
 * period (change = { value: 12.4, label: "vs prev period", invert? } → green up / red down; invert = a rise
 * is bad, e.g. refunds) or a plain hint. badge: a small tag next to the label (e.g. "Adv").
 */
export function KpiCard({ label, value, hint, change = null, icon: Icon, tone = "emerald", badge = null, className = "" }) {
  const up = change ? Number(change.value) >= 0 : false
  const good = change ? (change.invert ? !up : up) : false
  return (
    <div className={`min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="flex min-w-0 items-center gap-1.5 truncate text-[11px] font-semibold uppercase tracking-[0.05em] text-slate-500">
          {label}
          {badge ? <span className="rounded bg-brand-50 px-1.5 py-px text-[10px] font-semibold normal-case tracking-normal text-brand-700 ring-1 ring-inset ring-brand-200">{badge}</span> : null}
        </p>
        {Icon ? (
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${KPI_TONES[tone] || KPI_TONES.emerald}`}>
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      <p className="mt-1.5 truncate text-[22px] font-semibold leading-7 tabular-nums text-slate-900">{value}</p>
      {change ? (
        <p className="mt-1 flex items-center gap-1 truncate text-xs">
          <span className={`inline-flex items-center gap-0.5 font-semibold ${good ? "text-brand-700" : "text-red-600"}`}>
            {up ? <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /> : <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />}
            {Math.abs(Number(change.value)).toFixed(1)}%
          </span>
          <span className="text-slate-500">{change.label || "vs prev period"}</span>
        </p>
      ) : hint ? (
        <p className="mt-1 truncate text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  )
}

/** A row of KPI cards above a table: { label, value, hint?, change?, icon?, tone? }. */
export function StatCards({ items, columns = 4 }) {
  const grid = columns === 5 ? "lg:grid-cols-3 xl:grid-cols-5" : columns === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"
  return (
    <div className={`grid grid-cols-2 gap-3 ${grid}`}>
      {items.map((item, index) => (
        <KpiCard key={item.label} {...item} tone={item.tone || KPI_ORDER[index % KPI_ORDER.length]} />
      ))}
    </div>
  )
}

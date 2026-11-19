/** The look of the header's round icon buttons (search, filters…). */
export const headerIconButton = (active = false) =>
  [
    "relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition",
    active
      ? "border-brand-700 bg-gradient-to-b from-brand-600 to-brand-700 text-white shadow-[0_8px_18px_-8px_rgba(4,120,87,0.7)]"
      : "border-slate-200 bg-white text-slate-700 shadow-sm hover:border-brand-500 hover:text-brand-700",
  ].join(" ")

/**
 * The page's header panel, the same on every module: section eyebrow, title, description on the
 * left; on the right the tools — Search and Filters (placed here by the page's table, through the
 * data-table-search / data-table-filters slots), then the page's own actions (Export, Add…).
 */
export function PageHeader({ section, title, description, actions = null, children = null, back = null, className = "" }) {
  return (
    <div className={`fade-up relative z-[3] rounded-[24px] border border-brand-100 bg-white px-5 py-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-30px_rgba(4,120,87,0.45)] sm:px-6 ${className}`}>
      {/* A soft green wash and two glows in the corners — clipped on their own, so a menu in the header (Export…) is not. */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[24px]" aria-hidden="true">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-50/90 via-white to-white" />
        <div className="absolute -right-20 -top-24 h-56 w-56 rounded-full bg-brand-200/40 blur-3xl" />
        <div className="absolute -bottom-24 left-1/3 h-40 w-40 rounded-full bg-teal-100/50 blur-3xl" />
      </div>
      <div className="relative flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-[14rem] flex-1">
          {back ? <div className="mb-2">{back}</div> : null}
          {section ? (
            <p className="inline-flex items-center gap-2 rounded-full bg-brand-100/70 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-800">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-600" />
              {section}
            </p>
          ) : null}
          <h1 className="mt-2 text-2xl font-extrabold text-slate-950 sm:text-[1.65rem]">{title}</h1>
          {description ? <p className="mt-1 max-w-3xl text-sm text-slate-600">{description}</p> : null}
          {children}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span data-table-search className="contents" />
          <span data-table-filters className="contents" />
          {actions}
        </div>
      </div>
    </div>
  )
}

/*
 * KPI cards: each one has its own colour (emerald, sky, amber, violet, rose, teal… in turn, or item.tone),
 * an icon chip, the value and a hint.
 */
const KPI_TONES = {
  emerald: { card: "from-emerald-50 to-white ring-emerald-100", chip: "from-emerald-500 to-emerald-600", value: "text-emerald-950", bar: "bg-emerald-500" },
  sky: { card: "from-sky-50 to-white ring-sky-100", chip: "from-sky-500 to-sky-600", value: "text-sky-950", bar: "bg-sky-500" },
  amber: { card: "from-amber-50 to-white ring-amber-100", chip: "from-amber-400 to-amber-500", value: "text-amber-950", bar: "bg-amber-500" },
  violet: { card: "from-violet-50 to-white ring-violet-100", chip: "from-violet-500 to-violet-600", value: "text-violet-950", bar: "bg-violet-500" },
  rose: { card: "from-rose-50 to-white ring-rose-100", chip: "from-rose-500 to-rose-600", value: "text-rose-950", bar: "bg-rose-500" },
  teal: { card: "from-teal-50 to-white ring-teal-100", chip: "from-teal-500 to-teal-600", value: "text-teal-950", bar: "bg-teal-500" },
  indigo: { card: "from-indigo-50 to-white ring-indigo-100", chip: "from-indigo-500 to-indigo-600", value: "text-indigo-950", bar: "bg-indigo-500" },
}
const KPI_ORDER = ["emerald", "sky", "amber", "violet", "rose", "teal", "indigo"]

export function KpiCard({ label, value, hint, icon: Icon, tone = "emerald", className = "" }) {
  const style = KPI_TONES[tone] || KPI_TONES.emerald
  return (
    <div className={`relative min-w-0 overflow-hidden rounded-2xl bg-gradient-to-br px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-1 transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-18px_rgba(15,23,42,0.35)] sm:px-5 ${style.card} ${className}`}>
      <span className={`absolute inset-x-0 top-0 h-1 ${style.bar} opacity-80`} aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-600">{label}</p>
        {Icon ? (
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm ${style.chip}`}>
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      <p className={`font-display mt-2 truncate text-2xl font-extrabold tabular-nums ${style.value}`}>{value}</p>
      {hint ? <p className="mt-1 truncate text-xs text-slate-500">{hint}</p> : null}
    </div>
  )
}

/** A row of KPI cards above a table: { label, value, hint?, icon?, tone? }. */
export function StatCards({ items }) {
  return (
    <div className="stagger grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
      {items.map((item, index) => (
        <KpiCard key={item.label} {...item} tone={item.tone || KPI_ORDER[index % KPI_ORDER.length]} />
      ))}
    </div>
  )
}

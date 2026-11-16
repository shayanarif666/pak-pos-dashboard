import { useSearchParams } from "react-router-dom"

/** Selected tab lives in ?tab= so it survives reloads and can be linked to. */
export function useTabParam(tabs, fallback = tabs[0]?.[0]) {
  const [params, setParams] = useSearchParams()
  const current = params.get("tab")
  const value = tabs.some(([key]) => key === current) ? current : fallback
  function setValue(next) {
    const copy = new URLSearchParams(params)
    copy.set("tab", next)
    setParams(copy, { replace: true })
  }
  return [value, setValue]
}

/** Segmented tabs: tabs = [[key, label, count?]]. The bar scrolls sideways on a narrow screen. */
export function Tabs({ tabs, value, onChange, className = "" }) {
  return (
    <div className={`max-w-full overflow-x-auto ${className}`}>
      <div role="tablist" className="inline-flex min-w-max gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
        {tabs.map(([key, label, count]) => {
          const active = key === value
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(key)}
              className={[
                "inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-all duration-200",
                active
                  ? "bg-gradient-to-b from-brand-600 to-brand-700 text-white shadow-[0_6px_14px_-6px_rgba(4,120,87,0.7)]"
                  : "text-slate-600 hover:bg-brand-50 hover:text-brand-800",
              ].join(" ")}
            >
              {label}
              {count != null ? (
                <span className={["rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums", active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"].join(" ")}>
                  {count}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

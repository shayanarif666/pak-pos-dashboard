import { useEffect, useId, useLayoutEffect, useRef, useState } from "react"
import { ArrowUpDown, CalendarRange, Check, ChevronDown, Loader2, Search, SlidersHorizontal, X } from "lucide-react"
import { rangeProblem } from "../lib/dateRange.js"
import { usePhone } from "./usePhone.js"
import { LookupList } from "./LookupList.jsx"
import { isMulti, lookupOf, useFilterNames, useRememberRow } from "./lookups.js"

/*
 * The filter bar above a list: a search box, the first filters as quick dropdowns ("Status: All ▾"),
 * a date dropdown (presets + a custom range) and "All filters" (the full drawer) when some filters are only
 * there. The applied filters show as removable chips under it. On a phone the search box and one "Filters"
 * button are left, and everything is in the drawer.
 *
 * A filter: { key, label, type, options? } — type: select (one) | multi | locations | categories (several)
 * | staff (one) | text | number; lookup = the API list a select / multi picks from (see lookups.js); allLabel = the text of "nothing picked" (default All). values = { [key]: string | string[] } plus from / to.
 */

// The local calendar day (not UTC: just after midnight in Pakistan UTC would still be yesterday).
const ymd = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
function presetRange(id) {
  const now = new Date()
  const today = ymd(now)
  const daysAgo = (n) => {
    const day = new Date(now)
    day.setDate(day.getDate() - n)
    return ymd(day)
  }
  if (id === "today") return { from: today, to: today }
  if (id === "yesterday") return { from: daysAgo(1), to: daysAgo(1) }
  if (id === "7") return { from: daysAgo(6), to: today }
  if (id === "30") return { from: daysAgo(29), to: today }
  if (id === "month") return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: today }
  if (id === "last_month") return { from: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: ymd(new Date(now.getFullYear(), now.getMonth(), 0)) }
  return null
}
export const DATE_PRESETS = [
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["7", "Last 7 days"],
  ["30", "Last 30 days"],
  ["month", "This month"],
  ["last_month", "Last month"],
]
export { presetRange }

const asList = (value) => (Array.isArray(value) ? value : value ? String(value).split(",") : [])

/**
 * A button that opens a small panel under itself; closes on an outside click or Escape.
 * The panel stays on screen: it opens from the button's left edge, or from its right edge when there
 * is no room on the right, and is pushed in from the screen edge when neither fits.
 */
export function Popover({ button, children, width = "w-64", align = "left" }) {
  const [open, setOpen] = useState(false)
  const [shift, setShift] = useState(null)
  const ref = useRef(null)
  const panelRef = useRef(null)
  useLayoutEffect(() => {
    if (!open) {
      setShift(null)
      return
    }
    const place = () => {
      const anchor = ref.current?.getBoundingClientRect()
      const panel = panelRef.current
      if (!anchor || !panel) return
      const margin = 8
      const room = window.innerWidth - margin
      const panelWidth = panel.offsetWidth
      // Left edge of the panel, relative to the button.
      let left = align === "right" ? anchor.width - panelWidth : 0
      if (anchor.left + left + panelWidth > room) left = anchor.width - panelWidth
      if (anchor.left + left + panelWidth > room) left = room - panelWidth - anchor.left
      if (anchor.left + left < margin) left = margin - anchor.left
      setShift(left)
    }
    place()
    window.addEventListener("resize", place)
    return () => window.removeEventListener("resize", place)
  }, [open, align])
  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (!ref.current?.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => event.key === "Escape" && setOpen(false)
    document.addEventListener("mousedown", close)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", close)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])
  return (
    <div ref={ref} className="relative">
      {button({ open, toggle: () => setOpen((value) => !value) })}
      {open ? (
        <div
          ref={panelRef}
          style={{ left: shift ?? 0, visibility: shift === null ? "hidden" : "visible" }}
          className={`absolute top-full z-30 mt-1.5 ${width} max-w-[calc(100vw-1rem)] rounded-lg border border-slate-200 bg-white p-1.5 shadow-[0_16px_32px_-12px_rgba(16,24,40,0.22)]`}
        >
          {children({ close: () => setOpen(false) })}
        </div>
      ) : null}
    </div>
  )
}

const triggerClass = (active) =>
  [
    "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-sm transition",
    active ? "border-brand-300 bg-brand-50 text-brand-800" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
  ].join(" ")

/** One quick filter: "Label: value ▾" with its choices in a panel. */
export function QuickFilter({ filter, value, onChange }) {
  const id = useId()
  const options = filter.options || []
  const source = lookupOf(filter)
  const multi = isMulti(filter)
  const nameOf = useFilterNames([filter], { [filter.key]: value })
  const remember = useRememberRow()
  const allLabel = filter.allLabel || "All"
  const list = asList(value)
  const [find, setFind] = useState("")
  const [draft, setDraft] = useState(value || "")
  const labelOf = (item) => nameOf(filter, item)
  const summary = multi ? (list.length ? (list.length === 1 ? labelOf(list[0]) : `${list.length} selected`) : allLabel) : value ? labelOf(value) : allLabel
  const active = multi ? list.length > 0 : Boolean(value)
  const shown = options.filter((option) => String(option.label).toLowerCase().includes(find.trim().toLowerCase()))
  return (
    <Popover
      width={source || filter.type === "text" || filter.type === "number" ? "w-64" : "w-60"}
      button={({ open, toggle }) => (
        <button type="button" onClick={toggle} aria-expanded={open} className={triggerClass(active)}>
          <span className="text-slate-500">{filter.label}:</span>
          <span className="max-w-[9rem] truncate font-medium">{summary}</span>
          <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
        </button>
      )}
    >
      {({ close }) =>
        filter.type === "text" || filter.type === "number" ? (
          <form
            className="space-y-2 p-1"
            onSubmit={(event) => {
              event.preventDefault()
              onChange(String(draft).trim())
              close()
            }}
          >
            <input
              type={filter.type === "number" ? "number" : "text"}
              autoFocus
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={filter.placeholder || `Any ${String(filter.label).toLowerCase()}`}
              className="h-9 w-full rounded-md border border-slate-300 px-2.5 text-sm outline-none hover:border-brand-300 focus:border-brand-400"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => { setDraft(""); onChange(""); close() }} className="rounded-md px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-100">Clear</button>
              <button type="submit" className="rounded-md bg-brand-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-800">Apply</button>
            </div>
          </form>
        ) : source ? (
          <LookupList
            id={id}
            label={filter.label}
            source={source}
            picked={list.map(String)}
            multi={multi}
            extra={options}
            noneText={allLabel}
            onPick={(next, row) => {
              remember(source, row)
              if (multi) return onChange(list.includes(next) ? list.filter((item) => item !== next) : [...list, next])
              onChange(next ?? "")
              return close()
            }}
            onAll={multi ? (ids, rows) => {
              rows.forEach((row) => remember(source, row))
              onChange(ids)
            } : null}
          />
        ) : (
          <div>
            {options.length > 7 ? (
              <div className="relative mb-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input value={find} onChange={(event) => setFind(event.target.value)} placeholder="Search…" className="h-8 w-full rounded-md border border-slate-200 pl-8 pr-2 text-sm outline-none hover:border-brand-300 focus:border-brand-400" />
              </div>
            ) : null}
            <ul className="max-h-64 overflow-y-auto">
              {!multi ? (
                <li>
                  <button type="button" onClick={() => { onChange(""); close() }} className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50">
                    {allLabel}
                    {!value ? <Check className="h-4 w-4 text-brand-700" /> : null}
                  </button>
                </li>
              ) : null}
              {shown.map((option) => {
                const on = multi ? list.includes(String(option.value)) : String(value) === String(option.value)
                return (
                  <li key={option.value}>
                    <button
                      type="button"
                      onClick={() => {
                        if (multi) onChange(on ? list.filter((item) => item !== String(option.value)) : [...list, String(option.value)])
                        else {
                          onChange(String(option.value))
                          close()
                        }
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                    >
                      {multi ? (
                        <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white"}`}>
                          {on ? <Check className="h-3 w-3" /> : null}
                        </span>
                      ) : null}
                      <span className="min-w-0 flex-1 truncate">{option.label}</span>
                      {!multi && on ? <Check className="h-4 w-4 text-brand-700" /> : null}
                    </button>
                  </li>
                )
              })}
              {!shown.length ? <li className="px-2.5 py-3 text-center text-sm text-slate-500">Nothing to choose.</li> : null}
            </ul>
            {multi && options.length ? (
              <div className="mt-1 flex justify-between border-t border-slate-100 px-1 pt-1.5">
                <button type="button" onClick={() => onChange(options.map((option) => String(option.value)))} className="rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50">Select all</button>
                <button type="button" onClick={() => onChange([])} className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100">Clear</button>
              </div>
            ) : null}
          </div>
        )
      }
    </Popover>
  )
}

/** The date dropdown: presets and a custom from / to. */
export function DateFilter({ from, to, onChange, label = "Date" }) {
  const [draft, setDraft] = useState({ from: from || "", to: to || "" })
  const [problem, setProblem] = useState("")
  const inputs = useRef(null)
  const edit = (values) => {
    setProblem("")
    setDraft((current) => ({ ...current, ...values }))
  }
  const preset = DATE_PRESETS.find(([id]) => {
    const range = presetRange(id)
    return range && range.from === from && range.to === to
  })
  const pretty = (text) => (text ? new Date(`${text}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "…")
  const summary = preset ? preset[1] : from || to ? `${pretty(from)} – ${pretty(to)}` : "Any time"
  return (
    <Popover
      width="w-72"
      button={({ open, toggle }) => (
        <button type="button" onClick={() => { edit({ from: from || "", to: to || "" }); toggle() }} aria-expanded={open} className={triggerClass(Boolean(from || to))}>
          <CalendarRange className="h-4 w-4 text-slate-400" />
          <span className="text-slate-500">{label}:</span>
          <span className="font-medium">{summary}</span>
          <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
        </button>
      )}
    >
      {({ close }) => (
        <div>
          <div className="grid grid-cols-2 gap-1">
            {DATE_PRESETS.map(([id, name]) => (
              <button key={id} type="button" onClick={() => { onChange(presetRange(id)); close() }} className={`rounded-md px-2.5 py-1.5 text-left text-sm ${preset?.[0] === id ? "bg-brand-50 font-medium text-brand-800" : "text-slate-700 hover:bg-slate-50"}`}>
                {name}
              </button>
            ))}
          </div>
          <div className="mt-1.5 border-t border-slate-100 p-1 pt-2">
            <p className="mb-1.5 text-xs font-medium text-slate-500">Custom range</p>
            <div ref={inputs} className="grid grid-cols-2 gap-2">
              <input type="date" value={draft.from} max={draft.to || undefined} onChange={(event) => edit({ from: event.target.value })} className="h-9 rounded-md border border-slate-300 px-2 text-sm outline-none hover:border-brand-300 focus:border-brand-400" aria-label="From" />
              <input type="date" value={draft.to} min={draft.from || undefined} onChange={(event) => edit({ to: event.target.value })} className="h-9 rounded-md border border-slate-300 px-2 text-sm outline-none hover:border-brand-300 focus:border-brand-400" aria-label="To" />
            </div>
            {problem ? <p role="alert" className="mt-1.5 text-xs font-medium text-rose-700">{problem}</p> : null}
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" onClick={() => { onChange({ from: "", to: "" }); close() }} className="rounded-md px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-100">Clear</button>
              <button type="button" onClick={() => {
                const wrong = rangeProblem(draft.from, draft.to, inputs.current)
                setProblem(wrong)
                if (wrong) return
                onChange(draft)
                close()
              }} className="rounded-md bg-brand-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-800">Apply</button>
            </div>
          </div>
        </div>
      )}
    </Popover>
  )
}

/** The order of the list: always one of the options ({ value, label }). */
function SortMenu({ options, value, onChange }) {
  return (
    <Popover
      width="w-60"
      button={({ open, toggle }) => (
        <button type="button" onClick={toggle} aria-expanded={open} className={triggerClass(false)}>
          <ArrowUpDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <span className="text-slate-500">Sort:</span>
          <span className="font-medium">{options.find((option) => option.value === value)?.label}</span>
          <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
        </button>
      )}
    >
      {({ close }) => (
        <ul>
          {options.map((option) => (
            <li key={option.value}>
              <button type="button" aria-pressed={option.value === value} onClick={() => { onChange(option.value); close() }} className="flex w-full items-center justify-between gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50">
                {option.label}
                {option.value === value ? <Check className="h-4 w-4 text-brand-700" /> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Popover>
  )
}

/**
 * The bar: search (the page applies it as the user types; Enter at once; searching = a spinner), up to `quick` filters as dropdowns, the date
 * dropdown (dateLabel; dateFirst = before the filters), the sort menu (sort = { options, value, onChange }) and All filters (onMore opens the
 * full drawer). onChange(key, value) sets one filter. className: the bar's own look instead of the white card.
 */
export function FilterBar({ search, text, setText, onSearch, searching = false, filters, values, quick = 4, dateRange = false, sort = null, onChange, onDates, onMore, chips = [], onClearChip, onClearAll, dateLabel, dateFirst = false, className = "rounded-xl border border-slate-200 bg-white p-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)]" }) {
  const phone = usePhone()
  const quickFilters = phone ? [] : filters.slice(0, quick)
  const dates = dateRange && (!phone || dateFirst) ? <DateFilter label={dateLabel} from={values.from} to={values.to} onChange={onDates} /> : null
  const hasMore = phone ? filters.length > 0 || (dateRange && !dateFirst) : filters.length > quick
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2">
        {search ? (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              onSearch(text)
            }}
            className="relative min-w-[14rem] flex-1 max-sm:basis-full sm:max-w-sm"
          >
            {searching ? (
              <Loader2 className="pointer-events-none absolute left-3 top-[calc(50%-0.5rem)] h-4 w-4 animate-spin text-brand-600" aria-hidden="true" />
            ) : (
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            )}
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={search.placeholder || "Search…"}
              aria-label="Search"
              className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-brand-300 focus:border-brand-400"
            />
            {text ? (
              <button type="button" aria-label="Clear search" onClick={() => { setText(""); onSearch("") }} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </form>
        ) : null}
        {dateFirst ? dates : null}
        {quickFilters.map((filter) => (
          <QuickFilter key={filter.key} filter={filter} value={values[filter.key]} onChange={(next) => onChange(filter.key, next)} />
        ))}
        {dateFirst ? null : dates}
        {sort ? <SortMenu {...sort} /> : null}
        {hasMore ? (
          <button type="button" onClick={onMore} className={triggerClass(phone && chips.length > 0)}>
            <SlidersHorizontal className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span className="font-medium">{phone ? "Filters" : "All filters"}</span>
            {phone && chips.length ? <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-700 px-1 text-[11px] font-bold text-white">{chips.length}</span> : null}
          </button>
        ) : null}
      </div>
      {chips.length ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          {chips.map((chip) => (
            <span key={chip.id} className="inline-flex items-center gap-1 rounded-md bg-slate-100 py-1 pl-2.5 pr-1 text-xs font-medium text-slate-700">
              {chip.label}
              <button type="button" aria-label={`Remove ${chip.label}`} onClick={() => onClearChip(chip)} className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900">
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <button type="button" onClick={onClearAll} className="text-xs font-medium text-brand-700 hover:underline">
            Clear all
          </button>
        </div>
      ) : null}
    </div>
  )
}

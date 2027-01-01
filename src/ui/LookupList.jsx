import { useEffect, useRef, useState } from "react"
import { Check, Loader2, Search } from "lucide-react"
import { Spinner } from "./Spinner.jsx"
import { useLookupRows } from "./lookups.js"

/**
 * The open part of a dropdown: a search box and the rows under it, 20 at first and 20 more each time the
 * list is scrolled near its end (or walked there with the arrow keys).
 *   source: an API list (see lookups.js), or options: [{ value, label }] the page already holds
 *   picked: the picked ids (strings); multi: several, each row with a tick box
 *   extra: [{ value, label }] rows that come before the list; noneText: the "nothing picked" row (one value only)
 *   hide(row): rows to leave out; renderRow(row): a row's own look
 *   onPick(id | null, row): a row was chosen; onAll(ids): adds the Select all / Clear line of a multi list
 */
export function LookupList({ id, label, source = null, options = null, picked, multi = false, extra = [], noneText = null, hide = null, renderRow = null, emptyText = "Nothing here yet.", onPick, onAll = null, className = "max-h-64" }) {
  const [text, setText] = useState("")
  const [active, setActive] = useState(0)
  const input = useRef(null)
  const list = useRef(null)
  const { rows, loading, searching, error, hasMore, more, retry } = useLookupRows({ source, options, text })

  const typed = text.trim().toLowerCase()
  const choices = [
    ...(noneText && !multi && !typed ? [{ id: null, label: noneText, none: true }] : []),
    ...extra.filter((option) => option.label.toLowerCase().includes(typed)).map((option) => ({ id: String(option.value), label: option.label })),
    ...rows
      .filter((row) => !hide?.(row))
      .map((row) => (source ? { id: String(row.id), label: source.labelOf(row), note: source.noteOf?.(row), row } : { id: String(row.value), label: row.label, note: row.note, row })),
  ]
  const found = choices.filter((choice) => !choice.none)

  useEffect(() => {
    // On a touch screen the keyboard would cover the list: it opens when the box is pressed.
    if (!window.matchMedia("(pointer: coarse)").matches) input.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    setActive(0)
    if (list.current) list.current.scrollTop = 0
  }, [typed])
  useEffect(() => {
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" })
  }, [active])
  // Too few rows to scroll (some are left out): the next ones come by themselves.
  useEffect(() => {
    const el = list.current
    if (hasMore && !loading && !searching && !error && el && el.scrollHeight <= el.clientHeight + 1) more()
  })

  const onScroll = (event) => {
    const el = event.currentTarget
    if (!error && el.scrollHeight - el.scrollTop - el.clientHeight < 80) more()
  }
  const onKeyDown = (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      const next = Math.max(0, Math.min(choices.length - 1, active + (event.key === "ArrowDown" ? 1 : -1)))
      if (next >= choices.length - 3 && !error) more()
      setActive(next)
    } else if (event.key === "Enter") {
      // Never the form around it.
      event.preventDefault()
      event.stopPropagation()
      if (!searching && choices[active]) onPick(choices[active].id, choices[active].row || null)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
      <div className="relative shrink-0 p-1">
        {searching ? <Loader2 className="pointer-events-none absolute left-3.5 top-[calc(50%-0.4375rem)] h-3.5 w-3.5 animate-spin text-brand-600" aria-hidden="true" /> : <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />}
        <input
          ref={input}
          role="combobox"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-activedescendant={choices.length ? `${id}-${active}` : undefined}
          aria-label={`Search ${label}`}
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Search…"
          className="h-9 w-full rounded-md border border-slate-200 bg-white pl-8 pr-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 hover:border-brand-300 focus:border-brand-400"
        />
      </div>
      <div ref={list} id={`${id}-list`} role="listbox" aria-label={label} aria-multiselectable={multi || undefined} onScroll={onScroll} className={`min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 ${className}`}>
        {choices.map((choice, index) => {
          const on = choice.none ? !picked.length : picked.includes(choice.id)
          return (
            <div
              key={choice.id ?? "none"}
              id={`${id}-${index}`}
              data-index={index}
              role="option"
              aria-selected={on}
              onMouseMove={() => index !== active && setActive(index)}
              // The search box keeps the focus.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onPick(choice.id, choice.row || null)}
              className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-slate-700 ${index === active ? "bg-slate-100" : ""}`}
            >
              {multi ? <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white"}`}>{on ? <Check className="h-3 w-3" aria-hidden="true" /> : null}</span> : null}
              <span className="min-w-0 flex-1">
                {renderRow && choice.row ? renderRow(choice.row) : (
                  <>
                    <span className="block truncate" title={choice.label}>{choice.label}</span>
                    {choice.note ? <span className="block truncate text-xs text-slate-500">{choice.note}</span> : null}
                  </>
                )}
              </span>
              {!multi && on ? <Check className="h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" /> : null}
            </div>
          )
        })}
        {loading ? <div className="flex justify-center py-3"><Spinner size={18} /></div> : null}
        {error ? <button type="button" onClick={retry} className="w-full px-2.5 py-2 text-left text-sm text-red-600">{error.message}. Press to try again.</button> : null}
        {!loading && !searching && !error && !hasMore && !found.length ? <p className="px-2.5 py-2 text-sm text-slate-500">{typed ? `Nothing found for “${text.trim()}”.` : emptyText}</p> : null}
      </div>
      {onAll && found.length ? (
        <div className="flex shrink-0 justify-between border-t border-slate-100 px-1 pt-1.5">
          {/* Every row must be here to be picked: with more to load, scroll or search first. */}
          <button type="button" disabled={hasMore || loading || searching} title={hasMore ? "Scroll to the end of the list first" : undefined} onClick={() => onAll([...new Set([...picked, ...found.map((choice) => choice.id)])], found.map((choice) => choice.row))} className="rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent">Select all</button>
          <button type="button" onClick={() => onAll([], [])} className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100">Clear</button>
        </div>
      ) : null}
    </div>
  )
}

import { useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { ChevronDown, X } from "lucide-react"
import { LookupList } from "./LookupList.jsx"
import { LOOKUPS, useLookupPicked, useRememberRow } from "./lookups.js"
import { useFollowBox } from "./useFollowBox.js"

const NONE = []

/**
 * A dropdown with a search box whose rows load as it is scrolled (20 at a time).
 *   lookup: a list of lookups.js ("suppliers"), with params of its own; or path + labelOf for another API list;
 *           or options: [{ value, label }] for a list the page already holds
 *   value: the picked id ("" = none; multi: a list of ids) and onChange(value, row)
 *   row / onPick(row | null): in place of value / onChange, for a form that keeps the whole row
 *   required: the list has no empty choice; extra: rows before the list; hide(row): rows to leave out
 *   renderRow(row): a row's own look; buttonId: the id of the box (to focus it)
 */
export function PagedSelect({ label = null, ariaLabel = null, hint, error = "", className = "", buttonId, lookup = null, path = null, params = null, labelOf = null, noteOf = null, options = null, value, onChange, multi = false, row = null, onPick = null, required = false, disabled = false, extra = NONE, hide = null, renderRow = null, placeholder = "Choose…", emptyText }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const button = useRef(null)
  const panel = useRef(null)
  const place = useFollowBox(box, open, { room: 320 })
  const remember = useRememberRow()

  const base = lookup ? LOOKUPS[lookup] : path ? { path, labelOf, noteOf } : null
  const source = base && { ...base, params: { ...base.params, ...params } }
  const picked = onPick ? (row ? [String(row.id)] : NONE) : multi ? (value || NONE).map(String) : value === "" || value == null ? NONE : [String(value)]
  const fixed = [...extra, ...(options || NONE)]
  const fixedLabel = (item) => fixed.find((option) => String(option.value) === item)?.label
  const unknown = onPick ? NONE : picked.filter((item) => fixedLabel(item) === undefined)
  const rows = useLookupPicked(source, unknown)
  const nameOf = (item) => {
    if (onPick) return source.labelOf(row)
    const known = rows[unknown.indexOf(item)]
    return fixedLabel(item) ?? (known && source ? source.labelOf(known) : `#${item}`)
  }

  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (!box.current?.contains(event.target) && !panel.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [open])

  const closeToBox = () => {
    setOpen(false)
    button.current?.focus()
  }
  const pick = (choice, picks) => {
    if (onPick) {
      onPick(picks)
      return closeToBox()
    }
    if (source) remember(source, picks)
    if (multi) return onChange(picked.includes(choice) ? picked.filter((item) => item !== choice) : [...picked, choice], picks)
    onChange(choice ?? "", picks)
    return closeToBox()
  }
  const onKeyDown = (event) => {
    if (event.key === "Escape" && open) {
      // Close the list only, not the dialog around it.
      event.stopPropagation()
      closeToBox()
    } else if (event.key === "Tab" && open) {
      // The list is at the end of the page: go on from the box.
      closeToBox()
    } else if (!open && !disabled && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault()
      setOpen(true)
    }
  }

  const shown = !picked.length ? placeholder : multi && picked.length > 1 ? `${picked.length} selected` : nameOf(picked[0])
  const name = ariaLabel || label || "the list"
  return (
    <div className={`min-w-0 text-sm text-slate-700 ${className}`}>
      {label ? <span id={`${id}-label`} className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</span> : null}
      <div ref={box} className="relative" onKeyDown={onKeyDown}>
        <button
          ref={button}
          id={buttonId}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          {...(label ? { "aria-labelledby": `${id}-label ${id}-value` } : { "aria-label": `${name}: ${shown}` })}
          onClick={() => setOpen((current) => !current)}
          className={`flex h-10 w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 text-left text-sm text-slate-900 outline-none transition hover:border-brand-300 focus:border-brand-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60 ${error ? "border-rose-400" : "border-slate-300"}`}
        >
          <span id={`${id}-value`} className="truncate">{shown}</span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-brand-700 transition ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
        {open && place ? createPortal(
          <div ref={panel} style={place} className="fixed z-[80] flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white p-1 text-sm text-slate-700 shadow-[0_16px_32px_-12px_rgba(16,24,40,0.22)]">
            <LookupList
              id={id}
              label={name.replace(/ \*$/, "")}
              source={source}
              options={options}
              picked={picked}
              multi={multi}
              extra={extra}
              noneText={required || multi ? null : placeholder}
              hide={hide}
              renderRow={renderRow}
              emptyText={emptyText}
              className=""
              onPick={pick}
              onAll={multi ? (ids, list) => {
                if (source) list.forEach((entry) => remember(source, entry))
                onChange(ids)
              } : null}
            />
          </div>,
          document.body,
        ) : null}
      </div>
      {multi && picked.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {picked.map((item) => (
            <span key={item} className="inline-flex max-w-full items-center gap-1 rounded-md bg-brand-50 py-1 pl-2.5 pr-1 text-xs font-medium text-brand-800 ring-1 ring-inset ring-brand-300">
              <span className="truncate">{nameOf(item)}</span>
              <button type="button" aria-label={`Remove ${nameOf(item)}`} disabled={disabled} onClick={() => onChange(picked.filter((other) => other !== item))} className="rounded p-0.5 hover:bg-brand-100">
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      {error ? <span className="mt-1 block text-xs font-medium text-rose-700">{error}</span> : hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </div>
  )
}

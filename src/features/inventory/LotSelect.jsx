import { useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Check, ChevronDown } from "lucide-react"
import { formatDate } from "../../ui/format.js"
import { withUnit } from "../../ui/units.js"
import { useFollowBox } from "../../ui/useFollowBox.js"

const AUTO = { id: "", title: "Automatic", note: "Soonest expiry first" }

/**
 * Which stock entry (lot) a line is taken from: "" = automatic, the soonest expiry first.
 *   lots: the entries of the product at the branch, in the order the API gives them
 *   emptyText: what the box says when there is nothing to choose from
 */
export function LotSelect({ lots, value, unit, onChange, label, disabled = false, emptyText = "No stock entries" }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const box = useRef(null)
  const panel = useRef(null)
  const place = useFollowBox(box, open)
  const off = disabled || !lots.length

  const today = new Date().toLocaleDateString("en-CA")
  const choices = [
    AUTO,
    ...lots.map((lot, index) => ({
      id: String(lot.id),
      title: `Stock #${index + 1}`,
      left: withUnit(Number(lot.qty), unit),
      expired: Boolean(lot.expiry_date) && String(lot.expiry_date).slice(0, 10) < today,
      note: lot.expiry_date ? formatDate(lot.expiry_date) : "No expiry date",
    })),
  ]
  const picked = choices.find((row) => row.id === String(value)) || AUTO
  const noteOf = (row) => (row.expired ? `Expired ${row.note}` : row.left && row.note !== "No expiry date" ? `Expires ${row.note}` : row.note)

  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (!box.current?.contains(event.target) && !panel.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [open])
  useEffect(() => {
    if (open) panel.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" })
  }, [active, open])

  const show = () => {
    setActive(choices.indexOf(picked))
    setOpen(true)
  }
  const pick = (row) => {
    onChange(row.id)
    setOpen(false)
  }
  const onKeyDown = (event) => {
    if (event.key === "Escape" || event.key === "Tab") setOpen(false)
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      if (!open) show()
      else setActive(Math.max(0, Math.min(choices.length - 1, active + (event.key === "ArrowDown" ? 1 : -1))))
    } else if (event.key === "Enter" && open) {
      event.preventDefault()
      if (choices[active]) pick(choices[active])
    }
  }

  return (
    <div ref={box}>
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        aria-label={`${label}: ${off ? emptyText : `${picked.title}, ${noteOf(picked)}`}`}
        disabled={off}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        className="flex h-11 w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 text-left text-sm text-slate-900 outline-none transition hover:border-brand-300 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/25 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 disabled:hover:border-slate-300"
      >
        {off ? (
          <span className="truncate">{emptyText}</span>
        ) : (
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-medium">{picked.left ? `${picked.title} · ${picked.left}` : picked.title}</span>
            <span className={`block truncate text-xs ${picked.expired ? "text-rose-700" : "text-slate-600"}`}>{noteOf(picked)}</span>
          </span>
        )}
        <ChevronDown className={`h-4 w-4 shrink-0 transition ${off ? "text-slate-400" : "text-brand-700"} ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {place ? createPortal(
        <div
          ref={panel}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          style={{ ...place, minWidth: "min(17rem, calc(100vw - 2rem))" }}
          className="fixed z-[80] overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white p-1.5 text-sm text-slate-700 shadow-[0_16px_32px_-12px_rgba(16,24,40,0.22)]"
        >
          {choices.map((row, index) => (
            <div
              key={row.id}
              id={`${id}-${index}`}
              data-index={index}
              role="option"
              aria-selected={row === picked}
              onMouseEnter={() => setActive(index)}
              onClick={() => pick(row)}
              className={`flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 ${index === active ? "bg-slate-100" : ""}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-slate-900">{row.title}</span>
                <span className={`block text-xs ${row.expired ? "text-rose-700" : "text-slate-600"}`}>{noteOf(row)}</span>
              </span>
              {row.left ? <span className="shrink-0 text-right tabular-nums text-slate-900">{row.left} left</span> : null}
              <Check className={`h-4 w-4 shrink-0 text-brand-700 ${row === picked ? "" : "invisible"}`} aria-hidden="true" />
            </div>
          ))}
        </div>,
        document.body,
      ) : null}
    </div>
  )
}

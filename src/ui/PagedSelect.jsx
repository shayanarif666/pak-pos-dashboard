import { useEffect, useId, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useInfiniteQuery } from "@tanstack/react-query"
import { Check, ChevronDown } from "lucide-react"
import { apiGet, withQuery } from "../lib/http.js"
import { Spinner } from "./Spinner.jsx"

const PAGE = 20
const PANEL_ROOM = 300

/**
 * A dropdown over a long API list: 20 rows at first, 20 more each time the list is scrolled near its end.
 *   path, params: the list
 *   row / onPick(row | null): the picked row (null = the empty choice; required: the list has none)
 *   labelOf(row): its text in the closed box; renderRow(row): its line in the list
 */
export function PagedSelect({ label, hint, className = "", path, params = {}, row = null, required = false, onPick, labelOf, renderRow = labelOf, placeholder = "Choose…", emptyText = "Nothing here yet." }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState(null)
  const [active, setActive] = useState(0)
  const box = useRef(null)
  const list = useRef(null)
  const panel = useRef(null)
  const query = useInfiniteQuery({
    queryKey: ["api", path, "pages", params],
    queryFn: ({ pageParam }) => apiGet(withQuery(path, { ...params, page: pageParam, limit: PAGE }), { auth: true }),
    initialPageParam: 1,
    getNextPageParam: (last) => ((last.pagination?.page || 1) < (last.pagination?.total_pages || 1) ? last.pagination.page + 1 : undefined),
    enabled: open,
  })
  // A row added meanwhile moves the pages on by one: never list a row twice.
  const rows = [...new Map((query.data?.pages || []).flatMap((page) => page.data || []).map((item) => [item.id, item])).values()]
  const choices = required ? rows : [null, ...rows]

  const more = () => {
    if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage()
  }
  const onScroll = (event) => {
    const el = event.currentTarget
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) more()
  }

  useLayoutEffect(() => {
    if (!open) return undefined
    setActive(0)
    // The list lies over the page (a card or dialog would cut it off), so it follows its box.
    const follow = () => {
      const rect = box.current.getBoundingClientRect()
      const below = window.innerHeight - rect.bottom
      const up = below < PANEL_ROOM && rect.top > below
      setPlace({ left: rect.left, width: rect.width, maxHeight: Math.min(PANEL_ROOM, (up ? rect.top : below) - 14), ...(up ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }) })
    }
    follow()
    window.addEventListener("resize", follow)
    window.addEventListener("scroll", follow, true)
    return () => {
      window.removeEventListener("resize", follow)
      window.removeEventListener("scroll", follow, true)
    }
  }, [open])
  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (!box.current?.contains(event.target) && !panel.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [open])
  useEffect(() => {
    if (open) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" })
  }, [active, open, place === null])

  const pick = (choice) => {
    onPick(choice)
    setOpen(false)
  }
  const onKeyDown = (event) => {
    if (event.key === "Escape" && open) {
      // Close the list only, not the dialog around it.
      event.stopPropagation()
      setOpen(false)
    } else if (event.key === "Tab") {
      setOpen(false)
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      if (!open) return setOpen(true)
      const next = Math.max(0, Math.min(choices.length - 1, active + (event.key === "ArrowDown" ? 1 : -1)))
      if (next >= choices.length - 3) more()
      setActive(next)
    } else if (event.key === "Enter" && open) {
      event.preventDefault()
      if (choices[active] !== undefined) pick(choices[active])
    }
    return undefined
  }

  return (
    <div className={`text-sm text-slate-700 ${className}`}>
      <span id={`${id}-label`} className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</span>
      <div ref={box} className="relative" onKeyDown={onKeyDown}>
        <button
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={open ? `${id}-${active}` : undefined}
          aria-labelledby={`${id}-label ${id}-value`}
          onClick={() => setOpen((value) => !value)}
          className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 text-left text-sm text-slate-900 outline-none transition hover:border-brand-300 focus:border-brand-400"
        >
          <span id={`${id}-value`} className="truncate">{row ? labelOf(row) : placeholder}</span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-brand-700 transition ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
        {open && place ? createPortal(
          <div ref={panel} style={place} className="fixed z-[80] flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white text-sm text-slate-700 shadow-[0_16px_32px_-12px_rgba(16,24,40,0.22)]">
            <div ref={list} id={`${id}-list`} role="listbox" aria-labelledby={`${id}-label`} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
              {choices.map((choice, index) => {
                const selected = (choice?.id ?? null) === (row?.id ?? null)
                return (
                  <div
                    key={choice?.id ?? "none"}
                    id={`${id}-${index}`}
                    data-index={index}
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => pick(choice)}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-2 ${index === active ? "bg-slate-100" : ""}`}
                  >
                    <span className="min-w-0 flex-1">{choice ? renderRow(choice) : placeholder}</span>
                    {selected ? <Check className="h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" /> : null}
                  </div>
                )
              })}
              {query.isPending || query.isFetchingNextPage ? <div className="flex justify-center py-3"><Spinner size={18} /></div> : null}
              {query.error ? <button type="button" onClick={() => (rows.length ? query.fetchNextPage() : query.refetch())} className="w-full px-2.5 py-2 text-left text-red-600">{query.error.message}. Press to try again.</button> : null}
              {!query.isPending && !query.error && !rows.length ? <p className="px-2.5 py-2 text-slate-500">{emptyText}</p> : null}
            </div>
          </div>,
          document.body,
        ) : null}
      </div>
      {hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </div>
  )
}

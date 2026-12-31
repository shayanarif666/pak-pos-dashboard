import { useEffect, useRef } from "react"
import { Link } from "react-router-dom"
import { Lock } from "lucide-react"

/*
 * The way from one report to another, the dates and locations kept. A deep green panel on top of the report,
 * so it is never taken for a filter: the groups as a switch, and under it the reports of the open group as
 * folder tabs. The open tab has the colour of the white sheet below and runs into it: what is on the sheet
 * belongs to that tab. The greens are fixed (the brand scale turns light in the dark theme).
 */
export function ReportTabs({ groups, current, search, isLocked, onPick }) {
  const open = groups.find((group) => group.reports.some((row) => row.id === current)) || groups[0]
  const strip = useRef(null)
  // The open tab is brought to the middle of a strip that scrolls (the page itself does not move).
  useEffect(() => {
    const box = strip.current
    const tab = box?.querySelector('[aria-current="page"]')
    if (tab) box.scrollLeft = tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2
  }, [current])
  const focus = "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#86efac]"
  return (
    <nav aria-label="Reports" className="rounded-t-2xl bg-gradient-to-r from-[#14532d] to-[#15803d] pt-3 text-[#dcfce7] dark:from-[#0c2415] dark:to-[#14532d]">
      <div className="px-3 sm:px-4">
        <div role="group" aria-label="Report groups" className="grid grid-cols-4 gap-1 rounded-xl bg-[#052e16]/45 p-1 sm:inline-flex">
          {groups.map((group) => {
            const active = group === open
            const first = group.reports.find((row) => !isLocked(row.id)) || group.reports[0]
            return (
              <Link
                key={group.title}
                to={`/reports/${active ? current : first.id}${search}`}
                aria-current={active ? "true" : undefined}
                onClick={active ? undefined : onPick}
                className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg px-2 text-sm font-semibold transition-colors duration-150 sm:px-5 ${focus} ${active ? "bg-snow text-[#14532d] shadow-sm" : "hover:bg-snow/10 hover:text-[#ffffff]"}`}
              >
                <group.icon className="hidden h-4 w-4 sm:block" aria-hidden="true" />
                {group.title}
              </Link>
            )
          })}
        </div>
      </div>
      <div ref={strip} className="relative mt-3 flex gap-0.5 overflow-x-auto px-3 [scrollbar-width:none] sm:px-4 [&::-webkit-scrollbar]:hidden">
        {open.reports.map((row) => {
          const active = row.id === current
          return (
            <Link
              key={row.id}
              to={`/reports/${row.id}${search}`}
              aria-current={active ? "page" : undefined}
              onClick={onPick}
              className={`inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-lg px-3.5 text-[13px] transition-colors duration-150 ${focus} ${active ? "bg-white font-semibold text-slate-900" : "font-medium hover:bg-snow/10 hover:text-[#ffffff]"}`}
            >
              {row.label}
              {isLocked(row.id) ? <Lock className="h-3 w-3 shrink-0" aria-label="Not in your plan" /> : null}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

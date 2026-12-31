import { useEffect, useRef, useState } from "react"

/**
 * Links to the parts of a long form, kept under the top bar while the page scrolls; the part on screen is
 * marked. sections = [{ id, title }], each the id of a FormSection of the page.
 */
export function SectionLinks({ sections }) {
  const [current, setCurrent] = useState(sections[0]?.id)
  const strip = useRef(null)
  const ids = sections.map((section) => section.id).join(",")
  useEffect(() => {
    const read = () => {
      const line = window.innerHeight / 3
      const parts = ids.split(",").filter((id) => document.getElementById(id))
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      const passed = parts.filter((id) => document.getElementById(id).getBoundingClientRect().top <= line)
      setCurrent(atEnd ? parts.at(-1) : passed.at(-1) || parts[0])
    }
    read()
    window.addEventListener("scroll", read, { passive: true })
    return () => window.removeEventListener("scroll", read)
  }, [ids])
  useEffect(() => {
    const box = strip.current
    const link = box?.querySelector('[aria-current="true"]')
    if (link) box.scrollLeft = link.offsetLeft - (box.clientWidth - link.offsetWidth) / 2
  }, [current])
  return (
    <nav aria-label="Parts of this form" className="sticky top-[calc(var(--page-top,3.5rem)+0.5rem)] z-10 rounded-xl border border-slate-300 bg-white p-1 shadow-[0_4px_12px_rgba(16,24,40,0.08)]">
      <div ref={strip} className="relative flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {sections.map((section) => {
          const active = section.id === current
          return (
            <button
              key={section.id}
              type="button"
              aria-current={active ? "true" : undefined}
              onClick={() => document.getElementById(section.id)?.scrollIntoView({ block: "start", behavior: "smooth" })}
              className={`h-9 shrink-0 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors ${active ? "bg-brand-50 text-brand-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
            >
              {section.title}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

import { useEffect, useState } from "react"
import { Moon, Sun } from "lucide-react"

const KEY = "hysab-theme"
const isDark = () => document.documentElement.classList.contains("dark")

function apply(dark) {
  document.documentElement.classList.toggle("dark", dark)
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0f1713" : "#ffffff")
  window.dispatchEvent(new Event(KEY))
}

/** Light / dark switch (index.html sets the first theme). The choice is remembered in this browser. */
export function ThemeToggle({ className = "" }) {
  const [dark, setDark] = useState(isDark)

  // The phone header and the desktop bar each have one; other open tabs follow too.
  useEffect(() => {
    const sync = () => setDark(isDark())
    const onStorage = (event) => {
      if (event.key === KEY && event.newValue) apply(event.newValue === "dark")
    }
    window.addEventListener(KEY, sync)
    window.addEventListener("storage", onStorage)
    return () => {
      window.removeEventListener(KEY, sync)
      window.removeEventListener("storage", onStorage)
    }
  }, [])

  const toggle = () => {
    const next = !isDark()
    try {
      localStorage.setItem(KEY, next ? "dark" : "light")
    } catch {
      // Blocked storage: the theme still changes until the page is reloaded.
    }
    apply(next)
  }

  const Icon = dark ? Moon : Sun
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggle}
      className={`relative h-8 w-14 shrink-0 rounded-full border border-slate-200 bg-slate-100 transition-colors hover:border-slate-300 ${className}`}
    >
      <span className={`absolute left-[3px] top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[#e1a63f] text-[#3b2703] shadow-sm transition-transform duration-200 ${dark ? "translate-x-6" : ""}`}>
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    </button>
  )
}

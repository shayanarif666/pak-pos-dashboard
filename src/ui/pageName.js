import { useEffect, useSyncExternalStore } from "react"
import { useLocation } from "react-router-dom"

/*
 * The name of the open page ("Order 8BFAE7", "Sales summary"): its PageHeader says it, the top bar shows it
 * at the end of the breadcrumbs. Kept with its path, so the name of the page before is never shown.
 */
let current = { path: "", name: "" }
const listeners = new Set()
const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useSetPageName(name) {
  const { pathname } = useLocation()
  useEffect(() => {
    if (!name) return
    current = { path: pathname, name }
    listeners.forEach((listener) => listener())
  }, [pathname, name])
}

/** The name of the page at this path; "" until it is known. */
export function usePageName(pathname) {
  const page = useSyncExternalStore(subscribe, () => current)
  return page.path === pathname ? page.name : ""
}

import { useSyncExternalStore } from "react"

const QUERY = "(max-width: 767px)"
const watch = (onChange) => {
  const media = window.matchMedia(QUERY)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}

/** Is the window phone size (below Tailwind's md)? Kept up to date while it is resized. */
export const usePhone = () => useSyncExternalStore(watch, () => window.matchMedia(QUERY).matches)

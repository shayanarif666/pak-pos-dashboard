import { useLayoutEffect, useState } from "react"

/**
 * Where an open list goes: under its box (above it when there is more room there), as the style of a
 * position: fixed panel. Render that panel in document.body: a card or dialog around the box would cut it
 * off. It follows the box while the page scrolls. null = not open yet.
 *   room: the height it needs under the box; max: its greatest height
 */
export function useFollowBox(box, open, { room = 300, max = room } = {}) {
  const [place, setPlace] = useState(null)
  useLayoutEffect(() => {
    if (!open) return undefined
    const follow = () => {
      const rect = box.current.getBoundingClientRect()
      const below = window.innerHeight - rect.bottom
      const up = below < room && rect.top > below
      setPlace({ left: rect.left, width: rect.width, maxHeight: Math.min(max, (up ? rect.top : below) - 14), ...(up ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }) })
    }
    follow()
    window.addEventListener("resize", follow)
    window.addEventListener("scroll", follow, true)
    return () => {
      window.removeEventListener("resize", follow)
      window.removeEventListener("scroll", follow, true)
    }
  }, [box, open, room, max])
  return open ? place : null
}

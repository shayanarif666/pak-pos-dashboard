/**
 * One line of text as big as fits its box (max px, down to min px), so an amount is never cut:
 * the size follows the box's width and the number of letters. Below min the text wraps.
 */
export function FitText({ children, max = 22, min = 13, className = "" }) {
  const length = typeof children === "string" || typeof children === "number" ? String(children).length : 0
  // A letter is about 0.6 of the font size wide.
  const fontSize = length ? `clamp(${min}px, ${(100 / (length * 0.6)).toFixed(2)}cqi, ${max}px)` : `${max}px`
  return (
    <span className="@container block min-w-0">
      <span className={`block break-words ${className}`} style={{ fontSize }}>{children}</span>
    </span>
  )
}

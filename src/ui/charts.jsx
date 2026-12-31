import { useEffect, useRef, useState } from "react"
import { withSymbol } from "../lib/currency.js"

/*
 * Small SVG charts for the dashboard (no chart library): an area / line trend, a donut and a ranked
 * bar list. They size to their container's width and use the green theme.
 */

/** "Rs 2.78k" / "Rs 1.2M" — short amounts for chart labels, in the store's currency (symbol = false: the number alone). */
export function compactMoney(value, symbol = true) {
  const show = (text) => (symbol ? withSymbol(text) : text)
  const n = Number(value || 0)
  const abs = Math.abs(n)
  if (abs >= 1e6) return show(`${(n / 1e6).toFixed(abs >= 1e7 ? 1 : 2)}M`)
  if (abs >= 1e3) return show(`${(n / 1e3).toFixed(abs >= 1e4 ? 1 : 2)}k`)
  return show(n.toFixed(n % 1 ? 2 : 0))
}

/**
 * A trend: points = [{ label, value, hint? }]. The line and a soft fill under it, dots on hover,
 * four light grid lines and a few x labels (never crowded).
 */
/** The width of an element, kept up to date (for charts that draw at their real size). */
function useWidth(fallback = 640) {
  const ref = useRef(null)
  const [width, setWidth] = useState(fallback)
  useEffect(() => {
    if (!ref.current) return undefined
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

/** whole: the values are counts, so the axis has whole numbers only. */
export function AreaChart({ points, height = 220, whole = false, format = (value) => compactMoney(value) }) {
  const [hover, setHover] = useState(null)
  const [box, width] = useWidth()
  const pad = { top: 16, right: 16, bottom: 28, left: 44 }
  const values = points.map((point) => Number(point.value || 0))
  const max = Math.max(1, ...values)
  const top = whole ? Math.ceil(max / 4) * 4 : niceCeil(max)
  const x = (index) => pad.left + (points.length <= 1 ? (width - pad.left - pad.right) / 2 : (index * (width - pad.left - pad.right)) / (points.length - 1))
  const y = (value) => pad.top + (1 - value / top) * (height - pad.top - pad.bottom)
  const line = points.map((point, index) => `${index ? "L" : "M"}${x(index).toFixed(1)},${y(Number(point.value || 0)).toFixed(1)}`).join(" ")
  const area = points.length ? `${line} L${x(points.length - 1).toFixed(1)},${height - pad.bottom} L${x(0).toFixed(1)},${height - pad.bottom} Z` : ""
  const every = Math.max(1, Math.ceil(points.length / Math.max(3, Math.floor(width / 80))))
  const grid = [0, 0.25, 0.5, 0.75, 1].map((step) => top * step)
  return (
    <div ref={box} className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="block" role="img" aria-label="Trend chart" onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#16a34a" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#16a34a" stopOpacity="0" />
          </linearGradient>
        </defs>
        {grid.map((value) => (
          <g key={value}>
            <line x1={pad.left} x2={width - pad.right} y1={y(value)} y2={y(value)} stroke="var(--chart-grid)" strokeWidth="1" />
            <text x={pad.left - 8} y={y(value) + 4} textAnchor="end" fontSize="11" fill="var(--chart-axis)">{compactMoney(value, false)}</text>
          </g>
        ))}
        {area ? <path d={area} fill="url(#area-fill)" /> : null}
        {line ? <path d={line} fill="none" stroke="#16a34a" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" /> : null}
        {points.map((point, index) => (
          <g key={`${point.label}-${index}`}>
            <rect x={x(index) - (width - pad.left - pad.right) / Math.max(1, points.length) / 2} y={pad.top} width={(width - pad.left - pad.right) / Math.max(1, points.length)} height={height - pad.top - pad.bottom} fill="transparent" onMouseEnter={() => setHover(index)} />
            {hover === index || points.length <= 14 ? (
              <circle cx={x(index)} cy={y(Number(point.value || 0))} r={hover === index ? 4.5 : 3} fill="var(--ui-surface)" stroke="#16a34a" strokeWidth="2" pointerEvents="none" />
            ) : null}
            {(index % every === 0 && points.length - 1 - index > every / 2) || index === points.length - 1 ? (
              <text x={x(index)} y={height - 8} textAnchor={index === 0 && points.length > 1 ? "start" : index === points.length - 1 && points.length > 1 ? "end" : "middle"} fontSize="11" fill="var(--chart-label)">{point.label}</text>
            ) : null}
          </g>
        ))}
        {hover != null ? <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={height - pad.bottom} stroke="var(--chart-cursor)" strokeDasharray="3 3" pointerEvents="none" /> : null}
      </svg>
      {hover != null && points[hover] ? (
        <div className="pointer-events-none absolute top-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-sm" style={{ left: `${Math.min(80, Math.max(0, (x(hover) / width) * 100 - 8))}%` }}>
          <p className="font-medium text-slate-900">{points[hover].hint || points[hover].label}</p>
          <p className="tabular-nums text-slate-600">{format(points[hover].value)}</p>
        </div>
      ) : null}
    </div>
  )
}

function niceCeil(value) {
  if (value <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 2.5, 5, 10].find((m) => m * power >= value) || 10
  return step * power
}

// Categorical hues in a fixed order (validated: lightness band, chroma, colour-blind separation, 3:1 on white).
// Red is kept for status (short / loss), never a series.
export const CHART_COLORS = ["#16a34a", "#2563eb", "#d97706", "#0d9488", "#7c3aed", "#db2777", "#0284c7"]

/** The figure in the middle of a donut, small enough to stay inside the ring. */
export function CenterText({ children, size = 168, thickness = 22, max = 18 }) {
  const room = size - 2 * thickness - 16
  const fontSize = Math.max(10, Math.min(max, room / (Math.max(1, String(children).length) * 0.6)))
  return <span className="whitespace-nowrap font-semibold tabular-nums leading-6 text-slate-900" style={{ fontSize }}>{children}</span>
}

/** A donut: slices = [{ label, value, color? }]; the centre shows `center` (two lines). */
export function Donut({ slices, size = 168, thickness = 22, center = null, format = (value) => String(value) }) {
  const [hover, setHover] = useState(null)
  const total = slices.reduce((sum, slice) => sum + Math.max(0, Number(slice.value || 0)), 0)
  const r = (size - thickness) / 2
  const c = 2 * Math.PI * r
  let offset = 0
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label="Share chart" className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--chart-track)" strokeWidth={thickness} />
        {total > 0
          ? slices.map((slice, index) => {
              const part = Math.max(0, Number(slice.value || 0)) / total
              const dash = part * c
              const node = (
                <circle
                  key={slice.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={slice.color || CHART_COLORS[index % CHART_COLORS.length]}
                  strokeWidth={thickness}
                  strokeDasharray={`${Math.max(0, dash - 1.5)} ${c - Math.max(0, dash - 1.5)}`}
                  strokeDashoffset={-offset}
                  onMouseEnter={() => setHover(index)}
                  onMouseLeave={() => setHover(null)}
                  style={{ cursor: "default", opacity: hover == null || hover === index ? 1 : 0.45 }}
                />
              )
              offset += dash
              return node
            })
          : null}
      </svg>
      {hover != null && slices[hover] ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <span className="max-w-full truncate text-xs font-medium text-slate-600">{slices[hover].label}</span>
          <CenterText size={size} thickness={thickness}>{format(slices[hover].value)}</CenterText>
          <span className="text-[11px] tabular-nums text-slate-500">{total ? Math.round((Number(slices[hover].value || 0) / total) * 100) : 0}%</span>
        </div>
      ) : center ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{center}</div>
      ) : null}
    </div>
  )
}

/** The legend of a donut: a colour swatch, the name and its value / share (text stays in ink colours). */
export function DonutLegend({ slices, format = (value) => String(value) }) {
  const total = slices.reduce((sum, slice) => sum + Math.max(0, Number(slice.value || 0)), 0)
  return (
    <ul className="w-full min-w-0 space-y-2">
      {slices.map((slice, index) => (
        <li key={slice.label} className="flex items-center gap-2 text-sm">
          <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: slice.color || CHART_COLORS[index % CHART_COLORS.length] }} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-slate-700" title={slice.label}>{slice.label}</span>
          <span className="font-medium tabular-nums text-slate-900">{format(slice.value)}</span>
          <span className="w-10 text-right text-xs tabular-nums text-slate-500">{total ? Math.round((Number(slice.value || 0) / total) * 100) : 0}%</span>
        </li>
      ))}
    </ul>
  )
}

/** Ranked bars: rows = [{ label, value, valueText, sub? }] — the longest bar is the top value. */
export function BarList({ rows }) {
  const max = Math.max(1, ...rows.map((row) => Number(row.value || 0)))
  return (
    <ul className="space-y-3.5">
      {rows.map((row) => (
        <li key={row.label} title={`${row.label}: ${row.valueText}${row.sub ? ` · ${row.sub}` : ""}`}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium text-slate-800">{row.label}</span>
            <span className="shrink-0 tabular-nums text-slate-900">
              <span className="font-semibold">{row.valueText}</span>
              {row.sub ? <span className="ml-1 text-xs text-slate-500">{row.sub}</span> : null}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-slate-100">
            <div className="h-1.5 rounded-full" style={{ width: Number(row.value) ? `${Math.max(3, (Number(row.value) / max) * 100)}%` : 0, background: row.color || "#16a34a" }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

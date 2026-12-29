import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { AlarmClock, CalendarClock, ShieldAlert, ShieldCheck } from "lucide-react"
import { useApiOne } from "../lib/apiList.js"

/*
 * The license countdown across the very top of the dashboard (above the sidebar and the top bar): how long
 * the store's license has left (GET /licenses/current), ticking every second. Green while there is time,
 * amber in the last 7 days, red on the last day and once it has run out (with Renew for the store admin).
 * The line along its bottom edge is the part of the license period that is left.
 */

export const LICENSE_BAR_HEIGHT = "h-10"

/** The store's license for the bar; null while it loads, when there is none, or for a user without a store. */
export function useStoreLicense(enabled) {
  const query = useApiOne("/api/v1/licenses/current", {}, { enabled })
  return enabled ? query.data?.data || null : null
}

/** The time left until `expires`, re-read every second. */
function useCountdown(expires) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const left = Math.max(0, Math.floor((new Date(expires).getTime() - now) / 1000))
  return { left, days: Math.floor(left / 86400), hours: Math.floor((left % 86400) / 3600), minutes: Math.floor((left % 3600) / 60), seconds: left % 60 }
}

const pad = (value) => String(value).padStart(2, "0")

/*
 * The bar's colours. Light: a solid, deep gradient with white tiles. Dark: a near-black tint with glowing
 * digits, so it belongs to the dark page. Fixed hex values: the brand / amber / rose scales turn light in dark.
 */
const TONES = {
  ok: {
    bar: "from-[#14532d] via-[#15803d] to-[#14532d] dark:from-[#06130c] dark:via-[#0e3620] dark:to-[#06130c] dark:border-[#1c4630]",
    tile: "text-[#166534] dark:border-[#4ade80]/30 dark:bg-[#4ade80]/10 dark:text-[#86efac] dark:shadow-[0_0_12px_rgba(74,222,128,0.18)]",
    accent: "text-[#bbf7d0] dark:text-[#4ade80]",
    line: "bg-[#86efac] dark:bg-[#4ade80] dark:shadow-[0_0_8px_#4ade80]",
  },
  warn: {
    bar: "from-[#78350f] via-[#b45309] to-[#78350f] dark:from-[#150d03] dark:via-[#452a07] dark:to-[#150d03] dark:border-[#594210]",
    tile: "text-[#92400e] dark:border-[#fbbf24]/30 dark:bg-[#fbbf24]/10 dark:text-[#fcd34d] dark:shadow-[0_0_12px_rgba(251,191,36,0.18)]",
    accent: "text-[#fde68a] dark:text-[#fbbf24]",
    line: "bg-[#fcd34d] dark:bg-[#fbbf24] dark:shadow-[0_0_8px_#fbbf24]",
  },
  danger: {
    bar: "from-[#881337] via-[#be123c] to-[#881337] dark:from-[#17060b] dark:via-[#4c0f20] dark:to-[#17060b] dark:border-[#58242b]",
    tile: "text-[#9f1239] dark:border-[#fb7185]/30 dark:bg-[#fb7185]/10 dark:text-[#fda4af] dark:shadow-[0_0_12px_rgba(251,113,133,0.2)]",
    accent: "text-[#fecdd3] dark:text-[#fb7185]",
    line: "bg-[#fda4af] dark:bg-[#fb7185] dark:shadow-[0_0_8px_#fb7185]",
  },
}

/** One unit of the clock: the number in a tile (it slides in when it changes) and its name beside it. */
function Unit({ value, label, short, tone }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-flex h-7 min-w-8 items-center justify-center overflow-hidden rounded-md border border-transparent bg-snow px-1.5 text-[15px] font-bold tabular-nums shadow-sm ${tone.tile}`}>
        <span key={value} className="license-tick">{value}</span>
      </span>
      <span className="text-xs font-medium text-white/85">
        <span className="sm:hidden">{short}</span>
        <span className="hidden sm:inline">{label}</span>
      </span>
    </span>
  )
}

/** How much of the license period is left, 0-100; null without a start date. */
function percentLeft(license, left) {
  const total = (new Date(license.expires_at).getTime() - new Date(license.starts_at || NaN).getTime()) / 1000
  return total > 0 ? Math.min(100, (left / total) * 100) : null
}

export function LicenseBar({ license, isAdmin }) {
  const clock = useCountdown(license.expires_at)
  const expired = clock.left === 0
  const state = expired || clock.left <= 86400 ? "danger" : clock.days < 7 ? "warn" : "ok"
  const tone = TONES[state]
  const Icon = state === "ok" ? ShieldCheck : state === "warn" ? AlarmClock : ShieldAlert
  const renew = isAdmin && state !== "ok"
  const percent = percentLeft(license, clock.left)
  const ends = new Date(license.expires_at).toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
  return (
    <div
      role="status"
      aria-live="off"
      className={`fixed inset-x-0 top-0 z-40 flex ${LICENSE_BAR_HEIGHT} items-center justify-center overflow-hidden border-b border-transparent bg-gradient-to-r px-3 text-white sm:px-5 ${tone.bar}`}
    >
      <span className="license-shine" aria-hidden="true" />
      <span className="relative flex items-center gap-2.5 text-sm">
        <Icon className={`h-[18px] w-[18px] shrink-0 ${tone.accent} ${state === "ok" ? "" : "motion-safe:animate-pulse"}`} aria-hidden="true" />
        {expired ? (
          <span className="font-semibold">License expired<span className="hidden sm:inline"> on {ends}</span></span>
        ) : (
          <>
            <span className="hidden whitespace-nowrap font-semibold md:inline">License expires in</span>
            <span className="flex items-center gap-2 sm:gap-3" aria-label={`License expires in ${clock.days} days ${clock.hours} hours ${clock.minutes} minutes ${clock.seconds} seconds`}>
              <Unit value={clock.days} label={clock.days === 1 ? "day" : "days"} short="d" tone={tone} />
              <Unit value={pad(clock.hours)} label="hrs" short="h" tone={tone} />
              <Unit value={pad(clock.minutes)} label="min" short="m" tone={tone} />
              <Unit value={pad(clock.seconds)} label="sec" short="s" tone={tone} />
            </span>
          </>
        )}
      </span>
      {/* On a phone Renew takes its own space beside the clock; from md the clock stays in the middle. */}
      <span className={`${renew ? "relative ml-auto md:absolute" : "absolute"} inset-y-0 right-0 flex items-center gap-3 text-xs md:right-5`}>
        {expired ? null : (
          <span className="hidden items-center gap-1.5 font-medium text-white/85 lg:flex">
            <CalendarClock className={`h-4 w-4 ${tone.accent}`} aria-hidden="true" />
            Ends {ends}
          </span>
        )}
        {renew ? (
          <Link to="/billing" className="rounded-md bg-snow px-2.5 py-1 text-xs font-semibold text-[#0f172a] shadow-sm transition hover:bg-snow/90">
            Renew
          </Link>
        ) : null}
      </span>
      {percent === null ? null : (
        <span className="absolute inset-x-0 bottom-0 h-[3px] bg-black/20 dark:bg-white/5" aria-hidden="true">
          <span className={`block h-full rounded-r-full transition-[width] duration-1000 ${tone.line}`} style={{ width: `${percent}%` }} />
        </span>
      )}
    </div>
  )
}

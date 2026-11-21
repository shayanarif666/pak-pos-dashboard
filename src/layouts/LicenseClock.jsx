import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { AlarmClock, ShieldAlert, ShieldCheck } from "lucide-react"
import { useApiOne } from "../lib/apiList.js"

/*
 * The license countdown across the very top of the dashboard (above the sidebar and the top bar): how long
 * the store's license has left (GET /licenses/current), ticking every second. Green while there is time,
 * amber in the last 7 days, red on the last day and once it has run out (with Renew for the store admin).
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

/** One unit of the clock: the number in a tile, its name under it (hidden on small screens). */
function Unit({ value, label, short, wide = false }) {
  return (
    <span className="flex items-baseline gap-1">
      <span className={`inline-flex h-6 ${wide ? "min-w-[2.25rem]" : "min-w-[1.75rem]"} items-center justify-center rounded-md bg-white/15 px-1.5 font-mono text-[13px] font-semibold tabular-nums ring-1 ring-inset ring-white/20`}>
        {value}
      </span>
      <span className="text-[11px] font-medium uppercase tracking-wide text-white/70">
        <span className="sm:hidden">{short}</span>
        <span className="hidden sm:inline">{label}</span>
      </span>
    </span>
  )
}

export function LicenseBar({ license, isAdmin }) {
  const clock = useCountdown(license.expires_at)
  const expired = clock.left === 0
  const tone = expired || clock.left <= 86400 ? "danger" : clock.days < 7 ? "warn" : "ok"
  const palette = {
    ok: "from-brand-800 via-brand-700 to-brand-600",
    warn: "from-amber-700 via-amber-600 to-amber-500",
    danger: "from-rose-800 via-rose-700 to-rose-600",
  }[tone]
  const Icon = tone === "ok" ? ShieldCheck : tone === "warn" ? AlarmClock : ShieldAlert
  const ends = new Date(license.expires_at).toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
  return (
    <div
      role="status"
      aria-live="off"
      className={`fixed inset-x-0 top-0 z-40 flex ${LICENSE_BAR_HEIGHT} items-center gap-3 bg-gradient-to-r ${palette} px-3 text-white shadow-[0_1px_0_rgba(0,0,0,0.08)] sm:px-5`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/15">
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <span className="hidden truncate text-sm font-medium md:inline">
          {license.plan?.name ? `${license.plan.name} license` : "License"}
          <span className="text-white/70"> · {license.status}</span>
        </span>
      </span>
      <span className="flex flex-1 items-center justify-center gap-2 text-sm">
        {expired ? (
          <span className="font-semibold">License expired on {ends}</span>
        ) : (
          <>
            <span className="hidden whitespace-nowrap text-white/80 sm:inline">Expires in</span>
            <span className="flex items-center gap-1.5 sm:gap-2" aria-label={`${clock.days} days ${clock.hours} hours ${clock.minutes} minutes ${clock.seconds} seconds left`}>
              <Unit value={clock.days} label={clock.days === 1 ? "day" : "days"} short="d" wide />
              <Unit value={pad(clock.hours)} label="hrs" short="h" />
              <Unit value={pad(clock.minutes)} label="min" short="m" />
              <Unit value={pad(clock.seconds)} label="sec" short="s" />
            </span>
          </>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-3 text-xs">
        <span className="hidden text-white/75 lg:inline">Ends {ends}</span>
        {isAdmin && tone !== "ok" ? (
          <Link to="/billing" className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 shadow-sm hover:bg-white/90">
            Renew
          </Link>
        ) : null}
      </span>
    </div>
  )
}

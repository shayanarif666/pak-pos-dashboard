/*
 * Real-time sync for the dashboard: a Socket.IO connection to the API (path /socket.io, the signed-in
 * user's access token). Every "sync" event marks the cached data it touches as stale, so the page on
 * screen refetches by itself (React Query refetches only the queries in use; the others reload when
 * their page opens). "kicked" signs the user out. The dashboard never reads GET /sync/events: after a
 * reconnect it simply refreshes the open page, since it keeps no local copy of its own.
 */
import { useEffect } from "react"
import { io } from "socket.io-client"
import { API_BASE_URL } from "./config.js"
import { AUTH_EXPIRED_EVENT, LICENSE_BLOCKED_EVENT, refreshAccessToken } from "./http.js"
import { clearSession, getAccessToken } from "./session.js"
import { queryClient } from "./query.js"

/** Why the user was signed out (shown once on the login page). */
export const SIGNED_OUT_REASON_KEY = "dashboard.signedOutReason"

// Wait this long after the last event of a burst, then refresh once.
const DEBOUNCE_MS = 800
// Reports are heavy: at most one refresh per this interval while sales keep coming in.
const REPORTS_EVERY_MS = 10000

const API = (...paths) => paths.map((path) => `/api/v1/${path}`)
const REPORTS = { roots: [["reports"], ["reporting"]], api: API("reporting", "transactions") }

/**
 * What each event makes stale: query-key roots (the feature hooks) and API paths (useApiList /
 * useApiOne keys ["api", path, params], matched by path prefix). reports: also the reports.
 */
const EVENT_QUERIES = {
  "products.changed": { roots: [["catalog"], ["inventory"]], api: API("products", "product-stocks", "stock-movements") },
  "stock.changed": { roots: [["catalog"], ["inventory"]], api: API("products", "product-stocks", "stock-movements", "stock-transfers"), reports: true },
  "discounts.changed": { roots: [["discounts"], ["catalog"]], api: API("discounts", "bulk-discounts", "bundle-discounts", "order-discounts", "products") },
  "categories.changed": { roots: [["catalog"]], api: API("categories", "products") },
  "taxes.changed": { roots: [["store-taxes"], ["catalog"]], api: API("taxes", "products") },
  "surcharges.changed": { roots: [["payment-surcharges"]], api: API("payment-surcharges") },
  "customers.changed": { roots: [["customers"]], api: API("customers") },
  "suppliers.changed": { roots: [["inventory"]], api: API("suppliers") },
  "locations.changed": { roots: [["people"], ["catalog", "locations"]], api: API("locations") },
  "store.settings.changed": { roots: [["settings"], ["tax-rates"]], api: API("stores", "currency", "tax-rates") },
  "orders.changed": { roots: [["orders"], ["lists"], ["customers"]], api: API("orders", "transactions", "customers", "cash-movements"), reports: true },
  "refunds.changed": { roots: [["orders"], ["lists"]], api: API("orders", "transactions", "cash-movements"), reports: true },
  "batches.changed": { roots: [["lists"]], api: API("batches", "cash-movements"), reports: true },
  "sessions.changed": { roots: [["operations"], ["lists"]], api: API("staff-sessions", "staff") },
  "cash_movements.changed": { roots: [["lists"]], api: API("cash-movements", "batches"), reports: true },
  "staff.changed": { roots: [["operations"], ["people"]], api: API("staff") },
  "devices.changed": { roots: [["people"]], api: API("devices") },
  "license.changed": { roots: [["store-billing"]], api: API("licenses", "billings", "reporting") },
}

// license.changed status → the code the license dialog knows (the same one the API's 403 gives).
const LICENSE_BLOCK = { expired: "LICENSE_EXPIRED", suspended: "LICENSE_SUSPENDED", revoked: "LICENSE_SUSPENDED" }

const startsWith = (key, root) => root.every((part, index) => key[index] === part)
const matchesApi = (key, paths) => key[0] === "api" && typeof key[1] === "string" && paths.some((path) => key[1].startsWith(path))

function invalidate({ roots = [], api = [] }) {
  if (!roots.length && !api.length) return
  queryClient.invalidateQueries({ predicate: (query) => roots.some((root) => startsWith(query.queryKey, root)) || matchesApi(query.queryKey, api) })
}

/** Collects events for a moment and refreshes each kind of data once. */
function makeRefresher() {
  let pending = { roots: [], api: [], reports: false, all: false }
  let timer = null
  let reportsAt = 0
  let reportsTimer = null

  function refreshReports() {
    reportsAt = Date.now()
    invalidate(REPORTS)
  }
  function flush() {
    timer = null
    const batch = pending
    pending = { roots: [], api: [], reports: false, all: false }
    if (batch.all) {
      queryClient.invalidateQueries()
      reportsAt = Date.now()
      return
    }
    invalidate(batch)
    if (!batch.reports) return
    const wait = REPORTS_EVERY_MS - (Date.now() - reportsAt)
    if (wait <= 0) refreshReports()
    else if (!reportsTimer) {
      reportsTimer = setTimeout(() => {
        reportsTimer = null
        refreshReports()
      }, wait)
    }
  }
  return {
    add(type) {
      const spec = EVENT_QUERIES[type]
      // store.reset, or a type this dashboard does not know yet: refresh everything.
      if (!spec) pending.all = true
      else {
        pending.roots.push(...spec.roots)
        pending.api.push(...spec.api)
        pending.reports ||= Boolean(spec.reports)
      }
      clearTimeout(timer)
      timer = setTimeout(flush, DEBOUNCE_MS)
    },
    all() {
      pending.all = true
      clearTimeout(timer)
      timer = setTimeout(flush, DEBOUNCE_MS)
    },
    stop() {
      clearTimeout(timer)
      clearTimeout(reportsTimer)
    },
  }
}

function signOutKicked(reason) {
  try {
    // "Signed out" = this browser's own sign out (the tabs share one session): nothing to explain.
    if (reason && reason !== "Signed out") sessionStorage.setItem(SIGNED_OUT_REASON_KEY, reason)
  } catch {
    // Blocked storage: the user is still signed out, only without the reason.
  }
  clearSession()
  window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
}

/**
 * Opens the connection and keeps the cached data fresh; returns stop(). baseUrl: the API root.
 * (The hook below is what the app uses; this is the part without React.)
 */
export function startRealtimeSync(baseUrl = API_BASE_URL) {
  const refresher = makeRefresher()
  const socket = io(baseUrl, {
    path: "/socket.io",
    transports: ["websocket"],
    // Read on every (re)connect, so a refreshed token is used.
    auth: (cb) => cb({ token: getAccessToken() }),
  })
  let connectedBefore = false
  let refreshing = false
  let retriedAt = 0

  socket.on("hello", () => {
    // A reconnect: events may have been missed meanwhile, so refresh the open page once.
    if (connectedBefore) refresher.all()
    connectedBefore = true
  })
  socket.on("sync", (event) => {
    if (event?.type === "license.changed") {
      const code = LICENSE_BLOCK[event.data?.status]
      if (code) {
        window.dispatchEvent(
          new CustomEvent(LICENSE_BLOCKED_EVENT, {
            detail: { code, message: `The store license is ${event.data.status}. Contact the store admin or support.` },
          })
        )
      }
    }
    refresher.add(event?.type)
  })
  socket.on("kicked", ({ reason } = {}) => {
    // The server closes the connection; it must not come back until a new sign-in.
    socket.io.opts.reconnection = false
    socket.disconnect()
    signOutKicked(reason)
  })
  socket.on("connect_error", async (err) => {
    const status = err?.data?.status
    // 401: the access token expired. Get a new one and try once more; no token = signed out by the API calls.
    // At most once a minute, so a revoked session does not loop.
    if (status === 401 && !refreshing && Date.now() - retriedAt > 60000) {
      refreshing = true
      retriedAt = Date.now()
      const token = await refreshAccessToken()
      refreshing = false
      if (token) socket.connect()
    }
    // 403 / 404: refused (license, role); the page's own API calls show why. Network errors: the client retries.
  })

  const stop = () => {
    refresher.stop()
    socket.removeAllListeners()
    socket.disconnect()
  }
  stop.socket = socket
  return stop
}

/**
 * Keeps the dashboard live while a store user is signed in (enabled). One connection per tab;
 * it closes on sign out.
 */
export function useRealtimeSync(enabled, userId) {
  useEffect(() => {
    if (!enabled || !userId || !API_BASE_URL) return undefined
    return startRealtimeSync()
  }, [enabled, userId])
}

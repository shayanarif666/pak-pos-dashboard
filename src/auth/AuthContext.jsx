import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { getMe, loginRequest, logoutRequest } from "../api/auth.js"
import { clearSession, readSession, writeSession } from "../lib/session.js"
import { ApiError, AUTH_EXPIRED_EVENT, LICENSE_BLOCKED_EVENT, isUnreachable } from "../lib/http.js"
import { queryClient } from "../lib/query.js"
import { LicenseBlockedDialog } from "./LicenseBlockedDialog.jsx"
import { isDashboardRole, rejectedRoleMessage } from "./roles.js"

const AuthContext = createContext(null)
const RETRY_MS = 8000

function sessionFromPayload(data) {
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    user: data.user,
    store: data.store ?? null,
    location: data.location ?? null,
    locations: data.locations ?? null,
  }
}

function assertDashboardUser(user) {
  if (!user || !isDashboardRole(user.role)) {
    clearSession()
    throw new ApiError(rejectedRoleMessage(user?.role), { status: 403, body: { user } })
  }
}

export function AuthProvider({ children }) {
  const stored = readSession()
  const [ready, setReady] = useState(!stored?.access_token)
  const [session, setSession] = useState(stored)
  // Expired / suspended store license: a blocking alert whose only button signs the user out.
  const [licenseBlock, setLicenseBlock] = useState(null)
  // The page was opened while the server could not be reached: the saved session is used until it can.
  const [offline, setOffline] = useState(false)

  const applySession = useCallback((data) => {
    const next = writeSession(sessionFromPayload(data))
    setSession(next)
    return next
  }, [])

  const signOut = useCallback(async () => {
    try {
      await logoutRequest()
    } finally {
      clearSession()
      setSession(null)
    }
  }, [])

  const signIn = useCallback(
    async (body) => {
      const json = await loginRequest(body)
      const data = json.data
      assertDashboardUser(data?.user)
      return applySession(data)
    },
    [applySession]
  )

  /** Reads the signed-in user and store again, so the header and sidebar show an edit at once. */
  const refreshSession = useCallback(async () => {
    const json = await getMe()
    // Signed out meanwhile: do not bring the session back.
    if (!readSession()) return
    const { user, store = null, location = null, locations = null } = json.data || {}
    if (user) setSession(writeSession({ user, store, location, locations }))
  }, [])

  /** Checks the saved session with the API and saves what it says now. */
  const restoreSession = useCallback(async () => {
    const json = await getMe()
    // Read again: the request may have renewed the tokens. Gone = signed out meanwhile.
    const saved = readSession()
    if (!saved) return
    const { user, store = null, location = null, locations = null } = json.data || {}
    assertDashboardUser(user)
    applySession({ ...saved, user, store, location, locations })
  }, [applySession])

  useEffect(() => {
    let cancelled = false
    const current = readSession()
    if (!current?.access_token) {
      setReady(true)
      return
    }
    if (current.user && !isDashboardRole(current.user.role)) {
      clearSession()
      setSession(null)
      setReady(true)
      return
    }

    restoreSession()
      .catch((error) => {
        if (cancelled) return
        if (current.user && isUnreachable(error)) {
          setOffline(true)
          return
        }
        clearSession()
        setSession(null)
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })

    return () => {
      cancelled = true
    }
  }, [restoreSession])

  // Try again every few seconds, and at once when the internet is back.
  useEffect(() => {
    if (!offline) return undefined
    let busy = false
    const retry = async () => {
      if (busy) return
      busy = true
      try {
        await restoreSession()
        setOffline(false)
        queryClient.invalidateQueries()
      } catch (error) {
        if (!isUnreachable(error)) {
          setOffline(false)
          clearSession()
          setSession(null)
        }
      } finally {
        busy = false
      }
    }
    const timer = window.setInterval(retry, RETRY_MS)
    window.addEventListener("online", retry)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("online", retry)
    }
  }, [offline, restoreSession])

  useEffect(() => {
    function onExpired() {
      clearSession()
      setSession(null)
    }
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired)
  }, [])

  useEffect(() => {
    function onLicenseBlocked(event) {
      setLicenseBlock((current) => current || event.detail)
    }
    window.addEventListener(LICENSE_BLOCKED_EVENT, onLicenseBlocked)
    return () => window.removeEventListener(LICENSE_BLOCKED_EVENT, onLicenseBlocked)
  }, [])

  const acknowledgeLicenseBlock = useCallback(async () => {
    setLicenseBlock(null)
    await signOut()
  }, [signOut])

  const value = useMemo(
    () => ({
      ready,
      session,
      user: session?.user ?? null,
      store: session?.store ?? null,
      location: session?.location ?? null,
      locations: session?.locations ?? null,
      signIn,
      signOut,
      refreshSession,
    }),
    [ready, session, signIn, signOut, refreshSession]
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
      {offline && session ? (
        <p role="status" className="fixed inset-x-4 bottom-4 z-[70] mx-auto max-w-lg rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm font-medium text-amber-900 shadow-lg">
          Cannot reach the server. You are still signed in; trying again…
        </p>
      ) : null}
      <LicenseBlockedDialog block={licenseBlock} onConfirm={acknowledgeLicenseBlock} />
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider")
  return ctx
}

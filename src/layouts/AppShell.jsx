import { Fragment, useEffect, useMemo, useRef, useState } from "react"
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import { ChevronLeft, ChevronRight, CornerDownLeft, LogOut, Menu, Search, ShieldCheck, Store, X } from "lucide-react"
import { useAuth } from "../auth/AuthContext.jsx"
import { ROLE_LABEL, isStoreStaff } from "../auth/roles.js"
import { ErrorBoundary } from "../ui/ErrorBoundary.jsx"
import { useApiOne } from "../lib/apiList.js"
import { flattenNavItems, isNavItemActive, navForRole, placeOfPath } from "../nav/nav.js"
import { usePageName } from "../ui/pageName.js"
import { DashboardLocationProvider } from "../features/scope/DashboardLocation.jsx"
import { LicenseBar, isLicenseEnding, useStoreLicense } from "./LicenseClock.jsx"
import { useRealtimeSync } from "../lib/realtime.js"
import { setStoreCurrency } from "../lib/currency.js"
import { PageLoader } from "../ui/Spinner.jsx"
import { Logo, LogoMark } from "../ui/Logo.jsx"
import { ThemeToggle } from "../ui/ThemeToggle.jsx"

const SIGN_OUT_DELAY_MS = 900
const PRODUCT = "HysabPOS"
// Laptop / desktop: the sidebar can fold to icons only. The choice is remembered in this browser.
const COLLAPSE_KEY = "dashboard.sidebarCollapsed"
function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1"
  } catch {
    return false
  }
}
function saveCollapsed(value) {
  try {
    localStorage.setItem(COLLAPSE_KEY, value ? "1" : "0")
  } catch {
    // Private window / blocked storage: it just does not stay folded after a reload.
  }
}

function initialsOf(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return "?"
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase()
}

function Avatar({ name, size = "h-8 w-8 text-xs" }) {
  return <span className={`flex shrink-0 items-center justify-center rounded-full bg-brand-700 font-semibold text-white ${size}`}>{initialsOf(name)}</span>
}

/** The store's plan name (store staff only): from GET /reporting, which every store page can read. */
function usePlanName() {
  const { user } = useAuth()
  const overview = useApiOne("/api/v1/reporting", {}, { enabled: isStoreStaff(user?.role) })
  return overview.data?.data?.plan?.name || null
}

/** Top of the sidebar: the HysabPOS logo (the mark alone when folded). */
function BrandLogo({ collapsed }) {
  return (
    <div className={["flex items-center border-b border-slate-100", collapsed ? "h-14 justify-center px-2" : "h-14 px-5"].join(" ")}>
      {collapsed ? <LogoMark className="h-7 w-7" /> : <Logo />}
    </div>
  )
}

/** Bottom of the sidebar: the store (or the platform), its plan and business type, and sign out. */
function StoreCard({ collapsed, onSignOut }) {
  const { user, store } = useAuth()
  const plan = usePlanName()
  const isPlatform = user.role === "superadmin"
  const name = isPlatform ? PRODUCT : store?.name || "Store"
  const place = isPlatform ? "Platform" : store?.business_type
  const icon = (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-700 text-white">
      {isPlatform ? <ShieldCheck className="h-[18px] w-[18px]" /> : <Store className="h-[18px] w-[18px]" />}
    </span>
  )
  const signOut = (
    <button type="button" onClick={onSignOut} aria-label="Sign out" title="Sign out" className="rounded-md p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600">
      <LogOut className="h-4 w-4" />
    </button>
  )
  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-1 border-t border-slate-200 py-3">
        <span title={[name, place].filter(Boolean).join(" · ")}>{icon}</span>
        {signOut}
      </div>
    )
  }
  return (
    <div className="border-t border-slate-200 p-3">
      <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white p-2">
        {icon}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-semibold text-slate-900">{name}</p>
            {plan ? <span className="shrink-0 rounded-full bg-brand-100 px-2 py-px text-[10px] font-bold text-brand-700">{plan}</span> : null}
          </div>
          {place ? <p className="truncate text-xs text-slate-500">{place}</p> : null}
        </div>
        {signOut}
      </div>
    </div>
  )
}

function NavItem({ item, items, collapsed, onNavigate }) {
  const { pathname } = useLocation()
  const active = isNavItemActive(pathname, item, items)
  const Icon = item.icon
  const ref = useRef(null)
  // The open page is always in sight in the menu, however far down it is.
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest" })
  }, [active, collapsed])
  return (
    <NavLink
      ref={ref}
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      aria-current={active ? "page" : undefined}
      className={[
        "group flex scroll-my-16 items-center rounded-md text-sm transition-colors duration-150",
        collapsed ? "mx-auto h-9 w-9 justify-center" : "gap-2.5 px-2.5 py-1.5",
        active ? "bg-brand-50 font-medium text-brand-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
      ].join(" ")}
    >
      {Icon ? <Icon className={`h-4 w-4 shrink-0 ${active ? "text-brand-700" : "text-slate-400 group-hover:text-slate-600"}`} strokeWidth={1.9} /> : null}
      {collapsed ? null : <span className="truncate">{item.label}</span>}
    </NavLink>
  )
}

function Sidebar({ collapsed = false, onNavigate, onSignOut }) {
  const { user } = useAuth()
  const groups = navForRole(user.role)
  const items = flattenNavItems(groups)
  return (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white">
      <BrandLogo collapsed={collapsed} />
      <nav className={["flex-1 overflow-y-auto pb-4", collapsed ? "px-2" : "px-3"].join(" ")} aria-label="Main">
        {groups.map((group, index) => (
          <div key={group.title} className={index ? (collapsed ? "mt-2 border-t border-slate-100 pt-2" : "mt-3") : "mt-2"}>
            {collapsed ? null : <p className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400">{group.title}</p>}
            <div className="space-y-px">
              {group.items.map((item) => (
                <NavItem key={item.to} item={item} items={items} collapsed={collapsed} onNavigate={onNavigate} />
              ))}
            </div>
          </div>
        ))}
      </nav>
      <StoreCard collapsed={collapsed} onSignOut={onSignOut} />
    </div>
  )
}

/** The round arrow on the sidebar's edge, beside the logo: folds the sidebar to icons and back. */
function FoldButton({ collapsed, onToggle }) {
  const label = collapsed ? "Expand menu" : "Collapse menu"
  const Icon = collapsed ? ChevronRight : ChevronLeft
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      aria-expanded={!collapsed}
      title={label}
      className="absolute right-0 top-4 z-10 flex h-6 w-6 translate-x-1/2 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-600 shadow-sm transition-colors hover:border-brand-700 hover:bg-brand-700 hover:text-white"
    >
      <Icon className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
    </button>
  )
}

/** ⌘K / Ctrl K: jump to any page of the menu by typing its name. */
function CommandPalette({ open, onClose }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [text, setText] = useState("")
  const [index, setIndex] = useState(0)
  const inputRef = useRef(null)
  const pages = useMemo(
    () => navForRole(user.role).flatMap((group) => group.items.map((item) => ({ ...item, group: group.title }))),
    [user.role]
  )
  const shown = pages.filter((page) => `${page.label} ${page.group}`.toLowerCase().includes(text.trim().toLowerCase()))
  useEffect(() => {
    if (!open) return
    setText("")
    setIndex(0)
    window.requestAnimationFrame(() => inputRef.current?.focus())
  }, [open])
  if (!open) return null
  const go = (page) => {
    if (!page) return
    onClose()
    navigate(page.to)
  }
  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Search pages">
      <button type="button" aria-label="Close" onClick={onClose} className="fade-in absolute inset-0 bg-slate-900/30" />
      <div className="fade-in relative w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_24px_48px_-12px_rgba(16,24,40,0.25)]">
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-4">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            ref={inputRef}
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setIndex(0)
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") onClose()
              if (event.key === "ArrowDown") {
                event.preventDefault()
                setIndex((current) => Math.min(current + 1, shown.length - 1))
              }
              if (event.key === "ArrowUp") {
                event.preventDefault()
                setIndex((current) => Math.max(current - 1, 0))
              }
              if (event.key === "Enter") go(shown[index])
            }}
            placeholder="Go to a page…"
            className="h-12 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
          />
          <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">Esc</kbd>
        </div>
        <ul className="max-h-80 overflow-y-auto p-1.5">
          {shown.length ? (
            shown.map((page, position) => {
              const Icon = page.icon
              return (
                <li key={page.to}>
                  <button
                    type="button"
                    onMouseEnter={() => setIndex(position)}
                    onClick={() => go(page)}
                    className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm ${position === index ? "bg-brand-50 text-brand-800" : "text-slate-700"}`}
                  >
                    {Icon ? <Icon className={`h-4 w-4 ${position === index ? "text-brand-700" : "text-slate-400"}`} /> : null}
                    <span className="flex-1">{page.label}</span>
                    <span className="text-xs text-slate-400">{page.group}</span>
                    {position === index ? <CornerDownLeft className="h-3.5 w-3.5 text-brand-700" /> : null}
                  </button>
                </li>
              )
            })
          ) : (
            <li className="px-3 py-6 text-center text-sm text-slate-500">No page matches “{text}”.</li>
          )}
        </ul>
      </div>
    </div>
  )
}

/** Desktop top bar: where the page is (breadcrumbs), page search (⌘K) and the user. */
function TopBar({ onSearch, barOffset = false }) {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const place = placeOfPath(user.role, pathname)
  const name = usePageName(pathname)
  const crumbs = [PRODUCT, place.group, place.exact ? place.label : null].filter(Boolean)
  return (
    <div className={`sticky ${barOffset ? "top-10" : "top-0"} z-20 hidden h-14 items-center gap-4 border-b border-slate-200 bg-white/95 px-6 backdrop-blur lg:flex`}>
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
        {crumbs.map((crumb, index) => (
          <span key={`${crumb}-${index}`} className="flex min-w-0 items-center gap-1.5">
            {index ? <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" /> : null}
            {index === crumbs.length - 1 && place.exact ? (
              <span className="truncate font-medium text-slate-900">{crumb}</span>
            ) : index === 1 && place.to ? (
              <Link to={place.to} className="truncate text-slate-500 hover:text-slate-900">{crumb}</Link>
            ) : (
              <span className="truncate text-slate-500">{crumb}</span>
            )}
          </span>
        ))}
        {!place.exact ? (
          <span className="flex min-w-0 items-center gap-1.5">
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
            <Link to={place.to} className="shrink-0 text-slate-500 hover:text-slate-900">{place.label}</Link>
            {name ? <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" /> : null}
            <span className="truncate font-medium text-slate-900">{name}</span>
          </span>
        ) : null}
      </nav>
      <button
        type="button"
        onClick={onSearch}
        className="ml-auto flex h-9 w-72 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-400 transition hover:border-slate-300 hover:bg-white"
      >
        <Search className="h-4 w-4" />
        <span className="flex-1 text-left">Search pages…</span>
        <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">Ctrl K</kbd>
      </button>
      <ThemeToggle />
      <Link to="/profile" title={`${user.name} · ${ROLE_LABEL[user.role]}`} aria-label="Profile">
        <Avatar name={user.name} />
      </Link>
    </div>
  )
}

function SigningOutOverlay() {
  return (
    <div className="fade-in fixed inset-0 z-[100] flex flex-col items-center justify-center bg-white/90 backdrop-blur-sm">
      <div className="relative h-12 w-12">
        <div className="absolute inset-0 rounded-full border-4 border-brand-100" />
        <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-brand-700" />
      </div>
      <p className="mt-4 text-base font-semibold text-slate-900">Signing out…</p>
      <p className="mt-1 text-sm text-slate-500">Ending your session securely</p>
    </div>
  )
}

/** The page in the store's currency: waits for it once, and draws the page again when it is changed. PKR when it cannot be read. */
function StoreCurrency({ enabled, children }) {
  const query = useApiOne("/api/v1/currency", {}, { enabled })
  const key = setStoreCurrency(enabled ? query.data?.data : null)
  if (enabled && query.isPending) return <PageLoader />
  return <Fragment key={key}>{children}</Fragment>
}

export function AppShell() {
  const { signOut, user } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [palette, setPalette] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const place = placeOfPath(user?.role, pathname)
  const pageName = usePageName(pathname)
  // The license countdown bar on top, in the last days of the license and once it has ended: everything below
  // moves down by its height.
  const license = useStoreLicense(isStoreStaff(user?.role))
  const bar = isLicenseEnding(license)
  // Real-time sync: changes made on the tills or in another tab show up on the open page by themselves.
  useRealtimeSync(isStoreStaff(user?.role), user?.id)
  const setFolded = (value) => {
    setCollapsed(value)
    saveCollapsed(value)
  }

  // Ctrl K / ⌘K opens the page search anywhere.
  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setPalette(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  async function handleSignOut() {
    if (signingOut) return
    setOpen(false)
    setSigningOut(true)
    await new Promise((resolve) => window.setTimeout(resolve, SIGN_OUT_DELAY_MS))
    try {
      await signOut()
    } finally {
      navigate("/login", { replace: true })
    }
  }

  return (
    <DashboardLocationProvider>
      <div className={["min-h-screen bg-canvas text-slate-900", bar ? "pt-10 [--page-top:6rem]" : "[--page-top:3.5rem]"].join(" ")}>
        {bar ? <LicenseBar license={license} isAdmin={user?.role === "store_admin"} /> : null}
        <aside className={["fixed bottom-0 left-0 z-30 hidden transition-[width] duration-200 lg:block", bar ? "top-10" : "top-0", collapsed ? "w-[68px]" : "w-60"].join(" ")}>
          <Sidebar collapsed={collapsed} onSignOut={handleSignOut} />
          <FoldButton collapsed={collapsed} onToggle={() => setFolded(!collapsed)} />
        </aside>

        {open ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button type="button" className="fade-in absolute inset-0 bg-slate-900/40" aria-label="Close menu" onClick={() => setOpen(false)} />
            <aside className="fade-in relative h-full w-64 max-w-[85vw]">
              <button type="button" className="absolute right-2 top-3 z-10 rounded-md p-1.5 text-slate-500 hover:bg-slate-100" onClick={() => setOpen(false)} aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
              <Sidebar onNavigate={() => setOpen(false)} onSignOut={handleSignOut} />
            </aside>
          </div>
        ) : null}

        <div className={["transition-[padding] duration-200", collapsed ? "lg:pl-[68px]" : "lg:pl-60"].join(" ")}>
          <header className={`sticky ${bar ? "top-10" : "top-0"} z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4 lg:hidden`}>
            <button type="button" className="rounded-md p-2 text-slate-600 hover:bg-slate-100" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{place.exact ? place.label : pageName || place.label}</span>
            <button type="button" className="rounded-md p-2 text-slate-600 hover:bg-slate-100" onClick={() => setPalette(true)} aria-label="Search pages">
              <Search className="h-5 w-5" />
            </button>
            <ThemeToggle />
            <Link to="/profile" title={`${user.name} · ${ROLE_LABEL[user.role]}`} aria-label="Profile">
              <Avatar name={user.name} />
            </Link>
          </header>
          <TopBar onSearch={() => setPalette(true)} barOffset={bar} />
          <main className={["min-w-0 px-4 py-5 sm:px-6 lg:px-8 lg:py-6", bar ? "min-h-[calc(100vh-6rem)]" : "min-h-[calc(100vh-3.5rem)]"].join(" ")}>
            <ErrorBoundary resetKey={pathname}>
              <StoreCurrency enabled={isStoreStaff(user?.role)}>
                <Outlet />
              </StoreCurrency>
            </ErrorBoundary>
          </main>
        </div>

        <CommandPalette open={palette} onClose={() => setPalette(false)} />
        {signingOut ? <SigningOutOverlay /> : null}
      </div>
    </DashboardLocationProvider>
  )
}

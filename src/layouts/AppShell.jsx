import { useEffect, useState } from "react"
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import { ChevronDown, ChevronLeft, ChevronRight, LogOut, MapPin, Menu, ShieldCheck, Store, X } from "lucide-react"
import { useAuth } from "../auth/AuthContext.jsx"
import { ROLE_LABEL } from "../auth/roles.js"
import { ErrorBoundary } from "../ui/ErrorBoundary.jsx"
import { activeGroupTitle, flattenNavItems, isNavItemActive, labelForPath, navForRole } from "../nav/nav.js"
import { isStoreStaff } from "../auth/roles.js"
import { DashboardLocationProvider, LocationScopeSwitcher } from "../features/scope/DashboardLocation.jsx"

const SIGN_OUT_DELAY_MS = 900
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

function SidebarLink({ item, items, onNavigate, nested = false }) {
  const { pathname } = useLocation()
  const active = isNavItemActive(pathname, item, items)

  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={[
        "relative flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors duration-150",
        nested ? "ml-2" : "",
        active
          ? "bg-white/[0.14] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] before:absolute before:-left-[11px] before:top-1/2 before:h-5 before:w-1 before:-translate-y-1/2 before:rounded-full before:bg-brand-300"
          : "text-emerald-50/70 hover:bg-white/[0.07] hover:text-white",
      ].join(" ")}
      aria-current={active ? "page" : undefined}
    >
      {item.icon ? <item.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} /> : null}
      <span className="truncate">{item.label}</span>
    </NavLink>
  )
}

function NavGroup({ group, items, open, onToggle, onNavigate, collapsed = false }) {
  const { pathname } = useLocation()
  const containsActive = group.items.some((item) => isNavItemActive(pathname, item, items))

  // Folded sidebar: just the icon. A single page opens right away; a group unfolds the sidebar
  // (and opens that group) so its pages can be picked.
  if (collapsed) {
    const Icon = group.icon
    const box = [
      "mx-auto flex h-11 w-11 items-center justify-center rounded-xl transition-colors duration-150",
      containsActive ? "bg-gradient-to-br from-brand-400 to-teal-500 text-white shadow-[0_8px_20px_-8px_rgba(16,185,129,0.8)]" : "text-emerald-50/70 hover:bg-white/[0.08] hover:text-white",
    ].join(" ")
    if (group.single) {
      const item = group.items[0]
      return (
        <NavLink to={item.to} end={item.end} onClick={onNavigate} title={group.title} aria-label={group.title} aria-current={containsActive ? "page" : undefined} className={box}>
          <Icon className="h-[20px] w-[20px]" strokeWidth={1.9} />
        </NavLink>
      )
    }
    return (
      <button type="button" onClick={onToggle} title={group.title} aria-label={group.title} className={box}>
        <Icon className="h-[20px] w-[20px]" strokeWidth={1.9} />
      </button>
    )
  }

  if (group.single) {
    const item = group.items[0]
    return (
      <NavLink
        to={item.to}
        end={item.end}
        onClick={onNavigate}
        className={[
          "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold transition-colors duration-150",
          containsActive ? "bg-white/[0.12] text-white" : "text-emerald-50/85 hover:bg-white/[0.07] hover:text-white",
        ].join(" ")}
        aria-current={containsActive ? "page" : undefined}
      >
        <span
          className={[
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition",
            containsActive ? "bg-gradient-to-br from-brand-400 to-teal-500 text-white shadow-[0_6px_16px_-6px_rgba(16,185,129,0.9)]" : "bg-white/[0.08] text-emerald-100/80",
          ].join(" ")}
        >
          <group.icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
        </span>
        <span className="flex-1 truncate">{group.title}</span>
      </NavLink>
    )
  }

  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={[
          "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold transition-colors duration-150",
          containsActive ? "text-white" : "text-emerald-50/85 hover:bg-white/[0.07] hover:text-white",
          open && !containsActive ? "bg-white/[0.04]" : "",
        ].join(" ")}
      >
        <span
          className={[
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition",
            containsActive ? "bg-gradient-to-br from-brand-400 to-teal-500 text-white shadow-[0_6px_16px_-6px_rgba(16,185,129,0.9)]" : "bg-white/[0.08] text-emerald-100/80",
          ].join(" ")}
        >
          <group.icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
        </span>
        <span className="flex-1 truncate text-left">{group.title}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-emerald-100/50 transition-transform duration-300 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {/* grid-rows 0fr -> 1fr animates the real content height in both directions */}
      <div
        className={[
          "grid transition-[grid-template-rows,opacity] duration-300 ease-out",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        ].join(" ")}
      >
        <div className="overflow-hidden">
          <div className="ml-[22px] mt-1 space-y-0.5 border-l border-white/10 pb-1 pl-2">
            {group.items.map((item) => (
              <SidebarLink key={item.to} item={item} items={items} onNavigate={onNavigate} nested />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Top of the sidebar: the store (or platform) and the location the user works at. */
function SidebarHeader({ collapsed = false }) {
  const { user, store, location } = useAuth()
  const isPlatform = user.role === "superadmin"
  const name = isPlatform ? "Platform" : store?.name || "Store"
  const place = isPlatform
    ? "All stores"
    : user.role === "store_admin"
      ? "All locations"
      : location?.name || "Assigned location"

  const logo = (
    <span title={`${name} · ${place}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-teal-500 text-white shadow-[0_8px_20px_-8px_rgba(16,185,129,0.9)] ring-1 ring-white/20">
      {isPlatform ? <ShieldCheck className="h-5 w-5" /> : <Store className="h-5 w-5" />}
    </span>
  )
  if (collapsed) {
    return (
      <div className="relative flex flex-col items-center gap-3 border-b border-white/10 px-2 py-4">
        {logo}
      </div>
    )
  }
  return (
    <div className="relative flex items-center gap-3 border-b border-white/10 px-5 py-5">
      {logo}
      <div className="min-w-0 flex-1">
        <p className="font-display truncate text-base font-bold leading-tight text-white">{name}</p>
        <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-emerald-100/60">
          <MapPin className="h-3 w-3 shrink-0" />
          {place}
        </p>
      </div>
    </div>
  )
}

/** Bottom of the sidebar: the signed-in user (opens the profile) and sign out. */
function SidebarUser({ onNavigate, onSignOut, collapsed = false }) {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const active = pathname === "/profile"
  if (collapsed) {
    return (
      <div className="relative flex flex-col items-center gap-2 border-t border-white/10 p-3">
        <NavLink
          to="/profile"
          onClick={onNavigate}
          title={`${user.name} · ${ROLE_LABEL[user.role]}`}
          aria-label="Profile"
          className={["flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-orange-400 text-sm font-bold text-brand-950", active ? "ring-2 ring-white ring-offset-2 ring-offset-brand-900" : ""].join(" ")}
        >
          {initialsOf(user.name)}
        </NavLink>
        <button type="button" onClick={onSignOut} aria-label="Sign out" title="Sign out" className="rounded-xl p-2 text-emerald-100/70 transition hover:bg-rose-500/15 hover:text-rose-200">
          <LogOut className="h-[18px] w-[18px]" />
        </button>
      </div>
    )
  }
  return (
    <div className="relative border-t border-white/10 p-3">
      <div className={["flex items-center gap-2 rounded-2xl p-2 transition", active ? "bg-white/[0.12]" : "bg-white/[0.04] hover:bg-white/[0.08]"].join(" ")}>
        <NavLink to="/profile" onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-orange-400 text-sm font-bold text-brand-950">
            {initialsOf(user.name)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-white">{user.name}</span>
            <span className="block truncate text-xs text-emerald-100/60">{ROLE_LABEL[user.role]} · {user.email}</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-emerald-100/50" />
        </NavLink>
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out"
          title="Sign out"
          className="rounded-xl p-2 text-emerald-100/70 transition hover:bg-rose-500/15 hover:text-rose-200"
        >
          <LogOut className="h-[18px] w-[18px]" />
        </button>
      </div>
    </div>
  )
}

function Sidebar({ onNavigate, onSignOut, collapsed = false, onExpand = null }) {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const groups = navForRole(user.role)
  const items = flattenNavItems(groups)
  const [openGroup, setOpenGroup] = useState(() => activeGroupTitle(pathname, groups))

  // Follow navigation: the group of the current page opens, the others fold away.
  useEffect(() => {
    const active = activeGroupTitle(pathname, groups)
    if (active) setOpenGroup(active)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-gradient-to-b from-brand-900 via-brand-950 to-[#011a14] text-white">
      {/* Soft light in the top corner and a fine dotted texture. */}
      <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-brand-500/25 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:radial-gradient(rgba(255,255,255,0.9)_1px,transparent_1px)] [background-size:18px_18px]" aria-hidden="true" />
      <SidebarHeader collapsed={collapsed} />

      <nav className={["scroll-dark relative flex-1 overflow-y-auto px-3 py-4", collapsed ? "space-y-2" : "space-y-1"].join(" ")}>
        {groups.map((group) => (
          <NavGroup
            key={group.title}
            group={group}
            items={items}
            open={openGroup === group.title}
            collapsed={collapsed}
            onToggle={() => {
              // Folded: the click unfolds the sidebar and opens this group.
              if (collapsed) {
                setOpenGroup(group.title)
                onExpand?.()
              } else {
                setOpenGroup((current) => (current === group.title ? null : group.title))
              }
            }}
            onNavigate={onNavigate}
          />
        ))}
      </nav>

      <SidebarUser onNavigate={onNavigate} onSignOut={onSignOut} collapsed={collapsed} />
    </div>
  )
}

function SigningOutOverlay() {
  return (
    <div className="fade-in fixed inset-0 z-[100] flex flex-col items-center justify-center bg-white/85 backdrop-blur-sm">
      <div className="relative h-16 w-16">
        <div className="absolute inset-0 rounded-full border-4 border-brand-100" />
        <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-brand-700" />
        <LogOut className="absolute inset-0 m-auto h-6 w-6 text-brand-700" />
      </div>
      <p className="mt-5 text-lg font-semibold text-slate-900">Signing out…</p>
      <p className="mt-1 text-sm text-slate-500">Ending your session securely</p>
    </div>
  )
}

/** Desktop top bar of store pages: the page name and the location the data is for. */
function StoreTopBar() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  if (!isStoreStaff(user?.role)) return null
  return (
    <div className="sticky top-0 z-10 hidden items-center justify-between gap-4 border-b border-slate-200/70 bg-white/85 px-8 py-3 backdrop-blur-md lg:flex">
      <span className="font-display inline-flex items-center gap-2 text-base font-bold text-slate-950">
        <span className="h-2 w-2 rounded-full bg-brand-500 shadow-[0_0_0_4px_rgba(16,185,129,0.18)]" aria-hidden="true" />
        {labelForPath(user.role, pathname)}
      </span>
      <LocationScopeSwitcher />
    </div>
  )
}

export function AppShell() {
  const { signOut, user } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  // Laptop / desktop only: the sidebar folded to icons.
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const setFolded = (value) => {
    setCollapsed(value)
    saveCollapsed(value)
  }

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
    <div className="min-h-screen bg-canvas text-slate-900">
      <aside className={["fixed inset-y-0 left-0 z-30 hidden shadow-[8px_0_30px_-20px_rgba(2,44,34,0.6)] transition-[width] duration-200 lg:block", collapsed ? "w-20" : "w-72"].join(" ")}>
        <Sidebar onSignOut={handleSignOut} collapsed={collapsed} onExpand={() => setFolded(false)} />
        {/* Fold / unfold: a round button on the edge between the sidebar and the page. */}
        <button
          type="button"
          onClick={() => setFolded(!collapsed)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="absolute -right-3.5 top-9 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-md ring-2 ring-white transition hover:from-brand-500 hover:to-brand-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/30"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" strokeWidth={2.5} /> : <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />}
        </button>
      </aside>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            className="fade-in absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          />
          <aside className="fade-in relative h-full w-72 max-w-[85vw]">
            <button
              type="button"
              className="absolute right-3 top-5 z-10 rounded-lg p-1 text-emerald-100/80 hover:bg-white/10 hover:text-white"
              onClick={() => setOpen(false)}
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
            <Sidebar onNavigate={() => setOpen(false)} onSignOut={handleSignOut} />
          </aside>
        </div>
      ) : null}

      <div className={["transition-[padding] duration-200", collapsed ? "lg:pl-20" : "lg:pl-72"].join(" ")}>
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
          <button
            type="button"
            className="rounded-lg p-2 text-slate-700 hover:bg-slate-100"
            onClick={() => setOpen(true)}
            aria-label="Open sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-display min-w-0 truncate text-base font-bold text-slate-950">{labelForPath(user?.role, pathname)}</span>
          {isStoreStaff(user?.role) ? <LocationScopeSwitcher className="ml-auto" /> : null}
        </header>
        <StoreTopBar />
        <main className="min-h-screen min-w-0 p-4 sm:p-6 lg:p-8">
          <ErrorBoundary resetKey={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>

      {signingOut ? <SigningOutOverlay /> : null}
    </div>
    </DashboardLocationProvider>
  )
}

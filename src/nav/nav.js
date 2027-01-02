import {
  ArchiveRestore,
  Inbox,
  ArrowLeftRight,
  BadgePercent,
  CreditCard,
  Percent,
  Banknote,
  BarChart3,
  Boxes,
  ClipboardList,
  Clock,
  Database,
  FileWarning,
  FolderTree,
  HandCoins,
  Handshake,
  History,
  KeyRound,
  Layers,
  LayoutDashboard,
  MapPin,
  Monitor,
  Package,
  Receipt,
  Scale,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tags,
  Ticket,
  Trash2,
  Truck,
  UserCircle,
  UserCog,
  Users,
  Wallet,
  Warehouse,
} from "lucide-react"

/*
 * Sidebar sections: a small uppercase heading and its pages, always listed (no folding).
 * Item `roles` limits who sees it; a section left empty for a role is dropped.
 */
const superAdminNav = [
  { title: "Overview", icon: LayoutDashboard, items: [{ to: "/", label: "Overview", icon: LayoutDashboard, end: true }] },
  {
    title: "Stores",
    icon: Store,
    items: [
      { to: "/stores", label: "All stores", icon: ShoppingBag },
      { to: "/stores/register", label: "Register store", icon: Store },
      { to: "/enquiries", label: "Website enquiries", icon: Inbox },
    ],
  },
  {
    title: "Plans & licensing",
    icon: KeyRound,
    items: [
      { to: "/plans", label: "Plans", icon: Tags },
      { to: "/licenses", label: "Licenses", icon: KeyRound },
      { to: "/billings", label: "Billing", icon: Receipt },
    ],
  },
  {
    title: "Platform",
    icon: Layers,
    items: [
      { to: "/devices", label: "Devices", icon: Monitor },
      { to: "/audit", label: "Audit log", icon: ClipboardList },
      { to: "/data", label: "Data tools", icon: Database },
    ],
  },
]

// Store admin / manager sidebar. Items with roles: ["store_admin"] are hidden from managers.
const storeNav = [
  { title: "Overview", icon: BarChart3, items: [{ to: "/reports", label: "Reports", icon: BarChart3 }] },
  {
    title: "Sales",
    icon: ShoppingBag,
    items: [
      { to: "/orders", label: "Orders", icon: History },
      { to: "/refunds", label: "Refunds", icon: Receipt },
      { to: "/transactions", label: "Transactions", icon: Banknote },
      { to: "/cash-movements", label: "Cash movements", icon: Wallet },
    ],
  },
  {
    title: "Catalog",
    icon: Package,
    items: [
      { to: "/products", label: "Products", icon: Package },
      { to: "/categories", label: "Categories", icon: FolderTree },
      { to: "/stock", label: "Stock", icon: Warehouse },
      { to: "/weight", label: "Weighted products", icon: Scale },
    ],
  },
  {
    title: "Inventory",
    icon: Boxes,
    items: [
      { to: "/movements", label: "Stock movements", icon: ArrowLeftRight },
      { to: "/transfers", label: "Stock transfers", icon: Truck },
    ],
  },
  {
    title: "Organisation",
    icon: MapPin,
    items: [
      { to: "/locations", label: "Locations", icon: MapPin },
      { to: "/staff", label: "Staff", icon: UserCog },
      { to: "/sessions", label: "Staff sessions", icon: Clock },
      { to: "/batches", label: "Batches", icon: Layers },
      { to: "/devices", label: "Devices", icon: Monitor },
    ],
  },
  {
    title: "Contacts",
    icon: Users,
    items: [
      { to: "/suppliers", label: "Suppliers", icon: Handshake },
      { to: "/customers", label: "Customers", icon: UserCircle },
      { to: "/customer-payments", label: "Udhaar payments", icon: HandCoins },
    ],
  },
  { title: "Marketing", icon: BadgePercent, items: [{ to: "/discounts", label: "Discounts", icon: BadgePercent }] },
  {
    title: "Settings",
    icon: Settings,
    items: [
      { to: "/settings/taxes", label: "Taxes", icon: Percent },
      { to: "/settings/currency", label: "Currency", icon: Banknote },
      { to: "/settings/store", label: "Store information", icon: Store, roles: ["store_admin"] },
    ],
  },
  {
    title: "Account",
    icon: CreditCard,
    items: [
      { to: "/billing", label: "Billing", icon: CreditCard, roles: ["store_admin"] },
      { to: "/backup", label: "Backup & restore", icon: ArchiveRestore, roles: ["store_admin"] },
      { to: "/audit", label: "Audit log", icon: ClipboardList },
      { to: "/recently-deleted", label: "Recently deleted", icon: Trash2 },
    ],
  },
]

export function navForRole(role) {
  const groups = role === "superadmin" ? superAdminNav : storeNav
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.roles || item.roles.includes(role)),
    }))
    .filter((group) => group.items.length > 0)
}

export function flattenNavItems(groups) {
  return groups.flatMap((group) => group.items)
}

function matchesNavItem(pathname, item) {
  if (item.end) return pathname === item.to
  return pathname === item.to || pathname.startsWith(`${item.to}/`)
}

/** Longest matching path wins so /orders/history does not also activate /orders. */
export function isNavItemActive(pathname, item, allItems) {
  if (!matchesNavItem(pathname, item)) return false
  const best = allItems
    .filter((candidate) => matchesNavItem(pathname, candidate))
    .reduce((a, b) => (a.to.length >= b.to.length ? a : b))
  return best.to === item.to
}

export function activeGroupTitle(pathname, groups) {
  const items = flattenNavItems(groups)
  const group = groups.find((row) => row.items.some((item) => isNavItemActive(pathname, item, items)))
  return group?.title || null
}

/** Where a path is: { group (section title), label (page) } — for the top bar's breadcrumbs. */
export function placeOfPath(role, pathname) {
  const groups = navForRole(role)
  for (const group of groups) {
    const best = group.items.filter((item) => matchesNavItem(pathname, item)).sort((a, b) => b.to.length - a.to.length)[0]
    if (best) return { group: group.title, label: best.label, to: best.to, exact: pathname === best.to }
  }
  if (pathname === "/profile" || pathname === "/account") return { group: "Account", label: "Profile", to: "/profile", exact: true }
  if (pathname === "/backup") return { group: "Account", label: "Backup & restore", to: "/backup", exact: true }
  return { group: null, label: "Dashboard", to: "/", exact: true }
}

export function labelForPath(role, pathname) {
  const items = flattenNavItems(navForRole(role))
  const best = items
    .filter((item) => matchesNavItem(pathname, item))
    .reduce((a, b) => (!a || b.to.length > a.to.length ? b : a), null)
  if (!best && (pathname === "/profile" || pathname === "/account")) return "Profile"
  if (!best && pathname === "/backup") return "Backup & restore"
  return best?.label || "Dashboard"
}

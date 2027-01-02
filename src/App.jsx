import { Navigate, Route, Routes } from "react-router-dom"
import { GuestOnly, RequireAuth, RequireRole, RequireStoreStaff } from "./auth/guards.jsx"
import { useAuth } from "./auth/AuthContext.jsx"
import { isStoreStaff } from "./auth/roles.js"
import { AppShell } from "./layouts/AppShell.jsx"
import { LoginPage } from "./pages/LoginPage.jsx"
import { OverviewPage } from "./pages/OverviewPage.jsx"
import { CategoriesPage } from "./pages/store/CategoriesPage.jsx"
import { CategoryDetailPage } from "./pages/store/CategoryDetailPage.jsx"
import { CustomersPage } from "./pages/store/CustomersPage.jsx"
import { ExpiryPage } from "./pages/store/ExpiryPage.jsx"
import { InventoryPage } from "./pages/store/InventoryPage.jsx"
import { LocationsPage } from "./pages/store/LocationsPage.jsx"
import { MovementsPage } from "./pages/store/MovementsPage.jsx"
import { DiscountsPage } from "./pages/store/OrderDiscountsPage.jsx"
import { BulkDiscountsPage } from "./pages/store/BulkDiscountsPage.jsx"
import { BulkDiscountFormPage } from "./pages/store/BulkDiscountFormPage.jsx"
import { BundleDiscountsPage } from "./pages/store/BundleDiscountsPage.jsx"
import { TransferFormPage } from "./pages/store/TransferFormPage.jsx"
import { StockMovementFormPage } from "./pages/store/StockMovementFormPage.jsx"
import { ForgotPasswordPage } from "./pages/auth/ForgotPasswordPage.jsx"
import { ResetPasswordPage } from "./pages/auth/ResetPasswordPage.jsx"
import { OrderDetailPage } from "./pages/store/OrderDetailPage.jsx"
import { ProductDetailPage } from "./pages/store/ProductDetailPage.jsx"
import { ProductFormPage } from "./pages/store/ProductFormPage.jsx"
import { DiscountFormPage } from "./pages/store2/DiscountFormPage.jsx"
import { ProductsPage } from "./pages/store/ProductsPage.jsx"
import { ReportingPage } from "./pages/store/ReportingPage.jsx"
import { StoreAuditPage } from "./pages/store/StoreAuditPage.jsx"
import { StoreBillingPage } from "./pages/store/StoreBillingPage.jsx"
import { StoreDevicesPage } from "./pages/store/StoreDevicesPage.jsx"
import { SupplierDetailPage } from "./pages/store/SupplierDetailPage.jsx"
import { SuppliersPage } from "./pages/store/SuppliersPage.jsx"
import { TransfersPage } from "./pages/store/TransfersPage.jsx"
import { WeightPage } from "./pages/store/WeightPage.jsx"
import { StaffPage } from "./pages/store/StaffPage.jsx"
import { BackupPage } from "./pages/store/BackupPage.jsx"
import { ProfilePage } from "./pages/ProfilePage.jsx"
import { DataToolsPage } from "./pages/superadmin/DataToolsPage.jsx"
import { BillingsPage } from "./pages/superadmin/BillingsPage.jsx"
import { EnquiriesPage } from "./pages/superadmin/EnquiriesPage.jsx"
import { LicensesPage } from "./pages/superadmin/LicensesPage.jsx"
import { PlansPage } from "./pages/superadmin/PlansPage.jsx"
import { StoreDetailPage } from "./pages/superadmin/StoreDetailPage.jsx"
import { StoreInfoPage } from "./pages/store2/StoreInfoPage.jsx"
import { StoreFormPage } from "./pages/superadmin/StoreFormPage.jsx"
import { StoresPage } from "./pages/superadmin/StoresPage.jsx"
import { AuditPage } from "./pages/superadmin/AuditPage.jsx"
import { DevicesPage } from "./pages/superadmin/DevicesPage.jsx"
import { OrdersTablePage } from "./pages/store/OrdersTablePage.jsx"
import { TransactionsTablePage } from "./pages/store/TransactionsTablePage.jsx"
import { RefundsTablePage } from "./pages/store/RefundsTablePage.jsx"
import { SessionsPage } from "./pages/store/SessionsPage.jsx"
import { BatchesPage } from "./pages/store/BatchesPage.jsx"
import { CurrencySettingsPage, TaxSettingsPage } from "./pages/store/SettingsSectionPages.jsx"

/** Shared paths: pick platform vs store page by role (avoids duplicate-route redirect). */
import * as Sales from "./pages/store2/SalesPages.jsx"
import * as Catalog from "./pages/store2/CatalogPages.jsx"
import { DiscountsListPage } from "./pages/store2/DiscountsPage.jsx"
import * as DI from "./pages/store2/DiscountInventoryPages.jsx"
import * as People from "./pages/store2/PeoplePages.jsx"
import * as Cash from "./pages/store2/CashPages.jsx"
import { CustomerPaymentsPage } from "./pages/store2/CustomerPayments.jsx"
import { RecentlyDeletedPage } from "./pages/store2/RecentlyDeletedPage.jsx"
import * as Account from "./pages/store2/AccountPages.jsx"
import * as Reports from "./pages/store2/ReportingPages.jsx"

function AuditRoute() {
  const { user } = useAuth()
  if (user?.role === "superadmin") return <AuditPage />
  if (isStoreStaff(user?.role)) return <StoreAuditPage />
  return <Navigate to="/" replace />
}

function DevicesRoute() {
  const { user } = useAuth()
  if (user?.role === "superadmin") return <DevicesPage />
  if (isStoreStaff(user?.role)) return <People.DevicesListPage />
  return <Navigate to="/" replace />
}

/** Store staff land on Reports (their Overview); Super Admin keeps the platform overview. */
function HomeRoute() {
  const { user } = useAuth()
  if (isStoreStaff(user?.role)) return <Navigate to="/reports" replace />
  return <OverviewPage />
}

export default function App() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>
      {/* Opened from the reset email, signed in or not. */}
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<HomeRoute />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="account" element={<Navigate to="/profile" replace />} />

          <Route element={<RequireRole roles={["superadmin"]} />}>
            <Route path="stores/register" element={<StoreFormPage />} />
            <Route path="stores/:id/edit" element={<StoreFormPage />} />
            <Route path="stores/:id" element={<StoreDetailPage />} />
            <Route path="stores" element={<StoresPage />} />
            <Route path="plans" element={<PlansPage />} />
            <Route path="licenses" element={<LicensesPage />} />
            <Route path="billings" element={<BillingsPage />} />
            <Route path="enquiries" element={<EnquiriesPage />} />
            <Route path="data" element={<DataToolsPage />} />
          </Route>

          <Route
            element={
              <RequireRole roles={["superadmin", "store_admin", "manager"]} />
            }
          >
            <Route path="audit" element={<AuditRoute />} />
            <Route path="devices" element={<DevicesRoute />} />
          </Route>

          <Route element={<RequireStoreStaff />}>
            <Route path="recently-deleted" element={<RecentlyDeletedPage />} />
            <Route path="reports/:section" element={<Reports.ReportSectionPage />} />
            <Route path="reports" element={<Reports.ReportsHomePage />} />
            {/* Sales */}
            <Route path="orders/:id" element={<Sales.OrderDetailPage />} />
            <Route path="orders" element={<Sales.OrdersListPage />} />
            <Route path="orders/history" element={<Navigate to="/orders" replace />} />
            <Route path="refunds/:id" element={<Sales.RefundDetailPage />} />
            <Route path="refunds" element={<Sales.RefundsListPage />} />
            <Route path="transactions/:id" element={<Sales.TransactionDetailPage />} />
            <Route path="transactions" element={<Sales.TransactionsListPage />} />
            {/* Catalog */}
            <Route path="products/new" element={<ProductFormPage />} />
            <Route path="products/:id/edit" element={<ProductFormPage />} />
            <Route path="products/:id/variants/:variantId" element={<Catalog.VariantDetailPage />} />
            <Route path="products/:id" element={<Catalog.ProductDetailPage />} />
            <Route path="products" element={<Catalog.ProductsListPage />} />
            <Route path="categories/:id" element={<Catalog.CategoryDetailPage />} />
            <Route path="categories" element={<Catalog.CategoriesListPage />} />
            <Route path="stock/:id" element={<Catalog.StockDetailPage />} />
            <Route path="stock" element={<Catalog.StockListPage />} />
            <Route path="expiry" element={<Navigate to="/stock" replace />} />
            <Route path="weight" element={<Catalog.WeightedListPage />} />
            {/* Discounts */}
            <Route path="discounts/new/:type" element={<DiscountFormPage />} />
            <Route path="discounts/edit/:type/:id" element={<DiscountFormPage />} />
            <Route path="discounts/:type/:id" element={<DI.DiscountDetailPage />} />
            <Route path="discounts" element={<DiscountsListPage />} />
            <Route path="bulk-discounts" element={<Navigate to="/discounts?tab=bulk" replace />} />
            <Route path="bundle-discounts" element={<Navigate to="/discounts?tab=bundle" replace />} />
            <Route path="offers" element={<Navigate to="/discounts" replace />} />
            {/* Inventories */}
            <Route path="movements/new" element={<StockMovementFormPage />} />
            <Route path="movements/:id" element={<DI.MovementDetailPage />} />
            <Route path="movements" element={<DI.MovementsListPage />} />
            <Route path="transfers/new" element={<TransferFormPage />} />
            <Route path="transfers/:transferNumber/edit" element={<TransferFormPage />} />
            <Route path="transfers/:id" element={<DI.TransfersListPage />} />
            <Route path="transfers" element={<DI.TransfersListPage />} />
            {/* People */}
            <Route path="suppliers/:id" element={<Navigate to="/suppliers" replace />} />
            <Route path="suppliers" element={<People.SuppliersListPage />} />
            <Route path="customer-payments" element={<CustomerPaymentsPage />} />
            <Route path="customers/:id" element={<People.CustomerDetailPage />} />
            <Route path="customers" element={<People.CustomersListPage />} />
            <Route path="locations/:id" element={<People.LocationDetailPage />} />
            <Route path="locations" element={<People.LocationsListPage />} />
            <Route path="staff/:id" element={<People.StaffDetailPage />} />
            <Route path="staff" element={<People.StaffListPage />} />
            <Route path="sessions/:id" element={<Navigate to="/sessions" replace />} />
            <Route path="sessions" element={<People.SessionsListPage />} />
            <Route path="batches/:id" element={<Navigate to="/batches" replace />} />
            <Route path="batches" element={<People.BatchesListPage />} />
            <Route path="cash-movements" element={<Cash.CashMovementsPage />} />
            <Route path="shifts" element={<Navigate to="/batches" replace />} />
            {/* Settings */}
            <Route path="settings/taxes" element={<Account.TaxesPage />} />
            <Route path="settings/surcharges" element={<Navigate to="/settings/taxes" replace />} />
            <Route path="settings/currency" element={<Account.CurrencyPage />} />
            <Route path="taxes" element={<Navigate to="/settings/taxes" replace />} />
            <Route path="tax" element={<Navigate to="/settings/taxes" replace />} />
            <Route path="settings/account" element={<Navigate to="/profile" replace />} />
            <Route path="settings" element={<Navigate to="/settings/taxes" replace />} />
          </Route>

          <Route element={<RequireRole roles={["store_admin"]} />}>
            <Route path="backup" element={<BackupPage />} />
            <Route path="billing" element={<Account.BillingsPage />} />
            <Route path="settings/store" element={<StoreInfoPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}

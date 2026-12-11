import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ErpLayout } from './layouts/ErpLayout';

const lazyPage = (importer, exportName) =>
  lazy(() => importer().then((m) => ({ default: m[exportName] })));

const LoginPage = lazyPage(() => import('./pages/LoginPage'), 'LoginPage');
const StorefrontPage = lazyPage(() => import('./modules/storefront/StorefrontPage'), 'StorefrontPage');
const DashboardPage = lazyPage(() => import('./modules/dashboard/DashboardPage'), 'DashboardPage');
const AnalyticsPage = lazyPage(() => import('./modules/dashboard/AnalyticsPage'), 'AnalyticsPage');
const PosPage = lazyPage(() => import('./modules/billing/PosPage'), 'PosPage');
const BillingPage = lazyPage(() => import('./modules/billing/BillingPage'), 'BillingPage');
const OnlineOrdersPage = lazyPage(() => import('./modules/billing/OnlineOrdersPage'), 'OnlineOrdersPage');
const SalesPage = lazyPage(() => import('./modules/billing/SalesPage'), 'SalesPage');
const StockInventoryPage = lazyPage(() => import('./modules/inventory/StockInventoryPage'), 'StockInventoryPage');
const ProductDetailPage = lazyPage(() => import('./modules/inventory/ProductDetailPage'), 'ProductDetailPage');
const SuppliersPage = lazyPage(() => import('./modules/suppliers/SuppliersPage'), 'SuppliersPage');
const PurchasesPage = lazyPage(() => import('./modules/suppliers/PurchasesPage'), 'PurchasesPage');
const CustomersPage = lazyPage(() => import('./modules/customers/CustomersPage'), 'CustomersPage');
const LoyaltyPage = lazyPage(() => import('./modules/customers/LoyaltyPage'), 'LoyaltyPage');
const CreditPage = lazyPage(() => import('./modules/customers/CreditPage'), 'CreditPage');
const EmployeesPage = lazyPage(() => import('./modules/admin/EmployeesPage'), 'EmployeesPage');
const SettingsPage = lazyPage(() => import('./modules/admin/SettingsPage'), 'SettingsPage');
const NotificationsPage = lazyPage(() => import('./modules/notifications/NotificationsPage'), 'NotificationsPage');

function RouteLoader() {
  return (
    <div
      className="min-h-[45vh] flex items-center justify-center text-xs font-medium"
      style={{ color: 'var(--color-ink-muted)' }}
    >
      Loading workspace…
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<RouteLoader />}>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/shop" element={<StorefrontPage />} />

                <Route
                  path="/"
                  element={
                    <ProtectedRoute>
                      <ErpLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<ProtectedRoute permission="dashboard.view"><DashboardPage /></ProtectedRoute>} />
                  <Route path="billing" element={<ProtectedRoute permission="pos.access"><BillingPage /></ProtectedRoute>} />
                  <Route path="pos" element={<ProtectedRoute permission="pos.access"><PosPage /></ProtectedRoute>} />
                  <Route path="products" element={<ProtectedRoute permission="products.view"><StockInventoryPage defaultTab="products" /></ProtectedRoute>} />
                  <Route path="products/:id" element={<ProtectedRoute permission="products.view"><ProductDetailPage /></ProtectedRoute>} />
                  <Route path="inventory" element={<ProtectedRoute permission="inventory.view"><StockInventoryPage defaultTab="products" /></ProtectedRoute>} />
                  <Route path="categories" element={<ProtectedRoute permission="products.view"><StockInventoryPage defaultTab="categories" /></ProtectedRoute>} />
                  <Route path="expiry" element={<ProtectedRoute permission="inventory.view"><StockInventoryPage defaultTab="expiry" /></ProtectedRoute>} />
                  <Route path="suppliers" element={<ProtectedRoute permission="suppliers.view"><SuppliersPage /></ProtectedRoute>} />
                  <Route path="purchases" element={<ProtectedRoute permission="purchases.view"><PurchasesPage /></ProtectedRoute>} />
                  <Route path="customers" element={<ProtectedRoute permission="customers.view"><CustomersPage /></ProtectedRoute>} />
                  <Route path="loyalty" element={<ProtectedRoute permission="customers.view"><LoyaltyPage /></ProtectedRoute>} />
                  <Route path="credit" element={<ProtectedRoute permission="customers.view"><CreditPage /></ProtectedRoute>} />
                  <Route path="online-orders" element={<ProtectedRoute permission="orders.view"><OnlineOrdersPage /></ProtectedRoute>} />
                  <Route path="sales" element={<ProtectedRoute permission="sales.view"><SalesPage /></ProtectedRoute>} />
                  <Route path="analytics" element={<ProtectedRoute permission="reports.view"><AnalyticsPage /></ProtectedRoute>} />
                  <Route path="employees" element={<ProtectedRoute permission="employees.view"><EmployeesPage /></ProtectedRoute>} />
                  <Route path="settings" element={<ProtectedRoute permission="settings.manage"><SettingsPage /></ProtectedRoute>} />
                  <Route path="notifications" element={<ProtectedRoute permission="dashboard.view"><NotificationsPage /></ProtectedRoute>} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </LanguageProvider>
  );
}

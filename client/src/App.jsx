import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ErpLayout } from './layouts/ErpLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './modules/dashboard/DashboardPage';
import { PosPage } from './modules/pos/PosPage';
import { ProductsPage } from './modules/products/ProductsPage';
import { ProductDetailPage } from './modules/products/ProductDetailPage';
import { InventoryPage } from './modules/inventory/InventoryPage';
import { StockInventoryPage } from './modules/inventory/StockInventoryPage';
import { CategoriesPage } from './modules/categories/CategoriesPage';
import { ExpiryPage } from './modules/expiry/ExpiryPage';
import { SuppliersPage } from './modules/suppliers/SuppliersPage';
import { PurchasesPage } from './modules/purchases/PurchasesPage';
import { CustomersPage } from './modules/customers/CustomersPage';
import { LoyaltyPage } from './modules/loyalty/LoyaltyPage';
import { CreditPage } from './modules/credit/CreditPage';
import { OnlineOrdersPage } from './modules/orders/OnlineOrdersPage';
import { SalesPage } from './modules/sales/SalesPage';
import { AnalyticsPage } from './modules/analytics/AnalyticsPage';
import { EmployeesPage } from './modules/employees/EmployeesPage';
import { SettingsPage } from './modules/settings/SettingsPage';
import { StorefrontPage } from './modules/shop/StorefrontPage';
import { BillingPage } from './modules/billing/BillingPage';

export default function App() {
  return (
    <LanguageProvider>
      <ToastProvider>
        <AuthProvider>
        <BrowserRouter>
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
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
    </LanguageProvider>
  );
}

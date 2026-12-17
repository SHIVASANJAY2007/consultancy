/**
 * Centralized application defaults and non-secret display constants.
 * Keeps Sri Murugan Stores identity, demo helper defaults, and PDF branding in one place.
 */

export const ADMIN_SUPPORT_CONTACTS = [
  { label: 'Primary Administrator', phone: '+91 9943809154', href: 'tel:+919943809154' },
  { label: 'Secondary Administrator', phone: '+91 7373382999', href: 'tel:+917373382999' },
];

export const APP_DEFAULTS = {
  storeName: 'Sri Murugan Stores',
  shortBrand: 'Sri Murugan Stores',
  invoicePrefix: 'SMS',
  defaultCity: 'Dharapuram',
  defaultState: 'Tamil Nadu',
  showDemoHint: import.meta.env.VITE_SHOW_DEMO !== 'false',
  demoStaffPassword: 'Password@123',
  demoCustomerPhone: '9894010001',
  demoCustomerPassword: 'Customer@123',
  pdfHeaderRgb: [20, 33, 61],
};

export const DEMO_STAFF_ACCOUNTS = [
  { label: 'Super Admin / Owner', email: 'owner@srimurugan.in' },
  { label: 'Store Manager', email: 'manager@srimurugan.in' },
  { label: 'Billing Manager', email: 'billing@srimurugan.in' },
  { label: 'Inventory Manager', email: 'inventory@srimurugan.in' },
];

export function getStaffHomeRoute(user) {
  if (!user) return '/login';
  if (user.role === 'BILLING_MANAGER') return '/retail-sales';
  if (user.role === 'INVENTORY_MANAGER') return '/inventory';
  if (user.role === 'SUPER_ADMIN' || user.role === 'STORE_MANAGER') return '/dashboard';
  if (user.permissions?.includes('dashboard.view')) return '/dashboard';
  if (user.permissions?.includes('pos.access')) return '/billing';
  if (user.permissions?.includes('inventory.view')) return '/inventory';
  return '/dashboard';
}

export const getCurrentYear = () => new Date().getFullYear();

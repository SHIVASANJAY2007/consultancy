/**
 * Centralized application defaults and non-secret display constants.
 * Keeps store identity, demo helper defaults, and PDF branding in one place.
 */

export const APP_DEFAULTS = {
  storeName: 'Sri Murugan Stores (SmartMart)',
  shortBrand: 'Sri Murugan Stores',
  invoicePrefix: 'SMS',
  defaultCity: 'Coimbatore',
  defaultState: 'Tamil Nadu',
  showDemoHint: import.meta.env.VITE_SHOW_DEMO !== 'false',
  demoStaffPassword: 'Password@123',
  demoCustomerPhone: '9894010001',
  demoCustomerPassword: 'Customer@123',
  pdfHeaderRgb: [23, 23, 23],
};

export const DEMO_STAFF_ACCOUNTS = [
  { label: 'Super Admin / Owner', email: 'owner@srimurugan.in' },
  { label: 'Store Manager', email: 'manager@srimurugan.in' },
  { label: 'Cashier', email: 'cashier@srimurugan.in' },
  { label: 'Inventory Manager', email: 'inventory@srimurugan.in' },
];

export const getCurrentYear = () => new Date().getFullYear();

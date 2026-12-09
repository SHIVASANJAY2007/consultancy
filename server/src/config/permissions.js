const PERMISSIONS = [
  // Dashboard & Analytics
  { code: 'dashboard.view', module: 'Dashboard', description: 'View dashboard overview' },
  { code: 'reports.view', module: 'Analytics', description: 'View sales and operational reports' },
  { code: 'reports.financial', module: 'Analytics', description: 'View profit, expense, and financial reports' },

  // POS & Sales
  { code: 'pos.access', module: 'POS', description: 'Access Point of Sale billing' },
  { code: 'pos.discount', module: 'POS', description: 'Apply manual discounts at POS' },
  { code: 'sales.view', module: 'Sales', description: 'View sales & transaction history' },
  { code: 'sales.cancel', module: 'Sales', description: 'Cancel completed sales' },
  { code: 'sales.return', module: 'Sales', description: 'Process returns and refunds' },

  // Catalog & Products
  { code: 'products.view', module: 'Products', description: 'View products and categories' },
  { code: 'products.write', module: 'Products', description: 'Create, edit, import, and archive products' },
  { code: 'categories.write', module: 'Categories', description: 'Manage categories and brands' },

  // Inventory & Expiry
  { code: 'inventory.view', module: 'Inventory', description: 'View stock levels and transactions' },
  { code: 'inventory.adjust', module: 'Inventory', description: 'Perform stock-in, adjustments, transfers, and damage records' },
  { code: 'expiry.manage', module: 'Expiry', description: 'Manage batch expiry and discard expired stock' },

  // Suppliers & Purchases
  { code: 'suppliers.view', module: 'Suppliers', description: 'View suppliers and ledgers' },
  { code: 'suppliers.write', module: 'Suppliers', description: 'Manage suppliers and record payments' },
  { code: 'purchases.view', module: 'Purchases', description: 'View purchase orders and receipts' },
  { code: 'purchases.write', module: 'Purchases', description: 'Create POs and receive goods' },
  { code: 'purchases.approve', module: 'Purchases', description: 'Approve purchase orders' },

  // Customers, Loyalty & Credit
  { code: 'customers.view', module: 'Customers', description: 'View customers and purchase history' },
  { code: 'customers.write', module: 'Customers', description: 'Create and edit customer profiles' },
  { code: 'loyalty.manage', module: 'Loyalty', description: 'Manage loyalty accounts and points' },
  { code: 'credit.manage', module: 'Credit', description: 'Record credit payments and manage credit limits' },

  // Online Orders
  { code: 'orders.view', module: 'Online Orders', description: 'View incoming online orders' },
  { code: 'orders.manage', module: 'Online Orders', description: 'Confirm, assign delivery, update, and refund orders' },

  // Employees & Settings
  { code: 'employees.view', module: 'Employees', description: 'View staff list and logs' },
  { code: 'employees.manage', module: 'Employees', description: 'Create, update, and manage staff roles & permissions' },
  { code: 'settings.manage', module: 'Settings', description: 'Configure store, tax, loyalty, and backup settings' },
  { code: 'expenses.manage', module: 'Expenses', description: 'Record and manage store expenses' },
];

const ROLE_DEFINITIONS = {
  SUPER_ADMIN: {
    displayName: 'Super Admin / Owner',
    description: 'Full unrestricted access across all operations, finances, employees, and settings.',
    permissions: PERMISSIONS.map((p) => p.code),
  },
  STORE_MANAGER: {
    displayName: 'Store Manager',
    description: 'Manages inventory, purchases, suppliers, customers, orders, reports, and staff oversight.',
    permissions: [
      'dashboard.view', 'reports.view', 'reports.financial',
      'pos.access', 'pos.discount', 'sales.view', 'sales.cancel', 'sales.return',
      'products.view', 'products.write', 'categories.write',
      'inventory.view', 'inventory.adjust', 'expiry.manage',
      'suppliers.view', 'suppliers.write', 'purchases.view', 'purchases.write', 'purchases.approve',
      'customers.view', 'customers.write', 'loyalty.manage', 'credit.manage',
      'orders.view', 'orders.manage',
      'employees.view', 'expenses.manage',
    ],
  },
  CASHIER: {
    displayName: 'Cashier',
    description: 'Operates POS billing, customer selection, credit payments, receipts, and returns.',
    permissions: [
      'dashboard.view',
      'pos.access', 'sales.view', 'sales.return',
      'products.view', 'inventory.view',
      'customers.view', 'customers.write', 'loyalty.manage', 'credit.manage',
      'orders.view',
    ],
  },
  INVENTORY_MANAGER: {
    displayName: 'Inventory Manager',
    description: 'Manages catalog, stock levels, adjustments, batch expiry dates, and goods receiving.',
    permissions: [
      'dashboard.view', 'reports.view',
      'products.view', 'products.write', 'categories.write',
      'inventory.view', 'inventory.adjust', 'expiry.manage',
      'suppliers.view', 'purchases.view', 'purchases.write',
      'orders.view',
    ],
  },
};

module.exports = {
  PERMISSIONS,
  ROLE_DEFINITIONS,
};

import { APP_DEFAULTS, getCurrentYear } from '../config/constants.js';

export const STORE_SETTINGS_DEFAULT = {
  id: 1,
  storeName: APP_DEFAULTS.storeName,
  tagline: 'Fresh Groceries, Provisions & Home Essentials',
  address: `42, Bazaar Street, RS Puram, ${APP_DEFAULTS.defaultCity} - 641002, ${APP_DEFAULTS.defaultState}`,
  phone: '+91 98422 54321',
  email: 'contact@srimuruganstores.in',
  gstin: '33AABCS1429B1Z5',
  invoicePrefix: APP_DEFAULTS.invoicePrefix,
  nextInvoiceNumber: 1201,
  operatingHours: 'Open Daily 7:00 AM – 10:00 PM',
  loyaltyPointsPer100: 2,
  loyaltyPointValueInr: 1,
  loyaltyMinRedeemPoints: 50,
  lowStockDefault: 10,
  expiryAlertDays: 30,
  deliveryFee: 30,
  freeDeliveryThreshold: 500,
};

export const PERMISSIONS = [
  { id: 1, code: 'dashboard.view', module: 'Dashboard', description: 'View dashboard overview' },
  { id: 2, code: 'reports.view', module: 'Analytics', description: 'View sales and operational reports' },
  { id: 3, code: 'reports.financial', module: 'Analytics', description: 'View profit, expense, and financial reports' },
  { id: 4, code: 'pos.access', module: 'POS', description: 'Access Point of Sale billing' },
  { id: 5, code: 'pos.discount', module: 'POS', description: 'Apply manual discounts at POS' },
  { id: 6, code: 'sales.view', module: 'Sales', description: 'View sales & transaction history' },
  { id: 7, code: 'sales.cancel', module: 'Sales', description: 'Cancel completed sales' },
  { id: 8, code: 'sales.return', module: 'Sales', description: 'Process returns and refunds' },
  { id: 9, code: 'products.view', module: 'Products', description: 'View products and categories' },
  { id: 10, code: 'products.write', module: 'Products', description: 'Create, edit, import, and archive products' },
  { id: 11, code: 'categories.write', module: 'Categories', description: 'Manage categories and brands' },
  { id: 12, code: 'inventory.view', module: 'Inventory', description: 'View stock levels and transactions' },
  { id: 13, code: 'inventory.adjust', module: 'Inventory', description: 'Perform stock-in, adjustments, transfers, and damage records' },
  { id: 14, code: 'expiry.manage', module: 'Expiry', description: 'Manage batch expiry and discard expired stock' },
  { id: 15, code: 'suppliers.view', module: 'Suppliers', description: 'View suppliers and ledgers' },
  { id: 16, code: 'suppliers.write', module: 'Suppliers', description: 'Manage suppliers and record payments' },
  { id: 17, code: 'purchases.view', module: 'Purchases', description: 'View purchase orders and receipts' },
  { id: 18, code: 'purchases.write', module: 'Purchases', description: 'Create POs and receive goods' },
  { id: 19, code: 'purchases.approve', module: 'Purchases', description: 'Approve purchase orders' },
  { id: 20, code: 'customers.view', module: 'Customers', description: 'View customers and purchase history' },
  { id: 21, code: 'customers.write', module: 'Customers', description: 'Create and edit customer profiles' },
  { id: 22, code: 'loyalty.manage', module: 'Loyalty', description: 'Manage loyalty accounts and points' },
  { id: 23, code: 'credit.manage', module: 'Credit', description: 'Record credit payments and manage credit limits' },
  { id: 24, code: 'orders.view', module: 'Online Orders', description: 'View incoming online orders' },
  { id: 25, code: 'orders.manage', module: 'Online Orders', description: 'Confirm, assign delivery, update, and refund orders' },
  { id: 26, code: 'employees.view', module: 'Employees', description: 'View staff list and logs' },
  { id: 27, code: 'employees.manage', module: 'Employees', description: 'Create, update, and manage staff roles & permissions' },
  { id: 28, code: 'settings.manage', module: 'Settings', description: 'Configure store, tax, loyalty, and backup settings' },
  { id: 29, code: 'expenses.manage', module: 'Expenses', description: 'Record and manage store expenses' },
];

export const ROLES_SEED = [
  {
    id: 1,
    name: 'SUPER_ADMIN',
    displayName: 'Super Admin / Owner',
    description: 'Full unrestricted access across all operations, finances, employees, and settings.',
    isSystem: true,
    permissionCodes: PERMISSIONS.map((p) => p.code),
  },
  {
    id: 2,
    name: 'STORE_MANAGER',
    displayName: 'Store Manager',
    description: 'Manages inventory, purchases, suppliers, customers, orders, reports, and staff oversight.',
    isSystem: true,
    permissionCodes: [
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
  {
    id: 3,
    name: 'CASHIER',
    displayName: 'Cashier',
    description: 'Operates POS billing, customer selection, credit payments, receipts, and returns.',
    isSystem: true,
    permissionCodes: [
      'dashboard.view',
      'pos.access', 'sales.view', 'sales.return',
      'products.view', 'inventory.view',
      'customers.view', 'customers.write', 'loyalty.manage', 'credit.manage',
      'orders.view',
    ],
  },
  {
    id: 4,
    name: 'INVENTORY_MANAGER',
    displayName: 'Inventory Manager',
    description: 'Manages catalog, stock levels, adjustments, batch expiry dates, and goods receiving.',
    isSystem: true,
    permissionCodes: [
      'dashboard.view', 'reports.view',
      'products.view', 'products.write', 'categories.write',
      'inventory.view', 'inventory.adjust', 'expiry.manage',
      'suppliers.view', 'purchases.view', 'purchases.write',
      'orders.view',
    ],
  },
];

const CATEGORIES_SEED = [
  { name: 'Rice and Grains', description: 'Basmati, Ponni, Idli rice, millets, and wheat flour' },
  { name: 'Pulses & Lentils', description: 'Toor dal, urad dal, moong dal, chana, and rajma' },
  { name: 'Oil and Ghee', description: 'Gingelly, groundnut, sunflower, coconut oils and pure cow ghee' },
  { name: 'Spices', description: 'Whole spices, masala powders, turmeric, chilli, and condiments' },
  { name: 'Snacks', description: 'Biscuits, namkeen, chips, rusks, and traditional savouries' },
  { name: 'Beverages', description: 'Filter coffee, tea dust, health drinks, and fruit juices' },
  { name: 'Dairy Products', description: 'Milk, curd, paneer, butter, and cheese' },
  { name: 'Personal Care', description: 'Soaps, shampoos, toothpaste, hair oil, and skincare' },
  { name: 'Household Items', description: 'Pooja essentials, batteries, foil, scrubbers, and containers' },
  { name: 'Cleaning Products', description: 'Detergent powders, dishwash liquids, and floor cleaners' },
];

const BRANDS_SEED = [
  'Sri Murugan House',
  'Aashirvaad',
  'Fortune',
  'Tata Sampann',
  'Idhayam',
  'Aavin',
  'Amul',
  'Britannia',
  'Parle',
  'Bru',
  'Sakthi Masala',
  'Udhaiyam',
  'MTR',
  'Dabur',
  'Surf Excel',
  'Vim',
];

const UNITS_SEED = [
  { name: 'Pieces', shortCode: 'pcs', allowDecimal: false },
  { name: 'Kilograms', shortCode: 'kg', allowDecimal: true },
  { name: 'Grams', shortCode: 'g', allowDecimal: false },
  { name: 'Litres', shortCode: 'L', allowDecimal: true },
  { name: 'Millilitres', shortCode: 'ml', allowDecimal: false },
  { name: 'Packets', shortCode: 'pkt', allowDecimal: false },
  { name: 'Boxes', shortCode: 'box', allowDecimal: false },
  { name: 'Bottles', shortCode: 'btl', allowDecimal: false },
];

const RAW_PRODUCTS = [
  // Rice & Grains (12)
  ['Ponni Boiled Rice 5kg', 'Rice and Grains', 'Sri Murugan House', 'pkt', 265, 310, 340, 0, 15],
  ['Ponni Raw Rice 5kg', 'Rice and Grains', 'Sri Murugan House', 'pkt', 275, 325, 350, 0, 12],
  ['India Gate Classic Basmati 1kg', 'Rice and Grains', 'Fortune', 'pkt', 145, 175, 199, 5, 10],
  ['Seeraga Samba Rice 1kg', 'Rice and Grains', 'Sri Murugan House', 'pkt', 95, 120, 135, 0, 15],
  ['Idli Rice 5kg', 'Rice and Grains', 'Udhaiyam', 'pkt', 240, 285, 310, 0, 15],
  ['Aashirvaad Whole Wheat Atta 5kg', 'Rice and Grains', 'Aashirvaad', 'pkt', 215, 252, 275, 0, 12],
  ['Aashirvaad Multigrain Atta 5kg', 'Rice and Grains', 'Aashirvaad', 'pkt', 255, 298, 325, 0, 8],
  ['Ragi Finger Millet Flour 1kg', 'Rice and Grains', 'Tata Sampann', 'pkt', 58, 74, 85, 0, 10],
  ['Roasted Sooji / Rava 1kg', 'Rice and Grains', 'MTR', 'pkt', 54, 68, 78, 0, 12],
  ['Thick Poha / Aval 500g', 'Rice and Grains', 'Tata Sampann', 'pkt', 36, 48, 55, 0, 12],
  ['Mappillai Samba Red Rice 1kg', 'Rice and Grains', 'Sri Murugan House', 'pkt', 88, 112, 125, 0, 10],
  ['Foxtail Millet / Thinai 500g', 'Rice and Grains', 'Sri Murugan House', 'pkt', 62, 82, 95, 0, 8],

  // Pulses & Lentils (11)
  ['Udhaiyam Toor Dal 1kg', 'Pulses & Lentils', 'Udhaiyam', 'pkt', 148, 178, 195, 0, 15],
  ['Tata Sampann Toor Dal 1kg', 'Pulses & Lentils', 'Tata Sampann', 'pkt', 158, 188, 205, 0, 12],
  ['Udhaiyam Urad Dal Whole 1kg', 'Pulses & Lentils', 'Udhaiyam', 'pkt', 135, 165, 180, 0, 15],
  ['Moong Dal Split 1kg', 'Pulses & Lentils', 'Tata Sampann', 'pkt', 124, 152, 170, 0, 10],
  ['Chana Dal / Bengal Gram 1kg', 'Pulses & Lentils', 'Udhaiyam', 'pkt', 84, 106, 120, 0, 12],
  ['Roasted Gram / Pottukadalai 500g', 'Pulses & Lentils', 'Sri Murugan House', 'pkt', 60, 78, 88, 0, 10],
  ['Kabuli Chana Big 500g', 'Pulses & Lentils', 'Tata Sampann', 'pkt', 78, 98, 110, 0, 10],
  ['Green Moong Whole 500g', 'Pulses & Lentils', 'Sri Murugan House', 'pkt', 66, 84, 95, 0, 10],
  ['Masoor Dal Red 500g', 'Pulses & Lentils', 'Tata Sampann', 'pkt', 56, 72, 82, 0, 8],
  ['Raw Peanuts / Groundnut 500g', 'Pulses & Lentils', 'Sri Murugan House', 'pkt', 72, 92, 105, 0, 12],
  ['Black Eyed Peas / Karamani 500g', 'Pulses & Lentils', 'Sri Murugan House', 'pkt', 58, 76, 88, 0, 8],

  // Oil & Ghee (11)
  ['Idhayam Gingelly Oil 1L', 'Oil and Ghee', 'Idhayam', 'btl', 325, 365, 395, 5, 10],
  ['Idhayam Gingelly Oil 500ml', 'Oil and Ghee', 'Idhayam', 'btl', 168, 192, 210, 5, 12],
  ['Fortune Sunlite Refined Oil 1L', 'Oil and Ghee', 'Fortune', 'pkt', 122, 142, 160, 5, 18],
  ['Fortune Groundnut Oil 1L', 'Oil and Ghee', 'Fortune', 'btl', 175, 205, 225, 5, 10],
  ['Cold Pressed Coconut Oil 500ml', 'Oil and Ghee', 'Sri Murugan House', 'btl', 145, 178, 195, 5, 10],
  ['Aavin Pure Cow Ghee 500ml', 'Oil and Ghee', 'Aavin', 'btl', 310, 355, 390, 12, 8],
  ['Amul Pure Ghee 1L Carton', 'Oil and Ghee', 'Amul', 'box', 580, 645, 710, 12, 6],
  ['Fortune Rice Bran Oil 1L', 'Oil and Ghee', 'Fortune', 'pkt', 134, 156, 175, 5, 10],
  ['Idhayam Mantra Groundnut Oil 1L', 'Oil and Ghee', 'Idhayam', 'btl', 188, 218, 240, 5, 8],
  ['Dabur Mustard Oil 1L', 'Oil and Ghee', 'Dabur', 'btl', 152, 178, 198, 5, 8],
  ['Castor Lamp Oil / Vilakku Ennai 500ml', 'Oil and Ghee', 'Sri Murugan House', 'btl', 92, 115, 130, 5, 8],

  // Spices (12)
  ['Sakthi Turmeric Powder 200g', 'Spices', 'Sakthi Masala', 'pkt', 46, 58, 65, 5, 15],
  ['Sakthi Chilli Powder 200g', 'Spices', 'Sakthi Masala', 'pkt', 64, 78, 88, 5, 15],
  ['Sakthi Sambar Powder 200g', 'Spices', 'Sakthi Masala', 'pkt', 58, 72, 82, 5, 15],
  ['Sakthi Rasam Powder 100g', 'Spices', 'Sakthi Masala', 'pkt', 34, 44, 50, 5, 12],
  ['Sakthi Coriander Powder 200g', 'Spices', 'Sakthi Masala', 'pkt', 42, 54, 62, 5, 12],
  ['MTR Garam Masala 100g', 'Spices', 'MTR', 'pkt', 52, 66, 75, 5, 10],
  ['Black Pepper Whole 100g', 'Spices', 'Tata Sampann', 'pkt', 82, 104, 118, 5, 10],
  ['Cumin Seeds / Jeera 200g', 'Spices', 'Tata Sampann', 'pkt', 95, 118, 135, 5, 10],
  ['Mustard Seeds / Kadugu 200g', 'Spices', 'Sri Murugan House', 'pkt', 28, 38, 45, 5, 15],
  ['Green Cardamom / Elakkai 50g', 'Spices', 'Sri Murugan House', 'pkt', 110, 142, 165, 5, 8],
  ['Tata Iodized Salt 1kg', 'Spices', 'Tata Sampann', 'pkt', 21, 26, 28, 0, 25],
  ['Seedless Tamarind 500g', 'Spices', 'Sri Murugan House', 'pkt', 74, 96, 110, 5, 12],

  // Snacks (12)
  ['Britannia Good Day Butter 200g', 'Snacks', 'Britannia', 'pkt', 34, 42, 48, 18, 20],
  ['Britannia Marie Gold 250g', 'Snacks', 'Britannia', 'pkt', 28, 35, 40, 18, 20],
  ['Parle-G Gold Biscuits 250g', 'Snacks', 'Parle', 'pkt', 22, 28, 32, 18, 25],
  ['Parle Monaco Salted 200g', 'Snacks', 'Parle', 'pkt', 26, 33, 38, 18, 15],
  ['Britannia Milk Bikis 200g', 'Snacks', 'Britannia', 'pkt', 29, 36, 42, 18, 15],
  ['Britannia Cake Rusk 200g', 'Snacks', 'Britannia', 'pkt', 42, 52, 60, 18, 12],
  ['Madras Mixture Spicy 250g', 'Snacks', 'Sri Murugan House', 'pkt', 52, 68, 78, 12, 12],
  ['Kai Murukku Traditional 200g', 'Snacks', 'Sri Murugan House', 'pkt', 48, 64, 75, 12, 10],
  ['Masala Peanuts 150g', 'Snacks', 'Sri Murugan House', 'pkt', 32, 44, 50, 12, 12],
  ['Banana Chips Pepper 200g', 'Snacks', 'Sri Murugan House', 'pkt', 64, 82, 95, 12, 10],
  ['MTR Masala Khakhra 180g', 'Snacks', 'MTR', 'pkt', 46, 58, 68, 12, 8],
  ['Parle Hide & Seek Choco Chip 120g', 'Snacks', 'Parle', 'pkt', 25, 32, 38, 18, 15],

  // Beverages (10)
  ['Bru Instant Coffee 100g Jar', 'Beverages', 'Bru', 'btl', 155, 186, 215, 18, 10],
  ['Bru Gold Freeze Dried Coffee 50g', 'Beverages', 'Bru', 'btl', 128, 154, 180, 18, 8],
  ['South Indian Filter Coffee Powder 250g', 'Beverages', 'Sri Murugan House', 'pkt', 112, 138, 155, 5, 12],
  ['Chakra Gold Dust Tea 250g', 'Beverages', 'Tata Sampann', 'pkt', 115, 138, 155, 5, 12],
  ['3 Roses Natural Care Tea 250g', 'Beverages', 'Bru', 'pkt', 132, 158, 178, 5, 10],
  ['Dabur Honey 500g Bottle', 'Beverages', 'Dabur', 'btl', 175, 210, 245, 5, 8],
  ['MTR Badam Drink Mix 200g', 'Beverages', 'MTR', 'pkt', 98, 122, 140, 18, 10],
  ['Dabur Real Mango Juice 1L', 'Beverages', 'Dabur', 'box', 92, 112, 130, 12, 12],
  ['Dabur Real Mixed Fruit 1L', 'Beverages', 'Dabur', 'box', 94, 114, 130, 12, 12],
  ['Nannari Sarbath Concentrate 700ml', 'Beverages', 'Sri Murugan House', 'btl', 115, 145, 165, 12, 8],

  // Dairy Products (10)
  ['Aavin Standardized Milk 500ml', 'Dairy Products', 'Aavin', 'pkt', 21, 24, 25, 0, 30],
  ['Aavin Full Cream Milk 500ml', 'Dairy Products', 'Aavin', 'pkt', 26, 30, 32, 0, 25],
  ['Aavin Fresh Curd 500ml', 'Dairy Products', 'Aavin', 'pkt', 30, 36, 38, 0, 20],
  ['Amul Pasteurised Butter 100g', 'Dairy Products', 'Amul', 'box', 48, 56, 60, 12, 15],
  ['Amul Pasteurised Butter 500g', 'Dairy Products', 'Amul', 'box', 238, 270, 295, 12, 8],
  ['Amul Fresh Paneer 200g', 'Dairy Products', 'Amul', 'pkt', 76, 92, 102, 5, 12],
  ['Amul Cheese Slices 200g', 'Dairy Products', 'Amul', 'pkt', 112, 134, 150, 12, 10],
  ['Amul Taaza Toned Milk 1L Tetra', 'Dairy Products', 'Amul', 'box', 62, 72, 76, 0, 15],
  ['Britannia Cheese Cubes 200g', 'Dairy Products', 'Britannia', 'box', 110, 130, 145, 12, 8],
  ['Aavin Khoa / Palkova 200g', 'Dairy Products', 'Aavin', 'box', 96, 118, 130, 5, 8],

  // Personal Care (10)
  ['Dabur Red Toothpaste 200g', 'Personal Care', 'Dabur', 'box', 94, 114, 135, 18, 12],
  ['Dabur Meswak Toothpaste 200g', 'Personal Care', 'Dabur', 'box', 86, 105, 125, 18, 10],
  ['Dabur Amla Hair Oil 275ml', 'Personal Care', 'Dabur', 'btl', 118, 142, 165, 18, 10],
  ['Parachute Pure Coconut Hair Oil 300ml', 'Personal Care', 'Dabur', 'btl', 115, 138, 158, 18, 12],
  ['Traditional Neem Bath Soap 125g', 'Personal Care', 'Sri Murugan House', 'pcs', 28, 36, 42, 18, 20],
  ['Sandalwood Bath Soap Pack of 4', 'Personal Care', 'Sri Murugan House', 'pkt', 112, 140, 165, 18, 12],
  ['Herbal Shikakai Shampoo 180ml', 'Personal Care', 'Dabur', 'btl', 98, 122, 145, 18, 10],
  ['Dabur Gulabari Rose Water 250ml', 'Personal Care', 'Dabur', 'btl', 72, 88, 102, 18, 8],
  ['Cotton Swabs / Ear Buds 100s', 'Personal Care', 'Sri Murugan House', 'box', 28, 38, 45, 12, 15],
  ['Aloe Vera Moisturizing Gel 150g', 'Personal Care', 'Dabur', 'btl', 82, 104, 125, 18, 8],

  // Household Items (9)
  ['Pooja Camphor / Karpooram 100g', 'Household Items', 'Sri Murugan House', 'box', 78, 98, 115, 5, 10],
  ['Sandal Agarbathi Incense 120 Sticks', 'Household Items', 'Sri Murugan House', 'pkt', 42, 56, 65, 5, 15],
  ['Sambrani Dhoop Cups Pack of 12', 'Household Items', 'Sri Murugan House', 'box', 45, 62, 75, 5, 12],
  ['Aluminium Foil Roll 9m', 'Household Items', 'Sri Murugan House', 'box', 58, 76, 90, 18, 10],
  ['Food Grade Cling Wrap 30m', 'Household Items', 'Sri Murugan House', 'box', 68, 88, 105, 18, 8],
  ['Stainless Steel Scrubber Pack of 3', 'Household Items', 'Vim', 'pkt', 34, 46, 55, 18, 15],
  ['Garbage Bags Medium 30s Roll', 'Household Items', 'Sri Murugan House', 'pkt', 48, 64, 75, 18, 12],
  ['Safety Matchbox Bundle 10s', 'Household Items', 'Sri Murugan House', 'pkt', 14, 20, 25, 12, 25],
  ['Cotton Wicks / Thirigal Pack 200s', 'Household Items', 'Sri Murugan House', 'pkt', 18, 26, 32, 5, 15],

  // Cleaning Products (8)
  ['Surf Excel Quick Wash 1kg', 'Cleaning Products', 'Surf Excel', 'pkt', 178, 210, 240, 18, 12],
  ['Surf Excel Easy Wash 500g', 'Cleaning Products', 'Surf Excel', 'pkt', 64, 78, 88, 18, 15],
  ['Surf Excel Matic Liquid Top Load 1L', 'Cleaning Products', 'Surf Excel', 'btl', 195, 232, 265, 18, 10],
  ['Vim Dishwash Liquid Lemon 500ml', 'Cleaning Products', 'Vim', 'btl', 88, 106, 122, 18, 15],
  ['Vim Dishwash Bar 300g', 'Cleaning Products', 'Vim', 'pcs', 24, 30, 35, 18, 25],
  ['Pine Disinfectant Floor Cleaner 1L', 'Cleaning Products', 'Sri Murugan House', 'btl', 76, 98, 115, 18, 12],
  ['Toilet Bowl Cleaner 500ml', 'Cleaning Products', 'Sri Murugan House', 'btl', 68, 88, 105, 18, 12],
  ['Glass & Surface Spray Cleaner 500ml', 'Cleaning Products', 'Sri Murugan House', 'btl', 72, 92, 110, 18, 10],
];

const SUPPLIERS_SEED = [
  ['Kaveri Agro Grains & Mills', 'Senthil Kumar', '9842211001', 'sales@kaveriagro.in', '18, Market Road, Erode', 'Erode', 'Tamil Nadu', '33AAACK1122D1Z8', 15],
  ['Coimbatore FMCG Distributors', 'Balasubramanian', '9842211002', 'orders@cbefmcg.in', '114, Avinashi Road', 'Coimbatore', 'Tamil Nadu', '33AAACF4411M1Z2', 30],
  ['Kongu Oil & Ghee Traders', 'Natarajan V', '9842211003', 'konguoils@gmail.com', '7, Pollachi Main Road', 'Pollachi', 'Tamil Nadu', '33AAACK8899R1Z1', 15],
  ['Madurai Spice & Masala Depot', 'Meenakshi Sundaram', '9842211004', 'maduraispices@in.com', '52, East Masi Street', 'Madurai', 'Tamil Nadu', '33AAACM7721A1Z4', 30],
  ['Nilgiris Dairy & Cold Chain', 'Prakash Raj', '9842211005', 'dispatch@nilgirisdairy.in', '9, Mettupalayam Road', 'Coimbatore', 'Tamil Nadu', '33AAACN3344P1Z9', 7],
  ['South India Beverages Agency', 'Aravindhan K', '9842211006', 'sibev@outlook.com', '23, Trichy Road', 'Salem', 'Tamil Nadu', '33AAACS6655E1Z3', 21],
  ['Sri Lakshmi Snacks & Bakery', 'Lakshmi Narayanan', '9842211007', 'lakshmisnacks@in.com', '41, RS Puram West', 'Coimbatore', 'Tamil Nadu', '33AAACL9988N1Z6', 14],
  ['Tiruppur Home & Hygiene Supply', 'Murugesan S', '9842211008', 'thhs@gmail.com', '88, Kangayam Road', 'Tiruppur', 'Tamil Nadu', '33AAACT2233K1Z5', 30],
  ['Chennai National Brands Hub', 'Venkatesh R', '9842211009', 'cnbh@enterprises.in', '12, Koyambedu Market', 'Chennai', 'Tamil Nadu', '33AAACC5544B1Z7', 30],
  ['Dindigul Pulses & Dal Co.', 'Karthikeyan P', '9842211010', 'dindigul@dalco.in', '64, Palani Road', 'Dindigul', 'Tamil Nadu', '33AAACD1199F1Z0', 20],
];

const CUSTOMERS_SEED = [
  ['Anitha Subramanian', '9894010001', 'anitha@example.in', 10000],
  ['Karthik Rajendran', '9894010002', 'karthik.r@example.in', 8000],
  ['Priya Dharshini', '9894010003', 'priya.d@example.in', 6000],
  ['Sundararajan M', '9894010004', 'sundar@example.in', 12000],
  ['Divya Krishnan', '9894010005', 'divya.k@example.in', 5000],
  ['Vigneshwaran S', '9894010006', 'vignesh@example.in', 5000],
  ['Meena Kumari', '9894010007', 'meena@example.in', 7500],
  ['Saravanan P', '9894010008', 'saravanan@example.in', 10000],
  ['Kavitha Mohan', '9894010009', 'kavitha@example.in', 5000],
  ['Ramesh Babu', '9894010010', 'ramesh@example.in', 8000],
  ['Nandhini Velu', '9894010011', 'nandhini@example.in', 5000],
  ['Suresh Gopi', '9894010012', 'suresh@example.in', 6000],
  ['Deepa Lakshmanan', '9894010013', 'deepa@example.in', 5000],
  ['Arjun Prakash', '9894010014', 'arjun@example.in', 15000],
  ['Revathi Balaji', '9894010015', 'revathi@example.in', 5000],
  ['Ganesh Moorthy', '9894010016', 'ganesh@example.in', 7000],
  ['Shanthi Devi', '9894010017', 'shanthi@example.in', 5000],
  ['Praveen Kumar', '9894010018', 'praveen@example.in', 5000],
  ['Uma Maheswari', '9894010019', 'uma@example.in', 9000],
  ['Manikandan T', '9894010020', 'mani@example.in', 5000],
  ['Janani Sriram', '9894010021', 'janani@example.in', 5000],
  ['Balamurugan K', '9894010022', 'bala@example.in', 6500],
  ['Gayathri Ramesh', '9894010023', 'gayathri@example.in', 5000],
  ['Dinesh Natarajan', '9894010024', 'dinesh@example.in', 5000],
  ['Vasanthi Selvam', '9894010025', 'vasanthi@example.in', 7500],
  ['Harishankar V', '9894010026', 'hari@example.in', 5000],
  ['Kalyani Prasad', '9894010027', 'kalyani@example.in', 5000],
  ['Sathishwaran N', '9894010028', 'sathish@example.in', 8000],
  ['Lavanya Sekar', '9894010029', 'lavanya@example.in', 5000],
  ['Mohanraj C', '9894010030', 'mohan@example.in', 10000],
];

const roundMoney = (val) => Math.round((Number(val) + Number.EPSILON) * 100) / 100;
const slugify = (s) => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function buildInitialMockDb() {
  const now = new Date();
  const daysAgoIso = (days, hour = 10, min = 0) => {
    const d = new Date(now.getTime() - days * 86400000);
    d.setHours(hour, min, 0, 0);
    return d.toISOString();
  };
  const daysAheadIso = (days) => new Date(now.getTime() + days * 86400000).toISOString();

  const roles = ROLES_SEED.map((r) => ({ ...r, permissionCodes: [...r.permissionCodes] }));

  const staffSpecs = [
    [1, 'dharshan', 'Dharshan', '9842200001', 1, 'EMP-001', 'Store Owner', 'Management', 0],
    [2, 'manager@srimurugan.in', 'Selvakumar R', '9842200002', 2, 'EMP-002', 'Store Manager', 'Operations', 38000],
    [3, 'cashier@srimurugan.in', 'Kavya Natarajan', '9842200003', 3, 'EMP-003', 'Senior Cashier', 'Billing', 20000],
    [4, 'inventory@srimurugan.in', 'Arunachalam P', '9842200004', 4, 'EMP-004', 'Inventory Lead', 'Warehouse', 24000],
  ];

  const users = staffSpecs.map(([id, email, fullName, phone, roleId]) => ({
    id,
    email,
    password: id === 1 ? '0000' : APP_DEFAULTS.demoStaffPassword,
    fullName,
    phone,
    roleId,
    isActive: id === 1,
    lastLoginAt: daysAgoIso(0, 9, 15),
    isDemo: true,
  }));

  const employees = staffSpecs.map(([id, , , , , employeeCode, designation, department, salary]) => ({
    id,
    employeeCode,
    userId: id,
    designation,
    department,
    salary,
    status: 'ACTIVE',
    isDemo: true,
  }));

  const categories = CATEGORIES_SEED.map((c, idx) => ({
    id: idx + 1,
    name: c.name,
    slug: slugify(c.name),
    description: c.description,
    isActive: true,
    isDemo: true,
  }));
  const catByName = new Map(categories.map((c) => [c.name, c]));

  const brands = BRANDS_SEED.map((name, idx) => ({ id: idx + 1, name, isDemo: true }));
  const brandByName = new Map(brands.map((b) => [b.name, b]));

  const units = UNITS_SEED.map((u, idx) => ({ id: idx + 1, ...u, isDemo: true }));
  const unitByCode = new Map(units.map((u) => [u.shortCode, u]));

  const suppliers = SUPPLIERS_SEED.map(
    ([businessName, contactPerson, phone, email, address, city, state, gstin, paymentTermsDays], i) => ({
      id: i + 1,
      supplierCode: `SUP-${String(i + 101).padStart(4, '0')}`,
      businessName,
      contactPerson,
      phone,
      email,
      address,
      city,
      state,
      gstin,
      paymentTermsDays,
      isActive: true,
      isDemo: true,
    })
  );

  const products = [];
  const batches = [];
  const inventoryTransactions = [];
  const supplierProducts = [];
  let nextBatchId = 1;
  let nextInvTxnId = 1;
  let nextSupProdId = 1;

  RAW_PRODUCTS.forEach(([name, cat, brand, unit, purchasePrice, sellingPrice, mrp, taxRate, minStock], i) => {
    const id = i + 1;
    const num = String(i + 101).padStart(4, '0');
    const prefix = cat.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase();
    const sku = `SM-${prefix}-${num}`;
    const trackExpiry = !['Household Items', 'Cleaning Products'].includes(cat);

    const prod = {
      id,
      name,
      sku,
      barcode: `89010580${String(1000 + i)}`,
      categoryId: catByName.get(cat).id,
      brandId: brandByName.get(brand).id,
      unitId: unitByCode.get(unit).id,
      description: `${name} by ${brand}. Quality provision store staple.`,
      purchasePrice,
      sellingPrice,
      mrp,
      taxRate,
      hsnCode: taxRate === 0 ? '1006' : taxRate === 5 ? '1515' : '2106',
      position: i === 0 ? 'Rack number 10' : null,
      minStockLevel: minStock,
      trackExpiry,
      isActive: true,
      isDemo: true,
    };
    products.push(prod);

    const sup = suppliers[i % suppliers.length];
    supplierProducts.push({
      id: nextSupProdId++,
      supplierId: sup.id,
      productId: id,
      supplyPrice: purchasePrice,
      isPreferred: true,
    });
    let qty = 35 + (i % 45);
    if ([2, 14, 27, 45, 62, 85].includes(i)) {
      qty = Math.max(2, Math.floor(minStock / 2));
    }

    let expiryDate = null;
    if (trackExpiry) {
      if (i % 19 === 0) expiryDate = daysAheadIso(6);
      else if (i % 13 === 0) expiryDate = daysAheadIso(14);
      else if (i % 11 === 0) expiryDate = daysAheadIso(25);
      else expiryDate = daysAheadIso(90 + (i % 180));
    }

    const batchId = nextBatchId++;
    const location = i % 5 === 0 ? 'GODOWN' : 'MAIN_STORE';
    batches.push({
      id: batchId,
      batchNumber: `B-${sku.slice(-4)}-01`,
      productId: id,
      supplierId: sup.id,
      mfgDate: daysAgoIso(30),
      expiryDate,
      quantityReceived: qty,
      availableQty: qty,
      reservedQty: 0,
      costPrice: purchasePrice,
      location,
      status: 'ACTIVE',
      isDemo: true,
    });

    inventoryTransactions.push({
      id: nextInvTxnId++,
      productId: id,
      batchId,
      type: 'STOCK_IN',
      quantityChange: qty,
      balanceAfter: qty,
      unitCost: purchasePrice,
      location,
      referenceType: 'SEED_OPENING',
      reason: 'Opening demo inventory',
      createdById: 1,
      createdAt: daysAgoIso(25),
      isDemo: true,
    });

    if ([61, 63, 49].includes(i)) {
      const expBatchId = nextBatchId++;
      batches.push({
        id: expBatchId,
        batchNumber: `B-${sku.slice(-4)}-EXP`,
        productId: id,
        supplierId: sup.id,
        mfgDate: daysAgoIso(60),
        expiryDate: daysAgoIso(4),
        quantityReceived: 6,
        availableQty: 4,
        reservedQty: 0,
        costPrice: purchasePrice,
        location: 'MAIN_STORE',
        status: 'ACTIVE',
        isDemo: true,
      });
      inventoryTransactions.push({
        id: nextInvTxnId++,
        productId: id,
        batchId: expBatchId,
        type: 'STOCK_IN',
        quantityChange: 4,
        balanceAfter: 4,
        unitCost: purchasePrice,
        location: 'MAIN_STORE',
        referenceType: 'SEED_OPENING',
        reason: 'Demo expired batch for wastage tracking',
        createdById: 1,
        createdAt: daysAgoIso(20),
        isDemo: true,
      });
    }
  });

  const customers = [];
  const addresses = [];
  const loyaltyAccounts = [];

  CUSTOMERS_SEED.forEach(([fullName, phone, email, creditLimit], i) => {
    const id = i + 1;
    customers.push({
      id,
      customerCode: `CUST-${String(i + 1001).padStart(4, '0')}`,
      fullName,
      phone,
      email,
      password: APP_DEFAULTS.demoCustomerPassword,
      creditLimit,
      isDemo: true,
    });

    addresses.push({
      id,
      customerId: id,
      label: 'Home',
      line1: `${12 + i}, ${i % 2 === 0 ? 'DB Road, RS Puram' : 'Cross Cut Road, Gandhipuram'}`,
      city: 'Coimbatore',
      state: 'Tamil Nadu',
      pincode: i % 2 === 0 ? '641002' : '641012',
      isDefault: true,
      isDemo: true,
    });

    const pts = (i * 110) % 2200;
    const tier = pts >= 1500 ? 'GOLD' : pts >= 500 ? 'SILVER' : 'BRONZE';
    loyaltyAccounts.push({
      id,
      customerId: id,
      membershipNo: `MEM-${String(i + 10001).padStart(5, '0')}`,
      tier,
      pointsBalance: pts,
      lifetimePoints: pts + 150,
      isDemo: true,
    });
  });

  // Purchase orders, goods receipts & supplier payments
  const purchaseOrders = [];
  const goodsReceipts = [];
  const supplierPayments = [];
  let nextPoItemId = 1;
  const trackingSequence = ['VERIFIED', 'VERIFIED', 'RECEIVED', 'RECEIVED', 'DELIVERY_IN_PROGRESS', 'TO_ORDER'];

  for (let sIdx = 0; sIdx < 6; sIdx += 1) {
    const sup = suppliers[sIdx % suppliers.length];
    const p1 = products[sIdx * 3];
    const p2 = products[sIdx * 3 + 1];
    const sub1 = roundMoney(20 * p1.purchasePrice);
    const tax1 = roundMoney((sub1 * p1.taxRate) / 100);
    const sub2 = roundMoney(15 * p2.purchasePrice);
    const tax2 = roundMoney((sub2 * p2.taxRate) / 100);
    const poSub = roundMoney(sub1 + sub2);
    const poTax = roundMoney(tax1 + tax2);
    const poTotal = roundMoney(poSub + poTax);
    const trackingStatus = trackingSequence[sIdx] || 'TO_ORDER';
    const status = trackingStatus === 'TO_ORDER' ? 'DRAFT' : trackingStatus === 'DELIVERY_IN_PROGRESS' ? 'APPROVED' : 'RECEIVED';

    const poItems = [
      {
        id: nextPoItemId++,
        productId: p1.id,
        orderedQty: 20,
        receivedQty: status === 'RECEIVED' ? 20 : 0,
        unitCost: p1.purchasePrice,
        taxRate: p1.taxRate,
        taxAmount: tax1,
        totalAmount: roundMoney(sub1 + tax1),
      },
      {
        id: nextPoItemId++,
        productId: p2.id,
        orderedQty: 15,
        receivedQty: status === 'RECEIVED' ? 15 : 0,
        unitCost: p2.purchasePrice,
        taxRate: p2.taxRate,
        taxAmount: tax2,
        totalAmount: roundMoney(sub2 + tax2),
      },
    ];

    const po = {
      id: sIdx + 1,
      poNumber: `PO-${getCurrentYear()}-${String(1001 + sIdx)}`,
      supplierId: sup.id,
      status,
      trackingStatus,
      orderDate: daysAgoIso(12 - sIdx),
      expectedDate: daysAheadIso(3),
      verifiedAt: trackingStatus === 'VERIFIED' ? daysAgoIso(9 - sIdx) : null,
      verifiedById: trackingStatus === 'VERIFIED' ? 1 : null,
      notes:
        trackingStatus === 'TO_ORDER'
          ? 'Low shelf stock — place order with supplier'
          : trackingStatus === 'DELIVERY_IN_PROGRESS'
          ? 'Dispatched by supplier, awaiting morning delivery'
          : trackingStatus === 'RECEIVED'
          ? 'Delivered at store counter, pending quality verification'
          : 'Quantity & expiry verified by shopkeeper',
      subtotal: poSub,
      taxAmount: poTax,
      totalAmount: poTotal,
      createdById: 1,
      approvedById: status !== 'DRAFT' ? 1 : null,
      approvedAt: status !== 'DRAFT' ? daysAgoIso(11 - sIdx) : null,
      items: poItems,
      isDemo: true,
    };
    purchaseOrders.push(po);

    if (status === 'RECEIVED') {
      const gr = {
        id: goodsReceipts.length + 1,
        receiptNumber: `GRN-${getCurrentYear()}-${String(1001 + sIdx)}`,
        purchaseOrderId: po.id,
        supplierId: sup.id,
        supplierInvoiceNo: `INV-SUP-${800 + sIdx}`,
        receivedDate: daysAgoIso(10 - sIdx),
        subtotal: poSub,
        taxAmount: poTax,
        totalAmount: poTotal,
        receivedById: 1,
        isDemo: true,
      };
      goodsReceipts.push(gr);

      if (sIdx < 2) {
        const payAmt = sIdx === 0 ? poTotal : roundMoney(poTotal * 0.5);
        supplierPayments.push({
          id: supplierPayments.length + 1,
          paymentNumber: `SPAY-0100${sIdx + 1}`,
          supplierId: sup.id,
          goodsReceiptId: gr.id,
          amount: payAmt,
          method: 'BANK_TRANSFER',
          reference: `NEFT-${202600 + sIdx}`,
          notes: sIdx === 0 ? 'Full settlement' : '50% advance payment',
          paidAt: daysAgoIso(6 - sIdx),
          createdById: 1,
          isDemo: true,
        });
      }
    }
  }

  // Sales across last 20 days + Today + Credit Ledger + Loyalty Txns
  const sales = [];
  const customerLedger = [];
  const loyaltyTransactions = [];
  let nextSaleItemId = 1;
  let nextPaymentId = 1;
  const paymentModes = ['CASH', 'UPI', 'CARD', 'UPI', 'CASH', 'CREDIT'];

  for (let i = 0; i < 24; i += 1) {
    const daysAgo = i < 4 ? 0 : Math.floor((i - 2) * 0.9);
    const createdAt = daysAgoIso(daysAgo, 10 + (i % 9), (i * 13) % 55);
    const cust = customers[i % customers.length];
    const pA = products[(i * 4) % products.length];
    const pB = products[(i * 4 + 7) % products.length];
    const qA = 1 + (i % 3);
    const qB = 1 + ((i + 1) % 2);

    const netA = roundMoney(qA * pA.sellingPrice);
    const taxA = roundMoney((netA * pA.taxRate) / 100);
    const netB = roundMoney(qB * pB.sellingPrice);
    const taxB = roundMoney((netB * pB.taxRate) / 100);
    const subtotal = roundMoney(netA + netB);
    const taxAmount = roundMoney(taxA + taxB);
    const totalAmount = roundMoney(subtotal + taxAmount);

    const method = paymentModes[i % paymentModes.length];
    const isCredit = method === 'CREDIT';
    const saleId = i + 1;
    const invoiceNumber = `${APP_DEFAULTS.invoicePrefix}-${getCurrentYear()}-${String(1100 + i).padStart(5, '0')}`;

    sales.push({
      id: saleId,
      invoiceNumber,
      customerId: cust.id,
      cashierId: 3,
      channel: 'POS',
      status: 'COMPLETED',
      subtotal,
      discountAmount: 0,
      loyaltyDiscount: 0,
      taxAmount,
      totalAmount,
      paidAmount: isCredit ? 0 : totalAmount,
      creditAmount: isCredit ? totalAmount : 0,
      createdAt,
      items: [
        {
          id: nextSaleItemId++,
          productId: pA.id,
          quantity: qA,
          unitPrice: pA.sellingPrice,
          costPrice: pA.purchasePrice,
          discountAmount: 0,
          taxRate: pA.taxRate,
          taxAmount: taxA,
          totalAmount: roundMoney(netA + taxA),
        },
        {
          id: nextSaleItemId++,
          productId: pB.id,
          quantity: qB,
          unitPrice: pB.sellingPrice,
          costPrice: pB.purchasePrice,
          discountAmount: 0,
          taxRate: pB.taxRate,
          taxAmount: taxB,
          totalAmount: roundMoney(netB + taxB),
        },
      ],
      payments: [
        {
          id: nextPaymentId++,
          method,
          amount: totalAmount,
          status: isCredit ? 'PENDING' : 'PAID',
          paidAt: createdAt,
          reference: null,
        },
      ],
      isDemo: true,
    });

    if (isCredit) {
      const custEntries = customerLedger.filter((e) => e.customerId === cust.id);
      const prevBal = custEntries.length ? custEntries[custEntries.length - 1].balanceAfter : 0;
      const newBal = roundMoney(prevBal + totalAmount);
      customerLedger.push({
        id: customerLedger.length + 1,
        customerId: cust.id,
        entryType: 'CREDIT_SALE',
        debit: totalAmount,
        credit: 0,
        balanceAfter: newBal,
        dueDate: daysAgoIso(daysAgo - 10),
        referenceType: 'SALE',
        referenceId: saleId,
        notes: `Credit purchase on ${invoiceNumber}`,
        createdById: 3,
        createdAt,
        isDemo: true,
      });
    } else {
      const la = loyaltyAccounts[i % loyaltyAccounts.length];
      const earned = Math.floor((totalAmount / 100) * 2);
      if (earned > 0) {
        loyaltyTransactions.push({
          id: loyaltyTransactions.length + 1,
          loyaltyAccountId: la.id,
          saleId,
          type: 'EARN',
          points: earned,
          rupeeValue: earned,
          description: `Earned on ${invoiceNumber}`,
          createdAt,
          isDemo: true,
        });
      }
    }
  }

  // Overdue partial payment showcase entry for customer #6 (Vigneshwaran S)
  const debtorId = customers[5].id;
  const existingDebtorBal = customerLedger
    .filter((e) => e.customerId === debtorId)
    .reduce((acc, e) => roundMoney(acc + e.debit - e.credit), 0);
  customerLedger.push({
    id: customerLedger.length + 1,
    customerId: debtorId,
    entryType: 'CREDIT_SALE',
    debit: 1500,
    credit: 0,
    balanceAfter: roundMoney(existingDebtorBal + 1500),
    dueDate: daysAgoIso(2),
    notes: 'Monthly household provision credit',
    createdById: 3,
    createdAt: daysAgoIso(16),
    isDemo: true,
  });
  customerLedger.push({
    id: customerLedger.length + 1,
    customerId: debtorId,
    entryType: 'PAYMENT_RECEIVED',
    debit: 0,
    credit: 700,
    balanceAfter: roundMoney(existingDebtorBal + 800),
    paymentMethod: 'UPI',
    receiptNumber: 'CR-01001',
    notes: 'Partial UPI settlement',
    createdById: 3,
    createdAt: daysAgoIso(5),
    isDemo: true,
  });

  // Sample Online Orders
  const orderStatuses = ['PENDING', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
  const onlineOrders = [];
  let nextOnlineItemId = 1;

  orderStatuses.forEach((status, oIdx) => {
    const cust = customers[oIdx];
    const addr = addresses.find((a) => a.customerId === cust.id);
    const prod = products[oIdx * 2];
    const qty = 2;
    const sub = roundMoney(qty * prod.sellingPrice);
    const tax = roundMoney((sub * prod.taxRate) / 100);
    const fee = oIdx % 2 === 0 && sub < 500 ? 30 : 0;
    const total = roundMoney(sub + tax + fee);

    onlineOrders.push({
      id: oIdx + 1,
      orderNumber: `ORD-${getCurrentYear()}-${String(1001 + oIdx)}`,
      customerId: cust.id,
      addressId: addr?.id || null,
      fulfillmentType: oIdx % 2 === 0 ? 'DELIVERY' : 'PICKUP',
      paymentMethod: oIdx % 2 === 0 ? 'COD' : 'PAY_AT_STORE',
      paymentStatus: status === 'DELIVERED' ? 'PAID' : 'PENDING',
      status,
      subtotal: sub,
      taxAmount: tax,
      deliveryFee: fee,
      totalAmount: total,
      deliveryPersonName: status === 'OUT_FOR_DELIVERY' ? 'Murugan Delivery' : null,
      deliveryPersonPhone: status === 'OUT_FOR_DELIVERY' ? '9842299887' : null,
      saleId: null,
      createdAt: daysAgoIso(Math.max(0, 4 - oIdx), 11 + oIdx, 20),
      items: [
        {
          id: nextOnlineItemId++,
          productId: prod.id,
          quantity: qty,
          unitPrice: prod.sellingPrice,
          taxRate: prod.taxRate,
          taxAmount: tax,
          totalAmount: roundMoney(sub + tax),
        },
      ],
      isDemo: true,
    });
  });

  // Operating Expenses
  const expenses = [
    ['RENT', 'Store monthly premises rent (RS Puram)', 22000, 'BANK_TRANSFER'],
    ['ELECTRICITY', 'TNEB Commercial electricity bill', 4850, 'UPI'],
    ['PACKAGING', 'Carry bags, paper rolls & thermal billing paper', 1800, 'CASH'],
    ['TRANSPORT', 'Local auto freight & unloading charges', 1250, 'CASH'],
  ].map(([category, description, amount, paymentMode], idx) => ({
    id: idx + 1,
    category,
    description,
    amount,
    paymentMode,
    expenseDate: daysAgoIso(3),
    createdById: 1,
    isDemo: true,
  }));

  // Notifications (Inbox with Subtasks & Actionable Links)
  const latestSampleSale = sales[0];
  const lowProductSample = products[2];
  const notifications = [
    {
      id: 1,
      category: 'BILL',
      severity: 'INFO',
      title: `Bill Generated: ${latestSampleSale?.invoiceNumber || `${APP_DEFAULTS.invoicePrefix}-${getCurrentYear()}-01100`}`,
      message: `Counter bill completed for ${customers[0]?.fullName || 'Walk-in Customer'} — Total ${roundMoney(latestSampleSale?.totalAmount || 0).toFixed(2)} INR. Stock automatically deducted.`,
      entityType: 'SALE',
      entityId: latestSampleSale?.id || 1,
      isRead: false,
      isCompleted: false,
      metadata: {
        invoiceNumber: latestSampleSale?.invoiceNumber || `${APP_DEFAULTS.invoicePrefix}-${getCurrentYear()}-01100`,
        totalAmount: latestSampleSale?.totalAmount || 0,
        channel: 'POS',
        customerName: customers[0]?.fullName || 'Walk-in Customer',
      },
      subtasks: [
        { id: 'st-101', text: 'Verify payment collected at counter', done: true },
        { id: 'st-102', text: 'Download or print customer GST bill PDF', done: false },
      ],
      createdAt: daysAgoIso(0, 9, 25),
      isDemo: true,
    },
    {
      id: 2,
      category: 'LOW_STOCK',
      severity: 'WARNING',
      title: `Low Stock: ${lowProductSample?.name || 'India Gate Classic Basmati 1kg'}`,
      message: `${lowProductSample?.name || 'India Gate Classic Basmati 1kg'} (${lowProductSample?.sku || 'SM-RIC-0103'}) is below minimum stock level (${lowProductSample?.minStockLevel || 10}).`,
      entityType: 'PRODUCT',
      entityId: lowProductSample?.id || 3,
      isRead: false,
      isCompleted: false,
      metadata: {
        productId: lowProductSample?.id || 3,
        productName: lowProductSample?.name,
        supplierId: suppliers[2 % suppliers.length]?.id,
      },
      subtasks: [
        { id: 'st-201', text: 'Verify physical shelf & godown stock count', done: false },
        { id: 'st-202', text: 'Place restock order with supplier', done: false },
      ],
      createdAt: daysAgoIso(0, 8, 30),
      isDemo: true,
    },
    {
      id: 3,
      category: 'EXPIRY',
      severity: 'CRITICAL',
      title: 'Expired & near-expiry batches detected',
      message: '3 expired batches and multiple batches expiring within 30 days require FEFO review.',
      entityType: 'EXPIRY',
      entityId: null,
      isRead: false,
      isCompleted: false,
      metadata: { expiredCount: 3 },
      subtasks: [
        { id: 'st-301', text: 'Remove expired batches from display shelves', done: false },
        { id: 'st-302', text: 'Apply clearance discount on ≤7 day batches', done: false },
      ],
      createdAt: daysAgoIso(0, 8, 35),
      isDemo: true,
    },
    {
      id: 4,
      category: 'ONLINE_ORDER',
      severity: 'INFO',
      title: `New Online Order: ${onlineOrders[0]?.orderNumber || `ORD-${getCurrentYear()}-1001`}`,
      message: 'Anitha Subramanian placed a delivery order from /shop.',
      entityType: 'ONLINE_ORDER',
      entityId: 1,
      isRead: false,
      isCompleted: false,
      metadata: { orderNumber: onlineOrders[0]?.orderNumber || `ORD-${getCurrentYear()}-1001`, customerName: 'Anitha Subramanian' },
      subtasks: [
        { id: 'st-401', text: 'Confirm ordered items & reserve shelf stock', done: false },
        { id: 'st-402', text: 'Generate bill & assign delivery', done: false },
      ],
      createdAt: daysAgoIso(0, 9, 10),
      isDemo: true,
    },
    {
      id: 5,
      category: 'CUSTOMER_CREDIT',
      severity: 'WARNING',
      title: 'Overdue Credit: Vigneshwaran S',
      message: 'Outstanding credit balance Rs. 800.00 is past due date.',
      entityType: 'CUSTOMER',
      entityId: 6,
      isRead: false,
      isCompleted: false,
      metadata: { customerName: 'Vigneshwaran S', amount: 800 },
      subtasks: [
        { id: 'st-501', text: 'Send WhatsApp payment reminder', done: false },
        { id: 'st-502', text: 'Record credit collection once paid', done: false },
      ],
      createdAt: daysAgoIso(1, 17, 45),
      isDemo: true,
    },
  ];

  // Audit logs
  const auditLogs = [
    {
      id: 1,
      userId: 1,
      action: 'CREATE',
      module: 'SYSTEM',
      summary: 'Initialized GROZIFY standalone dataset (105 products, 10 suppliers, 30 customers)',
      createdAt: daysAgoIso(0, 8, 0),
      isDemo: true,
    },
  ];

  return {
    settings: { ...STORE_SETTINGS_DEFAULT },
    permissions: PERMISSIONS.map((p) => ({ ...p })),
    roles,
    users,
    employees,
    categories,
    brands,
    units,
    suppliers,
    supplierProducts,
    products,
    batches,
    inventoryTransactions,
    customers,
    addresses,
    loyaltyAccounts,
    loyaltyTransactions,
    purchaseOrders,
    goodsReceipts,
    supplierPayments,
    sales,
    pickingSessions: [],
    customerLedger,
    onlineOrders,
    expenses,
    notifications,
    auditLogs,
    idempotencyKeys: [],
  };
}

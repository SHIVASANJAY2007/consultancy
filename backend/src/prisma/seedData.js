const bcrypt = require('bcryptjs');
const prisma = require('../config/db');
const { PERMISSIONS, ROLE_DEFINITIONS } = require('../config/permissions');
const { slugify, roundMoney } = require('../utils/formatters');

const CATEGORIES = [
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

const BRANDS = [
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

const UNITS = [
  { name: 'Pieces', shortCode: 'pcs', allowDecimal: false },
  { name: 'Kilograms', shortCode: 'kg', allowDecimal: true },
  { name: 'Grams', shortCode: 'g', allowDecimal: false },
  { name: 'Litres', shortCode: 'L', allowDecimal: true },
  { name: 'Millilitres', shortCode: 'ml', allowDecimal: false },
  { name: 'Packets', shortCode: 'pkt', allowDecimal: false },
  { name: 'Boxes', shortCode: 'box', allowDecimal: false },
  { name: 'Bottles', shortCode: 'btl', allowDecimal: false },
];

// 105 realistic Indian provision store products
function buildProductCatalog() {
  const raw = [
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

  return raw.map(([name, cat, brand, unit, purchasePrice, sellingPrice, mrp, taxRate, minStock], i) => {
    const num = String(i + 101).padStart(4, '0');
    const prefix = cat.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase();
    return {
      name,
      sku: `SM-${prefix}-${num}`,
      barcode: `89010580${String(1000 + i)}`,
      categoryName: cat,
      brandName: brand,
      unitShort: unit,
      purchasePrice,
      sellingPrice,
      mrp,
      taxRate,
      minStockLevel: minStock,
      trackExpiry: !['Household Items', 'Cleaning Products'].includes(cat),
    };
  });
}

const SUPPLIERS = [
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

const CUSTOMERS = [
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

async function clearDemoData() {
  // Delete in dependency order, strictly targeting isDemo: true records
  await prisma.auditLog.deleteMany({ where: { isDemo: true } });
  await prisma.notification.deleteMany({ where: { isDemo: true } });
  await prisma.expense.deleteMany({ where: { isDemo: true } });
  await prisma.onlineOrderItem.deleteMany({ where: { onlineOrder: { isDemo: true } } });
  await prisma.onlineOrder.deleteMany({ where: { isDemo: true } });
  await prisma.loyaltyTransaction.deleteMany({ where: { isDemo: true } });
  await prisma.customerLedger.deleteMany({ where: { isDemo: true } });
  await prisma.saleReturnItem.deleteMany({ where: { saleReturn: { isDemo: true } } });
  await prisma.saleReturn.deleteMany({ where: { isDemo: true } });
  await prisma.payment.deleteMany({ where: { isDemo: true } });
  await prisma.saleItem.deleteMany({ where: { sale: { isDemo: true } } });
  await prisma.sale.deleteMany({ where: { isDemo: true } });
  await prisma.inventoryTransaction.deleteMany({ where: { isDemo: true } });
  await prisma.purchaseReturnItem.deleteMany({ where: { purchaseReturn: { isDemo: true } } });
  await prisma.purchaseReturn.deleteMany({ where: { isDemo: true } });
  await prisma.supplierPayment.deleteMany({ where: { isDemo: true } });
  await prisma.goodsReceiptItem.deleteMany({ where: { goodsReceipt: { isDemo: true } } });
  await prisma.goodsReceipt.deleteMany({ where: { isDemo: true } });
  await prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrder: { isDemo: true } } });
  await prisma.purchaseOrder.deleteMany({ where: { isDemo: true } });
  await prisma.supplierProduct.deleteMany({ where: { supplier: { isDemo: true } } });
  await prisma.productBatch.deleteMany({ where: { isDemo: true } });
  await prisma.product.deleteMany({ where: { isDemo: true } });
  await prisma.category.deleteMany({ where: { isDemo: true } });
  await prisma.brand.deleteMany({ where: { isDemo: true } });
  await prisma.unit.deleteMany({ where: { isDemo: true } });
  await prisma.supplier.deleteMany({ where: { isDemo: true } });
  await prisma.loyaltyAccount.deleteMany({ where: { isDemo: true } });
  await prisma.customerAddress.deleteMany({ where: { isDemo: true } });
  await prisma.customer.deleteMany({ where: { isDemo: true } });
}

async function seedDatabase({ resetDemoOnly = false, actorUserId = null } = {}) {
  if (resetDemoOnly) {
    await clearDemoData();
  }

  // 1. Store Settings
  await prisma.storeSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      storeName: 'Sri Murugan Stores (GROZIFY)',
      tagline: 'Fresh Groceries, Provisions & Home Essentials',
      address: '42, Bazaar Street, RS Puram, Coimbatore - 641002, Tamil Nadu',
      phone: '+91 98422 54321',
      email: 'contact@srimuruganstores.in',
      gstin: '33AABCS1429B1Z5',
      invoicePrefix: 'SMS',
      nextInvoiceNumber: 1201,
    },
  });

  // 2. Permissions & Roles
  const permRecords = [];
  for (const p of PERMISSIONS) {
    const rec = await prisma.permission.upsert({
      where: { code: p.code },
      update: { module: p.module, description: p.description },
      create: p,
    });
    permRecords.push(rec);
  }
  const permByCode = new Map(permRecords.map((p) => [p.code, p.id]));

  const roleMap = new Map();
  for (const [roleName, def] of Object.entries(ROLE_DEFINITIONS)) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: { displayName: def.displayName, description: def.description },
      create: {
        name: roleName,
        displayName: def.displayName,
        description: def.description,
        isSystem: true,
      },
    });
    roleMap.set(roleName, role);

    const existingRp = await prisma.rolePermission.count({ where: { roleId: role.id } });
    if (existingRp === 0) {
      await prisma.rolePermission.createMany({
        data: def.permissions
          .filter((code) => permByCode.has(code))
          .map((code) => ({ roleId: role.id, permissionId: permByCode.get(code) })),
        skipDuplicates: true,
      });
    }
  }

  // 3. Staff Users & Employees
  const adminPass = await bcrypt.hash('0000', 10);
  const staffPass = await bcrypt.hash('Password@123', 10);
  const staffSpecs = [
    ['dharshan', 'Dharshan', '9842200001', 'SUPER_ADMIN', 'EMP-001', 'Store Owner', 'Management', 0],
    ['manager@srimurugan.in', 'Selvakumar R', '9842200002', 'STORE_MANAGER', 'EMP-002', 'Store Manager', 'Operations', 38000],
    ['cashier@srimurugan.in', 'Kavya Natarajan', '9842200003', 'CASHIER', 'EMP-003', 'Senior Cashier', 'Billing', 20000],
    ['inventory@srimurugan.in', 'Arunachalam P', '9842200004', 'INVENTORY_MANAGER', 'EMP-004', 'Inventory Lead', 'Warehouse', 24000],
  ];

  const users = [];
  for (const [email, fullName, phone, roleName, empCode, designation, dept, salary] of staffSpecs) {
    const role = roleMap.get(roleName);
    const isAdminAccount = email === 'dharshan';
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        passwordHash: isAdminAccount ? adminPass : staffPass,
        fullName,
        phone,
        roleId: role.id,
        isActive: isAdminAccount,
        isDemo: true,
      },
    });
    await prisma.employee.upsert({
      where: { employeeCode: empCode },
      update: {},
      create: {
        employeeCode: empCode,
        userId: user.id,
        designation,
        department: dept,
        salary,
        status: 'ACTIVE',
        isDemo: true,
      },
    });
    users.push(user);
  }
  const ownerUser = users[0];
  const cashierUser = users[2];

  // Skip re-seeding products if demo products already exist and resetDemoOnly wasn't requested
  const existingProducts = await prisma.product.count();
  if (existingProducts > 0 && !resetDemoOnly) {
    return { skipped: true, message: 'Database already contains data.' };
  }

  // 4. Categories, Brands, Units
  const catMap = new Map();
  for (const c of CATEGORIES) {
    const rec = await prisma.category.upsert({
      where: { name: c.name },
      update: {},
      create: { name: c.name, slug: slugify(c.name), description: c.description, isDemo: true },
    });
    catMap.set(c.name, rec);
  }

  const brandMap = new Map();
  for (const b of BRANDS) {
    const rec = await prisma.brand.upsert({
      where: { name: b },
      update: {},
      create: { name: b, isDemo: true },
    });
    brandMap.set(b, rec);
  }

  const unitMap = new Map();
  for (const u of UNITS) {
    const rec = await prisma.unit.upsert({
      where: { shortCode: u.shortCode },
      update: {},
      create: { ...u, isDemo: true },
    });
    unitMap.set(u.shortCode, rec);
  }

  // 5. Suppliers (10)
  const suppliers = [];
  for (let i = 0; i < SUPPLIERS.length; i += 1) {
    const [businessName, contactPerson, phone, email, address, city, state, gstin, paymentTermsDays] =
      SUPPLIERS[i];
    const sup = await prisma.supplier.create({
      data: {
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
        isDemo: true,
      },
    });
    suppliers.push(sup);
  }

  // 6. Products (105) + Batches
  const catalog = buildProductCatalog();
  const products = [];
  const now = new Date();

  for (let i = 0; i < catalog.length; i += 1) {
    const spec = catalog[i];
    const prod = await prisma.product.create({
      data: {
        name: spec.name,
        sku: spec.sku,
        barcode: spec.barcode,
        categoryId: catMap.get(spec.categoryName).id,
        brandId: brandMap.get(spec.brandName).id,
        unitId: unitMap.get(spec.unitShort).id,
        description: `${spec.name} by ${spec.brandName}. Quality provision store staple.`,
        purchasePrice: spec.purchasePrice,
        sellingPrice: spec.sellingPrice,
        mrp: spec.mrp,
        taxRate: spec.taxRate,
        position: i === 0 ? 'Rack number 10' : null,
        minStockLevel: spec.minStockLevel,
        trackExpiry: spec.trackExpiry,
        isDemo: true,
      },
    });
    products.push(prod);

    // Determine stock & expiry scenarios
    const sup = suppliers[i % suppliers.length];
    let qty = 35 + (i % 45);
    // Make 6 products intentionally low-stock
    if ([2, 14, 27, 45, 62, 85].includes(i)) {
      qty = Math.max(2, Math.floor(spec.minStockLevel / 2));
    }

    let expiryDate = null;
    if (spec.trackExpiry) {
      if (i % 19 === 0) {
        // Near expiry within 6 days
        expiryDate = new Date(now.getTime() + 6 * 86400000);
      } else if (i % 13 === 0) {
        // Near expiry within 14 days
        expiryDate = new Date(now.getTime() + 14 * 86400000);
      } else if (i % 11 === 0) {
        // Near expiry within 25 days
        expiryDate = new Date(now.getTime() + 25 * 86400000);
      } else {
        expiryDate = new Date(now.getTime() + (90 + (i % 180)) * 86400000);
      }
    }

    await prisma.supplierProduct.upsert({
      where: { supplierId_productId: { supplierId: sup.id, productId: prod.id } },
      update: {},
      create: {
        supplierId: sup.id,
        productId: prod.id,
        supplyPrice: spec.purchasePrice,
        isPreferred: true,
      },
    });

    const batch = await prisma.productBatch.create({
      data: {
        batchNumber: `B-${spec.sku.slice(-4)}-01`,
        productId: prod.id,
        supplierId: sup.id,
        mfgDate: new Date(now.getTime() - 30 * 86400000),
        expiryDate,
        quantityReceived: qty,
        availableQty: qty,
        costPrice: spec.purchasePrice,
        location: i % 5 === 0 ? 'GODOWN' : 'MAIN_STORE',
        status: 'ACTIVE',
        isDemo: true,
      },
    });

    await prisma.inventoryTransaction.create({
      data: {
        productId: prod.id,
        batchId: batch.id,
        type: 'STOCK_IN',
        quantityChange: qty,
        balanceAfter: qty,
        unitCost: spec.purchasePrice,
        location: batch.location,
        referenceType: 'SEED_OPENING',
        reason: 'Opening demo inventory',
        createdById: ownerUser.id,
        isDemo: true,
      },
    });

    // Add 3 expired batches for expiry management showcase
    if ([61, 63, 49].includes(i)) {
      const expBatch = await prisma.productBatch.create({
        data: {
          batchNumber: `B-${spec.sku.slice(-4)}-EXP`,
          productId: prod.id,
          supplierId: sup.id,
          mfgDate: new Date(now.getTime() - 60 * 86400000),
          expiryDate: new Date(now.getTime() - 4 * 86400000),
          quantityReceived: 6,
          availableQty: 4,
          costPrice: spec.purchasePrice,
          location: 'MAIN_STORE',
          status: 'ACTIVE',
          isDemo: true,
        },
      });
      await prisma.inventoryTransaction.create({
        data: {
          productId: prod.id,
          batchId: expBatch.id,
          type: 'STOCK_IN',
          quantityChange: 4,
          balanceAfter: 4,
          unitCost: spec.purchasePrice,
          location: 'MAIN_STORE',
          referenceType: 'SEED_OPENING',
          reason: 'Demo expired batch for wastage tracking',
          createdById: ownerUser.id,
          isDemo: true,
        },
      });
    }
  }

  // 7. Customers (30) + Loyalty + Addresses
  const customerPass = await bcrypt.hash('Customer@123', 10);
  const customers = [];
  const loyaltyAccounts = [];

  for (let i = 0; i < CUSTOMERS.length; i += 1) {
    const [fullName, phone, email, creditLimit] = CUSTOMERS[i];
    const cust = await prisma.customer.create({
      data: {
        customerCode: `CUST-${String(i + 1001).padStart(4, '0')}`,
        fullName,
        phone,
        email,
        passwordHash: customerPass,
        creditLimit,
        isDemo: true,
      },
    });
    customers.push(cust);

    await prisma.customerAddress.create({
      data: {
        customerId: cust.id,
        label: 'Home',
        line1: `${12 + i}, ${i % 2 === 0 ? 'DB Road, RS Puram' : 'Cross Cut Road, Gandhipuram'}`,
        city: 'Coimbatore',
        state: 'Tamil Nadu',
        pincode: i % 2 === 0 ? '641002' : '641012',
        isDefault: true,
        isDemo: true,
      },
    });

    const pts = (i * 110) % 2200;
    const tier = pts >= 1500 ? 'GOLD' : pts >= 500 ? 'SILVER' : 'BRONZE';
    const la = await prisma.loyaltyAccount.create({
      data: {
        customerId: cust.id,
        membershipNo: `MEM-${String(i + 10001).padStart(5, '0')}`,
        tier,
        pointsBalance: pts,
        lifetimePoints: pts + 150,
        isDemo: true,
      },
    });
    loyaltyAccounts.push(la);
  }

  // 8. Sample Purchase Orders, Goods Receipts & Supplier Payments
  const trackingMap = ['VERIFIED', 'VERIFIED', 'RECEIVED', 'RECEIVED', 'DELIVERY_IN_PROGRESS', 'TO_ORDER'];
  for (let sIdx = 0; sIdx < 6; sIdx += 1) {
    const sup = suppliers[sIdx % suppliers.length];
    const p1 = products[sIdx * 3];
    const p2 = products[sIdx * 3 + 1];
    const sub1 = roundMoney(20 * Number(p1.purchasePrice));
    const tax1 = roundMoney((sub1 * Number(p1.taxRate)) / 100);
    const sub2 = roundMoney(15 * Number(p2.purchasePrice));
    const tax2 = roundMoney((sub2 * Number(p2.taxRate)) / 100);
    const poSub = roundMoney(sub1 + sub2);
    const poTax = roundMoney(tax1 + tax2);
    const poTotal = roundMoney(poSub + poTax);

    const trackingStatus = trackingMap[sIdx] || 'TO_ORDER';
    const status = trackingStatus === 'TO_ORDER' ? 'DRAFT' : trackingStatus === 'DELIVERY_IN_PROGRESS' ? 'APPROVED' : 'RECEIVED';
    const po = await prisma.purchaseOrder.create({
      data: {
        poNumber: `PO-2026-${String(1001 + sIdx)}`,
        supplierId: sup.id,
        status,
        trackingStatus,
        orderDate: new Date(now.getTime() - (12 - sIdx) * 86400000),
        expectedDate: new Date(now.getTime() + 3 * 86400000),
        verifiedAt: trackingStatus === 'VERIFIED' ? new Date(now.getTime() - (9 - sIdx) * 86400000) : null,
        verifiedById: trackingStatus === 'VERIFIED' ? ownerUser.id : null,
        subtotal: poSub,
        taxAmount: poTax,
        totalAmount: poTotal,
        createdById: ownerUser.id,
        approvedById: status !== 'DRAFT' ? ownerUser.id : null,
        approvedAt: status !== 'DRAFT' ? new Date(now.getTime() - (11 - sIdx) * 86400000) : null,
        isDemo: true,
        items: {
          create: [
            {
              productId: p1.id,
              orderedQty: 20,
              receivedQty: status === 'RECEIVED' ? 20 : 0,
              unitCost: p1.purchasePrice,
              taxRate: p1.taxRate,
              taxAmount: tax1,
              totalAmount: roundMoney(sub1 + tax1),
            },
            {
              productId: p2.id,
              orderedQty: 15,
              receivedQty: status === 'RECEIVED' ? 15 : 0,
              unitCost: p2.purchasePrice,
              taxRate: p2.taxRate,
              taxAmount: tax2,
              totalAmount: roundMoney(sub2 + tax2),
            },
          ],
        },
      },
      include: { items: true },
    });

    if (status === 'RECEIVED') {
      const gr = await prisma.goodsReceipt.create({
        data: {
          receiptNumber: `GRN-2026-${String(1001 + sIdx)}`,
          purchaseOrderId: po.id,
          supplierId: sup.id,
          supplierInvoiceNo: `INV-SUP-${800 + sIdx}`,
          receivedDate: new Date(now.getTime() - (10 - sIdx) * 86400000),
          subtotal: poSub,
          taxAmount: poTax,
          totalAmount: poTotal,
          receivedById: ownerUser.id,
          isDemo: true,
          items: {
            create: po.items.map((it) => ({
              poItemId: it.id,
              productId: it.productId,
              quantityReceived: it.orderedQty,
              unitCost: it.unitCost,
              taxRate: it.taxRate,
              totalAmount: it.totalAmount,
            })),
          },
        },
      });

      // Pay first 2 suppliers partially/fully, leave others pending for dashboard payables
      if (sIdx < 2) {
        const payAmt = sIdx === 0 ? poTotal : roundMoney(poTotal * 0.5);
        await prisma.supplierPayment.create({
          data: {
            paymentNumber: `SPAY-0100${sIdx + 1}`,
            supplierId: sup.id,
            goodsReceiptId: gr.id,
            amount: payAmt,
            method: 'BANK_TRANSFER',
            reference: `NEFT-${202600 + sIdx}`,
            paidAt: new Date(now.getTime() - (6 - sIdx) * 86400000),
            createdById: ownerUser.id,
            isDemo: true,
          },
        });
      }
    }
  }

  // 9. Sample POS Sales across last 20 days + Today + Credit Ledger
  const paymentModes = ['CASH', 'UPI', 'CARD', 'UPI', 'CASH', 'CREDIT'];
  for (let i = 0; i < 24; i += 1) {
    const daysAgo = i < 4 ? 0 : Math.floor((i - 2) * 0.9);
    const saleDate = new Date(now.getTime() - daysAgo * 86400000);
    saleDate.setHours(10 + (i % 9), (i * 13) % 55, 0, 0);

    const cust = customers[i % customers.length];
    const pA = products[(i * 4) % products.length];
    const pB = products[(i * 4 + 7) % products.length];
    const qA = 1 + (i % 3);
    const qB = 1 + ((i + 1) % 2);

    const netA = roundMoney(qA * Number(pA.sellingPrice));
    const taxA = roundMoney((netA * Number(pA.taxRate)) / 100);
    const netB = roundMoney(qB * Number(pB.sellingPrice));
    const taxB = roundMoney((netB * Number(pB.taxRate)) / 100);
    const subtotal = roundMoney(netA + netB);
    const taxAmount = roundMoney(taxA + taxB);
    const totalAmount = roundMoney(subtotal + taxAmount);

    const method = paymentModes[i % paymentModes.length];
    const isCredit = method === 'CREDIT';

    const sale = await prisma.sale.create({
      data: {
        invoiceNumber: `SMS-2026-${String(1100 + i).padStart(5, '0')}`,
        customerId: cust.id,
        cashierId: cashierUser.id,
        channel: 'POS',
        status: 'COMPLETED',
        subtotal,
        discountAmount: 0,
        loyaltyDiscount: 0,
        taxAmount,
        totalAmount,
        paidAmount: isCredit ? 0 : totalAmount,
        creditAmount: isCredit ? totalAmount : 0,
        createdAt: saleDate,
        isDemo: true,
        items: {
          create: [
            {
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
        },
        payments: {
          create: [
            {
              method,
              amount: totalAmount,
              status: isCredit ? 'PENDING' : 'PAID',
              paidAt: saleDate,
              isDemo: true,
            },
          ],
        },
      },
    });

    if (isCredit) {
      const prevEntry = await prisma.customerLedger.findFirst({
        where: { customerId: cust.id },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });
      const prevBal = Number(prevEntry?.balanceAfter || 0);
      const newBal = roundMoney(prevBal + totalAmount);
      await prisma.customerLedger.create({
        data: {
          customerId: cust.id,
          entryType: 'CREDIT_SALE',
          debit: totalAmount,
          credit: 0,
          balanceAfter: newBal,
          dueDate: new Date(saleDate.getTime() + 10 * 86400000),
          referenceType: 'SALE',
          referenceId: sale.id,
          notes: `Credit purchase on ${sale.invoiceNumber}`,
          createdById: cashierUser.id,
          createdAt: saleDate,
          isDemo: true,
        },
      });
    } else {
      const la = loyaltyAccounts[i % loyaltyAccounts.length];
      const earned = Math.floor((totalAmount / 100) * 2);
      if (earned > 0) {
        await prisma.loyaltyTransaction.create({
          data: {
            loyaltyAccountId: la.id,
            saleId: sale.id,
            type: 'EARN',
            points: earned,
            rupeeValue: earned,
            description: `Earned on ${sale.invoiceNumber}`,
            createdAt: saleDate,
            isDemo: true,
          },
        });
      }
    }
  }

  // Record one partial credit payment example matching Project.md §15
  const sampleDebtor = customers[5];
  await prisma.customerLedger.create({
    data: {
      customerId: sampleDebtor.id,
      entryType: 'CREDIT_SALE',
      debit: 1500,
      credit: 0,
      balanceAfter: 1500,
      dueDate: new Date(now.getTime() - 2 * 86400000), // overdue example
      notes: 'Monthly household provision credit',
      createdById: cashierUser.id,
      createdAt: new Date(now.getTime() - 16 * 86400000),
      isDemo: true,
    },
  });
  await prisma.customerLedger.create({
    data: {
      customerId: sampleDebtor.id,
      entryType: 'PAYMENT_RECEIVED',
      debit: 0,
      credit: 700,
      balanceAfter: 800,
      paymentMethod: 'UPI',
      receiptNumber: 'CR-01001',
      notes: 'Partial UPI settlement',
      createdById: cashierUser.id,
      createdAt: new Date(now.getTime() - 5 * 86400000),
      isDemo: true,
    },
  });

  // 10. Sample Online Orders
  const orderStatuses = ['PENDING', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
  for (let oIdx = 0; oIdx < orderStatuses.length; oIdx += 1) {
    const cust = customers[oIdx];
    const addr = await prisma.customerAddress.findFirst({ where: { customerId: cust.id } });
    const prod = products[oIdx * 2];
    const qty = 2;
    const sub = roundMoney(qty * Number(prod.sellingPrice));
    const tax = roundMoney((sub * Number(prod.taxRate)) / 100);
    const fee = sub < 500 ? 30 : 0;
    const total = roundMoney(sub + tax + fee);
    const status = orderStatuses[oIdx];

    await prisma.onlineOrder.create({
      data: {
        orderNumber: `ORD-2026-${String(1001 + oIdx)}`,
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
        isDemo: true,
        items: {
          create: [
            {
              productId: prod.id,
              quantity: qty,
              unitPrice: prod.sellingPrice,
              taxRate: prod.taxRate,
              taxAmount: tax,
              totalAmount: roundMoney(sub + tax),
            },
          ],
        },
      },
    });
  }

  // 11. Sample Operational Expenses
  const expenseSpecs = [
    ['RENT', 'Store monthly premises rent (RS Puram)', 22000, 'BANK_TRANSFER'],
    ['ELECTRICITY', 'TNEB Commercial electricity bill', 4850, 'UPI'],
    ['PACKAGING', 'Carry bags, paper rolls & thermal billing paper', 1800, 'CASH'],
    ['TRANSPORT', 'Local auto freight & unloading charges', 1250, 'CASH'],
  ];
  for (const [category, description, amount, paymentMode] of expenseSpecs) {
    await prisma.expense.create({
      data: {
        category,
        description,
        amount,
        paymentMode,
        expenseDate: new Date(now.getTime() - 3 * 86400000),
        createdById: ownerUser.id,
        isDemo: true,
      },
    });
  }

  // 12. Sample Notifications & Audit Log
  await prisma.notification.createMany({
    data: [
      {
        category: 'LOW_STOCK',
        severity: 'WARNING',
        title: 'Low stock alert: 6 items below minimum level',
        message: 'Check Inventory -> Low Stock to raise purchase orders.',
        isDemo: true,
      },
      {
        category: 'EXPIRY',
        severity: 'CRITICAL',
        title: 'Expired & near-expiry batches detected',
        message: '3 expired batches and multiple batches expiring within 30 days require FEFO review.',
        isDemo: true,
      },
      {
        category: 'ONLINE_ORDER',
        severity: 'INFO',
        title: 'New Online Order: ORD-2026-1001',
        message: 'Anitha Subramanian placed a delivery order.',
        isDemo: true,
      },
      {
        category: 'CUSTOMER_CREDIT',
        severity: 'WARNING',
        title: 'Overdue Credit: Vigneshwaran S',
        message: 'Outstanding credit balance Rs. 800.00 is past due date.',
        isDemo: true,
      },
    ],
  });

  await prisma.auditLog.create({
    data: {
      userId: actorUserId || ownerUser.id,
      action: resetDemoOnly ? 'DEMO_RESET' : 'CREATE',
      module: 'SYSTEM',
      summary: resetDemoOnly ? 'Demo dataset reset and re-seeded' : 'Initial GROZIFY demo dataset seeded (105 products, 10 suppliers, 30 customers)',
      isDemo: true,
    },
  });

  return {
    seeded: true,
    counts: {
      products: products.length,
      categories: CATEGORIES.length,
      suppliers: suppliers.length,
      customers: customers.length,
    },
  };
}

module.exports = {
  seedDatabase,
  clearDemoData,
};

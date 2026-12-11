# PROJECT: SMARTMART – INTEGRATED PROVISION STORE MANAGEMENT SYSTEM

## 1. YOUR ROLE

Act as a Senior Full-Stack Developer, Software Architect, UI/UX Designer, Database Architect and QA Engineer.

Develop a complete, production-quality, full-stack web application named **SmartMart – Retail Management System** for a mid-sized provision store.

This is not a static dashboard, UI prototype or demonstration project.

Build a fully functional business management application with working frontend, backend, database, authentication, business logic, validations, reports and interconnected modules.

Every button, form, table, filter, search bar, dropdown, chart and action must work as expected.

Do not create dummy buttons, decorative functionality or simulated operations presented as real functionality.

## 2. TECHNOLOGY STACK

Frontend:
- React.js with Vite
- JavaScript
- Tailwind CSS
- React Router DOM
- Lucide React icons
- Recharts for analytics
- React Hook Form for forms
- Zod for validation

Backend:
- Node.js
- Express.js
- REST API architecture
- JWT authentication
- Role-based access control

Database:
- PostgreSQL
- Prisma ORM

Additional integrations:
- Barcode scanning using browser-compatible libraries
- PDF invoice generation
- CSV and Excel report export
- Browser printing
- Toast notifications
- Optional WhatsApp integration through supported APIs

Use free and open-source technologies wherever possible.

Do not introduce paid APIs or services as mandatory dependencies.

## 3. UI/UX DESIGN REQUIREMENTS

Create an exceptionally user-friendly, modern and professional retail ERP interface.

Design inspiration:
- Modern SaaS dashboards
- Linear
- Stripe Dashboard
- Zoho Inventory
- Modern POS applications

Visual design:
- Clean white and light-gray interface
- Professional navy/blue primary color
- Subtle shadows
- Rounded cards
- Consistent spacing
- Modern typography
- Lucide icons
- Clear visual hierarchy
- Minimal unnecessary animations

Application layout:

LEFT SIDEBAR:
- Dashboard
- Point of Sale
- Products
- Inventory
- Categories
- Expiry Management
- Purchases
- Suppliers
- Customers
- Loyalty & Membership
- Credit Management
- Online Orders
- Sales & Transactions
- Analytics & Reports
- Employees
- Settings

TOP NAVIGATION:
- Global search
- Notifications
- Quick actions
- User profile
- Current date and time

MAIN CONTENT:
- Dynamic module pages
- Breadcrumb navigation
- Relevant statistics
- Tables and charts
- Filters
- Action buttons
- Pagination

Requirements:
- Responsive desktop, tablet and mobile layouts.
- Collapsible sidebar.
- Consistent design system.
- Loading states.
- Empty states.
- Error states.
- Confirmation dialogs for destructive operations.
- Success and failure notifications.
- Accessible form labels and keyboard navigation.

The interface must be easy enough for non-technical store employees to operate.

## 4. AUTHENTICATION AND USER MANAGEMENT

Implement a secure login system.

Roles:

1. Super Admin / Owner
   - Full system access.
   - Manage employees.
   - View all financial reports.
   - Configure the system.

2. Store Manager
   - Manage inventory.
   - Manage purchases.
   - Manage suppliers.
   - View business reports.
   - Manage employees where permitted.

3. Cashier
   - Access POS.
   - Process sales.
   - Manage customer transactions.
   - Print invoices.

4. Inventory Manager
   - Manage products.
   - Update stock.
   - Track expiry dates.
   - Manage stock adjustments.

Implement:
- Login and logout.
- Password hashing.
- JWT access authentication.
- Protected routes.
- Role-based permissions.
- Password change.
- Session expiration.
- Audit logs for important operations.

## 5. DASHBOARD MODULE

Create a centralized business dashboard.

Display:
- Today's total sales.
- Today's number of transactions.
- Estimated gross profit.
- Total products.
- Total inventory value.
- Low-stock products.
- Products nearing expiry.
- Pending supplier payments.
- Outstanding customer credit.
- Pending online orders.

Charts:
- Daily sales trend.
- Weekly sales comparison.
- Monthly revenue.
- Category-wise sales.
- Top-selling products.
- Payment-method distribution.

Quick actions:
- Create new sale.
- Add new product.
- Record purchase.
- Add customer.
- View low stock.
- View pending orders.

All dashboard statistics and charts must retrieve actual data from the backend.

## 6. PRODUCT MANAGEMENT MODULE

Implement complete product CRUD functionality.

Product information:
- Product ID.
- Product name.
- SKU.
- Barcode.
- Category.
- Brand.
- Description.
- Unit of measurement.
- Purchase price.
- Selling price.
- MRP.
- GST/tax rate.
- Minimum stock level.
- Product image.
- Active/inactive status.

Features:
- Add products.
- Edit products.
- Delete or archive products safely.
- Search products.
- Filter by category.
- Filter by brand.
- Sort products.
- Import products using CSV.
- Export product data.
- Generate unique SKUs.
- Barcode registration.
- Product detail page.
- Product stock history.

Prevent duplicate barcodes and invalid prices.

Support units such as:
- Pieces
- Kilograms
- Grams
- Litres
- Millilitres
- Packets
- Boxes
- Bottles

## 7. INVENTORY MANAGEMENT MODULE

Implement centralized stock management.

Features:
- Real-time stock tracking.
- Stock-in.
- Stock-out.
- Stock adjustment.
- Stock transfer between locations if configured.
- Low-stock identification.
- Stock movement history.
- Inventory valuation.
- Stock reconciliation.
- Damaged stock recording.
- Stock discrepancy reports.

Every stock change must create an inventory transaction record.

Never allow unauthorized manual stock changes.

Important business logic:

When a sale is completed, decrease stock.

When a purchase is received, increase stock.

When a sale is returned, restore eligible stock.

When damaged goods are recorded, decrease available stock.

Use database transactions to prevent inconsistent stock quantities.

## 8. POINT OF SALE (POS) MODULE

Develop a fast and user-friendly billing interface.

Features:
- Product search.
- Barcode scanner input.
- Product category filters.
- Add products to cart.
- Increase/decrease quantity.
- Remove products.
- Apply discounts.
- Calculate subtotal.
- Calculate applicable taxes.
- Calculate final amount.
- Select customer.
- Cash payment.
- UPI payment.
- Card payment.
- Split payment.
- Generate invoice.
- Print receipt.
- Download invoice PDF.
- Sales history.
- Cancel eligible transactions with proper authorization.
- Process returns and refunds.

POS workflow:

1. Cashier searches or scans a product.
2. Product is added to cart.
3. Quantity and price are calculated.
4. Customer is selected optionally.
5. Discount and taxes are calculated.
6. Payment method is selected.
7. Payment is recorded.
8. Sale is committed.
9. Inventory is updated.
10. Invoice is generated.
11. Analytics and customer history are updated.

Use database transactions for checkout.

Prevent negative inventory and duplicate payment processing.

Support configurable GST rules. Do not assume all products have the same tax rate.

## 9. CATEGORY MANAGEMENT MODULE

Features:
- Create categories.
- Edit categories.
- Delete unused categories.
- Category descriptions.
- Category-wise product listing.
- Category-wise sales reports.

Example categories:
- Rice and Grains.
- Oil and Ghee.
- Snacks.
- Beverages.
- Dairy Products.
- Personal Care.
- Household Items.
- Spices.
- Cleaning Products.

## 10. EXPIRY DATE MANAGEMENT MODULE

Implement batch-wise expiry management.

Batch information:
- Batch number.
- Product ID.
- Manufacturing date.
- Expiry date.
- Quantity received.
- Available quantity.
- Supplier.
- Purchase reference.

Features:
- Track multiple batches of the same product.
- Identify expired stock.
- Identify products expiring within 7, 15 and 30 days.
- Expiry alerts.
- Batch-wise stock information.
- Expired product reports.
- Near-expiry discount recommendations.
- Record returned or discarded stock.
- Calculate wastage value.

Use FEFO (First Expired, First Out) as the recommended stock allocation strategy.

Never automatically sell expired stock.

## 11. SUPPLIER MANAGEMENT MODULE

Features:
- Add suppliers.
- Edit supplier information.
- Contact details.
- Business name.
- Address.
- GSTIN, where applicable.
- Supplier payment terms.
- Supplied products.
- Purchase history.
- Outstanding payments.
- Supplier ledger.
- Supplier performance.

Display:
- Total purchases.
- Total payments.
- Outstanding amount.
- Latest purchase.
- Purchase transaction history.

## 12. PURCHASE AND PURCHASE ORDER MODULE

Features:
- Create purchase orders.
- Select supplier.
- Add multiple products.
- Enter quantities.
- Record purchase prices.
- Calculate taxes.
- Calculate purchase totals.
- Generate purchase order PDF.
- Track pending orders.
- Receive goods.
- Record partial deliveries.
- Record supplier invoices.
- Record purchase returns.

Purchase workflow:

1. Select supplier.
2. Add products.
3. Enter quantities and prices.
4. Create purchase order.
5. Approve purchase order.
6. Receive goods.
7. Update stock.
8. Create supplier payable records.
9. Update purchase history.

Do not increase stock merely because an order is created. Increase it when goods are received.

## 13. CUSTOMER MANAGEMENT MODULE

Features:
- Customer registration.
- Customer name.
- Phone number.
- Email.
- Address.
- Customer ID.
- Purchase history.
- Total spending.
- Number of purchases.
- Outstanding credit.
- Customer transaction ledger.

Provide customer search and filtering.

Allow customers to be associated with POS transactions.

Support walk-in customers without mandatory registration.

## 14. LOYALTY AND MEMBERSHIP MODULE

Implement customer loyalty functionality.

Features:
- Loyalty point accumulation.
- Membership registration.
- Membership tiers.
- Reward redemption.
- Customer purchase rewards.
- Loyalty transaction history.
- Configurable points-to-value conversion.
- Membership benefits.

All point calculations must be configurable by the owner.

Prevent duplicate loyalty rewards for the same transaction.

## 15. CUSTOMER CREDIT MANAGEMENT MODULE

Implement a customer credit ledger.

Features:
- Record credit purchases.
- Record partial payments.
- Record full payments.
- Calculate outstanding balance.
- Customer-wise credit history.
- Payment due dates.
- Credit limits.
- Outstanding payment reports.
- Payment receipts.
- Optional payment reminders.

Example:

Previous balance: ₹1,000
New purchase: ₹500
Payment received: ₹700
Outstanding balance: ₹800

Maintain a complete financial transaction history.

Do not silently overwrite previous balances.

## 16. ONLINE GROCERY ORDERING MODULE

Create a customer-facing storefront integrated with the same inventory and product database.

Customer website:
- Home page.
- Product categories.
- Product search.
- Product details.
- Product images.
- Shopping cart.
- Checkout.
- Customer registration.
- Order history.
- Order tracking.

Ordering features:
- Add to cart.
- Update quantities.
- Delivery address.
- Store pickup option.
- Delivery option.
- Order confirmation.
- Order status tracking.

Admin order management:
- View incoming orders.
- Accept or reject orders.
- Update order status.
- Assign delivery personnel.
- Track delivery.
- Process cancellations.
- Process refunds.

Order statuses:
- Pending.
- Confirmed.
- Preparing.
- Ready for Pickup.
- Out for Delivery.
- Delivered.
- Cancelled.

Reserve or revalidate stock appropriately when orders are confirmed.

Do not allow orders for unavailable products.

Payment gateway integration should remain optional. Initially support cash on delivery and pay-at-store.

## 17. SALES AND TRANSACTION MANAGEMENT MODULE

Features:
- Complete sales history.
- Search by invoice number.
- Search by customer.
- Filter by date.
- Filter by payment method.
- View transaction details.
- View purchased items.
- Return management.
- Refund management.
- Invoice printing.
- Sales cancellation with authorization.

Maintain an immutable transaction audit trail.

## 18. ANALYTICS AND BUSINESS INTELLIGENCE MODULE

Create a comprehensive reporting dashboard.

Reports:
- Daily sales report.
- Weekly sales report.
- Monthly sales report.
- Annual sales report.
- Product-wise sales.
- Category-wise sales.
- Profit analysis.
- Purchase analysis.
- Inventory valuation.
- Low-stock report.
- Expiry report.
- Supplier payment report.
- Customer credit report.
- Customer spending report.

Charts:
- Revenue trends.
- Profit trends.
- Top 10 selling products.
- Slow-moving products.
- Category performance.
- Payment distribution.

Filters:
- Today.
- Yesterday.
- Last 7 days.
- Last 30 days.
- This month.
- Previous month.
- Custom date range.

Export:
- PDF.
- CSV.
- Excel.

Financial calculations must distinguish revenue, gross profit, expenses and net profit.

Never label revenue as profit.

## 19. EMPLOYEE MANAGEMENT MODULE

Features:
- Employee registration.
- Employee ID.
- Contact information.
- Assigned role.
- Account status.
- Login history.
- Activity logs.
- Permission management.

Track important activities:
- Product modifications.
- Stock adjustments.
- Sales cancellations.
- Refunds.
- Purchase approvals.
- Credit modifications.

## 20. NOTIFICATION MODULE

Create a centralized notification system.

Notifications:
- Low-stock alerts.
- Expiry alerts.
- New online orders.
- Pending supplier payments.
- Customer credit due dates.
- Purchase order updates.
- Important system events.

Provide:
- Notification list.
- Read/unread status.
- Notification categories.
- Timestamp.
- Mark as read.
- Notification preferences.

## 21. SETTINGS MODULE

Provide owner-level configuration.

Settings:
- Store name.
- Store logo.
- Store address.
- Contact information.
- GSTIN.
- Invoice prefix.
- Invoice numbering.
- Currency (INR).
- Tax configuration.
- Loyalty configuration.
- Low-stock thresholds.
- Expiry alert thresholds.
- User permissions.
- Store operating hours.
- Backup and restore options.

Use India-specific formatting where appropriate:
- Currency: INR (₹).
- Dates: DD-MM-YYYY.
- Time: 12-hour format.
- Phone numbers: Indian format.

Support configurable tax settings and appropriate GST invoice fields.

## 22. DATABASE DESIGN

Create a normalized PostgreSQL database.

Design suitable tables for:

- users
- roles
- permissions
- employees
- products
- categories
- brands
- units
- product_batches
- inventory_transactions
- suppliers
- purchase_orders
- purchase_order_items
- goods_receipts
- supplier_payments
- customers
- customer_addresses
- loyalty_accounts
- loyalty_transactions
- customer_ledger
- sales
- sale_items
- payments
- sale_returns
- sale_return_items
- online_orders
- online_order_items
- notifications
- expenses
- audit_logs
- store_settings

Create:
- Primary keys.
- Foreign keys.
- Unique constraints.
- Indexes.
- Appropriate decimal types for monetary values.
- Timestamps.
- Referential integrity.

Use database migrations and seed scripts.

Do not store calculated balances as the only source of truth.

## 23. BACKEND ARCHITECTURE

Organize the backend into modular folders:

server/
  src/
    config/
    controllers/
    services/
    routes/
    middleware/
    validators/
    utils/
    jobs/
    prisma/
    app.js
    server.js

Separate business logic from controllers.

Implement:
- Centralized error handling.
- Request validation.
- Authentication middleware.
- Authorization middleware.
- API response consistency.
- Database transaction handling.
- Pagination.
- Search.
- Filtering.
- Sorting.
- Logging.

Use RESTful endpoints.

## 24. FRONTEND ARCHITECTURE

Organize the frontend into:

client/
  src/
    components/
    layouts/
    pages/
    modules/
      dashboard/
      pos/
      products/
      inventory/
      expiry/
      purchases/
      suppliers/
      customers/
      loyalty/
      credit/
      orders/
      analytics/
      employees/
      settings/
    hooks/
    contexts/
    services/
    utils/
    routes/
    assets/

Build reusable components:
- Data tables.
- Search bars.
- Filters.
- Modal dialogs.
- Form fields.
- Statistics cards.
- Charts.
- Pagination.
- Notification toasts.
- Loading skeletons.

All modules must follow the same design system.

## 25. CRITICAL CROSS-MODULE INTEGRATION

This is one of the most important requirements.

All modules must communicate through shared backend services and the same database.

Examples:

1. POS → Inventory:
   Completing a sale decreases available stock.

2. POS → Analytics:
   Completing a sale updates revenue and sales statistics.

3. POS → Customers:
   Completing a customer-linked sale updates purchase history.

4. POS → Loyalty:
   Eligible sales award loyalty points.

5. POS → Credit:
   Credit purchases create customer ledger entries.

6. Purchases → Inventory:
   Receiving goods increases stock.

7. Purchases → Suppliers:
   Receiving goods updates supplier purchase records and payables.

8. Inventory → Notifications:
   Low stock triggers alerts.

9. Expiry → Inventory:
   Expired batches are excluded from available saleable stock.

10. Online Orders → Inventory:
    Confirmed orders reserve or deduct stock according to the configured workflow.

11. Returns → Inventory:
    Eligible returned products restore stock.

12. All Transactions → Audit Logs:
    Important actions are recorded with user, timestamp and transaction reference.

Never implement separate disconnected versions of the same data.

## 26. SECURITY AND RELIABILITY

Implement:
- Secure password hashing.
- Input validation.
- SQL injection protection through ORM usage.
- XSS protection.
- CORS configuration.
- Rate limiting.
- Secure environment variables.
- Role-based authorization.
- Database transaction safety.
- Audit trails.
- Proper error handling.

Never expose secrets in frontend code.

## 27. TESTING REQUIREMENTS

Write tests for critical business operations.

Test:
- Login and permissions.
- Product creation.
- Stock updates.
- Purchase receiving.
- POS checkout.
- Tax calculations.
- Duplicate transaction prevention.
- Credit balance calculations.
- Loyalty point calculations.
- Returns and refunds.
- Expiry restrictions.
- Online order processing.

Include integration tests for cross-module workflows.

Test the complete lifecycle:

Create product → Purchase stock → Receive goods → Sell product → Update stock → Update customer history → Update analytics.

## 28. DEMO DATA

Create realistic seed data for demonstration.

Include:
- 100+ grocery products.
- Multiple categories.
- 10 suppliers.
- 30 customers.
- Multiple product batches.
- Sample sales.
- Sample purchases.
- Different payment methods.
- Sample credit transactions.
- Sample online orders.

Clearly distinguish seed/demo data from actual business data.

Provide a reset mechanism for demo data.

## 29. DEVELOPMENT EXECUTION RULES

Follow these instructions strictly:

1. First inspect the existing project structure.
2. Prepare the system architecture.
3. Design the database schema.
4. Create the backend foundation.
5. Implement authentication and permissions.
6. Develop modules one by one.
7. Integrate modules continuously.
8. Build frontend pages using real API data.
9. Test all business workflows.
10. Fix errors before moving forward.

Do not generate the entire application as one huge, untested code dump.

Do not replace backend functionality with hardcoded frontend arrays.

Do not use localStorage as the primary database.

Do not leave TODO placeholders for core requirements.

Do not claim a feature is complete unless its frontend, backend and database operations work.

Do not break existing working modules when implementing new ones.

Maintain a DEVELOPMENT_STATUS.md file containing:
- Completed modules.
- Pending modules.
- Known bugs.
- API implementation status.
- Testing status.
- Next development tasks.

After every module:
- Run the application.
- Check API functionality.
- Check database operations.
- Test the UI.
- Fix errors.
- Verify cross-module integration.

## 30. FINAL DELIVERY

Deliver:

1. Fully functional frontend.
2. Fully functional backend.
3. PostgreSQL database schema.
4. Database migrations.
5. Demo seed data.
6. Authentication system.
7. All integrated modules.
8. API documentation.
9. Test cases.
10. README.md with setup instructions.
11. .env.example.
12. DEVELOPMENT_STATUS.md.

The project must run locally with straightforward commands.

Provide a clear installation and execution guide.

FINAL QUALITY STANDARD:

Build SmartMart as a genuinely usable retail management system, not a college-project-looking dashboard.

Prioritize:
- Correct business logic.
- Data consistency.
- Ease of use.
- Professional UI/UX.
- Security.
- Reliability.
- Complete module integration.

If a feature is too large to finish immediately, implement it in a clearly defined development phase rather than presenting an incomplete feature as functional.
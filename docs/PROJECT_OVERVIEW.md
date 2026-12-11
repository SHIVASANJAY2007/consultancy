# SmartMart – Integrated Provision Store Management System (Sri Murugan Stores)

Complete technical overview of what has been built, the toolset and technology stack used, and the end-to-end operational workflows for both the **Core Store ERP** and the **Customer Online Storefront Website**.

---

## 1. What Has Been Done

SmartMart is implemented as a full-stack monorepo with a Node.js/Express REST API (`server/`), a normalized PostgreSQL/Prisma database (`server/src/prisma/`), and a React.js + Vite SPA (`client/`) serving both the internal staff ERP and the public customer grocery storefront (`/shop`).

### Completed Components

1. **Infrastructure & Environment**
   - PostgreSQL 16 container definition in `docker-compose.yml` with persistent volume `smartmart_pgdata`.
   - Environment templates (`.env.example`, `server/.env.example`, `client/.env.example`), `.gitignore`, and a unified dev launcher (`scripts/dev.js`, invoked via `npm run dev`).

2. **Database Schema & Demo Seed (`server/src/prisma/`)**
   - `schema.prisma`: 33 normalized tables covering RBAC (`roles`, `permissions`, `role_permissions`, `users`, `employees`, `login_history`), Catalog (`categories`, `brands`, `units`, `products`), FEFO Inventory (`product_batches`, `inventory_transactions`), Procurement (`suppliers`, `purchase_orders`, `purchase_order_items`, `goods_receipts`, `goods_receipt_items`, `supplier_payments`, `purchase_returns`, `purchase_return_items`), Customers/Loyalty/Credit (`customers`, `customer_addresses`, `loyalty_accounts`, `loyalty_transactions`, `customer_ledger`), POS & Returns (`sales`, `sale_items`, `payments`, `sale_returns`, `sale_return_items`), Storefront (`online_orders`, `online_order_items`), and Operations (`notifications`, `expenses`, `audit_logs`, `store_settings`).
   - `seedData.js` & `seed.js`: Seeds 4 RBAC roles, 4 staff users, 10 categories, 16 brands, 8 units, **105 Indian grocery products**, 10 suppliers, 30 customers with loyalty accounts & addresses, FEFO batches (including near-expiry and expired demo batches), sample POs/GRNs/payments, POS sales, credit ledger entries, online orders, operational expenses, and notifications. All demo records use `isDemo: true` so they can be cleanly reset without removing live business records.

3. **Backend REST API (`server/src/`)**
   - **Security & Core**: Helmet headers, CORS, API rate limiting (`express-rate-limit`), Morgan logging, Zod request validation (`middleware/validate.js`), JWT authentication (`STAFF` and `CUSTOMER` scopes), granular RBAC permission middleware (`middleware/auth.js`), centralized Prisma/operational error handling (`middleware/errorHandler.js`), and immutable audit logging (`services/auditService.js`).
   - **16 Modular API Route Groups** (`docs/API.md`):
     - `/api/auth` (login, profile, password change, logout)
     - `/api/categories` (categories, brands, units, category-wise sales revenue)
     - `/api/products` (CRUD, auto-SKU generation, barcode/SKU lookup, CSV import/export, safe archive if history exists)
     - `/api/inventory` (real-time stock & cost/retail valuation, stock-in/out/adjustment/damage, inter-location transfers, physical reconciliation, discrepancy logs, shared `deductStockFefo` & `restoreStockToBatch` engine)
     - `/api/expiry` (expired, 7/15/30-day expiry windows, FEFO discount recommendations, wastage disposal/supplier return)
     - `/api/suppliers` (directory, supplier ledger, supplied products, payments)
     - `/api/purchases` (Draft/Approve/Cancel POs, PO PDF export via PDFKit, partial/full Goods Receipts creating batches & payables, purchase returns)
     - `/api/customers` (customer CRUD, purchase history, credit ledger dashboard & payment receipts, loyalty overview & points adjustment)
     - `/api/pos` (atomic FEFO checkout, per-product GST, split & credit tender, idempotency key duplicate guard, GST Tax Invoice PDF export, sales history, partial/full returns & cancellations)
     - `/api/storefront` (public live catalog, customer registration/login, address management, COD & Pay-at-Store checkout, order tracking)
     - `/api/online-orders` (admin order queue, confirm & reserve batch stock, delivery assignment, fulfill into `Sale`, cancel & release reserved stock)
     - `/api/analytics` (live dashboard KPIs & charts, date-filtered BI reports separating Gross Revenue, Net Sales, COGS, Gross Profit, Operating Expenses, and Net Profit)
     - `/api/expenses`, `/api/employees`, `/api/notifications`, `/api/settings` (global search, store config, JSON backup export, config restore, demo data reset).

4. **Frontend Application (`client/src/`)**
   - **Design System (`client/src/index.css`)**: Locked OKLCH color tokens (cool alabaster neutrals + retail cobalt-navy accent + semantic status colors), 7-step Major Third typography scale (`Plus Jakarta Sans`, `IBM Plex Sans`, `IBM Plex Mono`), 3 elevation levels, `overflow-x: clip`, and `minmax(0, 1fr)` responsive grids.
   - **ERP Shell (`ErpLayout.jsx`)**: Collapsible left navigation rail, mobile drawer, global search across products/customers/invoices, live Indian date & 12-hour clock (`DD-MM-YYYY · hh:mm AM/PM`), quick actions launcher, notification center with live alert scanner, and password change modal.
   - **17 Module Views**:
     - `DashboardPage`, `PosPage` (with camera/USB barcode scanner modal & printable/PDF receipt), `ProductsPage`, `ProductDetailPage`, `InventoryPage`, `CategoriesPage`, `ExpiryPage`, `PurchasesPage`, `SuppliersPage`, `CustomersPage`, `LoyaltyPage`, `CreditPage`, `OnlineOrdersPage`, `SalesPage`, `AnalyticsPage` (with Recharts + PDF/CSV/Excel exports), `EmployeesPage` (staff, audit logs, role-permission matrix), `SettingsPage`, and `StorefrontPage` (`/shop`).

5. **Automated Tests & Build Verification**
   - **Backend Unit Tests (`server/tests/businessLogic.test.js`)**: Verified 3/3 passing (GST & discount math, loyalty tier thresholds, expired/discarded batch exclusion).
   - **Backend Integration Tests (`server/tests/integration.test.js`)**: Written for RBAC enforcement and the full lifecycle (`Create product -> PO -> Approve -> Receive -> POS Checkout -> Duplicate block -> Return -> Analytics`). Requires a running PostgreSQL instance to execute.
   - **Frontend Build**: Vite production build verified (`2,383` modules compiled into `client/dist/`).

> **Current Environment Note**: Local PostgreSQL (`localhost:5432`) / Docker Desktop has not been started yet, so Prisma database migrations (`prisma migrate dev`), seeding (`prisma:seed`), and live DB integration tests remain pending until PostgreSQL is started.

---

## 2. Tools & Technology Stack

### Frontend (`client/package.json`)
| Tool / Package | Version | Purpose |
|---|---|---|
| `react` / `react-dom` | `^18.3.1` | Component UI runtime (plain JS/JSX) |
| `vite` + `@vitejs/plugin-react` | `^6.2.0` / `^4.3.4` | Fast dev server, API proxy (`/api -> :5000`), and production bundler |
| `tailwindcss` + `@tailwindcss/vite` | `^4.0.0` | Utility styling paired with custom OKLCH CSS tokens |
| `react-router-dom` | `^6.30.0` | Client-side routing and permission-guarded ERP routes |
| `lucide-react` | `^0.487.0` | Crisp SVG iconography across ERP & storefront |
| `recharts` | `^2.15.1` | Area, Bar, Line, and Pie charts on Dashboard & Analytics |
| `axios` | `^1.8.4` | HTTP client with JWT interceptors (`api` for staff, `shopApi` for customers) |
| `html5-qrcode` | `^2.3.8` | Camera-based barcode/QR scanning in POS |
| `jspdf` + `jspdf-autotable` | `^3.0.1` / `^5.0.2` | Client-side PDF report table export |
| `xlsx` | `^0.18.5` | Excel (`.xlsx`) spreadsheet report export |
| `react-hook-form` + `@hookform/resolvers` + `zod` | `^7.55.0` / `^4.1.3` / `^3.24.2` | Form handling and schema validation packages |

### Backend (`server/package.json`)
| Tool / Package | Version | Purpose |
|---|---|---|
| `node` | `v22.13.0` | Server JavaScript runtime |
| `express` | `^4.21.2` | REST API framework |
| `@prisma/client` / `prisma` | `^6.6.0` | Type-safe ORM, schema migrations, and atomic `$transaction` support |
| `bcryptjs` | `^2.4.3` | Password hashing for staff and online customers |
| `jsonwebtoken` | `^9.0.2` | Stateless JWT signing & verification (`STAFF` vs `CUSTOMER` scopes) |
| `zod` | `^3.24.2` | Strict request body/query/params validation |
| `helmet` / `cors` / `express-rate-limit` | `^8.0.0` / `^2.8.5` / `^7.5.0` | Security headers, origin restriction, and rate limiting |
| `morgan` | `^1.10.0` | HTTP request logging |
| `pdfkit` | `^0.16.0` | Server-generated GST Tax Invoice PDFs and Purchase Order PDFs |
| `csv-parse` | `^5.6.0` | Bulk CSV product import parsing |
| `dotenv` | `^16.4.7` | Environment configuration loading |
| `vitest` + `supertest` + `nodemon` | `^3.1.1` / `^7.1.0` / `^3.1.9` | Unit/API integration testing and dev hot-reload |

### Database & Infrastructure
- **PostgreSQL 16** (`postgres:16-alpine` via `docker-compose.yml`)
- **Prisma Migrate & Seed** for schema versioning and reproducible demo datasets

---

## 3. Core ERP Workflow (Store Operations)

All modules read from and write to the same PostgreSQL tables using atomic `prisma.$transaction` blocks so inventory, accounting ledgers, loyalty, and analytics never drift out of sync.

```mermaid
flowchart LR
  A["Catalog & SKU Setup"] --> B["Purchase Order (DRAFT)"]
  B --> C["Approve PO"]
  C --> D["Receive Goods (GRN)"]
  D --> E["Create ProductBatches + Supplier Payable"]
  E --> F["POS Checkout / Sale"]
  F --> G["FEFO Batch Deduction"]
  F --> H["Customer Credit Ledger & Loyalty"]
  F --> I["Tax Invoice PDF & Analytics"]
  G --> J["Low-Stock / Expiry Alerts"]
  F --> K["Returns / Cancel -> Restore Batch Stock"]
```

### A. Authentication & Role-Based Access Control (RBAC)
1. Staff sign in at `/login` (`POST /api/auth/login`).
2. `authService` verifies the bcrypt password hash, checks `user.isActive`, records a `LoginHistory` entry and `AuditLog`, and issues a `STAFF`-scoped JWT.
3. Four system roles govern access via granular permission codes (`dashboard.view`, `pos.access`, `products.write`, `inventory.adjust`, `purchases.approve`, `sales.cancel`, `reports.financial`, `settings.manage`, etc.):
   - **Super Admin / Owner**: Full access across all modules, finances, role permissions, backups, and demo reset.
   - **Store Manager**: Inventory, purchases, suppliers, customers, orders, reports, expenses, and staff oversight.
   - **Cashier**: POS billing, customer selection, credit collection, loyalty, returns, and sales history.
   - **Inventory Manager**: Products, categories, stock adjustments/transfers/reconciliation, expiry disposal, and goods receiving.

### B. Catalog, Inventory & FEFO Expiry Management
1. **Products & Categories**: Products store SKU, optional unique EAN barcode, category, brand, unit, purchase price, selling price (`<= MRP`), GST rate (`0–28%`), and `minStockLevel`. Products with sales/purchase history are archived (`isActive: false`) instead of hard-deleted.
2. **Batch-First Stock Model**: Every unit of physical stock resides in `ProductBatch` (with `batchNumber`, optional `mfgDate` & `expiryDate`, `location` [`MAIN_STORE` | `GODOWN` | `COLD_STORAGE`], `availableQty`, `reservedQty`, and `costPrice`).
3. **FEFO Allocation (`deductStockFefo`)**: When stock is sold or deducted, batches are sorted by `expiryDate ASC NULLS LAST`. Expired batches (`expiryDate <= now`) are **never** allocated for sale. Every movement writes an immutable `InventoryTransaction` row and checks low-stock thresholds to trigger notifications.
4. **Expiry Management**: Batches are categorized into *Expired*, *Expiring ≤ 7 days* (30% discount suggested), *8–15 days* (20% suggested), and *16–30 days* (10% suggested). Expired batches can be discarded (`EXPIRY_DISCARD`) or returned to supplier (`PURCHASE_RETURN`), tracking wastage cost.

### C. Supplier Procurement & Payables
1. **PO Creation (`DRAFT`)**: Selecting a supplier and items creates a `PurchaseOrder` without altering inventory.
2. **Approval (`APPROVED`)**: Authorized manager/owner approves the PO (downloadable as a PO PDF).
3. **Goods Receipt (`PARTIAL` / `RECEIVED`)**: Receiving full or partial quantities creates/updates `ProductBatch` records, logs `PURCHASE_RECEIPT` inventory transactions, creates a `GoodsReceipt` payable, and triggers a supplier notification.
4. **Settlement & Returns**: Supplier payments (`BANK_TRANSFER`, `UPI`, `CASH`, `CHEQUE`) reduce outstanding supplier balance; purchase returns deduct batch stock and credit the supplier ledger.

### D. Point of Sale (POS), Credit Ledger & Loyalty
1. **Billing**: Cashier scans a barcode (USB keyboard wedge or camera via `BarcodeScannerModal`) or searches by name/SKU.
2. **Totals & GST**: Line totals calculate `qty * sellingPrice - lineDiscount`, apply each product's specific GST rate, then apply authorized bill discount and optional loyalty point redemption.
3. **Payment Modes**: Supports `CASH`, `UPI`, `CARD`, `CREDIT` (for registered customers within `creditLimit`), or `SPLIT` combinations. An `idempotencyKey` prevents accidental duplicate checkout submissions (`409 Conflict`).
4. **Atomic Side Effects**:
   - Deducts stock via FEFO across batches (saving exact `costPrice` on each `SaleItem`).
   - Appends an immutable `CustomerLedger` debit entry if `CREDIT` was used, preserving full balance history.
   - Deducts redeemed loyalty points and awards new points (`loyaltyPointsPer100`, auto-upgrading tier across `BRONZE -> SILVER -> GOLD -> PLATINUM`), guarded against duplicate awards via `@@unique([saleId, type])`.
   - Increments `StoreSettings.nextInvoiceNumber` and writes an `AuditLog`.
5. **Post-Sale Operations**: Supports thermal/A4 browser printing, server-generated GST Invoice PDF download, partial/full **Returns & Refunds** (restoring restockable stock and crediting customer ledger if selected), and authorized **Sale Cancellations**.

### E. Analytics & Financial Reporting
- Distinguishes **Gross Revenue (incl. GST)**, **Net Revenue (excl. GST)**, **COGS** (from `SaleItem.costPrice`), **Gross Profit** (`Net Revenue - COGS`), **Operating Expenses** (`Expense` table), and **Net Profit** (`Gross Profit - Expenses`).
- Supports presets (*Today*, *Yesterday*, *Last 7 Days*, *Last 30 Days*, *This Month*, *Previous Month*, *YTD*, *Custom Range*) and exports to **CSV**, **Excel (`.xlsx`)**, and **PDF**.

---

## 4. Online Storefront Website (`/shop`) Workflow

The customer-facing website shares the **exact same product catalog, pricing, GST rules, and batch inventory** as the in-store POS.

```mermaid
flowchart TD
  S1["Customer Browses /shop Catalog (Live Unreserved Stock)"] --> S2["Add Available Items to Cart"]
  S2 --> S3["Customer Sign In or Register"]
  S3 --> S4["Choose Fulfillment: Home Delivery or Store Pickup"]
  S4 --> S5["Place Order (COD or Pay at Store) -> Status: PENDING"]
  S5 --> S6["Admin Accepts Order -> Status: CONFIRMED (Reserves FEFO Batch reservedQty)"]
  S6 --> S7["PREPARING -> READY_FOR_PICKUP / OUT_FOR_DELIVERY"]
  S7 --> S8["DELIVERED -> Deducts Reserved Stock + Creates Sale Invoice + Awards Loyalty"]
  S6 -.-> S9["CANCELLED -> Releases Batch reservedQty Back to Store Stock"]
```

1. **Live Catalog (`GET /api/storefront/catalog`)**: Computes `availableStock = active non-expired batch availableQty - reservedQty`. Out-of-stock or expired items cannot be added or ordered.
2. **Customer Auth**: Customers can register at `/shop` (`POST /api/storefront/register`) or sign in (`POST /api/storefront/login`). If a customer was previously registered by phone at the POS counter, registering online links to their existing `Customer` and `LoyaltyAccount` profile.
3. **Checkout**: Supports **Home Delivery** (select saved address or add a new address; applies configurable `deliveryFee` below `freeDeliveryThreshold`) or **Store Pickup**, with **Cash on Delivery (`COD`)** or **Pay at Store (`PAY_AT_STORE`)**.
4. **Order Tracking & Store Fulfillment**:
   - Placing an order creates an `OnlineOrder` (`PENDING`) and emits an `ONLINE_ORDER` notification in the ERP top bar.
   - When staff click **Accept & Reserve Stock** (`CONFIRMED`) in `/online-orders`, `reservedQty` is locked on FEFO batches so in-store POS cashiers cannot oversell those units.
   - Staff advance the order through `PREPARING` → `READY_FOR_PICKUP` or `OUT_FOR_DELIVERY` (with delivery person name & phone).
   - Marking `DELIVERED` atomically consumes the reserved stock, creates an official `Sale` + `SaleItem` + `Payment` record (flowing into Sales History and Analytics), and awards customer loyalty points.
   - Cancelling an order before delivery releases any `reservedQty` back to sellable stock.

---

## 5. Key Project File Map

| Path | Role |
|---|---|
| `docker-compose.yml` | Local PostgreSQL 16 database service |
| `package.json` & `scripts/dev.js` | Root scripts (`npm run dev`, `npm test`, `npm run build:client`) |
| `server/src/prisma/schema.prisma` | Complete normalized PostgreSQL schema |
| `server/src/prisma/seedData.js` | 105-product Indian provision store demo seeder & reset engine |
| `server/src/app.js` & `server/src/server.js` | Express app configuration and HTTP entrypoint |
| `server/src/services/*` | Core transactional business logic (FEFO, POS, Purchasing, Credit, Orders, Analytics) |
| `server/tests/*` | Unit tests (`businessLogic.test.js`) & API integration tests (`integration.test.js`) |
| `client/src/index.css` | OKLCH theme tokens, typography scale, and responsive rules |
| `client/src/layouts/ErpLayout.jsx` | Collapsible ERP shell, global search, clock, notifications |
| `client/src/modules/*` | All 17 React module pages including `/pos` and `/shop` |
| `docs/API.md` & `README.md` | REST API reference and local setup guide |
| `DEVELOPMENT_STATUS.md` | Module completion, testing status, and pending DB run checklist |

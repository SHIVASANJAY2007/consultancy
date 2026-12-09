# SmartMart – Development Status

Last Updated: 2026-12-02

## Completed Modules
- **Infrastructure & Database Schema**: `docker-compose.yml`, `.env.example`, full 31+ table normalized PostgreSQL Prisma schema (`server/src/prisma/schema.prisma`), Prisma Client generated, comprehensive demo seed script (`server/src/prisma/seedData.js` — 105 grocery products, 10 categories, 16 brands, 8 units, 10 suppliers, 30 customers, FEFO batches, POs, sales, credit ledger, online orders, expenses, notifications).
- **Authentication & RBAC**: JWT authentication (`STAFF` & `CUSTOMER` scopes), bcrypt password hashing, 4 roles (`SUPER_ADMIN`, `STORE_MANAGER`, `CASHIER`, `INVENTORY_MANAGER`), granular permissions matrix, login history, password change, and immutable audit logging.
- **Catalog, Inventory & Expiry**: Products CRUD, unique SKU generation, barcode lookup, CSV import/export, safe archive/delete, Categories & Brands CRUD, Real-time stock valuation, Stock In/Out/Adjustment/Damage/Transfer/Reconciliation, FEFO batch allocation & Expiry Management (expired, 7/15/30-day windows, discount suggestions, wastage).
- **Suppliers & Purchasing**: Supplier directory & ledger, Purchase Orders (Draft/Approve/Cancel), PO PDF generation, Partial/Full Goods Receipts creating batches & payables, Supplier Payments, Purchase Returns.
- **POS, Sales, Customers, Loyalty & Credit**: Atomic POS checkout with FEFO stock deduction, per-product GST, split & credit payments, idempotency protection, GST Invoice PDF & print receipt, Sales history, partial/full Returns & Refunds, Sale cancellation, Loyalty earn/redeem & tier progression, Customer Credit (*udhar*) immutable ledger & payment receipts.
- **Online Storefront & Orders**: Customer-facing `/shop` (catalog, search, category filters, cart, customer auth, COD & Pay-at-Store checkout, order tracking) and Admin Online Order Management (accept/reserve stock, delivery assignment, fulfill into Sale invoice, cancel/release).
- **Dashboard, Analytics, Employees, Notifications & Settings**: Live Dashboard KPIs & 6 Recharts visualizations, Analytics & BI Reports (Revenue vs COGS vs Gross Profit vs Expenses vs Net Profit) with PDF/CSV/Excel export, Notification center + live alert scan, Employee & Permission management, Store Settings, JSON Backup/Restore, and Demo Data Reset.
- **Frontend UI (React.js + Vite + Tailwind CSS v4)**: Verified production bundle build (`client/dist/`).

## Pending Tasks (Requires Running PostgreSQL Instance)
- Start PostgreSQL (`docker compose up -d postgres` or local PostgreSQL on port 5432).
- Run `npm --prefix server run prisma:migrate -- --name init` and `npm run prisma:seed`.
- Run full DB-backed integration test suite (`npm test`) and end-to-end UI smoke verification against live API.

## API Implementation Status
- All 16 backend route groups implemented and documented in `docs/API.md`.

## Testing Status
- Unit tests (`server/tests/businessLogic.test.js`): **3/3 Passing** (GST & discount math, loyalty tier thresholds, expired-batch stock exclusion).
- Vite frontend build (`npm run build:client`): **Passing** (2,383 modules compiled cleanly).
- Integration tests (`server/tests/integration.test.js`): Written; skipped when PostgreSQL is not running (`SKIP_DB_TESTS=true`).

## Known Bugs / Environmental Notes
- Docker Desktop daemon was not running during build, so `prisma migrate dev`, `prisma:seed`, and live DB integration tests could not execute against PostgreSQL yet.

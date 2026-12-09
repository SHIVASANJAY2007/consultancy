# SmartMart REST API Reference

Base URL: `http://localhost:5000/api`

All authenticated staff endpoints require `Authorization: Bearer <staff_jwt>`.
Customer storefront protected endpoints require `Authorization: Bearer <customer_jwt>`.

## Response Envelope
- Success: `{ "success": true, "message": "...", "data": ..., "meta": { "total": 0, "page": 1, "limit": 20, "totalPages": 1 } }`
- Error: `{ "success": false, "message": "...", "errors": [...] }`

## Endpoints by Module

### Auth (`/api/auth`)
- `POST /login` — Staff email/password sign-in
- `GET /me` — Current staff profile & permissions
- `POST /change-password` — Update password
- `POST /logout` — Record logout audit event

### Categories, Brands & Units (`/api/categories`)
- `GET /` — List categories with SKU count & sales totals
- `POST /` | `PUT /:id` | `DELETE /:id` — Category CRUD (protects categories with products)
- `GET /brands/all` | `POST /brands` — Brand listing & creation
- `GET /units/all` — Units of measurement

### Products (`/api/products`)
- `GET /` — Search, filter (`categoryId`, `brandId`, `isActive`), sort, paginate
- `GET /generate-sku` — Generate unique category-prefixed SKU
- `GET /lookup/:code` — Find active product by barcode or SKU
- `GET /:id` — Product detail with batches & movement history
- `POST /` | `PUT /:id` | `DELETE /:id` — Product CRUD (safe archive if transaction history exists)
- `POST /import/csv` | `GET /export/csv` — Bulk CSV import & export

### Inventory & Expiry (`/api/inventory`, `/api/expiry`)
- `GET /inventory/overview` — Real-time stock & cost/retail valuation
- `GET /inventory/transactions` — Paginated stock ledger
- `GET /inventory/discrepancies` — Damage, expiry discard & reconciliation log
- `POST /inventory/adjust` — Stock-in, stock-out, damage, adjustment
- `POST /inventory/transfer` — Transfer batch stock between `MAIN_STORE`, `GODOWN`, `COLD_STORAGE`
- `POST /inventory/reconcile` — Physical stock count reconciliation
- `GET /expiry/dashboard` — Expired, 7/15/30-day windows, discount suggestions & wastage
- `POST /expiry/batches/:id/dispose` — Discard expired stock or return to supplier

### Suppliers & Purchases (`/api/suppliers`, `/api/purchases`)
- `GET /suppliers` | `GET /suppliers/:id` | `POST /suppliers` | `PUT /suppliers/:id`
- `POST /suppliers/payments` — Record supplier payment
- `GET /purchases` | `GET /purchases/:id` | `POST /purchases` — PO management
- `GET /purchases/:id/pdf` — Download Purchase Order PDF
- `POST /purchases/:id/approve` — Approve Draft PO
- `POST /purchases/:id/receive` — Receive full/partial goods into batches & payables
- `POST /purchases/returns` — Return goods to supplier

### Customers, Loyalty & Credit (`/api/customers`)
- `GET /` | `GET /:id` | `POST /` | `PUT /:id`
- `GET /credit/dashboard` | `POST /credit/payments` — Credit ledger & receipts
- `GET /loyalty/overview` | `POST /loyalty/adjust` — Loyalty tiers & points

### Point of Sale & Sales (`/api/pos`)
- `POST /checkout` — Atomic FEFO checkout, GST, split/credit payments, loyalty, idempotency guard
- `GET /sales` | `GET /sales/:id` — Filterable sales history & details
- `GET /sales/:id/pdf` — Download GST Tax Invoice PDF
- `POST /sales/:id/cancel` — Cancel sale & restore stock
- `POST /sales/:id/returns` — Process partial/full return & refund

### Online Storefront & Orders (`/api/storefront`, `/api/online-orders`)
- `GET /storefront/catalog` — Public live catalog & delivery rules
- `POST /storefront/register` | `POST /storefront/login` — Customer auth
- `POST /storefront/orders` | `GET /storefront/orders` — Place & track customer orders
- `GET /online-orders` | `PATCH /online-orders/:id/status` — Admin confirm (reserve stock), dispatch, deliver (create Sale), cancel

### Analytics, Expenses, Employees, Notifications & Settings
- `GET /analytics/dashboard` — Real-time KPIs & charts
- `GET /analytics/reports` — Date-range BI reports (Revenue, COGS, Gross Profit, Expenses, Net Profit)
- `GET /expenses` | `POST /expenses`
- `GET /employees` | `POST /employees` | `PUT /employees/:id` | `GET /employees/roles/all` | `PUT /employees/roles/:roleId/permissions` | `GET /employees/audit-logs`
- `GET /notifications` | `PATCH /notifications/:id/read` | `POST /notifications/mark-all-read` | `POST /notifications/scan`
- `GET /settings` | `PUT /settings` | `GET /settings/search` | `GET /settings/backup` | `POST /settings/restore` | `POST /settings/reset-demo`

# SmartMart – Integrated Provision Store Management System (Sri Murugan Stores)

A full-stack retail ERP, Point of Sale (POS), FEFO batch inventory, credit ledger, supplier procurement, analytics, and integrated customer online grocery storefront built with **React.js + Vite + Tailwind CSS**, **Node.js + Express**, and **PostgreSQL + Prisma ORM**.

---

## Architecture

- **`server/`**: Express REST API (`src/config`, `controllers`, `services`, `routes`, `middleware`, `validators`, `utils`, `prisma`)
- **`client/`**: React.js + Vite SPA (`src/components`, `layouts`, `pages`, `modules/*`, `contexts`, `services`, `utils`)
- **`docker-compose.yml`**: PostgreSQL 16 service with persistent volume `smartmart_pgdata`

---

## Prerequisites

- **Node.js** v20+ (tested on v22.13.0) & npm 10+
- **Docker** (or a local PostgreSQL 15/16 instance)

---

## Quick Setup & Run Guide

### 1. Start PostgreSQL

```bash
docker compose up -d postgres
```

Wait until PostgreSQL is healthy (`docker ps`).

### 2. Configure Environment

Copy `.env.example` to `server/.env` and `client/.env` if needed (already pre-configured for local Docker PostgreSQL):

- `server/.env`: `DATABASE_URL`, `JWT_SECRET`, `PORT=5000`, `CLIENT_URL=http://localhost:5173`
- `client/.env`: `VITE_API_URL=http://localhost:5000/api`

### 3. Install Dependencies

```bash
npm --prefix server install
npm --prefix client install
```

### 4. Generate Prisma Client, Run Migrations & Seed Demo Data

```bash
npm run prisma:generate
npm --prefix server run prisma:migrate -- --name init
npm run prisma:seed
```

The seed script populates **105 Indian grocery products**, **10 categories**, **16 brands**, **10 suppliers**, **30 customers**, **FEFO product batches** (including near-expiry and expired demo batches), **sample POs/receipts**, **POS sales**, **credit ledger entries**, **online orders**, **expenses**, and **4 RBAC staff accounts**.

### 5. Run Backend & Frontend

Run both backend (`http://localhost:5000`) and frontend (`http://localhost:5173`) together:

```bash
npm run dev
```

Or in two separate terminals:

```bash
# Terminal 1 — Backend API (http://localhost:5000)
npm run dev:server

# Terminal 2 — React Frontend (http://localhost:5173)
npm run dev:client
```

---

## Demo Credentials

### Staff ERP (`/login`) — Password: `Password@123`
| Role | Email | Access Scope |
|------|-------|--------------|
| Super Admin / Owner | `owner@srimurugan.in` | Full system, finances, staff, settings |
| Store Manager | `manager@srimurugan.in` | Inventory, purchases, suppliers, reports, orders |
| Cashier | `cashier@srimurugan.in` | POS, billing, customer credit & returns |
| Inventory Manager | `inventory@srimurugan.in` | Products, stock adjustments, expiry, receiving |

### Customer Online Storefront (`/shop`)
- **Phone**: `9894010001` · **Password**: `Customer@123`

---

## Running Automated Tests

```bash
# Unit + End-to-End Integration Tests (requires running Postgres)
npm test

# Unit tests only (without DB)
SKIP_DB_TESTS=true npm test
```

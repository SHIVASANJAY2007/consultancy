# SmartMart – Integrated Provision Store Management System (Sri Murugan Stores)

A bilingual (English & தமிழ்) retail ERP, Point of Sale (POS), FEFO batch inventory, credit ledger, supplier Kanban procurement, notifications inbox, analytics, and integrated customer online grocery storefront.

---

## Project Folder Structure

```text
├── frontend/                   # React 18 + Vite + Tailwind CSS SPA
│   ├── public/                 # Static assets (logo)
│   ├── src/
│   │   ├── components/         # Shared UI primitives & ProtectedRoute
│   │   ├── contexts/           # Auth, Language, Theme & Toast contexts
│   │   ├── i18n/               # EN / தமிழ் dictionaries & product translations
│   │   ├── layouts/            # Main ERP shell layout & notification bell
│   │   ├── modules/            # Feature modules:
│   │   │   ├── admin/          #   Employees & Settings
│   │   │   ├── billing/        #   Unified POS, Online Orders & Sales Invoices
│   │   │   ├── customers/      #   Customers, Loyalty & Credit Ledger
│   │   │   ├── dashboard/      #   Store Overview & Business Analytics
│   │   │   ├── inventory/      #   Stock, Products, Categories & Expiry
│   │   │   ├── notifications/  #   Actionable Inbox, Subtasks & Bill PDFs
│   │   │   ├── storefront/     #   Customer-facing /shop Storefront
│   │   │   └── suppliers/      #   Suppliers, Product Mapping & 4-Stage Kanban
│   │   ├── pages/              # Staff Login page
│   │   ├── services/           # API router, Supabase client/adapter & offline fallback
│   │   └── utils/              # Formatters, exports & product SVG generator
│   ├── .env                    # Frontend Supabase / mode configuration
│   └── vite.config.js
│
├── backend/                    # Backend Services & Database Layer
│   ├── supabase/               # Active Cloud Backend
│   │   └── functions/
│   │       └── smartmart-api/  # Supabase Edge Function (auth, catalog, sync)
│   ├── src/                    # Express + Prisma REST API (optional local server)
│   ├── tests/                  # Vitest unit & integration tests
│   ├── docker-compose.yml      # Local PostgreSQL 16 Docker config
│   └── .env                    # Server DB & Supabase secret configuration
│
├── docs/                       # Documentation, Specs & Assets
└── scripts/                    # Workspace dev runner scripts
```

---

## Quick Run Commands

```powershell
# Start Frontend (connected to Supabase Cloud Backend by default)
npm run dev:frontend

# Optional: Run local Express API + Frontend together (requires PostgreSQL DATABASE_URL in backend/.env)
npm run dev

# Build production Frontend bundle
npm run build:frontend

# Run Backend unit tests
npm test
```

## Demo Credentials
- **Staff ERP (`/login`)**: `owner@srimurugan.in` / `Password@123`
- **Customer Storefront (`/shop`)**: `9894010001` / `Customer@123`

---

## Deploying Frontend + Backend to Netlify

The repository includes `netlify.toml` and `netlify/functions/api.js` to deploy both the React frontend (`frontend/dist`) and Express + Prisma backend (`/api/*` -> Netlify Functions):

1. Push the repository to GitHub / GitLab and connect it to a **Netlify** site (Netlify reads `netlify.toml` automatically).
2. Add these **Environment Variables** in **Netlify → Site configuration → Environment variables**:
   - `DATABASE_URL` — PostgreSQL connection string (e.g. Supabase pooler URI with your DB password)
   - `JWT_SECRET` — Strong random JWT signing secret
   - *(Optional, if using Supabase Edge Functions instead of Express backend)*: set `VITE_ENABLE_BACKEND=false`, `VITE_BACKEND_MODE=supabase`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Trigger **Deploy site**. `/api/*` routes automatically proxy to `netlify/functions/api` and SPA routes fall back to `/index.html`.

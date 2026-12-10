# Qentra

**Qentra** is a multi-tenant queue and appointment management SaaS platform built with the MERN stack and Socket.IO for clinics, salons, banks, and diagnostic centres.

## Architecture & Tech Stack

- **Frontend:** React 19, Vite 8 (with route-level lazy loading), Tailwind CSS v4, React Router, Axios (cookie credentials + 401 session-expiration handling), Lucide React, Socket.IO Client
- **Backend:** Node.js, Express.js (ES Modules), Mongoose, Socket.IO, JWT (`jsonwebtoken`) in HTTP-only cookies, `bcryptjs`, `qrcode`
- **Database:** MongoDB Atlas (`qentra` database)

## Key Features

- **Authentication & RBAC:** HTTP-only cookie JWT authentication with `PLATFORM_ADMIN`, `BUSINESS_OWNER`, `BUSINESS_STAFF`, and `CUSTOMER` roles.
- **Multi-Tenant Business Onboarding & Governance:** Business registration, slug generation, platform admin approval/rejection, suspension/reactivation, and audit logging.
- **Branch, Service & Staff Management:** Branch-specific operating hours, holidays, temporary closures, service pricing/duration, staff email invitations, branch-scoped permissions, working hours, and leave dates.
- **Virtual & Walk-In Queue Intelligence:** Atomic ticket numbering, live position & historical wait-time estimation, load indicators (`LOW`, `MODERATE`, `HIGH`), capacity limits, pause/resume, priority support, ticket transfers, and scannable QR digital passes.
- **Timezone-Safe Appointment Scheduling:** IANA timezone conversion (`Intl.DateTimeFormat`), buffer time, advance booking/cancellation/rescheduling deadlines, staff availability checks, overlap prevention, and `.ics` calendar downloads.
- **Real-Time Updates & Notifications:** Authenticated Socket.IO rooms scoped by user, queue, and branch, plus in-app notification bell with user preferences and automated reminders.
- **Analytics & CSV Exports:** Database-backed queue/appointment/retention analytics and formula-safe CSV exports for appointments, queues, and branches.
- **Customer Discovery & Trust:** Public business directory with debounced search/category/pagination, favorite businesses & services, personalized recommendations, and appointment-verified reviews with owner responses.

## Local Setup

### Prerequisites
- Node.js 20+ and npm
- MongoDB Atlas connection string

### 1. Configure Environment Variables

Copy `server/.env.example` to `server/.env` and fill in your values (placeholders shown below):

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/qentra?retryWrites=true&w=majority
CLIENT_URL=http://localhost:5173
JWT_SECRET=<your_random_secret>
JWT_EXPIRES_IN=7d

# Optional: used only by `npm run seed:admin` and `npm run reset:admin`
ADMIN_NAME=Platform Admin
ADMIN_EMAIL=admin@qentra.example
ADMIN_PASSWORD=<change_me>

# Optional: password for seeded demo accounts (`npm run seed:demo`)
DEMO_PASSWORD=QentraDemo123!
```

Optional frontend environment override (`client/.env`, defaults to `http://localhost:5000/api`):

```env
VITE_API_URL=http://localhost:5000/api
```

### 2. Install Dependencies

```powershell
cd server
npm install

cd ../client
npm install
```

### 3. Database Setup & Demo Seeding

Seed realistic demo data safely and idempotently into the `qentra` database:

```powershell
cd server
npm run seed:demo
```

To remove only demo-owned records (`isDemo: true`) without touching manually created data:

```powershell
npm run seed:demo:reset
```

To create or reset a standalone Platform Admin from `server/.env`:

```powershell
npm run seed:admin
npm run reset:admin
```

### 4. Demo Accounts

Seeded demo accounts use the password configured in `DEMO_PASSWORD` (default `QentraDemo123!`):
- **Platform Admin:** `admin.demo@qentra-demo.local`
- **Business Owners:** `owner1.demo@qentra-demo.local` through `owner4.demo@qentra-demo.local`
- **Business Staff:** `staff1.demo@qentra-demo.local` through `staff12.demo@qentra-demo.local`
- **Customers:** `customer1.demo@qentra-demo.local` through `customer35.demo@qentra-demo.local`

See [Demo Guide & Accounts](docs/DEMO_GUIDE.md) for business/branch assignments and walkthrough scenarios.

### 5. Start Development Servers

```powershell
# Terminal 1 — Backend (http://localhost:5000)
cd server
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd client
npm run dev
```

For production server execution:

```powershell
cd server
npm start
```

### 6. Google OAuth 2.0 Setup (Optional)

1. In [Google Cloud Console](https://console.cloud.google.com/), create or select a project.
2. Configure **APIs & Services -> OAuth consent screen** (External or Internal, add `openid`, `email`, `profile` scopes, and add test users while in Testing mode).
3. Create **APIs & Services -> Credentials -> Create Credentials -> OAuth client ID** (Application type: **Web application**).
4. Configure **Authorized JavaScript origins**:
   - Local development: `http://localhost:5173`
   - Production: `https://<your-frontend-domain>`
5. Configure **Authorized redirect URIs**:
   - Local development: `http://localhost:5000/api/auth/google/callback`
   - Production: `https://<your-backend-domain>/api/auth/google/callback`
6. Add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL` to `server/.env`. Never expose `GOOGLE_CLIENT_SECRET` to the frontend.

*(Implementation is complete; live Google sign-in requires configuring valid Google Cloud OAuth credentials in `server/.env`.)*

### 7. Testing & Verification Commands

```powershell
# Backend End-to-End Integration Suite (runs against qentra, cleans up ephemeral test records)
cd server
npm run test:e2e

# Frontend Lint & Production Build
cd client
npm run lint
npm run build
```

## API & Role Overview

| Route Prefix | Purpose | Primary Roles |
| --- | --- | --- |
| `/api/health` | Server and MongoDB health status | Public |
| `/api/auth` | Register, login, logout, current user, profile, favorites | Public / Authenticated |
| `/api/public` | Approved business directory & public profiles | Public |
| `/api/businesses` | Business CRUD, branches, services, staff management & workload | `BUSINESS_OWNER` |
| `/api/staff` | Invitation acceptance & staff schedule/leave views | `BUSINESS_STAFF` |
| `/api/queues` | Available queues, customer join/cancel, walk-ins, call-next, status, transfer | `CUSTOMER`, `BUSINESS_OWNER`, `BUSINESS_STAFF` |
| `/api/appointments` | Slot generation, booking, reschedule, cancel, `.ics` download, management | `CUSTOMER`, `BUSINESS_OWNER`, `BUSINESS_STAFF` |
| `/api/analytics` | Business analytics & CSV exports | `BUSINESS_OWNER` |
| `/api/reviews` | Public business reviews, verified customer reviews, owner responses | Public / `CUSTOMER` / `BUSINESS_OWNER` |
| `/api/notifications` | In-app notifications & read status | Authenticated |
| `/api/dashboard` | Role-specific dashboard summaries | Authenticated |
| `/api/customer` | Customer visit insights & service recommendations | `CUSTOMER` |
| `/api/audit-logs` | Paginated tenant/platform audit logs | `BUSINESS_OWNER`, `PLATFORM_ADMIN` |
| `/api/admin` | Platform overview, business approvals, rejections, suspension/reactivation | `PLATFORM_ADMIN` |

## Current Project Limitations

- **Rate Limiting Scope:** Auth and OTP rate limiting (`securityMiddleware.js`) use an in-memory per-IP store, suitable for single-instance local/demo deployments (multi-instance production scaling would require a shared store such as Redis).
- **Third-Party Credentials (Optional in Dev):**
  - Without `SMS_PROVIDER=msg91` + `MSG91_AUTH_KEY` + `MSG91_TEMPLATE_ID`, phone OTP verification runs in `dev-mock` mode in development and **fails closed** in `NODE_ENV=production`.
  - Without `STORAGE_PROVIDER=cloudinary` + `CLOUDINARY_*` keys, profile photos are stored locally under `server/uploads/avatars/`.
  - Without `GOOGLE_MAPS_API_KEY`, manual address entry and optional browser geolocation work normally, while address autocomplete and live travel-time estimates display as unavailable (straight-line distance is never used as a driving/walking estimate).
- **Browser Automation:** No automated Playwright/Cypress browser test suite is included; frontend UI flows are verified via `oxlint`, `vite build`, and manual browser testing.
- **External Payment/Email Gateways:** Paid payment and email delivery providers are omitted by design.

## Documentation

- [Demo Guide & Accounts](docs/DEMO_GUIDE.md)
- [Database Schema & Indexes](docs/DATABASE.md)
- [Features by Role](docs/FEATURES.md)
- [Testing & Verification](docs/TESTING.md)

# Qentra

**Qentra** is a multi-tenant queue and appointment management SaaS platform built with the MERN stack and Socket.IO for clinics, salons, banks, and diagnostic centres.

## Tech Stack

- **Frontend:** React 19, Vite 8, Tailwind CSS v4, React Router, Axios, Lucide React, Socket.IO Client
- **Backend:** Node.js, Express.js (ES Modules), Mongoose, Socket.IO, JWT (`jsonwebtoken`), `bcryptjs`, `qrcode`
- **Database:** MongoDB Atlas (`qentra` database)

## Key Features

- **Authentication & RBAC:** HTTP-only cookie JWT authentication with `PLATFORM_ADMIN`, `BUSINESS_OWNER`, `BUSINESS_STAFF`, and `CUSTOMER` roles.
- **Multi-Tenant Business Onboarding & Governance:** Business registration, slug generation, platform admin approval/rejection, suspension/reactivation, and audit logging.
- **Branch, Service & Staff Management:** Branch-specific operating hours, holidays, temporary closures, service pricing/duration, staff email invitations, branch-scoped permissions, working hours, and leave dates.
- **Virtual & Walk-In Queue Intelligence:** Atomic ticket numbering, live position & historical wait-time estimation, load indicators (`LOW`, `MODERATE`, `HIGH`), capacity limits, pause/resume, priority support, ticket transfers, and scannable QR digital passes.
- **Timezone-Safe Appointment Scheduling:** IANA timezone conversion (`Intl.DateTimeFormat`), buffer time, advance booking/cancellation/rescheduling deadlines, staff availability checks, overlap prevention, and `.ics` calendar downloads.
- **Real-Time Updates & Notifications:** Authenticated Socket.IO rooms scoped by user, queue, and branch, plus in-app notification bell with user preferences and automated reminders.
- **Analytics & CSV Exports:** Real database-backed queue/appointment/retention analytics and formula-safe CSV exports for appointments, queues, and branches.
- **Customer Discovery & Trust:** Public business directory with search/category/pagination, favorite businesses & services, personalized recommendations, and appointment-verified reviews with owner responses.

## Local Setup

### Prerequisites
- Node.js 20+ and npm
- MongoDB Atlas connection string

### 1. Configure Environment Variables

Copy `server/.env.example` to `server/.env` and fill in your values:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/qentra?retryWrites=true&w=majority
CLIENT_URL=http://localhost:5173
JWT_SECRET=<your_random_secret>
JWT_EXPIRES_IN=7d
DEMO_PASSWORD=QentraDemo123!
```

### 2. Install Dependencies

```powershell
cd e:\Qentra\server
npm install

cd e:\Qentra\client
npm install
```

### 3. Seed Realistic Demo Data (Optional, Safe & Repeatable)

```powershell
cd e:\Qentra\server
npm run seed:demo
```

To remove only demo-owned records (`isDemo: true`) without touching manually created data:

```powershell
npm run seed:demo:reset
```

### 4. Start Development Servers

```powershell
# Terminal 1 — Backend (http://localhost:5000)
cd e:\Qentra\server
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd e:\Qentra\client
npm run dev
```

## Documentation

- [Demo Guide & Accounts](docs/DEMO_GUIDE.md)
- [Database Schema & Indexes](docs/DATABASE.md)
- [Features by Role](docs/FEATURES.md)
- [Testing & Verification](docs/TESTING.md)

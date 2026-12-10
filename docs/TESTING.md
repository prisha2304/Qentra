# Qentra Testing & Verification Guide

## Automated Checks

### Backend End-to-End Integration Suite
Runs against the `qentra` database on an isolated server port (`5072`), tests Customer, Business Owner, Business Staff, Platform Admin, cross-tenant security, and Socket.IO concurrency/real-time workflows, and cleans up only the ephemeral records it creates:

```powershell
cd server
npm run test:e2e
```

### Frontend Lint & Production Build
```powershell
cd client
npm run lint
npm run build
```

### Database Seeding & Repeatability
```powershell
cd server
npm run seed:demo
npm run seed:demo        # Second run verifies idempotency (skips duplicates)
```

## Manual Browser E2E Checklist

1. **Public Discovery & Auth:** Visit `/`, click **Explore**, filter by category (`CLINIC`), open `CarePoint Clinics`, verify operating hours and reviews load. Register or log in as a demo customer (`customer1.demo@qentra-demo.local` / `QentraDemo123!`), or test **Continue with Google** on `/login` / `/register` once Google Cloud OAuth credentials are configured in `server/.env`.
2. **Live Queue + QR Pass:** Join `CarePoint Midtown Desk` on `/queues`, open **QR Pass** (`/queues/tickets/:id`), and in a second browser/incognito window logged in as `staff1.demo@qentra-demo.local`, click **Call Next** on `/manage/queues` and verify live Socket.IO update + notification bell.
3. **Appointment Booking & Review:** Book an appointment on `/appointments/book`, download `.ics` confirmation on `/appointments`, and test rating a completed appointment in Appointment History.
4. **Owner & Admin Flows:** Verify owner analytics/CSV downloads (`/businesses/:id/analytics`), staff schedules, and admin approval/suspension dialogs (`/admin/businesses` as `admin.demo@qentra-demo.local`).

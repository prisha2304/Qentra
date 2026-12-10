# Qentra Testing & Verification Guide

## Automated Checks

### Frontend Lint & Production Build
```powershell
cd e:\Qentra\client
npm run lint
npm run build
```

### Database Seeding & Repeatability
```powershell
cd e:\Qentra\server
npm run seed:demo
npm run seed:demo        # Second run verifies idempotency (skips duplicates)
```

## Manual Browser E2E Checklist

1. **Public Discovery & Auth:** Visit `/`, click **Explore**, filter by category (`CLINIC`), open `CarePoint Clinics`, verify operating hours and reviews load. Register or log in as a demo customer.
2. **Live Queue + QR Pass:** Join `CarePoint Midtown Desk` on `/queues`, open **QR Pass** (`/queues/tickets/:id`), and in a second browser/incognito window logged in as `staff1.demo@qentra-demo.local`, click **Call Next** on `/manage/queues` and verify live Socket.IO update + notification bell.
3. **Appointment Booking & Review:** Book an appointment on `/appointments/book`, download `.ics` on `/appointments`, and test rating a completed appointment in Appointment History.
4. **Owner & Admin Flows:** Verify owner analytics/CSV downloads and admin approval/suspension dialogs.

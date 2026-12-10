# Qentra Local Demo Guide

## Demo Credentials (Local Development Only)

All seeded demo accounts share the configured `DEMO_PASSWORD` (default: `QentraDemo123!`).

### Platform Admin
- **Email:** `admin.demo@qentra-demo.local`
- **Role:** `PLATFORM_ADMIN`

### Business Owners & Their Businesses
| Email | Business | Category | Timezone |
| --- | --- | --- | --- |
| `owner1.demo@qentra-demo.local` | CarePoint Clinics | `CLINIC` | `America/New_York` |
| `owner2.demo@qentra-demo.local` | Glow & Go Salon | `SALON` | `America/Los_Angeles` |
| `owner3.demo@qentra-demo.local` | QuickBank Services | `BANK` | `Europe/London` |
| `owner4.demo@qentra-demo.local` | MediScan Diagnostics | `DIAGNOSTIC_CENTRE` | `Asia/Kolkata` |

### Business Staff (Examples)
- **CarePoint Clinics:** `staff1.demo@qentra-demo.local` (Manager, all branches), `staff2.demo@qentra-demo.local` (Receptionist, Brooklyn Heights), `staff3.demo@qentra-demo.local` (Service Provider, Jersey City — has a scheduled leave date)
- **Glow & Go Salon:** `staff4.demo@qentra-demo.local` .. `staff6.demo@qentra-demo.local`
- **QuickBank Services:** `staff7.demo@qentra-demo.local` .. `staff9.demo@qentra-demo.local`
- **MediScan Diagnostics:** `staff10.demo@qentra-demo.local` .. `staff12.demo@qentra-demo.local`

### Customers
- `customer1.demo@qentra-demo.local` through `customer35.demo@qentra-demo.local`
- `customer1.demo`..`customer10.demo` have favorite businesses/services and repeat visit history.

---

## Reproducible Demo Scenarios

1. **Customer Joins a Busy Clinic Queue:** Log in as `customer20.demo@qentra-demo.local`, go to `/explore/carepoint-clinics`, click **Join Virtual Queue**, join **CarePoint Midtown Desk** (seeded with high load & priority support), and open **QR Pass** to view the scannable QR ticket.
2. **Customer Books a Salon Appointment:** Log in as `customer1.demo@qentra-demo.local`, visit `/explore/glow-and-go-salon`, click **Book this service** on **Signature Haircut**, pick tomorrow's date, select an available slot, confirm booking, and download the `.ics` confirmation on `/appointments`.
3. **Staff Calls Next Customer:** Log in as `staff1.demo@qentra-demo.local`, open **Queue Console** (`/manage/queues`), select **CarePoint Midtown Desk**, and click **Call Next** to call the priority/next waiting ticket in real time.
4. **Business Owner Views Branch Analytics & Exports CSV:** Log in as `owner1.demo@qentra-demo.local`, open **Businesses** -> **CarePoint Clinics** -> **Analytics**, filter by branch or date range, and export Appointments/Queues/Branches CSVs.
5. **Staff Unavailability Due to Leave:** Log in as `owner1.demo@qentra-demo.local`, open **Staff** -> **Schedules & Workload** to view `staff3.demo`'s scheduled leave date; booking an appointment for that staff member on that leave date is rejected.
6. **Admin Suspends & Reactivates a Business:** Log in as `admin.demo@qentra-demo.local`, open **Business Approvals** (`/admin/businesses`), switch to `APPROVED`, suspend a business with a reason (hiding it from `/explore`), then reactivate it via the confirmation dialog.

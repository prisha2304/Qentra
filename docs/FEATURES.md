# Qentra Implemented Features by Role

## Public / Unauthenticated
- SaaS landing page (`/`)
- Public business discovery with search, category filter, and pagination (`/explore`)
- Public business profile with operating hours, branches, services, and sorted/paginated reviews (`/explore/:slugOrId`)
- Staff invitation preview & acceptance (`/staff/accept-invitation`)
- Registration (`CUSTOMER` or `BUSINESS_OWNER`) and Login (`/register`, `/login`), including server-side Google OAuth 2.0 / OIDC with PKCE (`Continue with Google`)

## Customer (`CUSTOMER`)
- Personalized dashboard with active tickets, upcoming appointments, lifetime visit count, and service recommendations (`/dashboard`)
- Join virtual queues, view live position & estimated wait, cancel tickets with confirmation, and view queue history (`/queues`)
- Digital queue ticket pass with scannable QR code (`/queues/tickets/:ticketId`)
- Timezone-safe appointment booking with pre-selected business/branch/service links (`/appointments/book`)
- Upcoming & past appointments, `.ics` confirmation download, rescheduling/cancellation within policy deadlines, and verified service reviews (`/appointments`)
- Profile editing, E.164 phone OTP verification, profile photo upload/removal, saved home/location address, notification preferences, and favorite businesses (`/profile`)
- Location-aware travel time + queue wait + total arrival estimate breakdown on queue cards, ticket details, and dashboard (`/queues`, `/queues/tickets/:ticketId`, `/dashboard`)

## Business Owner (`BUSINESS_OWNER`)
- Business registration & profile editing (`/businesses/new`, `/businesses`, `/businesses/:businessId`)
- Business operating hours, timezone, booking policies, and automation trigger (`/businesses/:businessId/settings`)
- Branch CRUD, deactivation, branch-level hours, holidays, and temporary closures (`/businesses/:businessId/branches`, `.../settings`)
- Service CRUD and branch assignment (`/businesses/:businessId/services`)
- Staff invitations, role/permission/branch editing, and staff schedules & workload (`/businesses/:businessId/staff`, `.../schedule`)
- Queue operations (create, pause/resume, priority, walk-in, call next, transfer, status updates) (`/manage/queues`)
- Appointment management with branch/status filters (`/manage/appointments`)
- Real-time analytics & CSV exports (`/businesses/:businessId/analytics`)
- Customer review responses (`/businesses/:businessId/reviews`)
- Scoped audit logs (`/audit-logs`)

## Business Staff (`BUSINESS_STAFF`)
- Staff dashboard with assigned branches and today's appointments (`/dashboard`)
- Own working schedule & leave viewer (`/staff/schedule`)
- Branch-scoped queue operations (`/manage/queues`) and appointment management (`/manage/appointments`)

## Platform Admin (`PLATFORM_ADMIN`)
- Rich SaaS administration dashboard with 10 live KPIs, 7d/14d/30d activity chart, business status distribution, recent businesses table, action centre, platform health, and audit feed (`/dashboard`)
- Business approval/rejection, search, and suspension/reactivation (`/admin/businesses`)
- Platform-wide audit logs (`/audit-logs`)

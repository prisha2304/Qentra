import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider } from './context/AuthContext';
import { GuestRoute, ProtectedRoute } from './components/ProtectedRoute';

const AcceptInvitationPage = lazy(() => import('./pages/AcceptInvitationPage'));
const AdminBusinessesPage = lazy(() => import('./pages/AdminBusinessesPage'));
const AuditLogsPage = lazy(() => import('./pages/AuditLogsPage'));
const BookAppointmentPage = lazy(() => import('./pages/BookAppointmentPage'));
const BranchSettingsPage = lazy(() => import('./pages/BranchSettingsPage'));
const BusinessAnalyticsPage = lazy(() => import('./pages/BusinessAnalyticsPage'));
const BusinessBranchesPage = lazy(() => import('./pages/BusinessBranchesPage'));
const BusinessDetailsPage = lazy(() => import('./pages/BusinessDetailsPage'));
const BusinessReviewsPage = lazy(() => import('./pages/BusinessReviewsPage'));
const BusinessServicesPage = lazy(() => import('./pages/BusinessServicesPage'));
const BusinessSettingsPage = lazy(() => import('./pages/BusinessSettingsPage'));
const BusinessStaffPage = lazy(() => import('./pages/BusinessStaffPage'));
const BusinessStaffWorkloadPage = lazy(() => import('./pages/BusinessStaffWorkloadPage'));
const CustomerAppointmentsPage = lazy(() => import('./pages/CustomerAppointmentsPage'));
const CustomerQueuesPage = lazy(() => import('./pages/CustomerQueuesPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ExploreBusinessesPage = lazy(() => import('./pages/ExploreBusinessesPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const ManageAppointmentsPage = lazy(() => import('./pages/ManageAppointmentsPage'));
const ManageQueuesPage = lazy(() => import('./pages/ManageQueuesPage'));
const MyBusinessesPage = lazy(() => import('./pages/MyBusinessesPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const PublicBusinessProfilePage = lazy(() => import('./pages/PublicBusinessProfilePage'));
const RegisterBusinessPage = lazy(() => import('./pages/RegisterBusinessPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const StaffSchedulePage = lazy(() => import('./pages/StaffSchedulePage'));
const TicketDetailsPage = lazy(() => import('./pages/TicketDetailsPage'));

function PageFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
        Loading Qentra...
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/explore" element={<ExploreBusinessesPage />} />
            <Route path="/explore/:slugOrId" element={<PublicBusinessProfilePage />} />
            <Route path="/staff/accept-invitation" element={<AcceptInvitationPage />} />

            <Route element={<GuestRoute />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>

            <Route element={<ProtectedRoute />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/queues/tickets/:ticketId" element={<TicketDetailsPage />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['CUSTOMER']} />}>
              <Route path="/queues" element={<CustomerQueuesPage />} />
              <Route path="/appointments" element={<CustomerAppointmentsPage />} />
              <Route path="/appointments/book" element={<BookAppointmentPage />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['BUSINESS_OWNER']} />}>
              <Route path="/businesses" element={<MyBusinessesPage />} />
              <Route path="/businesses/new" element={<RegisterBusinessPage />} />
              <Route path="/businesses/:businessId" element={<BusinessDetailsPage />} />
              <Route path="/businesses/:businessId/settings" element={<BusinessSettingsPage />} />
              <Route path="/businesses/:businessId/analytics" element={<BusinessAnalyticsPage />} />
              <Route path="/businesses/:businessId/branches" element={<BusinessBranchesPage />} />
              <Route
                path="/businesses/:businessId/branches/:branchId/settings"
                element={<BranchSettingsPage />}
              />
              <Route path="/businesses/:businessId/services" element={<BusinessServicesPage />} />
              <Route path="/businesses/:businessId/staff" element={<BusinessStaffPage />} />
              <Route
                path="/businesses/:businessId/staff/schedule"
                element={<BusinessStaffWorkloadPage />}
              />
              <Route path="/businesses/:businessId/reviews" element={<BusinessReviewsPage />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['BUSINESS_STAFF']} />}>
              <Route path="/staff/schedule" element={<StaffSchedulePage />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['BUSINESS_OWNER', 'BUSINESS_STAFF']} />}>
              <Route path="/manage/queues" element={<ManageQueuesPage />} />
              <Route path="/manage/appointments" element={<ManageAppointmentsPage />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['BUSINESS_OWNER', 'PLATFORM_ADMIN']} />}>
              <Route path="/audit-logs" element={<AuditLogsPage />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['PLATFORM_ADMIN']} />}>
              <Route path="/admin/businesses" element={<AdminBusinessesPage />} />
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

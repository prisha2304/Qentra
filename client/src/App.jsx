import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { GuestRoute, ProtectedRoute } from './components/ProtectedRoute';
import AcceptInvitationPage from './pages/AcceptInvitationPage';
import AdminBusinessesPage from './pages/AdminBusinessesPage';
import AuditLogsPage from './pages/AuditLogsPage';
import BookAppointmentPage from './pages/BookAppointmentPage';
import BranchSettingsPage from './pages/BranchSettingsPage';
import BusinessAnalyticsPage from './pages/BusinessAnalyticsPage';
import BusinessBranchesPage from './pages/BusinessBranchesPage';
import BusinessDetailsPage from './pages/BusinessDetailsPage';
import BusinessServicesPage from './pages/BusinessServicesPage';
import BusinessSettingsPage from './pages/BusinessSettingsPage';
import BusinessStaffPage from './pages/BusinessStaffPage';
import CustomerAppointmentsPage from './pages/CustomerAppointmentsPage';
import CustomerQueuesPage from './pages/CustomerQueuesPage';
import DashboardPage from './pages/DashboardPage';
import ExploreBusinessesPage from './pages/ExploreBusinessesPage';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import ManageAppointmentsPage from './pages/ManageAppointmentsPage';
import ManageQueuesPage from './pages/ManageQueuesPage';
import MyBusinessesPage from './pages/MyBusinessesPage';
import PublicBusinessProfilePage from './pages/PublicBusinessProfilePage';
import RegisterBusinessPage from './pages/RegisterBusinessPage';
import RegisterPage from './pages/RegisterPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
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
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

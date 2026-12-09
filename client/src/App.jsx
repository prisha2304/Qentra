import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { GuestRoute, ProtectedRoute } from './components/ProtectedRoute';
import AdminBusinessesPage from './pages/AdminBusinessesPage';
import BusinessBranchesPage from './pages/BusinessBranchesPage';
import BusinessDetailsPage from './pages/BusinessDetailsPage';
import BusinessServicesPage from './pages/BusinessServicesPage';
import DashboardPage from './pages/DashboardPage';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import MyBusinessesPage from './pages/MyBusinessesPage';
import RegisterBusinessPage from './pages/RegisterBusinessPage';
import RegisterPage from './pages/RegisterPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />

          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<DashboardPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['BUSINESS_OWNER']} />}>
            <Route path="/businesses" element={<MyBusinessesPage />} />
            <Route path="/businesses/new" element={<RegisterBusinessPage />} />
            <Route path="/businesses/:businessId" element={<BusinessDetailsPage />} />
            <Route path="/businesses/:businessId/branches" element={<BusinessBranchesPage />} />
            <Route path="/businesses/:businessId/services" element={<BusinessServicesPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['PLATFORM_ADMIN']} />}>
            <Route path="/admin/businesses" element={<AdminBusinessesPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}


import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Loader from './components/common/Loader';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import ProtectedRoute from './routes/ProtectedRoute';

const GlobalChatbot = lazy(() => import('./components/layout/GlobalChatbot'));
const AiAssistant = lazy(() => import('./pages/ai-assistant/AiAssistant'));
const Artisans = lazy(() => import('./pages/artisans/Artisans'));
const Attendance = lazy(() => import('./pages/attendance/Attendance'));
const Login = lazy(() => import('./pages/auth/Login'));
const Register = lazy(() => import('./pages/auth/Register'));
const Users = lazy(() => import('./pages/auth/Users'));
const Customers = lazy(() => import('./pages/customers/Customers'));
const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'));
const Inventory = lazy(() => import('./pages/inventory/Inventory'));
const Orders = lazy(() => import('./pages/orders/Orders'));
const Products = lazy(() => import('./pages/orders/Products'));
const Payments = lazy(() => import('./pages/payments/Payments'));
const Procurement = lazy(() => import('./pages/procurement/Procurement'));
const Production = lazy(() => import('./pages/production/Production'));
const Quality = lazy(() => import('./pages/quality/Quality'));
const Reports = lazy(() => import('./pages/reports/Reports'));
const Settings = lazy(() => import('./pages/settings/Settings'));
const NotFound = lazy(() => import('./pages/NotFound'));

function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <BrowserRouter>
          <Suspense fallback={null}>
            <GlobalChatbot />
          </Suspense>
          <Suspense fallback={<Loader fullScreen label="Loading page..." />}>
            <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/customers"
              element={
                <ProtectedRoute allowedRoles={['Admin', 'Manager']}>
                  <Customers />
                </ProtectedRoute>
              }
            />

            <Route
              path="/products"
              element={
                <ProtectedRoute allowedRoles={['Admin', 'Manager']}>
                  <Products />
                </ProtectedRoute>
              }
            />

            <Route
              path="/orders"
              element={
                <ProtectedRoute allowedRoles={['Admin', 'Manager']}>
                  <Orders />
                </ProtectedRoute>
              }
            />

            <Route
              path="/inventory"
              element={
                <ProtectedRoute allowedRoles={['Admin', 'Manager']}>
                  <Inventory />
                </ProtectedRoute>
              }
            />

            <Route
              path="/procurement"
              element={
                <ProtectedRoute allowedRoles={['Admin', 'Manager']}>
                  <Procurement />
                </ProtectedRoute>
              }
            />

            <Route
              path="/production"
              element={
                <ProtectedRoute allowedRoles={['Admin', 'Manager', 'Artisan']}>
                  <Production />
                </ProtectedRoute>
              }
            />

            <Route
              path="/quality"
              element={
                <ProtectedRoute allowedRoles={['Admin', 'Manager']}>
                  <Quality />
                </ProtectedRoute>
              }
            />

            <Route
              path="/artisans"
              element={
                <ProtectedRoute allowedRoles={['Admin', 'Manager']}>
                  <Artisans />
                </ProtectedRoute>
              }
            />

            <Route
              path="/attendance"
              element={
                <ProtectedRoute allowedRoles={['Admin', 'Manager', 'Artisan']}>
                  <Attendance />
                </ProtectedRoute>
              }
            />

            <Route
              path="/payments"
              element={
                <ProtectedRoute allowedRoles={['Admin', 'Manager', 'Artisan']}>
                  <Payments />
                </ProtectedRoute>
              }
            />

            <Route
              path="/reports"
              element={
                <ProtectedRoute allowedRoles={['Admin', 'Manager']}>
                  <Reports />
                </ProtectedRoute>
              }
            />

            <Route
              path="/ai-assistant"
              element={
                <ProtectedRoute allowedRoles={['Admin', 'Manager']}>
                  <AiAssistant />
                </ProtectedRoute>
              }
            />

            <Route
              path="/users"
              element={
                <ProtectedRoute allowedRoles={['Admin', 'Manager']}>
                  <Users />
                </ProtectedRoute>
              }
            />

            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <Settings />
                </ProtectedRoute>
              }
            />

            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </SocketProvider>
    </AuthProvider>
  );
}

export default App;

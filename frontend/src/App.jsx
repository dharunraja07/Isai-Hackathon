
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import GlobalChatbot from './components/layout/GlobalChatbot';
import AiAssistant from './pages/ai-assistant/AiAssistant';
import Artisans from './pages/artisans/Artisans';
import Attendance from './pages/attendance/Attendance';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import Users from './pages/auth/Users';
import Customers from './pages/customers/Customers';
import Dashboard from './pages/dashboard/Dashboard';
import Inventory from './pages/inventory/Inventory';
import Orders from './pages/orders/Orders';
import Products from './pages/orders/Products';
import Payments from './pages/payments/Payments';
import Procurement from './pages/procurement/Procurement';
import Production from './pages/production/Production';
import Quality from './pages/quality/Quality';
import Reports from './pages/reports/Reports';
import Settings from './pages/settings/Settings';
import NotFound from './pages/NotFound';
import ProtectedRoute from './routes/ProtectedRoute';

function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <BrowserRouter>
          <GlobalChatbot />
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
        </BrowserRouter>
      </SocketProvider>
    </AuthProvider>
  );
}

export default App;

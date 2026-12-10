
import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Loader from './components/common/Loader';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import Login from './pages/auth/Login';
import Dashboard from './pages/dashboard/Dashboard';
import ProtectedRoute from './routes/ProtectedRoute';
import { routeImporters } from './routes/routeLoaders';

const GlobalChatbot = lazy(() => import('./components/layout/GlobalChatbot'));
const AiAssistant = lazy(routeImporters['/ai-assistant']);
const Artisans = lazy(routeImporters['/artisans']);
const Attendance = lazy(routeImporters['/attendance']);
const Register = lazy(() => import('./pages/auth/Register'));
const Users = lazy(routeImporters['/users']);
const Customers = lazy(routeImporters['/customers']);
const Inventory = lazy(routeImporters['/inventory']);
const Orders = lazy(routeImporters['/orders']);
const Products = lazy(routeImporters['/products']);
const Payments = lazy(routeImporters['/payments']);
const Procurement = lazy(routeImporters['/procurement']);
const Production = lazy(routeImporters['/production']);
const Quality = lazy(routeImporters['/quality']);
const Reports = lazy(routeImporters['/reports']);
const Settings = lazy(routeImporters['/settings']);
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

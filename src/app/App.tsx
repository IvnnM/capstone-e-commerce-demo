import { HashRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import CheckoutPage from '../features/checkout/CheckoutPage';
import DashboardPage from '../features/dashboard/DashboardPage';
import LoginPage from '../features/login/LoginPage';
import ShopPage from '../features/shop/ShopPage';
import {
  LandingGate,
  RedirectIfAuthed,
  RequireCheckout,
  RequireRole,
  ShopGate,
} from './guards';
import NotFound from './NotFound';

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<LandingGate />} />
          <Route
            path="/login"
            element={
              <RedirectIfAuthed>
                <LoginPage />
              </RedirectIfAuthed>
            }
          />
          <Route
            path="/shop"
            element={
              <ShopGate>
                <ShopPage />
              </ShopGate>
            }
          />
          <Route
            path="/checkout"
            element={
              <RequireCheckout>
                <CheckoutPage />
              </RequireCheckout>
            }
          />
          <Route
            path="/dashboard"
            element={
              <RequireRole role="Personnel">
                <DashboardPage />
              </RequireRole>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  );
}

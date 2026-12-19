import { HashRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import CheckoutPage from '../features/checkout/CheckoutPage';
import DashboardPage from '../features/dashboard/DashboardPage';
import LoginPage from '../features/login/LoginPage';
import OrdersPage from '../features/orders/OrdersPage';
import ProductsPage from '../features/products/ProductsPage';
import ShopPage from '../features/shop/ShopPage';
import TransactionsPage from '../features/transactions/TransactionsPage';
import RouteOptimizationPage from '../features/route/RouteOptimizationPage';
import {
  LandingGate,
  RedirectIfAuthed,
  RequireCheckout,
  RequireOrders,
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
            path="/orders"
            element={
              <RequireOrders>
                <OrdersPage />
              </RequireOrders>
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
          <Route
            path="/dashboard/products"
            element={
              <RequireRole role="Personnel">
                <ProductsPage />
              </RequireRole>
            }
          />
          <Route
            path="/dashboard/transactions"
            element={
              <RequireRole role="Personnel">
                <TransactionsPage />
              </RequireRole>
            }
          />
          <Route
            path="/dashboard/route"
            element={
              <RequireRole role="Personnel">
                <RouteOptimizationPage />
              </RequireRole>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  );
}

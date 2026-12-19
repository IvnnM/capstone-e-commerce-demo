export type Role = 'Customer' | 'Personnel';

export interface DemoAccount {
  name: string;
  email: string;
  password: string;
  role: Role;
}

export interface Session {
  email: string;
  name: string;
  role: Role;
  loggedInAt: string;
}

export type LoginResult = 'ok' | 'invalid' | 'storage-error';

export type Province = 'Batangas' | 'Cavite' | 'Laguna' | 'Quezon' | 'Rizal';

export interface ServiceCity {
  id: string;
  name: string;
  province: Province;
  latitude: number;
  longitude: number;
  geojsonName: string;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  restockThreshold: number;
  image: string;
}

export type ProductStatus = 'In stock' | 'Low stock' | 'Out of stock';

export interface ProductInput {
  name: string;
  description: string;
  price: number;
  stock: number;
  restockThreshold: number;
  image: string;
}

export type ProductField =
  | 'name'
  | 'description'
  | 'price'
  | 'stock'
  | 'restockThreshold'
  | 'image';

export type ProductValidationErrors = Partial<Record<ProductField, string>>;

export type ProductSaveResult =
  | { ok: true; product: Product; products: Product[] }
  | { ok: false; reason: 'validation'; errors: ProductValidationErrors }
  | { ok: false; reason: 'not-found' }
  | { ok: false; reason: 'storage-error' };

export type ProductDeleteResult =
  | { ok: true; products: Product[] }
  | { ok: false; reason: 'not-found' | 'storage-error' };

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface CartLine {
  product: Product;
  quantity: number;
  lineTotal: number;
}

export type PaymentMethod = 'Cash on Delivery' | 'GCash';

export type OrderStatus = 'Pending' | 'To Ship' | 'Delivered' | 'Declined';

export interface OrderItem {
  productId: string;
  name: string;
  image: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface Order {
  id: string;
  customerName: string;
  customerEmail: string;
  phone: string;
  address: string;
  note: string;
  paymentMethod: PaymentMethod;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
  city?: string;
  province?: Province;
  latitude?: number;
  longitude?: number;
}

export interface RoutableOrder extends Order {
  city: string;
  province: Province;
  latitude: number;
  longitude: number;
}

export interface DashboardStats {
  totalTransactions: number;
  totalRevenue: number;
  pending: number;
  toShip: number;
  delivered: number;
  declined: number;
}

export interface SalesTrendPoint {
  monthKey: string;
  label: string;
  revenue: number;
}

export interface ProvinceRevenue {
  province: Province;
  revenue: number;
  share: number;
}

export interface TopProduct {
  productId: string;
  name: string;
  units: number;
  revenue: number;
}

export interface CityRevenueStats {
  orders: number;
  revenue: number;
  topProduct: string | null;
}

export type CityRevenueMap = Record<string, CityRevenueStats>;

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface RouteStop {
  orderId: string;
  customerName: string;
  address: string;
  city: string;
  province: Province;
  latitude: number;
  longitude: number;
  total: number;
}

export interface RouteLeg {
  from: string;
  to: string;
  distanceKm: number;
  durationMinutes?: number;
}

export type RoutePlanSource = 'osrm' | 'cache' | 'offline';

export interface RoutePlan {
  stops: RouteStop[];
  visitOrder: RouteStop[];
  legs: RouteLeg[];
  totalDistanceKm: number;
  optimalMinutes: number;
  randomMinutes: number;
  minutesSaved: number;
  geometry: GeoPoint[];
  snapDistances: Record<string, number>;
  source: RoutePlanSource;
}

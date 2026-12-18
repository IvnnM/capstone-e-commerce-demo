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

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  image: string;
}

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
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  price: number;
  stock: number;
  category: string;
  description?: string;
  createdBy?: number;
  createdAt: Date;
}

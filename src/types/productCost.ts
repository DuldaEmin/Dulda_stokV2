import { Timestamp } from 'firebase/firestore';

// Hammadde / Bileşen Modeli
export interface CostComponent {
  id: string;
  name: string;
  code: string;
  unit: string; // 'metre', 'adet', 'kg' vb.
  unitPrice: number;
  description?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// Ürün içindeki Bileşen Kopyası (Snapshot)
export interface ProductComponentSnapshot {
  id: string; // Ürün reçetesi içindeki unique ID
  componentId: string | null; // Orijinal bileşene referans (Silinmişse veya özelse null olabilir)
  name: string;
  code: string;
  unit: string;
  unitPrice: number; // Snapshot fiyat (Değişmez)
  quantity: number; // Kullanılan miktar
}

// Nihai Ürün Modeli
export interface CostProduct {
  id: string;
  name: string;
  code: string;
  description?: string;
  imageDataUrl?: string;
  components: ProductComponentSnapshot[];
  totalCost: number; // Otomatik hesaplanan
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// Satış Raporu Kalemi
export interface SalesReportItem {
  id: string;
  productId: string;
  productName: string;
  productCode: string;
  quantity: number;
  costPerUnit: number; // Satış anındaki maliyet
  salePricePerUnit: number; // Satış fiyatı
}

// Satış Raporu
export interface SalesReport {
  id: string;
  name: string;
  items: SalesReportItem[];
  totalRevenue: number; // Toplam Ciro
  totalCost: number; // Toplam Maliyet
  totalProfit: number; // Toplam Kâr
  createdAt?: Timestamp;
}

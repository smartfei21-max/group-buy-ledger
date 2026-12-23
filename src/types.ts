export type PaymentStatus = 'unpaid' | 'partial' | 'paid' | 'refunded';

export interface GroupOrderItem {
  id: string;
  sku: string;
  price: number;
  qty: number;
  discount: number;
  shipping: number;
  refund: number;
  status: PaymentStatus;
}

export interface GroupOrder {
  id: string;
  name: string;
  paidAmount: number;
  items: GroupOrderItem[];
  updatedAt: string;
}

export interface NutritionEntry {
  id: string;
  food: string;
  grams: number;
  kcalPer100g: number;
  proteinPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
}

export interface NutritionLog {
  date: string; // YYYY-MM-DD
  targetKcal: number;
  entries: NutritionEntry[];
  updatedAt: string;
}

export interface LedgerAppState {
  groupOrders: GroupOrder[];
  nutritionLogs: NutritionLog[];
}

export interface GroupOrderItemDraft {
  id: string;
  sku: string;
  price: string;
  qty: string;
  discount: string;
  shipping: string;
  refund: string;
  status: PaymentStatus;
}

export interface NutritionEntryDraft {
  id: string;
  food: string;
  grams: string;
  kcalPer100g: string;
  proteinPer100g: string;
  carbsPer100g: string;
  fatPer100g: string;
}

import type { GroupOrder, GroupOrderItem, GroupOrderItemDraft, PaymentStatus } from '../types';

export const PAYMENT_STATUS_OPTIONS: ReadonlyArray<{ value: PaymentStatus; label: string }> = [
  { value: 'unpaid', label: '未付款' },
  { value: 'partial', label: '部分付款' },
  { value: 'paid', label: '已付款' },
  { value: 'refunded', label: '已退款' },
];

export function createUniqueId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoneyText(value: number): string {
  const rounded = roundMoney(value);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

export function calculateItemGrossDue(item: Pick<GroupOrderItem, 'price' | 'qty' | 'discount' | 'shipping'>): number {
  return roundMoney(item.price * item.qty - item.discount + item.shipping);
}

export function calculateItemNetDue(item: GroupOrderItem): number {
  return roundMoney(calculateItemGrossDue(item) - item.refund);
}

export function calculateGroupOrderTotalDue(order: Pick<GroupOrder, 'items'> | null | undefined): number {
  if (!order) return 0;
  return roundMoney(order.items.reduce((sum, item) => sum + calculateItemNetDue(item), 0));
}

export function calculateGroupOrderBalanceDue(order: Pick<GroupOrder, 'items' | 'paidAmount'> | null | undefined): number {
  if (!order) return 0;
  return roundMoney(calculateGroupOrderTotalDue(order) - order.paidAmount);
}

export function calculateGroupOrderTotalRefund(order: Pick<GroupOrder, 'items'> | null | undefined): number {
  if (!order) return 0;
  return roundMoney(order.items.reduce((sum, item) => sum + item.refund, 0));
}

export function createEmptyGroupItemDraft(): GroupOrderItemDraft {
  return {
    id: createUniqueId('item'),
    sku: '',
    price: '',
    qty: '1',
    discount: '0',
    shipping: '0',
    refund: '0',
    status: 'unpaid',
  };
}

export function itemToDraft(item: GroupOrderItem): GroupOrderItemDraft {
  return {
    id: item.id,
    sku: item.sku,
    price: String(item.price),
    qty: String(item.qty),
    discount: String(item.discount),
    shipping: String(item.shipping),
    refund: String(item.refund),
    status: item.status,
  };
}

function parseNumberOrDefault(raw: string, fallback: number): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return fallback;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export interface GroupOrderValidationResult {
  valid: boolean;
  error: string | null;
  order: GroupOrder | null;
}

export function validateAndBuildGroupOrder(params: {
  orderId: string;
  name: string;
  paidAmountRaw: string;
  itemsDraft: GroupOrderItemDraft[];
  nowIso?: string;
}): GroupOrderValidationResult {
  const paidAmount = parseNumberOrDefault(params.paidAmountRaw, 0);
  if (paidAmount === null || paidAmount < 0) {
    return {
      valid: false,
      error: '已收金額必須為 0 以上的有效數字。',
      order: null,
    };
  }

  const parsedItems: GroupOrderItem[] = [];

  for (let i = 0; i < params.itemsDraft.length; i += 1) {
    const draft = params.itemsDraft[i];
    const rowLabel = draft.sku.trim() || `第 ${i + 1} 筆品項`;
    const price = parseNumberOrDefault(draft.price, 0);
    const qty = parseNumberOrDefault(draft.qty, 0);
    const discount = parseNumberOrDefault(draft.discount, 0);
    const shipping = parseNumberOrDefault(draft.shipping, 0);
    const refund = parseNumberOrDefault(draft.refund, 0);

    if (price === null || price < 0) {
      return { valid: false, error: `${rowLabel} 的單價必須為 0 以上的數字。`, order: null };
    }
    if (qty === null || qty <= 0) {
      return { valid: false, error: `${rowLabel} 的數量必須大於 0。`, order: null };
    }
    if (discount === null || discount < 0) {
      return { valid: false, error: `${rowLabel} 的折扣必須為 0 以上的數字。`, order: null };
    }
    if (shipping === null || shipping < 0) {
      return { valid: false, error: `${rowLabel} 的運費必須為 0 以上的數字。`, order: null };
    }
    if (refund === null || refund < 0) {
      return { valid: false, error: `${rowLabel} 的退款金額必須為 0 以上的數字。`, order: null };
    }

    const subtotal = roundMoney(price * qty);
    if (discount > subtotal) {
      return {
        valid: false,
        error: `${rowLabel} 的折扣（${formatMoneyText(discount)}）不可超過小計（${formatMoneyText(subtotal)}）。`,
        order: null,
      };
    }

    const grossDue = calculateItemGrossDue({ price, qty, discount, shipping });
    if (refund > grossDue) {
      return {
        valid: false,
        error: `${rowLabel} 的退款金額（${formatMoneyText(refund)}）不可超過應付上限（${formatMoneyText(grossDue)}），已阻擋儲存。`,
        order: null,
      };
    }

    parsedItems.push({
      id: draft.id || createUniqueId('item'),
      sku: draft.sku.trim() || `未命名品項 ${i + 1}`,
      price: roundMoney(price),
      qty: roundMoney(qty),
      discount: roundMoney(discount),
      shipping: roundMoney(shipping),
      refund: roundMoney(refund),
      status: draft.status,
    });
  }

  const nowIso = params.nowIso ?? new Date().toISOString();
  const dateCompact = nowIso.slice(0, 10).replace(/-/g, '');
  const resolvedId = params.orderId.trim() || `GB-${dateCompact}`;
  const resolvedName = params.name.trim() || '未命名團購單';

  return {
    valid: true,
    error: null,
    order: {
      id: resolvedId,
      name: resolvedName,
      paidAmount: roundMoney(paidAmount),
      items: parsedItems,
      updatedAt: nowIso,
    },
  };
}

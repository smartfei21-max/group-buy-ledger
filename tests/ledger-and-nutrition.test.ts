import { describe, expect, it } from 'vitest';
import {
  calculateGroupOrderBalanceDue,
  calculateGroupOrderTotalDue,
  calculateItemGrossDue,
  calculateItemNetDue,
  validateAndBuildGroupOrder,
} from '../src/domain/ledger';
import {
  calculateEntryKcal,
  calculateMultiDayDelta,
  summarizeNutritionLog,
  validateAndBuildNutritionLog,
} from '../src/domain/nutrition';

describe('團購對帳邏輯 (Group Order Ledger)', () => {
  it('計算含折扣、運費與部分退款的應付金額與差額（含同品項名稱不覆蓋）', () => {
    const result = validateAndBuildGroupOrder({
      orderId: 'GB-2026-1223',
      name: '冬季團購',
      paidAmountRaw: '900',
      itemsDraft: [
        {
          id: 'item-1',
          sku: '品項 A',
          price: '500',
          qty: '2',
          discount: '50',
          shipping: '60',
          refund: '0',
          status: 'unpaid',
        },
        {
          id: 'item-2',
          sku: '品項 B',
          price: '200',
          qty: '1',
          discount: '0',
          shipping: '40',
          refund: '50',
          status: 'paid',
        },
        {
          id: 'item-3',
          sku: '品項 A',
          price: '100',
          qty: '1',
          discount: '0',
          shipping: '0',
          refund: '0',
          status: 'unpaid',
        },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.order?.items).toHaveLength(3);
    expect(calculateItemGrossDue(result.order!.items[0])).toBe(1010);
    expect(calculateItemNetDue(result.order!.items[1])).toBe(190);
    expect(calculateGroupOrderTotalDue(result.order)).toBe(1300);
    expect(calculateGroupOrderBalanceDue(result.order)).toBe(400);
  });

  it('退款超過應付上限時阻擋送出並回傳錯誤訊息', () => {
    const result = validateAndBuildGroupOrder({
      orderId: '',
      name: '',
      paidAmountRaw: '0',
      itemsDraft: [
        {
          id: 'item-c',
          sku: '品項 C',
          price: '100',
          qty: '1',
          discount: '0',
          shipping: '0',
          refund: '150',
          status: 'unpaid',
        },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.order).toBeNull();
    expect(result.error).toContain('退款金額');
    expect(result.error).toContain('100');
  });

  it('折扣超過小計時阻擋送出', () => {
    const result = validateAndBuildGroupOrder({
      orderId: 'GB-ERR',
      name: '異常折扣單',
      paidAmountRaw: '0',
      itemsDraft: [
        {
          id: 'item-d',
          sku: '品項 D',
          price: '100',
          qty: '1',
          discount: '120',
          shipping: '0',
          refund: '0',
          status: 'unpaid',
        },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.error).toContain('折扣');
  });
});

describe('飲食紀錄邏輯 (Nutrition Tracking)', () => {
  it('小數克數換算四捨五入正確且缺值巨量營養素不被當作 0', () => {
    const result = validateAndBuildNutritionLog({
      date: '2026-12-23',
      targetRaw: '1800',
      entriesDraft: [
        {
          id: 'food-1',
          food: '秤重餐點',
          grams: '125.5',
          kcalPer100g: '165',
          proteinPer100g: '31.2',
          carbsPer100g: '',
          fatPer100g: '3.6',
        },
      ],
    });

    expect(result.valid).toBe(true);
    const log = result.log!;
    expect(log.entries[0].carbsPer100g).toBeNull();
    expect(calculateEntryKcal(log.entries[0])).toBeCloseTo(207.075, 5);

    const summary = summarizeNutritionLog(log);
    expect(summary.totalKcal).toBe(207);
    expect(summary.deltaKcal).toBe(-1593);
    expect(summary.proteinGrams).toBe(39.2);
    expect(summary.carbsGrams).toBeNull();
    expect(summary.fatGrams).toBe(4.5);
    expect(summary.hasIncompleteMacros).toBe(true);
    expect(summary.missingMacroCount).toBe(1);
  });

  it('跨日補登能正確計算多日累計熱量差額', () => {
    const day1 = validateAndBuildNutritionLog({
      date: '2026-12-23',
      targetRaw: '1800',
      entriesDraft: [
        {
          id: 'food-1',
          food: '秤重餐點',
          grams: '125.5',
          kcalPer100g: '165',
          proteinPer100g: '31.2',
          carbsPer100g: '0',
          fatPer100g: '3.6',
        },
      ],
    }).log!;

    const day2 = validateAndBuildNutritionLog({
      date: '2026-12-22',
      targetRaw: '1800',
      entriesDraft: [
        {
          id: 'food-2',
          food: '補登餐點',
          grams: '100',
          kcalPer100g: '2000',
          proteinPer100g: '',
          carbsPer100g: '',
          fatPer100g: '',
        },
      ],
    }).log!;

    // 顯式填入 0 不算缺值
    expect(summarizeNutritionLog(day1).hasIncompleteMacros).toBe(false);
    // 留空算缺值
    expect(summarizeNutritionLog(day2).hasIncompleteMacros).toBe(true);
    // -1593 + 200 = -1393
    expect(calculateMultiDayDelta([day1, day2])).toBe(-1393);
  });
});

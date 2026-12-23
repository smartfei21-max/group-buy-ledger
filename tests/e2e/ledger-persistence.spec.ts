import { expect, test, type Page } from '@playwright/test';

const TEST_STORAGE_KEY = 'ledger_e2e_sandbox_state';

async function attachErrorListeners(page: Page) {
  const errors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(`console.error: ${msg.text()}`);
    }
  });

  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`);
  });

  return errors;
}

test.describe('重整後資料一致性：團購對帳與飲食紀錄', () => {
  test.beforeEach(async ({ page }) => {
    // 隔離測試資料，避免污染正式 localStorage 鍵值；
    // 使用 sessionStorage 旗標確保只在該測試首次載入時重置，避免 page.reload() 再次清空已儲存資料。
    await page.addInitScript((key) => {
      const initializedFlag = `__ledger_test_init_${key}`;
      if (!window.sessionStorage.getItem(initializedFlag)) {
        window.localStorage.removeItem(key);
        window.localStorage.setItem(
          key,
          JSON.stringify({
            groupOrders: [],
            nutritionLogs: [],
          }),
        );
        window.sessionStorage.setItem(initializedFlag, '1');
      }
    }, TEST_STORAGE_KEY);
  });

  test('團購新增、部分退款與付款狀態在重整後保持一致', async ({ page }) => {
    const errors = await attachErrorListeners(page);
    await page.goto('/');

    // 1. 新增團購單與兩筆品項（含同品項名稱不覆蓋）
    await page.getByTestId('group-order-id-input').fill('GB-2026-1223');
    await page.getByTestId('group-name-input').fill('冬季團購');
    await page.getByTestId('group-paid-input').fill('900');

    await page.getByTestId('add-group-item-btn').click();
    await page.getByTestId('item-sku-0').fill('品項 A');
    await page.getByTestId('item-price-0').fill('500');
    await page.getByTestId('item-qty-0').fill('2');
    await page.getByTestId('item-discount-0').fill('50');
    await page.getByTestId('item-shipping-0').fill('60');
    await page.getByTestId('item-refund-0').fill('0');

    await page.getByTestId('add-group-item-btn').click();
    await page.getByTestId('item-sku-1').fill('品項 B');
    await page.getByTestId('item-price-1').fill('200');
    await page.getByTestId('item-qty-1').fill('1');
    await page.getByTestId('item-discount-1').fill('0');
    await page.getByTestId('item-shipping-1').fill('40');
    await page.getByTestId('item-refund-1').fill('50');
    await page.getByTestId('item-status-1').selectOption('paid');

    await page.getByTestId('save-group-order-btn').click();

    // 確認重整前計算結果（1010 + 190 = 1200；待收差額 = 300）
    await expect(page.getByTestId('group-total-due')).toHaveText('1200');
    await expect(page.getByTestId('group-balance-due')).toHaveText('300');

    // 2. 重新整理並驗證持久化
    await page.reload({ waitUntil: 'networkidle' });

    await expect(page.getByTestId('group-total-due')).toHaveText('1200');
    await expect(page.getByTestId('group-balance-due')).toHaveText('300');
    await expect(page.getByTestId('item-status-1')).toHaveValue('paid');
    expect(errors).toEqual([]);
  });

  test('退款超過上限時阻擋送出且不寫入錯誤狀態', async ({ page }) => {
    const errors = await attachErrorListeners(page);
    await page.goto('/');

    await page.getByTestId('add-group-item-btn').click();
    await page.getByTestId('item-sku-0').fill('品項 C');
    await page.getByTestId('item-price-0').fill('100');
    await page.getByTestId('item-qty-0').fill('1');
    await page.getByTestId('item-refund-0').fill('150');
    await page.getByTestId('save-group-order-btn').click();

    await expect(page.getByTestId('validation-error')).toBeVisible();

    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByTestId('group-total-due')).toHaveText('0');
    expect(errors).toEqual([]);
  });

  test('飲食小數克數、缺值巨量營養素與跨日補登在重整後一致', async ({ page }) => {
    const errors = await attachErrorListeners(page);
    await page.goto('/');

    // 1. 登記當日（2026-12-23）目標 1800 kcal，秤重 125.5g
    await page.getByTestId('nutrition-date-input').fill('2026-12-23');
    await page.getByTestId('nutrition-target-input').fill('1800');
    await page.getByTestId('add-nutrition-entry-btn').click();

    await page.getByTestId('entry-food-0').fill('秤重餐點');
    await page.getByTestId('entry-grams-0').fill('125.5');
    await page.getByTestId('entry-kcal-0').fill('165');
    await page.getByTestId('entry-protein-0').fill('31.2');
    await page.getByTestId('entry-carbs-0').fill('');
    await page.getByTestId('entry-fat-0').fill('3.6');

    await page.getByTestId('save-nutrition-log-btn').click();

    await expect(page.getByTestId('daily-total-kcal')).toHaveText('207');
    await expect(page.getByTestId('daily-incomplete-badge')).toBeVisible();

    // 2. 跨日補登前一日（2026-12-22）
    await page.getByTestId('nutrition-date-input').fill('2026-12-22');
    await page.getByTestId('nutrition-target-input').fill('1800');
    await page.getByTestId('add-nutrition-entry-btn').click();
    await page.getByTestId('entry-food-0').fill('補登餐點');
    await page.getByTestId('entry-grams-0').fill('100');
    await page.getByTestId('entry-kcal-0').fill('2000');
    await page.getByTestId('save-nutrition-log-btn').click();

    // 3. 重新整理並檢查當日與多日累計差額（-1593 + 200 = -1393）
    await page.reload({ waitUntil: 'networkidle' });

    await page.getByTestId('nutrition-date-input').fill('2026-12-23');
    await expect(page.getByTestId('daily-total-kcal')).toHaveText('207');
    await expect(page.getByTestId('daily-incomplete-badge')).toBeVisible();
    await expect(page.getByTestId('multi-day-delta')).toContainText('-1393');
    expect(errors).toEqual([]);
  });
});

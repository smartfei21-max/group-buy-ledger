# 團購紀錄

本機離線可用的**團購對帳與飲食紀錄** PWA 應用程式。

## 功能特色
- **團購對帳**：支援多筆團購單、同品項名稱不覆蓋、折扣／運費／部分退款計算、付款狀態保存，以及退款超過應付上限時阻擋寫入。
- **飲食紀錄**：支援小數克數依每 100g 成分精準換算、缺值巨量營養素標示（空白不會誤計為 0）、跨日補登與多日累計熱量差額。
- **PWA 離線安裝**：支援 `manifest.webmanifest`、自動更新 Service Worker 與 App 圖示，可安裝至 iPhone／Android／電腦桌面離線使用。
- **資料備份**：所有資料儲存於本機 `localStorage`，支援 JSON 匯出與匯入。

## 本機開發與測試
```bash
npm install
npm run dev        # 啟動開發伺服器
npm run test:unit  # 執行 Vitest 單元測試
npm run test:e2e   # 執行 Playwright E2E 測試
npm run build      # 建置正式版 dist/
```

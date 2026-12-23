import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  ReceiptText,
  Share,
  Smartphone,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import { GroupOrdersSection } from './components/GroupOrdersSection';
import { NutritionLogsSection } from './components/NutritionLogsSection';
import {
  calculateGroupOrderBalanceDue,
  calculateGroupOrderTotalDue,
  formatMoneyText,
} from './domain/ledger';
import { calculateMultiDayDelta, formatSignedDelta } from './domain/nutrition';
import { usePwaInstall } from './hooks/usePwaInstall';
import {
  E2E_SANDBOX_STORAGE_KEY,
  loadStateFromStorage,
  resolveStorageKey,
  sanitizeState,
  saveStateToStorage,
} from './storage';
import type { GroupOrder, LedgerAppState, NutritionLog } from './types';

function pickInitialOrderId(state: LedgerAppState): string | null {
  if (state.groupOrders.length === 0) return null;
  const sorted = [...state.groupOrders].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return sorted[0].id;
}

export function App() {
  const [storageKey] = useState<string>(() => resolveStorageKey());
  const [state, setState] = useState<LedgerAppState>(() => loadStateFromStorage(storageKey));
  const [activeOrderId, setActiveOrderId] = useState<string | null>(() =>
    pickInitialOrderId(loadStateFromStorage(storageKey)),
  );
  const [importVersion, setImportVersion] = useState(0);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { canNativeInstall, isInstalled, isIos, isOfflineReady, promptInstall } = usePwaInstall();

  const isSandbox = storageKey === E2E_SANDBOX_STORAGE_KEY;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  const handleInstallClick = async () => {
    if (canNativeInstall) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        showToast('已開始安裝「團購紀錄」APP');
      }
      return;
    }
    setShowInstallGuide(true);
  };

  const commitState = (updater: (prev: LedgerAppState) => LedgerAppState) => {
    setState((prev) => {
      const next = updater(prev);
      saveStateToStorage(next, storageKey);
      return next;
    });
  };

  const handleSaveGroupOrder = (order: GroupOrder) => {
    commitState((prev) => {
      const existingIdx = prev.groupOrders.findIndex((o) => o.id === order.id);
      const nextOrders =
        existingIdx >= 0
          ? prev.groupOrders.map((o, idx) => (idx === existingIdx ? order : o))
          : [...prev.groupOrders, order];
      return { ...prev, groupOrders: nextOrders };
    });
    setActiveOrderId(order.id);
    showToast(`團購單 ${order.id} 已儲存至本機`);
  };

  const handleDeleteGroupOrder = (orderId: string) => {
    commitState((prev) => {
      const nextOrders = prev.groupOrders.filter((o) => o.id !== orderId);
      setActiveOrderId((curr) => (curr === orderId ? (nextOrders[0]?.id ?? null) : curr));
      return { ...prev, groupOrders: nextOrders };
    });
    showToast(`已刪除團購單 ${orderId}`);
  };

  const handleSaveNutritionLog = (log: NutritionLog) => {
    commitState((prev) => {
      const existingIdx = prev.nutritionLogs.findIndex((l) => l.date === log.date);
      const nextLogs =
        existingIdx >= 0
          ? prev.nutritionLogs.map((l, idx) => (idx === existingIdx ? log : l))
          : [...prev.nutritionLogs, log];
      return { ...prev, nutritionLogs: nextLogs };
    });
    showToast(`${log.date} 飲食紀錄已儲存`);
  };

  const handleDeleteNutritionLog = (date: string) => {
    commitState((prev) => ({
      ...prev,
      nutritionLogs: prev.nutritionLogs.filter((l) => l.date !== date),
    }));
    showToast(`已刪除 ${date} 的飲食紀錄`);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ledger-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已匯出 JSON 備份檔');
  };

  const handleImportJson = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = sanitizeState(JSON.parse(String(reader.result)));
        commitState(() => parsed);
        setActiveOrderId(pickInitialOrderId(parsed));
        setImportVersion((v) => v + 1);
        showToast('已匯入備份並同步至本機');
      } catch {
        showToast('匯入失敗：JSON 格式不正確');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const overview = useMemo(() => {
    const totalGroupDue = state.groupOrders.reduce(
      (sum, order) => sum + calculateGroupOrderTotalDue(order),
      0,
    );
    const totalGroupBalance = state.groupOrders.reduce(
      (sum, order) => sum + calculateGroupOrderBalanceDue(order),
      0,
    );
    const multiDayDelta = calculateMultiDayDelta(state.nutritionLogs);
    return {
      orderCount: state.groupOrders.length,
      totalGroupDue,
      totalGroupBalance,
      dayCount: state.nutritionLogs.length,
      multiDayDelta,
    };
  }, [state]);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-inner">
          <div className="brand-group">
            <img
              src="./icons/icon-192.png"
              alt="團購紀錄圖示"
              className="brand-icon-img"
              width={38}
              height={38}
            />
            <div>
              <h1 className="brand-title">團購紀錄</h1>
              <p className="brand-subtitle">團購對帳與飲食熱量管理</p>
            </div>
          </div>

          <nav className="header-nav" aria-label="功能區塊導覽">
            <a className="nav-link teal" href="#group-orders">
              <ReceiptText size={15} />
              團購對帳
            </a>
            <a className="nav-link terra" href="#nutrition-logs">
              <Utensils size={15} />
              飲食紀錄
            </a>
          </nav>

          <div className="header-actions">
            <span className={`storage-pill ${isSandbox ? 'sandbox' : ''}`}>
              <HardDrive size={13} />
              {isSandbox ? '沙盒測試模式' : isOfflineReady ? '已就緒・離線可用' : '本機自動儲存'}
            </span>
            {!isInstalled && (
              <button
                type="button"
                className="btn btn-primary-teal btn-sm"
                onClick={handleInstallClick}
                title="安裝至主畫面或桌面"
              >
                <Smartphone size={14} />
                安裝 APP
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleExportJson}
              title="匯出 JSON 備份"
            >
              <Download size={14} />
              匯出
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => fileInputRef.current?.click()}
              title="匯入 JSON 備份"
            >
              <Upload size={14} />
              匯入
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              style={{ display: 'none' }}
              onChange={handleImportJson}
            />
          </div>
        </div>
      </header>

      <main className="app-container">
        <section className="overview-ribbon" aria-label="整體帳本概覽">
          <div className="metric-card">
            <span className="metric-label">團購應收總計</span>
            <div className="metric-value text-teal tabular">
              <span className="metric-unit">NT$</span>
              <span>{formatMoneyText(overview.totalGroupDue)}</span>
            </div>
            <span className="metric-hint">共 {overview.orderCount} 筆已儲存團購單</span>
          </div>

          <div className="metric-card">
            <span className="metric-label">團購待收差額</span>
            <div
              className={`metric-value tabular ${
                overview.totalGroupBalance > 0
                  ? 'text-amber'
                  : overview.totalGroupBalance < 0
                    ? 'text-red'
                    : 'text-green'
              }`}
            >
              <span className="metric-unit">NT$</span>
              <span>{formatMoneyText(overview.totalGroupBalance)}</span>
            </div>
            <span className="metric-hint">
              {overview.totalGroupBalance === 0 ? '所有單據皆已結清' : '扣除已收金額後餘額'}
            </span>
          </div>

          <div className="metric-card">
            <span className="metric-label">飲食累計紀錄天數</span>
            <div className="metric-value text-terra tabular">
              <span>{overview.dayCount}</span>
              <span className="metric-unit">天</span>
            </div>
            <span className="metric-hint">支援跨日補登不覆蓋舊資料</span>
          </div>

          <div className="metric-card">
            <span className="metric-label">多日熱量累計差額</span>
            <div
              className={`metric-value tabular ${
                overview.multiDayDelta > 0
                  ? 'text-red'
                  : overview.multiDayDelta < 0
                    ? 'text-teal'
                    : ''
              }`}
            >
              <span>{formatSignedDelta(overview.multiDayDelta)}</span>
              <span className="metric-unit">kcal</span>
            </div>
            <span className="metric-hint">各日實際熱量減目標熱量總和</span>
          </div>
        </section>

        <GroupOrdersSection
          key={`orders-${importVersion}`}
          orders={state.groupOrders}
          activeOrderId={activeOrderId}
          onSelectOrder={setActiveOrderId}
          onSaveOrder={handleSaveGroupOrder}
          onDeleteOrder={handleDeleteGroupOrder}
        />

        <NutritionLogsSection
          key={`nutrition-${importVersion}`}
          logs={state.nutritionLogs}
          onSaveLog={handleSaveNutritionLog}
          onDeleteLog={handleDeleteNutritionLog}
        />
      </main>

      {showInstallGuide && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={() => setShowInstallGuide(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="brand-group">
                <img
                  src="./icons/icon-192.png"
                  alt="團購紀錄圖示"
                  className="brand-icon-img"
                  width={42}
                  height={42}
                />
                <div>
                  <h3 id="pwa-install-title" className="modal-title">
                    安裝「團購紀錄」到裝置
                  </h3>
                  <p className="brand-subtitle">全螢幕開啟・離線記帳・資料存於本機</p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowInstallGuide(false)}
                aria-label="關閉視窗"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-steps">
              {isIos ? (
                <>
                  <div className="modal-step">
                    <span className="step-num">1</span>
                    <span>使用 <strong>Safari</strong> 開啟此網站。</span>
                  </div>
                  <div className="modal-step">
                    <span className="step-num">2</span>
                    <span>
                      點擊底部工具列的「<Share size={13} style={{ verticalAlign: '-2px' }} /> 分享」按鈕。
                    </span>
                  </div>
                  <div className="modal-step">
                    <span className="step-num">3</span>
                    <span>往下滑並選擇「<strong>加入主畫面</strong>」，按右上角「新增」即可。</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="modal-step">
                    <span className="step-num">1</span>
                    <span>請透過 <strong>HTTPS 正式網址</strong>（例如 Vercel / Netlify / GitHub Pages）開啟。</span>
                  </div>
                  <div className="modal-step">
                    <span className="step-num">2</span>
                    <span><strong>Android Chrome</strong>：點右上選單「⋮」→「安裝應用程式」或「加到主畫面」。</span>
                  </div>
                  <div className="modal-step">
                    <span className="step-num">3</span>
                    <span><strong>iPhone Safari</strong>：點分享按鈕 →「加入主畫面」；<strong>電腦 Chrome / Edge</strong>：點網址列右側安裝圖示。</span>
                  </div>
                </>
              )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-primary-teal"
                onClick={() => setShowInstallGuide(false)}
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMessage && (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={16} color="#7fe0b0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default App;

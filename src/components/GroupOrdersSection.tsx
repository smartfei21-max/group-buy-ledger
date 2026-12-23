import { useState } from 'react';
import {
  AlertCircle,
  Check,
  FilePlus2,
  Plus,
  ReceiptText,
  Save,
  Trash2,
} from 'lucide-react';
import {
  PAYMENT_STATUS_OPTIONS,
  calculateGroupOrderBalanceDue,
  calculateGroupOrderTotalDue,
  calculateGroupOrderTotalRefund,
  calculateItemGrossDue,
  createEmptyGroupItemDraft,
  formatMoneyText,
  itemToDraft,
  validateAndBuildGroupOrder,
} from '../domain/ledger';
import type { GroupOrder, GroupOrderItemDraft, PaymentStatus } from '../types';

interface GroupOrdersSectionProps {
  orders: GroupOrder[];
  activeOrderId: string | null;
  onSelectOrder: (orderId: string | null) => void;
  onSaveOrder: (order: GroupOrder) => void;
  onDeleteOrder: (orderId: string) => void;
}

export function GroupOrdersSection({
  orders,
  activeOrderId,
  onSelectOrder,
  onSaveOrder,
  onDeleteOrder,
}: GroupOrdersSectionProps) {
  const activeOrder = activeOrderId ? orders.find((o) => o.id === activeOrderId) ?? null : null;

  const [orderIdInput, setOrderIdInput] = useState(activeOrder?.id ?? '');
  const [nameInput, setNameInput] = useState(activeOrder?.name ?? '');
  const [paidInput, setPaidInput] = useState(activeOrder ? String(activeOrder.paidAmount) : '');
  const [itemsDraft, setItemsDraft] = useState<GroupOrderItemDraft[]>(
    activeOrder ? activeOrder.items.map(itemToDraft) : [],
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const hydrateDraftFromOrder = (order: GroupOrder | null) => {
    setOrderIdInput(order?.id ?? '');
    setNameInput(order?.name ?? '');
    setPaidInput(order ? String(order.paidAmount) : '');
    setItemsDraft(order ? order.items.map(itemToDraft) : []);
    setValidationError(null);
    setJustSaved(false);
  };

  const savedTotalDue = calculateGroupOrderTotalDue(activeOrder);
  const savedBalanceDue = calculateGroupOrderBalanceDue(activeOrder);
  const savedTotalRefund = calculateGroupOrderTotalRefund(activeOrder);

  const handleAddItem = () => {
    setValidationError(null);
    setJustSaved(false);
    setItemsDraft((prev) => [...prev, createEmptyGroupItemDraft()]);
  };

  const handleUpdateItem = <K extends keyof GroupOrderItemDraft>(
    index: number,
    field: K,
    value: GroupOrderItemDraft[K],
  ) => {
    setValidationError(null);
    setJustSaved(false);
    setItemsDraft((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)),
    );
  };

  const handleRemoveItem = (index: number) => {
    setValidationError(null);
    setJustSaved(false);
    setItemsDraft((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = () => {
    const result = validateAndBuildGroupOrder({
      orderId: orderIdInput,
      name: nameInput,
      paidAmountRaw: paidInput,
      itemsDraft,
    });

    if (!result.valid || !result.order) {
      setValidationError(result.error ?? '資料驗證失敗，請檢查輸入內容。');
      setJustSaved(false);
      return;
    }

    setValidationError(null);
    onSaveOrder(result.order);
    hydrateDraftFromOrder(result.order);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  const handleSelectSavedOrder = (order: GroupOrder) => {
    onSelectOrder(order.id);
    hydrateDraftFromOrder(order);
  };

  const handleDeleteCurrentOrder = () => {
    if (!activeOrder) return;
    const remaining = orders.filter((o) => o.id !== activeOrder.id);
    const nextOrder = remaining[0] ?? null;
    onDeleteOrder(activeOrder.id);
    hydrateDraftFromOrder(nextOrder);
  };

  const handleCreateNew = () => {
    onSelectOrder(null);
    hydrateDraftFromOrder(null);
  };

  const statusSelectClass = (status: PaymentStatus) => {
    if (status === 'paid') return 'select compact status-select-paid';
    if (status === 'partial') return 'select compact status-select-partial';
    if (status === 'refunded') return 'select compact status-select-refunded';
    return 'select compact';
  };

  return (
    <section id="group-orders" className="ledger-section teal" aria-labelledby="group-orders-heading">
      <div className="section-header">
        <div className="section-title-group">
          <div className="section-icon teal" aria-hidden="true">
            <ReceiptText size={20} />
          </div>
          <div>
            <h2 id="group-orders-heading" className="section-title">
              團購對帳
            </h2>
            <p className="section-desc">
              管理團購單品項、折扣、運費、部分退款上限檢核與付款狀態，支援重複品項名稱不覆蓋。
            </p>
          </div>
        </div>

        <div className="section-header-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleCreateNew}
          >
            <FilePlus2 size={15} />
            新增空白團購單
          </button>
          {activeOrder && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleDeleteCurrentOrder}
              title="刪除此筆團購單"
            >
              <Trash2 size={15} />
              刪除單據
            </button>
          )}
        </div>
      </div>

      <div className="section-body">
        {orders.length > 0 && (
          <div className="chips-bar" role="tablist" aria-label="已儲存團購單">
            <span className="chips-label">已儲存單據：</span>
            {orders.map((order) => {
              const isSelected = order.id === activeOrder?.id;
              const orderTotal = calculateGroupOrderTotalDue(order);
              return (
                <button
                  key={order.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`saved-chip ${isSelected ? 'active-teal' : ''}`}
                  onClick={() => handleSelectSavedOrder(order)}
                >
                  <span className="mono">{order.id}</span>
                  <span>{order.name}</span>
                  <span className="chip-meta tabular">NT$ {formatMoneyText(orderTotal)}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="meta-grid">
          <label className="field">
            <span className="field-label">團購單編號</span>
            <input
              type="text"
              className="input mono"
              data-testid="group-order-id-input"
              placeholder="例如 GB-2026-1223"
              value={orderIdInput}
              onChange={(e) => {
                setValidationError(null);
                setOrderIdInput(e.target.value);
              }}
            />
          </label>

          <label className="field">
            <span className="field-label">團購名稱</span>
            <input
              type="text"
              className="input"
              data-testid="group-name-input"
              placeholder="例如 冬季團購"
              value={nameInput}
              onChange={(e) => {
                setValidationError(null);
                setNameInput(e.target.value);
              }}
            />
          </label>

          <label className="field">
            <span className="field-label">
              已收金額
              <span className="field-hint">TWD</span>
            </span>
            <input
              type="number"
              step="any"
              min="0"
              className="input num"
              data-testid="group-paid-input"
              placeholder="0"
              value={paidInput}
              onChange={(e) => {
                setValidationError(null);
                setPaidInput(e.target.value);
              }}
            />
          </label>
        </div>

        <div className="table-wrap">
          {itemsDraft.length === 0 ? (
            <div className="empty-table-state">
              <p>尚未加入任何團購品項。</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAddItem}
              >
                <Plus size={15} />
                加入第一筆品項
              </button>
            </div>
          ) : (
            <table className="ledger-table">
              <thead>
                <tr>
                  <th style={{ minWidth: '150px' }}>品項 / SKU</th>
                  <th className="align-right" style={{ width: '96px' }}>單價</th>
                  <th className="align-right" style={{ width: '76px' }}>數量</th>
                  <th className="align-right" style={{ width: '88px' }}>折扣</th>
                  <th className="align-right" style={{ width: '88px' }}>運費</th>
                  <th className="align-right" style={{ width: '94px' }}>退款</th>
                  <th style={{ width: '132px' }}>付款狀態</th>
                  <th className="align-right" style={{ width: '96px' }}>應付小計</th>
                  <th style={{ width: '46px' }} aria-label="操作" />
                </tr>
              </thead>
              <tbody>
                {itemsDraft.map((item, idx) => {
                  const p = Number(item.price) || 0;
                  const q = Number(item.qty) || 0;
                  const d = Number(item.discount) || 0;
                  const s = Number(item.shipping) || 0;
                  const r = Number(item.refund) || 0;
                  const gross = calculateItemGrossDue({ price: p, qty: q, discount: d, shipping: s });
                  const net = gross - r;
                  const isRefundOverCap = r > gross;

                  return (
                    <tr key={item.id}>
                      <td>
                        <input
                          type="text"
                          className="input compact"
                          data-testid={`item-sku-${idx}`}
                          placeholder={`品項 ${idx + 1}`}
                          value={item.sku}
                          onChange={(e) => handleUpdateItem(idx, 'sku', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="input compact num"
                          data-testid={`item-price-${idx}`}
                          placeholder="0"
                          value={item.price}
                          onChange={(e) => handleUpdateItem(idx, 'price', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="input compact num"
                          data-testid={`item-qty-${idx}`}
                          placeholder="1"
                          value={item.qty}
                          onChange={(e) => handleUpdateItem(idx, 'qty', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="input compact num"
                          data-testid={`item-discount-${idx}`}
                          placeholder="0"
                          value={item.discount}
                          onChange={(e) => handleUpdateItem(idx, 'discount', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="input compact num"
                          data-testid={`item-shipping-${idx}`}
                          placeholder="0"
                          value={item.shipping}
                          onChange={(e) => handleUpdateItem(idx, 'shipping', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className={`input compact num ${isRefundOverCap ? 'invalid-cell' : ''}`}
                          data-testid={`item-refund-${idx}`}
                          placeholder="0"
                          title={`退款上限：${formatMoneyText(Math.max(0, gross))}`}
                          value={item.refund}
                          onChange={(e) => handleUpdateItem(idx, 'refund', e.target.value)}
                        />
                      </td>
                      <td>
                        <select
                          className={statusSelectClass(item.status)}
                          data-testid={`item-status-${idx}`}
                          value={item.status}
                          onChange={(e) =>
                            handleUpdateItem(idx, 'status', e.target.value as PaymentStatus)
                          }
                        >
                          {PAYMENT_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="align-right">
                        <div className={`row-computed ${isRefundOverCap ? 'text-red' : ''}`}>
                          {formatMoneyText(net)}
                        </div>
                        {r > 0 && (
                          <div className="row-computed sub">上限 {formatMoneyText(Math.max(0, gross))}</div>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger-ghost"
                          onClick={() => handleRemoveItem(idx)}
                          aria-label={`刪除第 ${idx + 1} 筆品項`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {validationError && (
          <div
            role="alert"
            className="validation-alert"
            data-testid="validation-error"
          >
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>{validationError}</span>
          </div>
        )}

        <div className="section-footer">
          <div className="footer-left">
            <button
              type="button"
              className="btn btn-secondary"
              data-testid="add-group-item-btn"
              onClick={handleAddItem}
            >
              <Plus size={16} />
              新增品項
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary-teal"
            data-testid="save-group-order-btn"
            onClick={handleSave}
          >
            {justSaved ? <Check size={16} /> : <Save size={16} />}
            {justSaved ? '已儲存團購單' : '儲存團購單'}
          </button>
        </div>

        <div className="summary-strip" aria-label="團購對帳摘要（已儲存）">
          <div className="summary-item">
            <span className="summary-item-label">應收總額（已儲存）</span>
            <div className="summary-item-value text-teal">
              <span className="metric-unit">NT$</span>
              <span data-testid="group-total-due">{formatMoneyText(savedTotalDue)}</span>
            </div>
          </div>

          <div className="summary-item">
            <span className="summary-item-label">待收差額（已儲存）</span>
            <div
              className={`summary-item-value ${
                savedBalanceDue > 0 ? 'text-amber' : savedBalanceDue < 0 ? 'text-red' : 'text-green'
              }`}
            >
              <span className="metric-unit">NT$</span>
              <span data-testid="group-balance-due">{formatMoneyText(savedBalanceDue)}</span>
            </div>
          </div>

          <div className="summary-item">
            <span className="summary-item-label">累計退款折抵</span>
            <div className="summary-item-value">
              <span className="metric-unit">NT$</span>
              <span>{formatMoneyText(savedTotalRefund)}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

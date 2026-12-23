import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Plus,
  Save,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  calculateEntryKcal,
  calculateEntryMacro,
  calculateMultiDayDelta,
  createEmptyNutritionEntryDraft,
  formatSignedDelta,
  getTodayDateString,
  nutritionEntryToDraft,
  summarizeNutritionLog,
  validateAndBuildNutritionLog,
} from '../domain/nutrition';
import type { NutritionEntryDraft, NutritionLog } from '../types';

interface NutritionLogsSectionProps {
  logs: NutritionLog[];
  onSaveLog: (log: NutritionLog) => void;
  onDeleteLog: (date: string) => void;
}

export function NutritionLogsSection({
  logs,
  onSaveLog,
  onDeleteLog,
}: NutritionLogsSectionProps) {
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateString());
  const [targetInput, setTargetInput] = useState<string>('1800');
  const [entriesDraft, setEntriesDraft] = useState<NutritionEntryDraft[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const savedLogForDate = useMemo(
    () => logs.find((log) => log.date === selectedDate) ?? null,
    [logs, selectedDate],
  );

  // Sort saved dates descending for quick switching
  const sortedLogs = useMemo(
    () => [...logs].sort((a, b) => b.date.localeCompare(a.date)),
    [logs],
  );

  const handleSelectDate = (nextDate: string) => {
    setSelectedDate(nextDate);
    const existing = logs.find((log) => log.date === nextDate) ?? null;
    if (existing) {
      setTargetInput(String(existing.targetKcal));
      setEntriesDraft(existing.entries.map(nutritionEntryToDraft));
    } else {
      setEntriesDraft([]);
    }
    setValidationError(null);
    setJustSaved(false);
  };

  const dailySummary = useMemo(
    () => summarizeNutritionLog(savedLogForDate),
    [savedLogForDate],
  );

  const multiDayDelta = useMemo(() => calculateMultiDayDelta(logs), [logs]);

  const targetKcalForBar = savedLogForDate?.targetKcal ?? (Number(targetInput) || 0);
  const progressPercent =
    targetKcalForBar > 0
      ? Math.min(100, Math.round((dailySummary.totalKcal / targetKcalForBar) * 100))
      : 0;

  const handleAddEntry = () => {
    setValidationError(null);
    setJustSaved(false);
    setEntriesDraft((prev) => [...prev, createEmptyNutritionEntryDraft()]);
  };

  const handleUpdateEntry = <K extends keyof NutritionEntryDraft>(
    index: number,
    field: K,
    value: NutritionEntryDraft[K],
  ) => {
    setValidationError(null);
    setJustSaved(false);
    setEntriesDraft((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)),
    );
  };

  const handleRemoveEntry = (index: number) => {
    setValidationError(null);
    setJustSaved(false);
    setEntriesDraft((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = () => {
    const result = validateAndBuildNutritionLog({
      date: selectedDate,
      targetRaw: targetInput,
      entriesDraft,
    });

    if (!result.valid || !result.log) {
      setValidationError(result.error ?? '飲食紀錄驗證失敗，請檢查輸入內容。');
      setJustSaved(false);
      return;
    }

    setValidationError(null);
    onSaveLog(result.log);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  const formatMacroDisplay = (value: number | null) =>
    value === null ? '缺值' : `${value} g`;

  return (
    <section id="nutrition-logs" className="ledger-section terra" aria-labelledby="nutrition-logs-heading">
      <div className="section-header">
        <div className="section-title-group">
          <div className="section-icon terra" aria-hidden="true">
            <Utensils size={20} />
          </div>
          <div>
            <h2 id="nutrition-logs-heading" className="section-title">
              飲食紀錄
              {dailySummary.hasIncompleteMacros && (
                <span
                  className="badge badge-amber"
                  data-testid="daily-incomplete-badge"
                >
                  <AlertTriangle size={13} />
                  巨量營養素不完整（缺 {dailySummary.missingMacroCount} 項）
                </span>
              )}
            </h2>
            <p className="section-desc">
              以每 100g 營養成分搭配小數克數精準換算，空白欄位保留缺值標示而不誤計為 0，支援跨日補登與累計差額。
            </p>
          </div>
        </div>

        <div className="section-header-actions">
          {savedLogForDate && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                onDeleteLog(savedLogForDate.date);
                setEntriesDraft([]);
                setValidationError(null);
                setJustSaved(false);
              }}
            >
              <Trash2 size={15} />
              刪除當日紀錄
            </button>
          )}
        </div>
      </div>

      <div className="section-body">
        {sortedLogs.length > 0 && (
          <div className="chips-bar" role="tablist" aria-label="已紀錄日期">
            <span className="chips-label">已紀錄日期：</span>
            {sortedLogs.map((log) => {
              const s = summarizeNutritionLog(log);
              const isSelected = log.date === selectedDate;
              return (
                <button
                  key={log.date}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`saved-chip ${isSelected ? 'active-terra' : ''}`}
                  onClick={() => handleSelectDate(log.date)}
                >
                  {s.hasIncompleteMacros && (
                    <span className="chip-dot-amber" title="巨量營養素有缺值" />
                  )}
                  <span className="mono">{log.date}</span>
                  <span className="chip-meta tabular">{s.totalKcal} kcal</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="meta-grid two-col">
          <label className="field">
            <span className="field-label">紀錄日期</span>
            <input
              type="date"
              className="input mono"
              data-testid="nutrition-date-input"
              value={selectedDate}
              onChange={(e) => handleSelectDate(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="field-label">
              每日目標熱量
              <span className="field-hint">kcal</span>
            </span>
            <input
              type="number"
              step="1"
              min="0"
              className="input num"
              data-testid="nutrition-target-input"
              placeholder="1800"
              value={targetInput}
              onChange={(e) => {
                setValidationError(null);
                setTargetInput(e.target.value);
              }}
            />
          </label>
        </div>

        <div className="table-wrap">
          {entriesDraft.length === 0 ? (
            <div className="empty-table-state">
              <p>這一天尚未新增任何餐點紀錄。</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAddEntry}
              >
                <Plus size={15} />
                新增第一筆餐點
              </button>
            </div>
          ) : (
            <table className="ledger-table">
              <thead>
                <tr>
                  <th style={{ minWidth: '160px' }}>餐點名稱</th>
                  <th className="align-right" style={{ width: '96px' }}>克數 (g)</th>
                  <th className="align-right" style={{ width: '108px' }}>熱量 /100g</th>
                  <th className="align-right" style={{ width: '108px' }}>蛋白質 /100g</th>
                  <th className="align-right" style={{ width: '108px' }}>碳水 /100g</th>
                  <th className="align-right" style={{ width: '108px' }}>脂肪 /100g</th>
                  <th className="align-right" style={{ width: '98px' }}>實得熱量</th>
                  <th style={{ width: '46px' }} aria-label="操作" />
                </tr>
              </thead>
              <tbody>
                {entriesDraft.map((entry, idx) => {
                  const grams = Number(entry.grams) || 0;
                  const kcalPer100 = Number(entry.kcalPer100g) || 0;
                  const computedKcal =
                    entry.grams.trim() !== '' && entry.kcalPer100g.trim() !== ''
                      ? Math.round(calculateEntryKcal({ grams, kcalPer100g: kcalPer100 }))
                      : null;

                  const hasMissingMacro =
                    entry.proteinPer100g.trim() === '' ||
                    entry.carbsPer100g.trim() === '' ||
                    entry.fatPer100g.trim() === '';

                  const proteinVal =
                    entry.proteinPer100g.trim() === '' ? null : Number(entry.proteinPer100g);
                  const previewProtein =
                    proteinVal !== null && Number.isFinite(proteinVal)
                      ? calculateEntryMacro(grams, proteinVal)
                      : null;

                  return (
                    <tr key={entry.id}>
                      <td>
                        <input
                          type="text"
                          className="input compact"
                          data-testid={`entry-food-${idx}`}
                          placeholder={`餐點 ${idx + 1}`}
                          value={entry.food}
                          onChange={(e) => handleUpdateEntry(idx, 'food', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="input compact num"
                          data-testid={`entry-grams-${idx}`}
                          placeholder="100"
                          value={entry.grams}
                          onChange={(e) => handleUpdateEntry(idx, 'grams', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="input compact num"
                          data-testid={`entry-kcal-${idx}`}
                          placeholder="0"
                          value={entry.kcalPer100g}
                          onChange={(e) => handleUpdateEntry(idx, 'kcalPer100g', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="input compact num"
                          data-testid={`entry-protein-${idx}`}
                          placeholder="可留空"
                          value={entry.proteinPer100g}
                          onChange={(e) => handleUpdateEntry(idx, 'proteinPer100g', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="input compact num"
                          data-testid={`entry-carbs-${idx}`}
                          placeholder="可留空"
                          value={entry.carbsPer100g}
                          onChange={(e) => handleUpdateEntry(idx, 'carbsPer100g', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="input compact num"
                          data-testid={`entry-fat-${idx}`}
                          placeholder="可留空"
                          value={entry.fatPer100g}
                          onChange={(e) => handleUpdateEntry(idx, 'fatPer100g', e.target.value)}
                        />
                      </td>
                      <td className="align-right">
                        <div className="row-computed">
                          {computedKcal === null ? '—' : `${computedKcal} kcal`}
                        </div>
                        <div className={`row-computed sub ${hasMissingMacro ? 'text-amber' : ''}`}>
                          {previewProtein !== null
                            ? `蛋白 ${previewProtein}g`
                            : hasMissingMacro
                              ? '含缺值'
                              : ''}
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger-ghost"
                          onClick={() => handleRemoveEntry(idx)}
                          aria-label={`刪除第 ${idx + 1} 筆餐點`}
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
          <div role="alert" className="validation-alert" data-testid="nutrition-validation-error">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>{validationError}</span>
          </div>
        )}

        <div className="section-footer">
          <div className="footer-left">
            <button
              type="button"
              className="btn btn-secondary"
              data-testid="add-nutrition-entry-btn"
              onClick={handleAddEntry}
            >
              <Plus size={16} />
              新增餐點
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary-terra"
            data-testid="save-nutrition-log-btn"
            onClick={handleSave}
          >
            {justSaved ? <Check size={16} /> : <Save size={16} />}
            {justSaved ? '已儲存飲食紀錄' : '儲存當日飲食'}
          </button>
        </div>

        <div className="nutrition-insights">
          <div className="insight-box">
            <div className="insight-title">
              <span>當日熱量進度（{selectedDate}）</span>
              <span className="tabular">
                {targetKcalForBar > 0 ? `${progressPercent}% 目標` : '未設目標'}
              </span>
            </div>
            <div className="progress-track" aria-hidden="true">
              <div
                className={`progress-fill ${
                  targetKcalForBar > 0 && dailySummary.totalKcal > targetKcalForBar
                    ? 'over'
                    : progressPercent >= 80
                      ? 'good'
                      : ''
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="summary-strip" style={{ padding: '10px 12px', background: 'var(--bg-paper)' }}>
              <div className="summary-item">
                <span className="summary-item-label">當日總熱量</span>
                <div className="summary-item-value text-terra">
                  <span data-testid="daily-total-kcal">{dailySummary.totalKcal}</span>
                  <span className="metric-unit">kcal</span>
                </div>
              </div>

              <div className="summary-item">
                <span className="summary-item-label">當日差額</span>
                <div
                  className={`summary-item-value ${
                    dailySummary.deltaKcal > 0 ? 'text-red' : 'text-green'
                  }`}
                >
                  <span>{formatSignedDelta(dailySummary.deltaKcal)}</span>
                  <span className="metric-unit">kcal</span>
                </div>
              </div>

              <div className="summary-item">
                <span className="summary-item-label">跨日累計差額</span>
                <div
                  className={`summary-item-value ${
                    multiDayDelta > 0 ? 'text-red' : multiDayDelta < 0 ? 'text-teal' : ''
                  }`}
                >
                  <span data-testid="multi-day-delta">{formatSignedDelta(multiDayDelta)}</span>
                  <span className="metric-unit">kcal</span>
                </div>
              </div>
            </div>
          </div>

          <div className="insight-box">
            <div className="insight-title">
              <span>已填巨量營養素合計（{selectedDate}）</span>
              {dailySummary.hasIncompleteMacros ? (
                <span className="badge badge-amber">部分缺值</span>
              ) : savedLogForDate && savedLogForDate.entries.length > 0 ? (
                <span className="badge badge-green">資料完整</span>
              ) : (
                <span className="badge badge-neutral">尚無資料</span>
              )}
            </div>
            <div className="macro-grid">
              <div className="macro-cell">
                <span className="macro-label">蛋白質</span>
                <span className={`macro-val ${dailySummary.proteinGrams === null ? 'text-amber' : ''}`}>
                  {formatMacroDisplay(dailySummary.proteinGrams)}
                </span>
              </div>
              <div className="macro-cell">
                <span className="macro-label">碳水化合物</span>
                <span className={`macro-val ${dailySummary.carbsGrams === null ? 'text-amber' : ''}`}>
                  {formatMacroDisplay(dailySummary.carbsGrams)}
                </span>
              </div>
              <div className="macro-cell">
                <span className="macro-label">脂肪</span>
                <span className={`macro-val ${dailySummary.fatGrams === null ? 'text-amber' : ''}`}>
                  {formatMacroDisplay(dailySummary.fatGrams)}
                </span>
              </div>
            </div>
            <div className="metric-hint">
              已紀錄 <strong>{logs.length}</strong> 天；缺值欄位不會被自動當作 0 計算，方便之後補查標籤。
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

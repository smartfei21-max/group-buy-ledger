import type { NutritionEntry, NutritionEntryDraft, NutritionLog } from '../types';
import { createUniqueId } from './ledger';

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function roundTo1(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

export function calculateEntryKcal(entry: Pick<NutritionEntry, 'grams' | 'kcalPer100g'>): number {
  return (entry.grams * entry.kcalPer100g) / 100;
}

export function calculateEntryMacro(grams: number, per100g: number | null): number | null {
  if (per100g === null) return null;
  return roundTo1((grams * per100g) / 100);
}

export interface DailyNutritionSummary {
  totalKcal: number;
  deltaKcal: number;
  proteinGrams: number | null;
  carbsGrams: number | null;
  fatGrams: number | null;
  hasIncompleteMacros: boolean;
  missingMacroCount: number;
}

export function summarizeNutritionLog(log: NutritionLog | null | undefined, fallbackTarget = 0): DailyNutritionSummary {
  if (!log || log.entries.length === 0) {
    const target = log ? log.targetKcal : fallbackTarget;
    return {
      totalKcal: 0,
      deltaKcal: target > 0 ? Math.round(0 - target) : 0,
      proteinGrams: null,
      carbsGrams: null,
      fatGrams: null,
      hasIncompleteMacros: false,
      missingMacroCount: 0,
    };
  }

  let exactKcal = 0;
  let proteinSum = 0;
  let carbsSum = 0;
  let fatSum = 0;
  let hasProtein = false;
  let hasCarbs = false;
  let hasFat = false;
  let missingMacroCount = 0;

  for (const entry of log.entries) {
    exactKcal += calculateEntryKcal(entry);

    if (entry.proteinPer100g === null) {
      missingMacroCount += 1;
    } else {
      hasProtein = true;
      proteinSum += (entry.grams * entry.proteinPer100g) / 100;
    }

    if (entry.carbsPer100g === null) {
      missingMacroCount += 1;
    } else {
      hasCarbs = true;
      carbsSum += (entry.grams * entry.carbsPer100g) / 100;
    }

    if (entry.fatPer100g === null) {
      missingMacroCount += 1;
    } else {
      hasFat = true;
      fatSum += (entry.grams * entry.fatPer100g) / 100;
    }
  }

  const totalKcal = Math.round(exactKcal + Number.EPSILON);
  const deltaKcal = Math.round(totalKcal - log.targetKcal);

  return {
    totalKcal,
    deltaKcal,
    proteinGrams: hasProtein ? roundTo1(proteinSum) : null,
    carbsGrams: hasCarbs ? roundTo1(carbsSum) : null,
    fatGrams: hasFat ? roundTo1(fatSum) : null,
    hasIncompleteMacros: missingMacroCount > 0,
    missingMacroCount,
  };
}

export function calculateMultiDayDelta(logs: NutritionLog[]): number {
  return logs.reduce((acc, log) => acc + summarizeNutritionLog(log).deltaKcal, 0);
}

export function formatSignedDelta(delta: number): string {
  if (delta > 0) return `+${delta}`;
  return String(delta);
}

export function createEmptyNutritionEntryDraft(): NutritionEntryDraft {
  return {
    id: createUniqueId('food'),
    food: '',
    grams: '',
    kcalPer100g: '',
    proteinPer100g: '',
    carbsPer100g: '',
    fatPer100g: '',
  };
}

export function nutritionEntryToDraft(entry: NutritionEntry): NutritionEntryDraft {
  return {
    id: entry.id,
    food: entry.food,
    grams: String(entry.grams),
    kcalPer100g: String(entry.kcalPer100g),
    proteinPer100g: entry.proteinPer100g === null ? '' : String(entry.proteinPer100g),
    carbsPer100g: entry.carbsPer100g === null ? '' : String(entry.carbsPer100g),
    fatPer100g: entry.fatPer100g === null ? '' : String(entry.fatPer100g),
  };
}

function parseOptionalNumber(raw: string): { ok: true; value: number | null } | { ok: false } {
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: true, value: null };
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return { ok: false };
  return { ok: true, value: parsed };
}

export interface NutritionValidationResult {
  valid: boolean;
  error: string | null;
  log: NutritionLog | null;
}

export function validateAndBuildNutritionLog(params: {
  date: string;
  targetRaw: string;
  entriesDraft: NutritionEntryDraft[];
  nowIso?: string;
}): NutritionValidationResult {
  const date = params.date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { valid: false, error: '請輸入有效的日期（格式：YYYY-MM-DD）。', log: null };
  }

  const targetTrimmed = params.targetRaw.trim();
  const targetKcal = targetTrimmed === '' ? 0 : Number(targetTrimmed);
  if (!Number.isFinite(targetKcal) || targetKcal < 0) {
    return { valid: false, error: '每日目標熱量必須為 0 以上的有效數字。', log: null };
  }

  const parsedEntries: NutritionEntry[] = [];

  for (let i = 0; i < params.entriesDraft.length; i += 1) {
    const draft = params.entriesDraft[i];
    const rowLabel = draft.food.trim() || `第 ${i + 1} 筆餐點`;

    const grams = Number(draft.grams.trim());
    if (draft.grams.trim() === '' || !Number.isFinite(grams) || grams <= 0) {
      return { valid: false, error: `${rowLabel} 的克數必須大於 0。`, log: null };
    }

    const kcal = Number(draft.kcalPer100g.trim());
    if (draft.kcalPer100g.trim() === '' || !Number.isFinite(kcal) || kcal < 0) {
      return { valid: false, error: `${rowLabel} 的熱量（每 100g）必須為 0 以上的有效數字。`, log: null };
    }

    const protein = parseOptionalNumber(draft.proteinPer100g);
    if (!protein.ok) {
      return { valid: false, error: `${rowLabel} 的蛋白質必須為 0 以上的數字或留空。`, log: null };
    }

    const carbs = parseOptionalNumber(draft.carbsPer100g);
    if (!carbs.ok) {
      return { valid: false, error: `${rowLabel} 的碳水必須為 0 以上的數字或留空。`, log: null };
    }

    const fat = parseOptionalNumber(draft.fatPer100g);
    if (!fat.ok) {
      return { valid: false, error: `${rowLabel} 的脂肪必須為 0 以上的數字或留空。`, log: null };
    }

    parsedEntries.push({
      id: draft.id || createUniqueId('food'),
      food: draft.food.trim() || `未命名餐點 ${i + 1}`,
      grams,
      kcalPer100g: kcal,
      proteinPer100g: protein.value,
      carbsPer100g: carbs.value,
      fatPer100g: fat.value,
    });
  }

  return {
    valid: true,
    error: null,
    log: {
      date,
      targetKcal: Math.round(targetKcal),
      entries: parsedEntries,
      updatedAt: params.nowIso ?? new Date().toISOString(),
    },
  };
}

/**
 * Client-side mirror of backend/app/ai/market_opportunity.py (source of truth).
 * Used by the What-If Simulator for instant recalculation while dragging
 * controls; the backend /simulate endpoint independently verifies the same
 * math in tests. Keep both files in sync.
 */

export const B2B_PREMIUM_PER_KG = 1.5;
export const QUALITY_GRADE_MULTIPLIERS: Record<string, number> = { A: 1.0, B: 0.9, C: 0.8 };
export const DISCLAIMER =
  'These values are estimates based on available market and logistics data. They are not guaranteed prices or profits.';

export interface Adjustment {
  label: string;
  detail: string;
  effect_per_kg: number;
}

export interface ScenarioInput {
  quantityKg: number;
  expectedPricePerKg: number;
  qualityGrade: string;
  channel: 'b2c' | 'b2b';
  distanceKm?: number | null;
  logisticsCostPerKg?: number | null;
  platformFeePercent?: number;
  daysAfterHarvest?: number;
}

export interface ScenarioOutput {
  quantity_kg: number;
  quoted_price_per_kg: number;
  effective_price_per_kg: number;
  channel: 'b2c' | 'b2b';
  distance_km: number | null;
  logistics_cost_per_kg: number;
  logistics_cost_total: number;
  platform_fee_percent: number;
  gross_revenue_total: number;
  transaction_cost_total: number;
  net_realization_per_kg: number;
  net_realization_total: number;
  adjustments: Adjustment[];
  warnings: string[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function qualityMultiplier(grade: string): number {
  return QUALITY_GRADE_MULTIPLIERS[grade.trim().toUpperCase()] ?? 1.0;
}

export function freshnessMultiplier(daysAfterHarvest: number): number {
  if (daysAfterHarvest >= 14) return 0.85;
  if (daysAfterHarvest >= 7) return 0.95;
  return 1.0;
}

/** Bulk-transport economies — mirrors estimate_logistics_cost_per_kg. */
export function estimateLogisticsPerKg(distanceKm: number, quantityKg: number, rate = 0.002): number {
  const bulkFactor = Math.max(0.5, Math.min(1.0, 1000 / Math.max(quantityKg, 1)));
  const base = 0.5 * bulkFactor;
  const distanceComponent = distanceKm * rate * bulkFactor;
  return round2(base + distanceComponent);
}

function resolveEffectivePrice(
  price: number,
  grade: string,
  channel: 'b2c' | 'b2b',
  daysAfterHarvest: number,
): { effective: number; adjustments: Adjustment[] } {
  const adjustments: Adjustment[] = [];
  let effective = price;

  const gm = qualityMultiplier(grade);
  if (gm !== 1.0) {
    adjustments.push({
      label: `Quality grade ${grade.toUpperCase()}`,
      detail: `Grade ${grade.toUpperCase()} typically realizes ${Math.round((gm - 1) * 100)}% vs Grade A`,
      effect_per_kg: effective * gm - effective,
    });
    effective *= gm;
  }

  const fm = freshnessMultiplier(daysAfterHarvest);
  if (fm !== 1.0) {
    const before = effective;
    effective *= fm;
    adjustments.push({
      label: 'Freshness timing',
      detail: `Selling ${daysAfterHarvest} day(s) after harvest reduces expected realization by ${Math.round((1 - fm) * 100)}%`,
      effect_per_kg: effective - before,
    });
  }

  if (channel === 'b2b') {
    adjustments.push({
      label: 'B2B contract premium',
      detail: `Bulk contract adds about ₹${B2B_PREMIUM_PER_KG.toFixed(2)}/kg vs open-market sale`,
      effect_per_kg: B2B_PREMIUM_PER_KG,
    });
    effective += B2B_PREMIUM_PER_KG;
  }

  return { effective: Math.max(effective, 0), adjustments };
}

export function simulateScenario(input: ScenarioInput): ScenarioOutput {
  const feePct = input.platformFeePercent ?? 2.0;
  const daysAfter = Math.max(0, input.daysAfterHarvest ?? 0);

  let logisticsPerKg: number;
  if (input.logisticsCostPerKg != null) {
    logisticsPerKg = round2(input.logisticsCostPerKg);
  } else if (input.distanceKm != null) {
    logisticsPerKg = estimateLogisticsPerKg(input.distanceKm, input.quantityKg);
  } else {
    logisticsPerKg = 0;
  }

  const { effective, adjustments } = resolveEffectivePrice(
    input.expectedPricePerKg,
    input.qualityGrade,
    input.channel,
    daysAfter,
  );

  const gross = effective * input.quantityKg;
  const transaction = effective * (feePct / 100) * input.quantityKg;
  const logisticsTotal = logisticsPerKg * input.quantityKg;
  const net = gross - logisticsTotal - transaction;

  return {
    quantity_kg: input.quantityKg,
    quoted_price_per_kg: input.expectedPricePerKg,
    effective_price_per_kg: round2(effective),
    channel: input.channel,
    distance_km: input.distanceKm ?? null,
    logistics_cost_per_kg: logisticsPerKg,
    logistics_cost_total: round2(logisticsTotal),
    platform_fee_percent: feePct,
    gross_revenue_total: round2(gross),
    transaction_cost_total: round2(transaction),
    net_realization_per_kg: round2(net / Math.max(input.quantityKg, 1e-9)),
    net_realization_total: round2(net),
    adjustments,
    warnings: [],
  };
}

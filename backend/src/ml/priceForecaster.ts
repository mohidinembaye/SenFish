export type TrendDirection = 'HAUSSE' | 'STABLE' | 'BAISSE';
export type ForecastConfidenceLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface PriceObservation {
  observed_date: string; // YYYY-MM-DD
  price_fcfa_kg: number;
  volume_kg?: number | null;
  demand_signal?: number | null;
}

export interface DailyPriceForecast {
  step: number;
  date: string; // YYYY-MM-DD
  predicted_price_fcfa: number;
  confidence_lower_fcfa: number;
  confidence_upper_fcfa: number;
  demand_index: number;
}

export interface PriceForecastResult {
  horizon_days: 7 | 14;
  model: 'HOLT_WINTERS_ADDITIVE' | 'DEGRADED_BASELINE';
  sample_size: number;
  confidence_level: ForecastConfidenceLevel;
  trend_direction: TrendDirection;
  mape_pct: number;
  forecasts: DailyPriceForecast[];
}

function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + days);
    return fallback.toISOString().slice(0, 10);
  }
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function roundInt(v: number): number {
  return Math.round(Number.isFinite(v) ? v : 1);
}

function safeDemandIndex(obs: PriceObservation[]): number {
  const explicit = obs
    .map((o) => o.demand_signal)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (explicit.length > 0) {
    const avg = explicit.reduce((s, x) => s + x, 0) / explicit.length;
    return Number(clamp(avg, 0, 100).toFixed(1));
  }
  const vols = obs
    .map((o) => o.volume_kg)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
  if (vols.length > 0) {
    const avgVol = vols.reduce((s, x) => s + x, 0) / vols.length;
    // Échelle indicative normalisée autour de 500 kg/jour
    return Number(clamp(35 + Math.min(55, (avgVol / 1000) * 55), 0, 100).toFixed(1));
  }
  return 55.0;
}

/**
 * Prévision déterministe de prix et de demande (Holt-Winters additif, saisonnalité m=7).
 * Invariants garantis :
 *  - Horizon strictement 7 ou 14 jours
 *  - 0 < confidence_lower_fcfa <= predicted_price_fcfa <= confidence_upper_fcfa
 *  - 0 <= demand_index <= 100
 *  - Mode dégradé propre si < 7 observations historiques (zéro NaN/Infinity/crash)
 */
export function forecastPricesHoltWinters(
  observations: ReadonlyArray<PriceObservation>,
  horizon: 7 | 14,
  basePriceFcfa: number,
  fallbackStartDate?: string,
): PriceForecastResult {
  const clean = observations
    .filter((o) => Number.isFinite(o.price_fcfa_kg) && o.price_fcfa_kg > 0 && /^\d{4}-\d{2}-\d{2}$/.test(o.observed_date))
    .slice()
    .sort((a, b) => a.observed_date.localeCompare(b.observed_date));

  const sampleSize = clean.length;
  const safeBase = Math.max(1, Number.isFinite(basePriceFcfa) ? basePriceFcfa : 1000);
  const lastDate =
    sampleSize > 0
      ? clean[sampleSize - 1]!.observed_date
      : fallbackStartDate ?? new Date().toISOString().slice(0, 10);
  const baseDemand = safeDemandIndex(clean);

  // Mode dégradé (< 7 points historiques)
  if (sampleSize < 7) {
    const meanPrice =
      sampleSize > 0
        ? clean.reduce((sum, o) => sum + o.price_fcfa_kg, 0) / sampleSize
        : safeBase;
    const basePred = Math.max(1, meanPrice);

    const forecasts: DailyPriceForecast[] = [];
    for (let h = 1; h <= horizon; h++) {
      const predicted = Math.max(1, roundInt(basePred));
      const marginPct = 0.12 + h * 0.008;
      const lower = Math.max(1, Math.min(predicted, roundInt(predicted * (1 - marginPct))));
      const upper = Math.max(predicted, roundInt(predicted * (1 + marginPct)));
      forecasts.push({
        step: h,
        date: addDaysIso(lastDate, h),
        predicted_price_fcfa: predicted,
        confidence_lower_fcfa: lower,
        confidence_upper_fcfa: upper,
        demand_index: Number(clamp(baseDemand, 0, 100).toFixed(1)),
      });
    }

    return {
      horizon_days: horizon,
      model: 'DEGRADED_BASELINE',
      sample_size: sampleSize,
      confidence_level: 'LOW',
      trend_direction: 'STABLE',
      mape_pct: 18.0,
      forecasts,
    };
  }

  // Holt-Winters additif déterministe (m = 7 jours)
  const m = 7;
  const alpha = 0.35;
  const beta = 0.15;
  const gamma = 0.25;
  const y = clean.map((o) => o.price_fcfa_kg);
  const n = y.length;

  let level = y.slice(0, m).reduce((s, v) => s + v, 0) / m;
  let trend = 0;
  if (n >= 2 * m) {
    const secondMean = y.slice(m, 2 * m).reduce((s, v) => s + v, 0) / m;
    trend = (secondMean - level) / m;
  } else {
    trend = (y[n - 1]! - y[0]!) / Math.max(1, n - 1);
  }
  // Amortissement doux de la tendance initiale pour éviter des projections extrêmes
  trend = clamp(trend, -level * 0.04, level * 0.04);

  const seasonals = new Array<number>(m).fill(0);
  for (let i = 0; i < m; i++) {
    seasonals[i] = y[i]! - level;
  }

  const absPctErrors: number[] = [];
  const residuals: number[] = [];

  for (let t = 0; t < n; t++) {
    const actual = y[t]!;
    const seasonIdx = t % m;
    const prevSeasonal = seasonals[seasonIdx]!;
    const fitted = Math.max(1, level + trend + prevSeasonal);

    const err = actual - fitted;
    residuals.push(err);
    if (actual > 0) {
      absPctErrors.push(Math.abs(err) / actual);
    }

    const prevLevel = level;
    level = alpha * (actual - prevSeasonal) + (1 - alpha) * (level + trend);
    trend = beta * (level - prevLevel) + (1 - beta) * trend;
    seasonals[seasonIdx] = gamma * (actual - level) + (1 - gamma) * prevSeasonal;
  }

  const mape =
    absPctErrors.length > 0
      ? Number(
          clamp(
            (absPctErrors.reduce((s, e) => s + e, 0) / absPctErrors.length) * 100,
            0.5,
            95,
          ).toFixed(2),
        )
      : 5.0;

  const rmse = Math.sqrt(
    residuals.length > 0
      ? residuals.reduce((s, r) => s + r * r, 0) / residuals.length
      : Math.pow(level * 0.05, 2),
  );
  const sigma = Math.max(level * 0.02, rmse);

  const dampedTrend = clamp(trend, -level * 0.03, level * 0.03);
  const forecasts: DailyPriceForecast[] = [];

  for (let h = 1; h <= horizon; h++) {
    const seasonal = seasonals[(n + h - 1) % m]!;
    const rawForecast = level + dampedTrend * h + seasonal;
    const predicted = Math.max(1, roundInt(rawForecast));
    const halfWidth = 1.28 * sigma * Math.sqrt(1 + 0.12 * h);
    const lower = Math.max(1, Math.min(predicted, roundInt(predicted - halfWidth)));
    const upper = Math.max(predicted, roundInt(predicted + halfWidth));

    // Légère modulation saisonnière déterministe de la demande (inverse modérée du prix)
    const priceRatio = level > 0 ? (predicted - level) / level : 0;
    const demand = Number(clamp(baseDemand - priceRatio * 20, 5, 100).toFixed(1));

    forecasts.push({
      step: h,
      date: addDaysIso(lastDate, h),
      predicted_price_fcfa: predicted,
      confidence_lower_fcfa: lower,
      confidence_upper_fcfa: upper,
      demand_index: demand,
    });
  }

  const firstPred = forecasts[0]!.predicted_price_fcfa;
  const lastPred = forecasts[forecasts.length - 1]!.predicted_price_fcfa;
  const relChange = firstPred > 0 ? (lastPred - firstPred) / firstPred : 0;
  const trendDirection: TrendDirection =
    relChange > 0.015 ? 'HAUSSE' : relChange < -0.015 ? 'BAISSE' : 'STABLE';

  const confidenceLevel: ForecastConfidenceLevel =
    sampleSize >= 21 && mape <= 15 ? 'HIGH' : sampleSize >= 14 ? 'MEDIUM' : 'LOW';

  return {
    horizon_days: horizon,
    model: 'HOLT_WINTERS_ADDITIVE',
    sample_size: sampleSize,
    confidence_level: confidenceLevel,
    trend_direction: trendDirection,
    mape_pct: mape,
    forecasts,
  };
}

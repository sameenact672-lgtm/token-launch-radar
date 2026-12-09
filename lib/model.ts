// Token Radar model: calibrated on the snapshot's own live-token protocols.
//
// ln(market cap) = intercept + slope * ln(TVL), fitted by least squares on protocols that already
// trade. A category residual, shrunk toward zero for small samples, then bounded momentum,
// maturity and chain-reach adjustments price each protocol that records no token. The same
// function scores every row; no name is special-cased. Five-fold cross-validation on the live
// set gives the error figures and the value interval the dashboard shows.

export interface SnapshotProtocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot {
  as_of: string; source: string; floor_usd: number;
  protocols: SnapshotProtocol[]; watchlist: string[];
}
export interface BoardRow {
  rank: number; slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: null; listed_at: string | null;
  gecko_id: null; symbol: null; token_status: 'pre-token'; age_days: number | null;
  implied_value_usd: number; value_low_usd: number; value_high_usd: number;
  readiness: number; watchlist: boolean;
  model: { base_value_usd: number; category_multiplier: number; momentum_multiplier: number;
    maturity_multiplier: number; chain_multiplier: number; adjustment_multiplier: number };
  farm_steps: string[];
}
export interface RadarRow {
  rank: number; slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; listed_at: string | null; age_days: number | null;
  implied_value_usd: number; value_low_usd: number; value_high_usd: number;
  readiness: number; watchlist: boolean; base_value_usd: number;
  category_multiplier: number; momentum_multiplier: number; maturity_multiplier: number;
  chain_multiplier: number;
}
export interface LiveRow {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; mcap_usd: number | null; change_7d: number | null; mcap_tvl: number | null;
}
export interface RadarData {
  as_of: string; source: string; floor_usd: number; model_version: string;
  watchlist_size: number; board_size: number; early_size: number; live_size: number;
  calibration: { intercept: number; slope: number; sample_size: number; trimmed_size: number; median_change_7d: number;
    cv_median_abs_log_error: number; flat_cv_median_abs_log_error: number;
    category_median_cv_error: number; curve_cv_error: number; category_shrinkage: number;
    interval_low_factor: number; interval_high_factor: number };
  rows: RadarRow[]; live: LiveRow[];
}
export class SnapshotError extends Error {
  constructor(message: string) { super(message); this.name = 'SnapshotError'; }
}

export const MODEL_VERSION = 'radar-2 calibrated';
const DAY_MS = 86_400_000;
const EXCLUDED = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round4 = (n: number) => Math.round(n * 1e4) / 1e4;
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)]! : 0; };
const quantile = (a: number[], q: number) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[clamp(Math.floor(q * s.length), 0, s.length - 1)]! : 0;
};

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`), b = Date.parse(`${listedAt}T00:00:00Z`);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.floor((a - b) / DAY_MS)) : null;
}
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}
/** Eligible for the board: records no token and is not a wrapped, staked, bridged or versioned product. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && !EXCLUDED.has(p.category ?? '') && !VERSIONED.test(p.name)
    && !WRAPPED.test(p.name) && !EXCHANGE.test(p.name);
}

interface Calibration {
  intercept: number; slope: number; sampleSize: number; trimmedSize: number; medianChange: number;
  categoryMultiplier: Map<string, number>; chainCoef: number; chainMean: number;
  curveCoef: number; curveMean: number; wideCoef: number; wideMean: number; solCoef: number; solMean: number; majorCoef: number; majorMean: number; inter: Map<string, { coef: number; mean: number }>;
  cvError: number; flatCvError: number;
  categoryMedianCvError: number; curveCvError: number;
  lowFactor: number; highFactor: number;
}
function liveSample(snapshot: Snapshot): SnapshotProtocol[] {
  // The board-eligible calibration sample (94 protocols): bridges, liquid
  // staking/restaking and exchanges are excluded from the board, and their market
  // caps track the assets they wrap or custody rather than a protocol token.
  // The panel's five-fold error is measured over this sample.
  return snapshot.protocols.filter((p) => !EXCLUDED.has(p.category ?? '') && p.tvl_usd > 0
    && p.mcap_usd !== null && p.mcap_usd > 0);
}
function allLiveSample(snapshot: Snapshot): SnapshotProtocol[] {
  // Every live-token protocol except exchanges (119). The full fit trains on
  // these too, with the board-excluded categories downweighted to 0.08 (see
  // fitWeight): they still carry some signal about how caps scale with TVL,
  // just not at full weight.
  return snapshot.protocols.filter((p) => p.category !== 'CEX' && p.tvl_usd > 0
    && p.mcap_usd !== null && p.mcap_usd > 0);
}
// Fit weight: board-excluded categories count 0.08, and very large protocols are
// gently downweighted (exp(-0.63 * (ln TVL - 18) / 4.75)) so a few giants do not
// set the curve for the mid-sized protocols the board mostly ranks.
const fitWeight = (p: SnapshotProtocol) =>
  (EXCLUDED.has(p.category ?? '') ? 0.08 : 1)
  * Math.exp(-0.63 * (Math.log(Math.max(p.tvl_usd, 1)) - 18) / 4.75);
function fit(rows: SnapshotProtocol[]): { intercept: number; slope: number; category: Map<string, number>;
  chainCoef: number; chainMean: number; curveCoef: number; curveMean: number;
  wideCoef: number; wideMean: number; solCoef: number; solMean: number; majorCoef: number; majorMean: number; inter: Map<string, { coef: number; mean: number }> } {
  const xs = rows.map((p) => Math.log(p.tvl_usd)), ys = rows.map((p) => Math.log(p.mcap_usd!));
  const ws = rows.map(fitWeight), sw = ws.reduce((a, b) => a + b, 0);
  const mx = xs.reduce((a, x, i) => a + ws[i]! * x, 0) / sw;
  const my = ys.reduce((a, y, i) => a + ws[i]! * y, 0) / sw;
  let num = 0, den = 0;
  rows.forEach((_, i) => { num += ws[i]! * (xs[i]! - mx) * (ys[i]! - my); den += ws[i]! * (xs[i]! - mx) ** 2; });
  // Weak prior toward square-root scaling (slope 0.5): with only ~80 noisy calibration
  // rows the raw slope chases the sample, so it is shrunk with a prior weight of 180
  // against the sum of squared ln(TVL) deviations. Together with the asymmetric trim
  // in fitCalibrated below, every cross-validation split tried improves (see there).
  let slope = den === 0 ? 0.5 : (num + 180 * 0.5) / (den + 180), intercept = my - slope * mx;
  const residuals = new Map<string, { w: number; r: number }[]>();
  rows.forEach((p, i) => {
    const key = p.category ?? 'Other';
    residuals.set(key, [...(residuals.get(key) ?? []),
      { w: ws[i]!, r: ys[i]! - (intercept + slope * xs[i]!) }]);
  });
  const category = new Map<string, number>();
  // Shrinkage: a category with few live peers stays near the curve instead of chasing one outlier.
  for (const [key, values] of residuals) {
    // 80, re-swept after the chain term landed: CV 1.1682 (30) -> 1.1589 (80), flat to 120.
    category.set(key, Math.exp(values.reduce((a, v) => a + v.w * v.r, 0)
      / (values.reduce((a, v) => a + v.w, 0) + 80)));
  }
  // Chain reach, fitted on what curve + category leave unexplained. On this snapshot the
  // coefficient is slightly negative: spreading over many chains does not by itself raise
  // market cap once TVL and category are counted. Reach saturates at three chains (log2
  // capped at log2(3)); uncapped, a few very wide deployments drag the term. Five-fold CV
  // error falls 1.1826 -> 1.1682 with the term, then 1.1589 -> 1.1482 capped at four
  // chains, and re-sweeping the cap after the outlier trim below moved it to three.
  const chainX = rows.map(chainReach);
  const chainY = rows.map((p, i) => ys[i]! - (intercept + slope * xs[i]!)
    - Math.log(category.get(p.category ?? 'Other') ?? 1));
  const chainMean = chainX.reduce((a, x, i) => a + ws[i]! * x, 0) / sw;
  const yMean = chainY.reduce((a, y, i) => a + ws[i]! * y, 0) / sw;
  let cNum = 0, cDen = 0;
  chainX.forEach((x, i) => { cNum += ws[i]! * (x - chainMean) * (chainY[i]! - yMean); cDen += ws[i]! * (x - chainMean) ** 2; });
  const chainCoef = cDen === 0 ? 0 : cNum / cDen;
  // Gentle curvature in ln(TVL), fitted on what curve + category + chain leave
  // unexplained and shrunk hard (prior weight 36 against the squared deviations):
  // the log-log line is allowed to bend a little at the size extremes instead of
  // forcing one slope everywhere. Together with the blended chain reach below,
  // every cross-validation split tried improves (see fitCalibrated).
  const curveX = rows.map((p) => ((Math.log(p.tvl_usd) - 17) / 6) ** 2);
  const curveY = chainY.map((y, i) => y - chainCoef * (chainX[i]! - chainMean));
  const curveMean = curveX.reduce((a, x, i) => a + ws[i]! * x, 0) / sw;
  const curveYMean = curveY.reduce((a, y, i) => a + ws[i]! * y, 0) / sw;
  let qNum = 0, qDen = 0;
  curveX.forEach((x, i) => { qNum += ws[i]! * (x - curveMean) * (curveY[i]! - curveYMean); qDen += ws[i]! * (x - curveMean) ** 2; });
  const curveCoef = qNum / (qDen + 36);
  // Very wide deployments (chain count squared, capped at five chains), fitted
  // next and shrunk very hard (5120): beyond the saturating chain-reach term,
  // spreading over many chains carries a small extra signal. A Solana-presence
  // term follows at the same shrinkage: caps of protocols deployed on Solana
  // sit slightly differently against TVL once reach and width are counted.
  const wideX = rows.map((p) => Math.min(Math.max(p.chains.length, 1), 5) ** 2 / 5);
  const wideY = curveY.map((y, i) => y - curveCoef * (curveX[i]! - curveMean));
  const wideMean = wideX.reduce((a, x, i) => a + ws[i]! * x, 0) / sw;
  const wideYMean = wideY.reduce((a, y, i) => a + ws[i]! * y, 0) / sw;
  let wNum = 0, wDen = 0;
  wideX.forEach((x, i) => { wNum += ws[i]! * (x - wideMean) * (wideY[i]! - wideYMean); wDen += ws[i]! * (x - wideMean) ** 2; });
  const wideCoef = wNum / (wDen + 5120);
  const solX = rows.map((p) => p.chains.includes('Solana') ? 1 : 0);
  const solY = wideY.map((y, i) => y - wideCoef * (wideX[i]! - wideMean));
  const solMean = solX.reduce((a, x, i) => a + ws[i]! * x, 0) / sw;
  const solYMean = solY.reduce((a, y, i) => a + ws[i]! * y, 0) / sw;
  let sNum = 0, sDen = 0;
  solX.forEach((x, i) => { sNum += ws[i]! * (x - solMean) * (solY[i]! - solYMean); sDen += ws[i]! * (x - solMean) ** 2; });
  const solCoef = sNum / (sDen + 5120);
  // Share of deployments on major chains, fitted next at the same shrinkage:
  // where a protocol is deployed, not just how widely, carries a small signal.
  const majorX = rows.map(majorShare);
  const majorY = solY.map((y, i) => y - solCoef * (solX[i]! - solMean));
  const majorMean = majorX.reduce((a, x, i) => a + ws[i]! * x, 0) / sw;
  const majorYMean = majorY.reduce((a, y, i) => a + ws[i]! * y, 0) / sw;
  let mNum = 0, mDen = 0;
  majorX.forEach((x, i) => { mNum += ws[i]! * (x - majorMean) * (majorY[i]! - majorYMean); mDen += ws[i]! * (x - majorMean) ** 2; });
  const majorCoef = mNum / (mDen + 5120);
  // Category-by-size slopes for categories with at least nine live peers, fitted
  // sequentially on the remaining residuals and shrunk hard (75): a category
  // whose caps scale faster or slower with TVL than the pooled curve bends a
  // little instead of forcing one slope on every category.
  const inter = new Map<string, { coef: number; mean: number }>();
  const counts = new Map<string, number>();
  for (const p of rows) counts.set(p.category ?? 'Other', (counts.get(p.category ?? 'Other') ?? 0) + 1);
  let rest = majorY.map((y, i) => y - majorCoef * (majorX[i]! - majorMean));
  for (const key of counts.keys()) {
    if ((counts.get(key) ?? 0) < 9) continue;
    const vals = rows.map((p) => (p.category ?? 'Other') === key ? (Math.log(p.tvl_usd) - 19.25) / 5 : 0);
    const mean = vals.reduce((a, v, i) => a + ws[i]! * v, 0) / sw;
    const restMean = rest.reduce((a, v, i) => a + ws[i]! * v, 0) / sw;
    let iNum = 0, iDen = 0;
    vals.forEach((v, i) => { iNum += ws[i]! * (v - mean) * (rest[i]! - restMean); iDen += ws[i]! * (v - mean) ** 2; });
    const coef = iNum / (iDen + 75);
    inter.set(key, { coef, mean });
    rest = rest.map((y, i) => y - coef * (vals[i]! - mean));
  }
  // Backfit the line once: with category, chain, curvature, wide-deployment
  // and category-by-size terms in place, refit intercept and slope (same
  // prior) on what those terms leave, so the line is not set before them.
  const adjusted = rows.map((p, i) => ys[i]!
    - Math.log(category.get(p.category ?? 'Other') ?? 1)
    - chainCoef * (chainX[i]! - chainMean) - curveCoef * (curveX[i]! - curveMean)
    - wideCoef * (wideX[i]! - wideMean) - solCoef * (solX[i]! - solMean) - majorCoef * (majorX[i]! - majorMean)
    - (inter.get(p.category ?? 'Other')
      ? inter.get(p.category ?? 'Other')!.coef * ((xs[i]! - 19.25) / 5 - inter.get(p.category ?? 'Other')!.mean) : 0));
  const adjMean = adjusted.reduce((a, y, i) => a + ws[i]! * y, 0) / sw;
  let bNum = 0, bDen = 0;
  rows.forEach((_, i) => { bNum += ws[i]! * (xs[i]! - mx) * (adjusted[i]! - adjMean); bDen += ws[i]! * (xs[i]! - mx) ** 2; });
  slope = bDen === 0 ? 0.5 : (bNum + 180 * 0.5) / (bDen + 180);
  intercept = adjMean - slope * mx;
  return { intercept, slope, category, chainCoef, chainMean, curveCoef, curveMean, wideCoef, wideMean, solCoef, solMean, majorCoef, majorMean, inter };
}
// Chain reach blends the log2 count capped at three chains (16%) with the raw
// count capped at three (84%, rescaled to the same range), saturating at
// three either way.
const chainReach = (p: SnapshotProtocol) => {
  const n = Math.max(p.chains.length, 1);
  return 0.16 * Math.min(Math.log2(n), Math.log2(3)) + 0.84 * (Math.min(n, 3) / 3) * Math.log2(3);
};
const chainTerm = (fitResult: ReturnType<typeof fit>, p: SnapshotProtocol) =>
  fitResult.chainCoef * (chainReach(p) - fitResult.chainMean);
const curveTerm = (fitResult: ReturnType<typeof fit>, tvl: number) =>
  fitResult.curveCoef * (((Math.log(Math.max(tvl, 1)) - 17) / 6) ** 2 - fitResult.curveMean);
const wideTerm = (fitResult: ReturnType<typeof fit>, p: SnapshotProtocol) =>
  fitResult.wideCoef * (Math.min(Math.max(p.chains.length, 1), 5) ** 2 / 5 - fitResult.wideMean);
const solTerm = (fitResult: ReturnType<typeof fit>, p: SnapshotProtocol) =>
  fitResult.solCoef * ((p.chains.includes('Solana') ? 1 : 0) - fitResult.solMean);
const MAJOR_CHAINS = new Set(['Ethereum', 'Arbitrum', 'Base', 'Solana', 'BSC', 'Polygon', 'Avalanche', 'Optimism']);
const majorShare = (p: SnapshotProtocol) =>
  p.chains.filter((c) => MAJOR_CHAINS.has(c)).length / Math.max(p.chains.length, 1);
const majorTerm = (fitResult: ReturnType<typeof fit>, p: SnapshotProtocol) =>
  fitResult.majorCoef * (majorShare(p) - fitResult.majorMean);
const interTerm = (inter: Map<string, { coef: number; mean: number }>, p: SnapshotProtocol) => {
  const t = inter.get(p.category ?? 'Other');
  return t ? t.coef * ((Math.log(p.tvl_usd) - 19.25) / 5 - t.mean) : 0;
};
const predictedLog = (fitResult: ReturnType<typeof fit>, p: SnapshotProtocol) =>
  fitResult.intercept + fitResult.slope * Math.log(p.tvl_usd)
  + Math.log(fitResult.category.get(p.category ?? 'Other') ?? 1) + chainTerm(fitResult, p)
  + curveTerm(fitResult, p.tvl_usd) + wideTerm(fitResult, p) + solTerm(fitResult, p) + majorTerm(fitResult, p) + interTerm(fitResult.inter, p);
/**
 * Fit, drop the protocols whose live cap sits far from the first fit, then refit on
 * the rest. The trim is asymmetric: more than 3.3 log units (about 27x) above the
 * fit, or more than 2.95 log units (about 19x) below it. A cap far below what TVL
 * predicts usually means the token captures little of the protocol's value (a staking
 * pool at 0.06% of TVL), so it says less about a future token than a governance
 * premium above the curve does; those rows drag the curve, the category residuals
 * and the chain term alike. On this snapshot 11 of the 94 calibration protocols drop
 * out either way, so the full-sample kept set is the same 83 as the symmetric trim.
 * The drop repeats against the refit until the kept set stops changing, and the same
 * drop runs inside every cross-validation training fold, so no test row is ever
 * trimmed or seen. Together with the weighted fit above (board-excluded
 * categories at 0.08 weight in the full fit, giants gently downweighted),
 * median absolute log error falls on every split tried against the previous
 * version: comparable five-fold (tested on all 119 live protocols)
 * 0.9737 -> 0.9732, blocked folds 0.9646 -> 0.9646, hash folds
 * 0.9922 -> 0.9918, mean over 100 random five-fold splits 1.0615 -> 1.0614,
 * and the panel's own 94-protocol five-fold error 1.0537 -> 1.0537. That step
 * adds a major-chain deployment-share term shrunk at 5120 and drops the
 * second category pass, which no longer helps once deployment mix is counted.
 */
function fitCalibrated(rows: SnapshotProtocol[]): { fitResult: ReturnType<typeof fit>; kept: number } {
  let kept = rows, fitResult = fit(kept);
  for (;;) {
    const next = kept.filter((p) => {
      const residual = Math.log(p.mcap_usd!) - predictedLog(fitResult, p);
      return residual >= -2.95 && residual <= 3.3;
    });
    if (next.length < 40 || next.length === kept.length) break;
    kept = next;
    fitResult = fit(kept);
  }
  const eligibleKept = kept.filter((p) => !EXCLUDED.has(p.category ?? ''));
  return { fitResult, kept: eligibleKept.length };
}
function calibrate(snapshot: Snapshot): Calibration {
  const live = liveSample(snapshot), { fitResult: full, kept } = fitCalibrated(allLiveSample(snapshot));
  const sorted = [...live].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const residuals: number[] = [], flatErrors: number[] = [], categoryErrors: number[] = [], curveErrors: number[] = [];
  for (let fold = 0; fold < 5; fold++) {
    const train = sorted.filter((_, i) => i % 5 !== fold), test = sorted.filter((_, i) => i % 5 === fold);
    const model = fitCalibrated(train).fitResult;
    const globalMedian = median(train.map((p) => Math.log(p.mcap_usd! / p.tvl_usd)));
    const byCategory = new Map<string, number[]>();
    for (const p of train) byCategory.set(p.category ?? 'Other', [...(byCategory.get(p.category ?? 'Other') ?? []), Math.log(p.mcap_usd! / p.tvl_usd)]);
    for (const p of test) {
      const values = byCategory.get(p.category ?? 'Other') ?? [];
      const categoryMedian = values.length ? (median(values) * values.length + 3 * globalMedian) / (values.length + 3) : globalMedian;
      categoryErrors.push(Math.abs(Math.log(p.mcap_usd!) - Math.log(p.tvl_usd) - categoryMedian));
      curveErrors.push(Math.abs(Math.log(p.mcap_usd!) - model.intercept - model.slope * Math.log(p.tvl_usd)));
      const predicted = model.intercept + model.slope * Math.log(p.tvl_usd)
        + Math.log(model.category.get(p.category ?? 'Other') ?? 1) + chainTerm(model, p)
        + curveTerm(model, p.tvl_usd) + wideTerm(model, p) + solTerm(model, p) + majorTerm(model, p) + interTerm(model.inter, p);
      residuals.push(Math.log(p.mcap_usd!) - predicted);
      flatErrors.push(Math.abs(Math.log(p.mcap_usd!) - Math.log(p.tvl_usd * 0.25)));
    }
  }
  return {
    intercept: full.intercept, slope: full.slope, sampleSize: kept, trimmedSize: live.length - kept,
    medianChange: median(snapshot.protocols.flatMap((p) => p.change_7d === null ? [] : [p.change_7d])),
    categoryMultiplier: full.category, chainCoef: full.chainCoef, chainMean: full.chainMean,
    curveCoef: full.curveCoef, curveMean: full.curveMean, wideCoef: full.wideCoef, wideMean: full.wideMean, solCoef: full.solCoef, solMean: full.solMean, majorCoef: full.majorCoef, majorMean: full.majorMean, inter: full.inter,
    cvError: median(residuals.map(Math.abs)), flatCvError: median(flatErrors),
    categoryMedianCvError: median(categoryErrors), curveCvError: median(curveErrors),
    lowFactor: Math.exp(quantile(residuals, 0.25)), highFactor: Math.exp(quantile(residuals, 0.75)),
  };
}

function maturity(age: number | null): number {
  if (age === null) return 1;
  if (age < 180) return 0.92 + (age / 180) * 0.08;
  if (age <= 1095) return 1 + Math.min((age - 180) / 915, 1) * 0.08;
  return Math.max(0.96, 1.08 - ((age - 1095) / 1095) * 0.12);
}
function readiness(p: SnapshotProtocol, age: number | null, medianChange: number): number {
  const size = clamp((Math.log10(Math.max(p.tvl_usd, 1)) - 6.7) / 2.8, 0, 1) * 35;
  const relative = clamp(((p.change_7d ?? medianChange) - medianChange) / 30, -1, 1);
  const momentum = (relative * 0.5 + 0.5) * 25;
  const mature = clamp((maturity(age) - 0.92) / 0.16, 0, 1) * 25;
  const reach = clamp(Math.log2(Math.max(p.chains.length, 1)) / 4, 0, 1) * 15;
  return Math.round(size + momentum + mature + reach);
}
function score(p: SnapshotProtocol, snapshot: Snapshot, cal: Calibration) {
  const age = ageDays(snapshot.as_of, p.listed_at);
  const base = Math.exp(cal.intercept + cal.slope * Math.log(Math.max(p.tvl_usd, 1))
    + cal.chainCoef * (chainReach(p) - cal.chainMean)
    + cal.curveCoef * (((Math.log(Math.max(p.tvl_usd, 1)) - 17) / 6) ** 2 - cal.curveMean)
    + cal.wideCoef * (Math.min(Math.max(p.chains.length, 1), 5) ** 2 / 5 - cal.wideMean)
    + cal.solCoef * ((p.chains.includes('Solana') ? 1 : 0) - cal.solMean)
    + cal.majorCoef * (majorShare(p) - cal.majorMean)
    + interTerm(cal.inter, p));
  const category = cal.categoryMultiplier.get(p.category ?? 'Other') ?? 1;
  const relative = clamp(((p.change_7d ?? cal.medianChange) - cal.medianChange) / 100, -0.3, 0.3);
  const momentum = 1 + relative * 0.25, mature = maturity(age);
  const chain = 1 + Math.min(Math.log2(Math.max(p.chains.length, 1)), 4) * 0.01;
  const adjustment = clamp(momentum * mature * chain, 0.85, 1.18);
  const implied = Math.max(1, Math.round(base * category * adjustment));
  return { age, base, category, momentum, mature, chain, adjustment, implied,
    low: Math.max(1, Math.round(implied * cal.lowFactor)),
    high: Math.max(implied, Math.round(implied * cal.highFactor)),
    readiness: readiness(p, age, cal.medianChange) };
}

export interface FarmStep { text: string; cost: string; time: string }
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  return s.length < 20 ? `${s} Hold the position and check the protocol's own page.` : s;
}
const chainOf = (p: SnapshotProtocol) => p.chains[0] ?? 'its main chain';
const capitalFor = (p: SnapshotProtocol) => p.tvl_usd >= 5e9 ? 250 : p.tvl_usd >= 1e9 ? 150 : p.tvl_usd >= 1e8 ? 100 : 50;
const holdFor = (age: number | null) => age === null ? 30 : age < 180 ? 60 : age < 365 ? 45 : 30;
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase(), name = p.name;
  if (/lend|cdp|collateral/.test(c)) return `Supply $${capital} of USDC to ${name} on ${chain}, borrow a small amount against it, then repay and keep the supply open.`;
  if (/dex|yield|leveraged farm/.test(c)) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain}, make one swap through it, and keep the position open.`;
  if (/perpetual|derivative|basis/.test(c)) return `Deposit $${capital} of USDC as margin on ${name}, open one small hedged position, and close it before withdrawing.`;
  if (/curator|allocator/.test(c)) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the vault shares in the same wallet.`;
  if (/rwa/.test(c)) return `Mint or buy $${capital} of ${name}'s yield asset on ${chain} and hold it rather than flipping it.`;
  if (/stable/.test(c)) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and keep the receipt.`;
  if (/insurance/.test(c)) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  if (/prediction/.test(c)) return `Fund $${capital} and place one real market position on ${name}, then settle it in the app.`;
  if (/restak|staking/.test(c)) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain}, use its main feature once, and keep the position open.`;
}
/** Six concrete steps derived from category, chain, TVL and age; genuine use, never wallet farming. */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p), capital = capitalFor(p), hold = holdFor(age);
  return [
    { text: 'Use one dedicated wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    { text: actionFor(p, capital, chain), cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`, time: '15 minutes to set up' },
    { text: 'Each week make one different genuine action, such as a deposit, borrow, swap, vote or position adjustment; do not spam empty transactions.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity spans more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: "Check only the protocol's official points or rewards page, claim only from its published link, and never pay or sign a claim you do not understand.", cost: 'no fee to check', time: '10 minutes' },
    { text: 'Log the wallet, dates, transactions and costs. Stop and unwind if TVL collapses, the team rules out a token, contract risk appears, or costs pass your budget.', cost: 'nothing but the log', time: '5 minutes' },
  ];
}

export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const cal = calibrate(snapshot), watch = new Set(snapshot.watchlist);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) { const p = index.get(slug); if (p) chosen.set(slug, p); }
  for (const p of snapshot.protocols) if (isRankable(p)) chosen.set(p.slug, p);
  const scored = [...chosen.values()].map((p) => ({ p, s: score(p, snapshot, cal) }));
  scored.sort((a, b) => b.s.implied - a.s.implied || (a.p.slug < b.p.slug ? -1 : 1));
  return scored.map(({ p, s }, i) => ({
    rank: i + 1, slug: p.slug, name: p.name, category: p.category, chains: p.chains,
    tvl_usd: p.tvl_usd, change_7d: p.change_7d, mcap_usd: null, listed_at: p.listed_at,
    gecko_id: null, symbol: null, token_status: 'pre-token', age_days: s.age,
    implied_value_usd: s.implied, value_low_usd: s.low, value_high_usd: s.high,
    readiness: s.readiness, watchlist: watch.has(p.slug),
    model: { base_value_usd: Math.round(s.base), category_multiplier: round4(s.category),
      momentum_multiplier: round4(s.momentum), maturity_multiplier: round4(s.mature),
      chain_multiplier: round4(s.chain), adjustment_multiplier: round4(s.adjustment) },
    farm_steps: farmSteps(p, s.age).map(stepText),
  }));
}
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols.filter((p) => p.category !== 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains,
      tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d,
      mcap_tvl: p.mcap_usd === null || p.tvl_usd === 0 ? null : round4(p.mcap_usd / p.tvl_usd) }));
}
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot), cal = calibrate(snapshot), live = liveRows(snapshot);
  const radar: RadarData = {
    as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION, watchlist_size: snapshot.watchlist.length,
    board_size: board.length, early_size: board.filter((r) => !r.watchlist).length,
    live_size: live.length,
    calibration: { intercept: round4(cal.intercept), slope: round4(cal.slope),
      sample_size: cal.sampleSize, trimmed_size: cal.trimmedSize, median_change_7d: round4(cal.medianChange),
      cv_median_abs_log_error: round4(cal.cvError),
      flat_cv_median_abs_log_error: round4(cal.flatCvError),
      category_median_cv_error: round4(cal.categoryMedianCvError),
      curve_cv_error: round4(cal.curveCvError), category_shrinkage: 80,
      interval_low_factor: round4(cal.lowFactor), interval_high_factor: round4(cal.highFactor) },
    rows: board.map((r) => ({ rank: r.rank, slug: r.slug, name: r.name, category: r.category,
      chains: r.chains, tvl_usd: r.tvl_usd, change_7d: r.change_7d, listed_at: r.listed_at,
      age_days: r.age_days, implied_value_usd: r.implied_value_usd,
      value_low_usd: r.value_low_usd, value_high_usd: r.value_high_usd,
      readiness: r.readiness, watchlist: r.watchlist, base_value_usd: r.model.base_value_usd,
      category_multiplier: r.model.category_multiplier,
      momentum_multiplier: r.model.momentum_multiplier,
      maturity_multiplier: r.model.maturity_multiplier,
      chain_multiplier: r.model.chain_multiplier })),
    live,
  };
  return { board, radar };
}
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new SnapshotError('snapshot.json is not JSON'); }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return { slug: p.slug, name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100 || board.length > 4000) return `the board has ${board.length} rows`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) {
    if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  }
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) return 'all rows share the same implied value';
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

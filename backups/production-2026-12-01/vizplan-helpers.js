/**
 * vizplan-helpers.js — Pure computation helpers for VizPlan trade analysis
 *
 * All functions are stateless and dependency-free (no DOM, no global S state).
 * They take arrays / numbers and return computed values — same logic runs
 * across every timeframe without duplication.
 *
 * Exposed as: window.VizPlan.{method}
 *
 * Used by: charts.html  (via <script src="/vizplan-helpers.js">)
 * Future:  Worker endpoint can import the same math with minor adaptation.
 */
(function (global) {
  'use strict';

  // ── ATR (Average True Range) ─────────────────────────────────────────────────
  // Wilder's smoothed ATR. Returns the most-recent ATR value (single number)
  // or null when there are not enough bars.
  // bars: [{high, low, close}, ...] sorted oldest-first.
  function computeATR(bars, period) {
    period = period || 14;
    if (!bars || bars.length <= period) return null;
    const trs = [];
    for (let i = 1; i < bars.length; i++) {
      const pc = bars[i - 1].close;
      trs.push(Math.max(
        bars[i].high - bars[i].low,
        Math.abs(bars[i].high - pc),
        Math.abs(bars[i].low  - pc)
      ));
    }
    let atr = trs.slice(0, period).reduce(function (a, b) { return a + b; }, 0) / period;
    for (let i = period; i < trs.length; i++) {
      atr = (atr * (period - 1) + trs[i]) / period;
    }
    return atr;
  }

  // ── WMA (Weighted Moving Average) ────────────────────────────────────────────
  // Linear-weighted moving average.  Returns array aligned with input from
  // index (period-1) onward.
  function wma(arr, period) {
    if (arr.length < period) return [];
    var out = [], denom = period * (period + 1) / 2;
    for (var i = period - 1; i < arr.length; i++) {
      var s = 0;
      for (var j = 0; j < period; j++) s += arr[i - j] * (period - j);
      out.push(s / denom);
    }
    return out;
  }

  // ── HMA(50) (Hull Moving Average) ────────────────────────────────────────────
  // HMA(50) = WMA(2·WMA(25) − WMA(50), round(√50)=7)
  // Requires at least 50+25+7 = ~82 closes for any output.
  function hma50(closes) {
    var full = wma(closes, 50);
    var half = wma(closes, 25);
    // full is shorter than half by 25 elements
    if (!full.length || half.length < full.length + 25) return [];
    var diff = full.map(function (v, i) { return 2 * half[i + 25] - v; });
    return wma(diff, 7);
  }

  // ── TDF (Trend Duration Forecast) ────────────────────────────────────────────
  // Estimates the current trend phase (direction, % progress, bars remaining)
  // from an array of close prices using HMA(50) direction changes.
  // Minimum ~70 bars recommended (returns null if insufficient).
  //
  // Returns:
  //   { direction, progress_pct, zone, trend_count, probable_length,
  //     bars_remaining_bracket }
  function computeChartTDF(closes) {
    if (closes.length < 70) return null;
    var h = hma50(closes);
    if (h.length < 2) return null;

    // Build an array of completed phases from HMA slope changes
    var phases = [];
    var curDir = h[1] > h[0] ? 'long' : 'short';
    var len = 1;
    for (var i = 2; i < h.length; i++) {
      var dir = h[i] > h[i - 1] ? 'long' : 'short';
      if (dir === curDir) {
        len++;
      } else {
        phases.push({ dir: curDir, len: len });
        curDir = dir;
        len = 1;
      }
    }
    phases.push({ dir: curDir, len: len }); // current open phase

    var cur = phases[phases.length - 1];

    // Historical lengths for same direction (up to last 20 completed phases)
    var sameDirLens = phases.slice(0, -1)
      .filter(function (p) { return p.dir === cur.dir; })
      .map(function (p) { return p.len; })
      .slice(-20);

    var probLen = 25; // default when no history
    if (sameDirLens.length) {
      var sorted = sameDirLens.slice().sort(function (a, b) { return a - b; });
      var m = Math.floor(sorted.length / 2);
      var median = sorted.length % 2
        ? sorted[m]
        : (sorted[m - 1] + sorted[m]) / 2;
      probLen = Math.max(8, Math.min(60, median));
    }

    var rawPct = Math.min(150, (cur.len / probLen) * 100);
    var zone = rawPct <= 25  ? 'green'
             : rawPct <= 50  ? 'yellow'
             : rawPct <= 75  ? 'orange'
             : rawPct <= 100 ? 'red'
             : rawPct <= 125 ? 'ext_slight'
             :                 'ext_moderate';

    var rem     = Math.max(0, probLen - cur.len);
    var bracket = rawPct > 100   ? 'may reverse'
                : rem   >= 20   ? '20+ bars'
                : rem   >= 10   ? '10-20 bars'
                : rem   >= 5    ? '5-10 bars'
                :                 'closing out';

    return {
      direction:              cur.dir,
      progress_pct:           rawPct,
      zone:                   zone,
      trend_count:            cur.len,
      probable_length:        probLen,
      bars_remaining_bracket: bracket,
    };
  }

  // ── ADX (Average Directional Index) ─────────────────────────────────────────
  // Wilder's smoothed ADX.  Returns the final ADX value (single number)
  // or null when there are not enough bars.
  // bars: [{high, low, close}, ...] sorted oldest-first.
  function computeLastADX(bars, period) {
    period = period || 14;
    if (!bars || bars.length < period * 2 + 2) return null;
    var n   = bars.length;
    var tr  = [], pdm = [], ndm = [];
    for (var i = 1; i < n; i++) {
      var h  = bars[i].high, l  = bars[i].low, pc = bars[i - 1].close;
      tr .push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
      var up = h - bars[i - 1].high, dn = bars[i - 1].low - l;
      pdm.push(up > dn && up > 0 ? up : 0);
      ndm.push(dn > up && dn > 0 ? dn : 0);
    }
    var sTR  = tr .slice(0, period).reduce(function (a, b) { return a + b; }, 0);
    var sPDM = pdm.slice(0, period).reduce(function (a, b) { return a + b; }, 0);
    var sNDM = ndm.slice(0, period).reduce(function (a, b) { return a + b; }, 0);
    var dxArr = [];
    for (var j = period; j < tr.length; j++) {
      sTR  = sTR  - sTR  / period + tr [j];
      sPDM = sPDM - sPDM / period + pdm[j];
      sNDM = sNDM - sNDM / period + ndm[j];
      if (!sTR) continue;
      var pdi = 100 * sPDM / sTR, ndi = 100 * sNDM / sTR;
      dxArr.push((pdi + ndi) ? 100 * Math.abs(pdi - ndi) / (pdi + ndi) : 0);
    }
    if (dxArr.length < period) return null;
    var adx = dxArr.slice(0, period).reduce(function (a, b) { return a + b; }, 0) / period;
    for (var k = period; k < dxArr.length; k++) adx = (adx * (period - 1) + dxArr[k]) / period;
    return adx;
  }

  // ── Conviction Scoring ───────────────────────────────────────────────────────
  // Rates a trade setup based on regime, VizSignal state, ATR%, and direction.
  // Combines backtest findings (1000-stock, 16k sims).
  //
  // Parameters:
  //   regime     — ta_cache regime string (e.g. "OB+ Bull", "Normal Bear")
  //   scState    — VizSignal state string: 'FRESH' | 'ACTIVE' | 'NONE' | null
  //   atrPct     — ATR% as a number (e.g. 3.2), or null
  //   dir        — 'long' or 'short'
  //   bearDivAge — bars since most recent RSI bear divergence (0 = none)
  //
  // Returns: { level, color, icon, msg }
  //   level: 'HIGH' | 'MEDIUM' | 'LOW' | 'AVOID'
  function scoreConviction(regime, scState, atrPct, dir, bearDivAge) {
    bearDivAge = bearDivAge || 0;
    var isLong = String(dir || 'long').toLowerCase() !== 'short';

    // Map ta_cache regime string to internal category
    var cat = 'unknown';
    if (regime) {
      if      (regime.indexOf('OB+ Bear') >= 0 || regime.indexOf('OB Bear') >= 0) cat = 'recovery';
      else if (regime.indexOf('Normal Bear') >= 0)                                 cat = 'selloff';
      else if (regime.indexOf('OB+ Bull') >= 0 || regime.indexOf('OB Bull') >= 0) cat = 'overbought';
      else if (regime.indexOf('Normal Bull') >= 0)                                 cat = 'bull';
      else if (regime === 'Neutral')                                                cat = 'neutral';
    }

    if (isLong) {
      // Selloff regime: ~84% stop rate regardless of other filters — avoid
      if (cat === 'selloff')
        return { level: 'AVOID', color: '#EF4444', icon: '⛔',
          msg: 'Bear regime — 84% stop rate in backtest. Wait for stabilization.' };

      var vizFresh  = scState === 'FRESH';   // bars 1-5 after B signal (strongest)
      var vizActive = scState === 'ACTIVE';  // bars 6-20 (still valid)
      var vizOk     = vizFresh || vizActive;

      // ATR% sweet spots per regime (from 1000-stock grid-search optimization)
      var atrOk = false;
      if (atrPct != null) {
        if      (cat === 'recovery')                          atrOk = atrPct >= 6  && atrPct <= 15;
        else if (cat === 'bull')                              atrOk = atrPct >= 0  && atrPct <= 2.5;
        else if (cat === 'overbought' || cat === 'neutral')   atrOk = atrPct >= 4  && atrPct <= 7;
      }

      var score = (vizFresh ? 2 : vizActive ? 1 : 0) + (atrOk ? 1 : 0) + (cat === 'recovery' ? 1 : 0);

      if (cat === 'recovery' && vizOk && atrOk)
        return { level: 'HIGH', color: '#22C55E', icon: '⭐',
          msg: 'Recovery + VizSignal ' + scState + ' + ATR ' + (atrPct != null ? atrPct.toFixed(1) : '?') + '% — 54% WR in backtest' };
      if (score >= 3)
        return { level: 'HIGH', color: '#22C55E', icon: '⭐',
          msg: (cat.charAt(0).toUpperCase() + cat.slice(1)) + ' regime + VizSignal ' + scState + ' aligned' };
      if (score >= 2)
        return { level: 'MEDIUM', color: '#FBBF24', icon: '◆',
          msg: vizOk ? 'VizSignal active + regime aligned' : 'Regime + ATR range in optimal zone' };
      return { level: 'LOW', color: '#6B7280', icon: '◇',
        msg: 'Limited backtest evidence for this setup — verify manually' };

    } else {
      // SHORT: use RSI bear divergence + regime (not VizSignal, which fires at troughs)
      var bearDivOk = bearDivAge > 0 && bearDivAge <= 10; // recent divergence
      var regimeOk  = cat === 'overbought'; // OB Bull / OB+ Bull — prime short entry
      var bearTrend = cat === 'selloff';    // Normal Bear — trend continuation

      // Recovery regime: market bouncing — shorts fight the tape
      if (cat === 'recovery')
        return { level: 'AVOID', color: '#EF4444', icon: '⛔',
          msg: 'Recovery regime — market bouncing, shorts fight the tape' };

      var sScore = (bearDivOk ? 2 : 0) + (regimeOk ? 2 : 0) + (bearTrend ? 1 : 0);

      if (sScore >= 4)
        return { level: 'HIGH', color: '#22C55E', icon: '⭐',
          msg: 'Overbought regime + RSI bear divergence (' + bearDivAge + 'd) — high-conviction short' };
      if (sScore >= 2)
        return { level: 'MEDIUM', color: '#FBBF24', icon: '◆',
          msg: bearTrend ? 'Bear trend — continuation short'
                         : 'RSI bear divergence ' + (bearDivAge > 0 ? bearDivAge + 'd ago' : 'pending') };
      return { level: 'LOW', color: '#6B7280', icon: '◇',
        msg: 'Limited short setup signals — no divergence or regime alignment' };
    }
  }

  // ── Expose under window.VizPlan ──────────────────────────────────────────────
  global.VizPlan = {
    computeATR:     computeATR,
    wma:            wma,
    hma50:          hma50,
    computeChartTDF: computeChartTDF,
    computeLastADX: computeLastADX,
    scoreConviction: scoreConviction,
  };

})(typeof window !== 'undefined' ? window : this);

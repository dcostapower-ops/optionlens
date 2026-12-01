/*!
 * vzd-api.js — StockVizor · Vizardis Client API helper
 *
 * Thin fetch wrapper around the /api/vizardis/* Worker routes.
 * Mirrors the ScreenerHelper pattern: all Vizardis data reads go through
 * the Cloudflare Worker (service-role key server-side), never direct Supabase.
 *
 * Usage:
 *   const { signals }    = await VzdApi.signals(ticker, comboId, contextKey, horizonDays);
 *   const { results }    = await VzdApi.screener(comboId, contextKey, horizonDays, minWinRate);
 *   const { strategies } = await VzdApi.strategies({ contextKey, ticker, horizonDays, sort, limit });
 *
 * Exposed as window.VzdApi.
 */

(function (G) {
  'use strict';

  var BASE = '/api/vizardis';

  /**
   * GET /api/vizardis/signals
   * Fetches Vizardis backtest signal dots for a ticker + strategy combo.
   *
   * @param {string}  ticker       - e.g. "AAPL"
   * @param {string}  comboId      - strategy combo_id UUID
   * @param {string}  [contextKey] - e.g. "bullish_uptrend:accumulating"
   * @param {number}  [horizonDays]
   * @returns {Promise<{signals: Array}>}
   */
  async function signals(ticker, comboId, contextKey, horizonDays) {
    if (!ticker || !comboId) throw new Error('VzdApi.signals: ticker and comboId required');
    var p = new URLSearchParams({ ticker: ticker, combo_id: comboId });
    if (contextKey)   p.set('context_key',  contextKey);
    if (horizonDays)  p.set('horizon_days', String(horizonDays));
    var r = await fetch(BASE + '/signals?' + p);
    if (!r.ok) throw new Error('VzdApi.signals: HTTP ' + r.status);
    return r.json();   // { signals: [...] }
  }

  /**
   * GET /api/vizardis/screener
   * Fetches tickers matching a strategy, merged with their latest TA snapshot.
   * Results are ready for renderTable() in s.html.
   *
   * @param {string}  comboId
   * @param {string}  [contextKey]
   * @param {number}  [horizonDays]
   * @param {number}  [minWinRate=0.55]
   * @param {number}  [limit=60]
   * @returns {Promise<{results: Array, as_of: string|null}>}
   */
  async function screener(comboId, contextKey, horizonDays, minWinRate, limit) {
    if (!comboId) throw new Error('VzdApi.screener: comboId required');
    var p = new URLSearchParams({ combo_id: comboId });
    if (contextKey)  p.set('context_key',  contextKey);
    if (horizonDays) p.set('horizon_days', String(horizonDays));
    if (minWinRate != null) p.set('min_win_rate', String(minWinRate));
    if (limit      != null) p.set('limit',        String(limit));
    var r = await fetch(BASE + '/screener?' + p);
    if (!r.ok) throw new Error('VzdApi.screener: HTTP ' + r.status);
    return r.json();   // { results: [...], as_of: "YYYY-MM-DD" }
  }

  /**
   * GET /api/vizardis/strategies
   * Fetches top strategy rows from vizardis_top_strategies (used by Top Gainers tab).
   *
   * @param {object}  [opts]
   * @param {string}  [opts.contextKey]   - ILIKE filter on context_key
   * @param {string}  [opts.ticker]       - exact ticker match
   * @param {number}  [opts.horizonDays]
   * @param {string}  [opts.sort="win_rate_pct"] - one of: win_rate_pct | avg_return_pct | avg_sharpe | confidence_score | sample_count
   * @param {number}  [opts.limit=20]
   * @returns {Promise<{strategies: Array}>}
   */
  async function strategies(opts) {
    opts = opts || {};
    var p = new URLSearchParams();
    if (opts.contextKey)   p.set('context_key',  opts.contextKey);
    if (opts.ticker)       p.set('ticker',        opts.ticker);
    if (opts.horizonDays)  p.set('horizon_days',  String(opts.horizonDays));
    if (opts.sort)         p.set('sort',          opts.sort);
    if (opts.limit != null) p.set('limit',        String(opts.limit));
    var r = await fetch(BASE + '/strategies?' + p);
    if (!r.ok) throw new Error('VzdApi.strategies: HTTP ' + r.status);
    return r.json();   // { strategies: [...] }
  }

  G.VzdApi = { signals: signals, screener: screener, strategies: strategies };

})(window);

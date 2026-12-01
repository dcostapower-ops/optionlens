const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization,apikey,Prefer',
};

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

function errorResp(msg, status = 400) {
  return jsonResp({ error: msg }, status);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (url.pathname.startsWith('/api/polygon/')) {
      return handlePolygon(request, env, url);
    }

    if (url.pathname.startsWith('/api/db/')) {
      return handleSupabaseDB(request, env, url);
    }

    if (url.pathname.startsWith('/api/dashboard/')) {
      return handleDashboard(request, env, url);
    }

    if (url.pathname.startsWith('/api/screener/')) {
      return handleScreener(request, env, url, ctx);
    }

    // ── SHARED SCRIPTS — always served fresh, no CDN cache ───────────
    // Explicitly route these so the Worker can strip all caching headers.
    const NOCACHE_SCRIPTS = new Set(['/sv-header.js', '/sv-footer.js', '/auth-tier.js']);
    if (NOCACHE_SCRIPTS.has(url.pathname)) {
      const assetUrl = new URL(url);
      assetUrl.search = '';                           // strip any ?v= query params
      const resp = await env.ASSETS.fetch(assetUrl.toString());
      const h = new Headers(resp.headers);
      h.set('Cache-Control', 'no-store, must-revalidate, max-age=0');
      h.set('Pragma', 'no-cache');
      h.set('Expires', '0');
      h.set('Content-Type', 'application/javascript; charset=utf-8');
      return new Response(resp.body, { status: resp.status, headers: h });
    }

    // ── URL OBFUSCATION ───────────────────────────────────────────────
    // Map obfuscated paths to actual HTML files.
    // Old paths (/dashboard, /screener, /monitor) return 404 to confuse scrapers
    // and prevent search-engine discovery.
    const path = url.pathname;
    const PATH_MAP = {
      '/v':        '/v.html',
      '/s':        '/s.html',
      '/m':        '/m.html',
      '/charts':   '/charts.html',
      '/research': '/research.html',
    };
    const OLD_PATHS = new Set(['/dashboard', '/screener', '/monitor']);

    // Serve the underlying HTML for obfuscated path
    if (PATH_MAP[path]) {
      // Build a URL pointing to the actual asset filename, then fetch via ASSETS binding
      const assetUrl = new URL(url);
      assetUrl.pathname = PATH_MAP[path];
      const resp = await env.ASSETS.fetch(assetUrl.toString());
      const newHeaders = new Headers(resp.headers);
      newHeaders.set('Cache-Control', 'no-store, must-revalidate, max-age=0');
      newHeaders.set('Pragma', 'no-cache');
      newHeaders.set('Expires', '0');
      newHeaders.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      newHeaders.set('Content-Type', 'text/html; charset=utf-8');
      return new Response(resp.body, {
        status: resp.status,
        statusText: resp.statusText,
        headers: newHeaders,
      });
    }

    // 404 the old well-known paths AND the .html extensions (obfuscated and original).
    // This prevents both indexed Google links and direct .html guessing.
    const HIDDEN_HTML = new Set([
      '/dashboard.html', '/screener.html', '/monitor.html',
      '/v.html', '/s.html', '/m.html', '/research.html',
    ]);
    if (OLD_PATHS.has(path) || HIDDEN_HTML.has(path)) {
      return new Response(`<!DOCTYPE html>
<html><head>
<title>404 — Page not found</title>
<meta name="robots" content="noindex,nofollow">
<style>body{font-family:system-ui;background:#0a0d18;color:#e5e7eb;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}main{text-align:center}h1{font-size:64px;margin:0;color:#4a8cff}p{color:#9aa5b8}a{color:#4a8cff;text-decoration:none}</style>
</head><body>
<main><h1>404</h1><p>The page you requested does not exist.</p><p><a href="/">Return home</a></p></main>
</body></html>`, {
        status: 404,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Robots-Tag': 'noindex, nofollow, noarchive',
          'Cache-Control': 'no-store',
        },
      });
    }

    // Force no-cache on HTML pages and our own JS/CSS assets so browsers
    // never serve stale versions after a deploy.
    const isHtml = path === '/' || path.endsWith('.html')
                   || !path.includes('.')  // extensionless paths
                   || path === '/index';
    const isOwnAsset = path.endsWith('.js') || path.endsWith('.css');

    if (isHtml || isOwnAsset) {
      const resp = await env.ASSETS.fetch(request);
      const newHeaders = new Headers(resp.headers);
      newHeaders.set('Cache-Control', 'no-store, must-revalidate, max-age=0');
      newHeaders.set('Pragma', 'no-cache');
      newHeaders.set('Expires', '0');
      return new Response(resp.body, {
        status: resp.status,
        statusText: resp.statusText,
        headers: newHeaders,
      });
    }

    return env.ASSETS.fetch(request);
  },
};

async function handlePolygon(request, env, url) {
  const POLY_KEY = env.POLYGON_KEY;
  if (!POLY_KEY) return errorResp('Polygon API key not configured', 500);

  const polyPath = url.pathname.replace('/api/polygon', '');
  const polyParams = new URLSearchParams(url.search);
  polyParams.set('apiKey', POLY_KEY);
  const polyUrl = `https://api.polygon.io${polyPath}?${polyParams.toString()}`;

  try {
    const resp = await fetch(polyUrl, {
      method: request.method,
      headers: { 'User-Agent': 'StockVizor/1.0' },
    });
    const body = await resp.text();
    return new Response(body, {
      status: resp.status,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60',
        ...CORS_HEADERS,
      },
    });
  } catch (e) {
    return errorResp('Polygon API error: ' + e.message, 502);
  }
}

async function handleSupabaseDB(request, env, url) {
  const SUPA_URL = env.SUPABASE_URL;
  const SUPA_KEY = env.SUPABASE_ANON_KEY;
  if (!SUPA_URL || !SUPA_KEY) return errorResp('Supabase not configured', 500);

  const tablePath = url.pathname.replace('/api/db', '');
  const supaUrl = `${SUPA_URL}/rest/v1${tablePath}${url.search}`;

  const authHeader = request.headers.get('Authorization') || `Bearer ${SUPA_KEY}`;
  const preferHeader = request.headers.get('Prefer') || '';

  const headers = {
    'apikey': SUPA_KEY,
    'Authorization': authHeader,
    'Content-Type': 'application/json',
  };
  if (preferHeader) headers['Prefer'] = preferHeader;

  try {
    const resp = await fetch(supaUrl, {
      method: request.method,
      headers,
      body: request.method !== 'GET' ? await request.text() : undefined,
    });
    const body = await resp.text();
    return new Response(body, {
      status: resp.status,
      headers: {
        'Content-Type': 'application/json',
        ...CORS_HEADERS,
      },
    });
  } catch (e) {
    return errorResp('Supabase error: ' + e.message, 502);
  }
}

// ═══════════════════════════════════════════════════════════════════
// SCREENER — on-demand Polygon indicator enrichment
// When RSI / MACD_H are missing from ta_cache (e.g. batch rate-limited
// or still in progress), the Worker fetches them live from Polygon,
// caches the values back into ta_cache, then re-runs the strategy.
// ═══════════════════════════════════════════════════════════════════

const POLY_BASE = 'https://api.polygon.io';

// Phase-2 indicator column names (fetched from Polygon, may be absent
// if the nightly batch was interrupted or rate-limited).
const PHASE2_COLS = new Set(['rsi', 'macd_h', 'sma50', 'sma200', 'ema9', 'ema20', 'ema50']);

// Build a Polygon indicator URL for a given column key.
function polyIndicatorUrl(col, ticker, apiKey) {
  const tk = encodeURIComponent(ticker);
  switch (col) {
    case 'rsi':
      return `${POLY_BASE}/v1/indicators/rsi/${tk}?timespan=day&window=14&series_type=close&order=desc&limit=1&apiKey=${apiKey}`;
    case 'macd_h':
      return `${POLY_BASE}/v1/indicators/macd/${tk}?timespan=day&short_window=12&long_window=26&signal_window=9&series_type=close&order=desc&limit=1&apiKey=${apiKey}`;
    case 'sma50':
      return `${POLY_BASE}/v1/indicators/sma/${tk}?timespan=day&window=50&series_type=close&order=desc&limit=1&apiKey=${apiKey}`;
    case 'sma200':
      return `${POLY_BASE}/v1/indicators/sma/${tk}?timespan=day&window=200&series_type=close&order=desc&limit=1&apiKey=${apiKey}`;
    case 'ema9':
      return `${POLY_BASE}/v1/indicators/ema/${tk}?timespan=day&window=9&series_type=close&order=desc&limit=1&apiKey=${apiKey}`;
    case 'ema20':
      return `${POLY_BASE}/v1/indicators/ema/${tk}?timespan=day&window=20&series_type=close&order=desc&limit=1&apiKey=${apiKey}`;
    case 'ema50':
      return `${POLY_BASE}/v1/indicators/ema/${tk}?timespan=day&window=50&series_type=close&order=desc&limit=1&apiKey=${apiKey}`;
    default: return null;
  }
}

// Parse a Polygon indicator JSON response → scalar value or null.
function parsePolyIndicator(col, json) {
  if (!json || json.status === 'ERROR') return null;
  if (col === 'macd_h') return json?.results?.values?.[0]?.histogram ?? null;
  return json?.results?.values?.[0]?.value ?? null;
}

// Upsert rows into a Supabase table (merge on conflict).
// Requires SERVICE key for write access.
async function supaUpsert(supaUrl, supaKey, table, rows) {
  if (!supaUrl || !supaKey || !rows.length) return false;
  try {
    const r = await fetch(`${supaUrl}/rest/v1/${table}`, {
      method: 'POST',
      headers: {
        apikey: supaKey,
        Authorization: `Bearer ${supaKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify(rows),
    });
    return r.ok;
  } catch { return false; }
}

// Fetch missing indicator columns from Polygon for a set of tickers and
// write the results back into ta_cache so the next query sees them.
// Uses parallel batches of CONCURRENCY to stay within CF subrequest limits
// while still completing within the Worker wall-time budget.
// Returns a map of { [ticker]: { rsi?, macd_h?, sma50?, sma200? } }.
// Hard-capped at MAX_TICKERS to stay within CF subrequest limits.
// Budget breakdown per request:
//   Fixed Supabase overhead: ~7 subrequests (batch_state, candidate query, upsert,
//   strategy query, quote_cache chunks)
//   Available for Polygon: 50 (free plan) - 7 = 43  →  cap at 40 for safety margin
//   Paid plan ($5/mo): 1,000 subrequests → raise MAX_TICKERS to 200+ if upgraded
async function enrichMissingIndicators(tickers, cols, tradingDate, polyKey, supaUrl, supaKey) {
  if (!tickers.length || !cols.length || !polyKey) return {};
  const MAX_TICKERS = 40; // CF free plan cap: 50 subrequests - ~7 overhead = 43 available
  const CONCURRENCY = 10; // parallel outbound fetches
  const safeList    = tickers.slice(0, MAX_TICKERS);
  const resultMap   = {};

  // Flatten ticker × col into tasks
  const tasks = [];
  for (const tk of safeList) for (const col of cols) tasks.push({ tk, col });

  // Run in concurrent batches
  for (let i = 0; i < tasks.length; i += CONCURRENCY) {
    const batch = tasks.slice(i, i + CONCURRENCY);
    const settled = await Promise.allSettled(
      batch.map(async ({ tk, col }) => {
        const url = polyIndicatorUrl(col, tk, polyKey);
        if (!url) return { tk, col, val: null };
        try {
          const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
          if (!r.ok) return { tk, col, val: null };
          const d = await r.json();
          return { tk, col, val: parsePolyIndicator(col, d) };
        } catch { return { tk, col, val: null }; }
      })
    );
    for (const res of settled) {
      if (res.status === 'fulfilled' && res.value.val !== null) {
        const { tk, col, val } = res.value;
        if (!resultMap[tk]) resultMap[tk] = {};
        resultMap[tk][col] = val;
      }
    }
  }

  // Upsert back to ta_cache in chunks of 50
  const upsertRows = Object.entries(resultMap)
    .map(([ticker, vals]) => ({ ticker, trading_date: tradingDate, ...vals }));
  const CHUNK = 50;
  for (let i = 0; i < upsertRows.length; i += CHUNK) {
    await supaUpsert(supaUrl, supaKey, 'ta_cache', upsertRows.slice(i, i + CHUNK));
  }

  return resultMap;
}

// ═══════════════════════════════════════════════════════════════════
// SCREENER ROUTES  — /api/screener/*
// All strategies query ta_cache via supaFetch; golden_cross is
// filtered in-Worker (PostgREST can't compare two columns directly).
// ═══════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════
// DURABLE OBJECT — ScreenerCoordinator
// ───────────────────────────────────────────────────────────────────
// One DO instance per strategy+universe key (e.g. "ema_stack_bull:stocks").
// Solves the cache stampede problem completely:
//   100 concurrent cold requests → 1 Supabase query + 99 awaiting the
//   same in-flight promise. Zero extra DB or Polygon calls.
//
// Cache layers (fastest → slowest):
//   1. DO in-memory  — instant, lives as long as the DO instance is warm
//   2. KV            — ~10ms, survives DO eviction / restarts
//   3. Supabase      — 1-4s,  only fires on true cache miss
// ═══════════════════════════════════════════════════════════════════
export class ScreenerCoordinator {
  constructor(state, env) {
    this.env     = env;
    this.cache   = null;   // { payload, expiresAt }
    this.pending = null;   // Promise<payload> when a fetch is in-flight
  }

  async fetch(request) {
    const url      = new URL(request.url);
    const stratId  = url.searchParams.get('strategy');
    const universe = url.searchParams.get('type') || 'stocks';
    const cacheKey = `screener:v1:${stratId}:${universe}`;

    // ── Layer 1: in-memory ────────────────────────────────────────────
    if (this.cache && Date.now() < this.cache.expiresAt) {
      return new Response(JSON.stringify({ ...this.cache.payload, _cached: true }), {
        headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
      });
    }

    // ── Layer 2: coalesce concurrent requests ─────────────────────────
    // If another request is already fetching, wait for its promise.
    // All waiters get the result for free — zero extra DB queries.
    if (this.pending) {
      try {
        const payload = await this.pending;
        return new Response(JSON.stringify({ ...payload, _cached: true }), {
          headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message }), {
          status: 500, headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    // ── Layer 3: cold fetch — we are the designated fetcher ───────────
    let resolve, reject;
    this.pending = new Promise((res, rej) => { resolve = res; reject = rej; });

    try {
      // Check KV first (fast, survives DO eviction between trading sessions)
      let payload = this.env.SCREENER_CACHE
        ? await this.env.SCREENER_CACHE.get(cacheKey, 'json')
        : null;

      if (!payload) {
        // True cache miss — hit Supabase + Polygon (happens once per 5 min per key)
        payload = await runScreener(stratId, universe, this.env);
        // Write to KV in background so future DO cold-starts skip Supabase
        if (this.env.SCREENER_CACHE) {
          this.env.SCREENER_CACHE.put(cacheKey, JSON.stringify(payload), { expirationTtl: 300 });
        }
      }

      // Populate in-memory cache and wake all waiting requests
      this.cache   = { payload, expiresAt: Date.now() + 5 * 60 * 1000 };
      this.pending = null;
      resolve(payload);

      return new Response(JSON.stringify(payload), {
        headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
      });
    } catch (e) {
      this.pending = null;
      reject(e);
      return new Response(JSON.stringify({ error: e.message }), {
        status: 500, headers: { 'Content-Type': 'application/json' },
      });
    }
  }
}

// ───────────────────────────────────────────────────────────────────
// runScreener — core screener execution, called by ScreenerCoordinator.
// Returns a plain payload object (not a Response).
// ───────────────────────────────────────────────────────────────────
async function runScreener(stratId, universe, env) {
  const SUPA_URL = env.SUPABASE_URL;
  const SUPA_KEY = env.SUPABASE_SERVICE_KEY || env.SUPABASE_ANON_KEY;
  const POLY_KEY = env.POLYGON_KEY;
  const strat    = SCREENER_STRATEGIES[stratId];

  // 1. Latest trading date
  let latestDate;
  const batchRows = await supaFetch(SUPA_URL, SUPA_KEY, 'batch_state',
    'select=trading_date&status=eq.complete&order=trading_date.desc&limit=1');
  if (batchRows && batchRows[0]) {
    latestDate = batchRows[0].trading_date;
  } else {
    const dateRows = await supaFetch(SUPA_URL, SUPA_KEY, 'ta_cache',
      'select=trading_date&order=trading_date.desc&limit=1');
    if (!dateRows || !dateRows[0]) throw new Error('No TA data available');
    latestDate = dateRows[0].trading_date;
  }

  // 2. On-demand enrichment for missing Phase-2 indicators
  const SPECIAL_NEEDS = {
    golden_cross:   ['sma50', 'sma200'],
    death_cross:    ['sma50', 'sma200'],
    ema_stack_bull: ['ema9'],
    ema_stack_bear: ['ema9'],
    ema_macd_bull:  ['ema9'],
    minervini_lite: ['rsi'],
    above_200ma:    ['rsi'],
    below_200ma:    ['sma200'],
    pullback_50ma:  ['sma50'],
  };

  const sp           = strat.ta.__special;
  const stratColNames = Object.keys(strat.ta)
    .filter(k => !k.startsWith('__'))
    .map(k => {
      for (const sfx of ['_gte','_lte','_gt','_lt','_eq']) {
        if (k.endsWith(sfx)) return k.slice(0, -sfx.length);
      }
      return null;
    })
    .filter(Boolean);

  const enrichNeeds = [...new Set([
    ...stratColNames.filter(c => PHASE2_COLS.has(c)),
    ...(sp && SPECIAL_NEEDS[sp] ? SPECIAL_NEEDS[sp] : []),
  ])];

  // Phase-1-only columns (ta-batch nightly, not Polygon on-demand).
  // These are sparse until ta-batch completes its first run with the new schema.
  const PHASE1_ONLY_COLS = new Set(['pct_sma20', 'pct_sma50', 'sma20']);
  const needsPhase1 = stratColNames.some(c => PHASE1_ONLY_COLS.has(c));

  const needsRsi  = enrichNeeds.includes('rsi');
  const needsMacd = enrichNeeds.includes('macd_h');
  const needsAny  = enrichNeeds.length > 0;

  if (needsAny && POLY_KEY) {
    const primaryCol  = needsRsi ? 'rsi' : needsMacd ? 'macd_h' : enrichNeeds[0];
    const enrichQuery = buildEnrichCandidateQuery(strat.ta, latestDate, primaryCol);
    const nullRows    = await supaFetch(SUPA_URL, SUPA_KEY, 'ta_cache', enrichQuery);
    if (nullRows && nullRows.length > 0) {
      const MAX_ENRICH_COLS = 1;
      await enrichMissingIndicators(
        nullRows.map(r => r.ticker),
        enrichNeeds.slice(0, MAX_ENRICH_COLS),
        latestDate, POLY_KEY, SUPA_URL, SUPA_KEY
      );
    }
  }

  // 3. Fetch TA rows
  let taRows;
  if (sp) {
    const dt       = latestDate;
    const specials = {
      golden_cross:   { pre: `sma50=not.is.null&sma200=not.is.null&trading_date=eq.${dt}&limit=5000`,                                        fn: r => r.sma50 > r.sma200 },
      death_cross:    { pre: `sma50=not.is.null&sma200=not.is.null&trading_date=eq.${dt}&limit=5000`,                                        fn: r => r.sma50 < r.sma200 },
      ema_stack_bull: { pre: `ema9=not.is.null&ema20=not.is.null&ema50=not.is.null&trading_date=eq.${dt}&limit=5000`,                        fn: r => r.ema9 > r.ema20 && r.ema20 > r.ema50 },
      ema_stack_bear: { pre: `ema9=not.is.null&ema20=not.is.null&ema50=not.is.null&trading_date=eq.${dt}&limit=5000`,                        fn: r => r.ema9 < r.ema20 && r.ema20 < r.ema50 },
      ema_macd_bull:  { pre: `ema9=not.is.null&ema20=not.is.null&ema50=not.is.null&macd_h=gt.0&trading_date=eq.${dt}&limit=5000`,            fn: r => r.ema9 > r.ema20 && r.ema20 > r.ema50 },
      minervini_lite: { pre: `sma50=not.is.null&sma200=not.is.null&adx14=gte.20&rsi=gte.50&trading_date=eq.${dt}&limit=5000`,                fn: r => r.price != null && r.price > r.sma50 && r.sma50 > r.sma200 },
      above_200ma:    { pre: `sma200=not.is.null&macd_h=gt.0&rsi=gte.50&trading_date=eq.${dt}&limit=5000`,                                  fn: r => r.price != null && r.price > r.sma200 },
      below_200ma:    { pre: `sma200=not.is.null&macd_h=lt.0&trading_date=eq.${dt}&limit=5000`,                                             fn: r => r.price != null && r.price < r.sma200 },
      pullback_50ma:  { pre: `sma50=not.is.null&sma200=not.is.null&trading_date=eq.${dt}&limit=5000`,
        fn: r => {
          if (!r.price || !r.sma50 || !r.sma200) return false;
          const pct = (r.price - r.sma50) / r.sma50 * 100;
          return r.price > r.sma200 && pct >= -5 && pct <= 3;
        },
      },
      // Smart Candle state strategies — query pre-computed sc_state from ta_cache
      smart_candle_fresh:    { pre: `sc_state=eq.FRESH&trading_date=eq.${dt}&limit=5000`,                fn: _r => true },
      smart_candle_active:   { pre: `sc_state=eq.ACTIVE&trading_date=eq.${dt}&limit=5000`,               fn: _r => true },
      smart_candle_buy:      { pre: `sc_state=in.(FRESH,ACTIVE)&trading_date=eq.${dt}&limit=5000`,       fn: _r => true },
      smart_candle_all:      { pre: `sc_state=in.(FRESH,ACTIVE,WATCH)&trading_date=eq.${dt}&limit=5000`, fn: _r => true },
      // Sell signal tests — with B (sc_state=SELL, B is prerequisite) vs without B (sc_sell_raw, pure 3 reds)
      smart_candle_sell:     { pre: `sc_state=eq.SELL&trading_date=eq.${dt}&limit=5000`,                 fn: _r => true },
      smart_candle_sell_raw: { pre: `sc_sell_raw=eq.true&trading_date=eq.${dt}&limit=5000`,              fn: _r => true },
    };
    const def = specials[sp];
    if (!def) throw new Error(`Unknown special strategy: ${sp}`);
    taRows = await supaFetch(SUPA_URL, SUPA_KEY, 'ta_cache', def.pre);
    if (!taRows) throw new Error('Database error fetching TA rows');
    taRows = taRows.filter(def.fn);
  } else {
    const qParams = buildTAQueryParams(strat.ta, latestDate);
    taRows = await supaFetch(SUPA_URL, SUPA_KEY, 'ta_cache', qParams);
    if (!taRows) throw new Error('Database error fetching TA rows');
  }

  // 4. Universe filter
  if (universe === 'stocks') {
    taRows = taRows.filter(r => r.sector && r.sector !== 'ETF');
  } else if (universe === 'etfs') {
    taRows = taRows.filter(r => !r.sector || r.sector === 'ETF');
  }

  // 5. No results — return explanatory payload (still cacheable)
  if (!taRows.length) {
    const isPhase2Special = !!sp;
    const isSparseData    = isPhase2Special || needsRsi || needsMacd || needsPhase1;
    let reason, message;
    if (isSparseData) {
      let indicatorList;
      if (needsPhase1) {
        indicatorList = 'SMA20 and SMA50 stretch data (pct_sma20 / pct_sma50)';
      } else if (sp === 'ema_stack_bull' || sp === 'ema_stack_bear' || sp === 'ema_macd_bull') {
        indicatorList = 'EMA 9/20/50 data';
      } else if (sp === 'golden_cross' || sp === 'death_cross') {
        indicatorList = 'SMA 50 and SMA 200 data';
      } else if (sp === 'minervini_lite' || sp === 'above_200ma' || sp === 'below_200ma' || sp === 'pullback_50ma') {
        indicatorList = 'SMA 50, SMA 200, RSI, and MACD data';
      } else {
        indicatorList = 'RSI and MACD data';
      }
      reason  = 'sparse_data';
      message = `No results yet for "${strat.name}". ${indicatorList} is still being populated by the nightly ta-batch job. The batch fills all 5,000+ tickers overnight and completes before market open. Try again after tonight's batch completes, or run it again in a few minutes — each run enriches more tickers on demand.`;
    } else {
      reason  = 'market_conditions';
      message = `No stocks match "${strat.name}" today. All indicator data is present — current market conditions don't meet this screen's criteria. This screen is intentionally selective. Check back tomorrow or try a related strategy.`;
    }
    return { results: [], strategy: strat.name, count: 0, as_of: latestDate, reason, message };
  }

  // 6. Fetch prices from quote_cache
  const tickers  = taRows.map(r => r.ticker);
  const CHUNK    = 150;
  const quoteMap = {};
  for (let i = 0; i < tickers.length; i += CHUNK) {
    const chunk = tickers.slice(i, i + CHUNK);
    const qRows = await supaFetch(SUPA_URL, SUPA_KEY, 'quote_cache',
      `symbol=in.(${chunk.join(',')})&select=symbol,last_price,change_abs,change_pct`);
    if (qRows) for (const q of qRows) quoteMap[q.symbol] = q;
  }

  // 7. Build and return payload
  const results = taRows.map(r => {
    const q   = quoteMap[r.ticker] || {};
    const sig = computeSignal({
      rsi: r.rsi, sma50: r.sma50, sma200: r.sma200, macd_h: r.macd_h, mom5: r.mom5,
    }, q.last_price ?? r.price ?? null);
    return {
      ticker:           r.ticker,
      price:            q.last_price        ?? r.price      ?? null,
      change_pct:       q.change_pct        ?? r.change_pct ?? null,
      change_abs:       q.change_abs        ?? r.change_abs ?? null,
      rsi:              r.rsi               ?? null,
      macd_h:           r.macd_h            ?? null,
      sma20:            r.sma20             ?? null,
      pct_sma20:        r.pct_sma20         ?? null,
      sma50:            r.sma50             ?? null,
      pct_sma50:        r.pct_sma50         ?? null,
      sma200:           r.sma200            ?? null,
      adx14:            r.adx14             ?? null,
      stoch_k:          r.stoch_k           ?? null,
      mom5:             r.mom5              ?? null,
      sector:           r.sector            ?? null,
      tdf_direction:    r.tdf_direction     ?? null,
      tdf_progress_pct: r.tdf_progress_pct  ?? null,
      signal_bias:      sig.bias,
      signal_confluence:sig.confluence,
      vol_ratio:        r.vol_ratio         ?? null,
      sc_state:         r.sc_state          ?? null,
      sc_bars_since_b:  r.sc_bars_since_b   ?? null,
      sc_sell_raw:      r.sc_sell_raw       ?? null,
      sc_tier:          r.sc_state === 'FRESH'  ? 'STRONG BUY'
                      : r.sc_state === 'ACTIVE' ? 'BUY'
                      : r.sc_state === 'WATCH'  ? 'WEAK BUY'
                      : r.sc_state === 'SELL'   ? 'EXIT'
                      : null,
      // ── Signal layer (from ta-batch Phase 1, computed from 200-bar history) ──
      regime:           r.regime            ?? null,
      bull_div_age:     r.bull_div_age      ?? 0,
      bear_div_age:     r.bear_div_age      ?? 0,
      macd_crest18:     r.macd_crest18      ?? null,
      macd_depth18:     r.macd_depth18      ?? null,
    };
  });

  return { results, strategy: strat.name, count: results.length, as_of: latestDate };
}

const SCREENER_STRATEGIES = {
  // ── Momentum (8) ────────────────────────────────────────────────
  rsi_breakout:     { name: 'RSI Breakout',           group: 'Momentum',       ta: { rsi_gte: 50, rsi_lte: 65, macd_h_gt: 0, adx14_gte: 20 } },
  macd_bullish:     { name: 'MACD Bullish Cross',     group: 'Momentum',       ta: { macd_h_gt: 0, rsi_gte: 50 } },
  macd_rsi_bull:    { name: 'MACD + RSI Confluence',  group: 'Momentum',       ta: { macd_h_gt: 0, rsi_gte: 55, adx14_gte: 20 } },
  macd_bearish:     { name: 'MACD Bearish Cross',     group: 'Momentum',       ta: { macd_h_lt: 0, rsi_lte: 50 } },
  strong_trend:     { name: 'Strong Trend',           group: 'Momentum',       ta: { adx14_gte: 30, rsi_gte: 50 } },
  bullish_momentum: { name: 'Bullish Momentum',       group: 'Momentum',       ta: { rsi_gte: 60, adx14_gte: 25, mom5_gt: 0 } },
  power_breakout:   { name: 'Power Breakout',         group: 'Momentum',       ta: { rsi_gte: 55, macd_h_gt: 0, adx14_gte: 25, stoch_k_gte: 50 } },
  ema_macd_bull:    { name: 'EMA Stack + MACD',       group: 'Momentum',       ta: { __special: 'ema_macd_bull'  } },
  // ── Mean Reversion (9) ───────────────────────────────────────────
  // OB+ / OB regime presets — validated by backtest (regime_extended.py, 2022-2025)
  // Bull: SMA20-anchored (touches first 91.6% of the time; MRT median 14-17 bars)
  //   OB+ Bull: RSI>=78 AND >12% above SMA20 → acc@20d=63%, avg=+5.0%  N=262
  //   OB Bull:  RSI>=70 AND >5%  above SMA20 → acc@20d=58%, avg=+1.8%  N=2913
  // Bear: SMA50-anchored (sustained dislocation; MRT median 11-12 bars)
  //   OB Bear:  RSI<=30 AND >7%  below SMA50 → 100% revert, median 11 bars
  //   OB+ Bear: RSI<=22 AND >15% below SMA50 → acc@20d=77%, avg=+6.9%  N=183
  ob_plus_bull:     { name: 'OB+ Bull (Overextended)',group: 'Mean Reversion', ta: { rsi_gte: 78, pct_sma20_gte: 12 } },
  ob_bull:          { name: 'OB Bull (Overbought)',   group: 'Mean Reversion', ta: { rsi_gte: 70, pct_sma20_gte: 5  } },
  ob_plus_bear:     { name: 'OB+ Bear (Overextended)',group: 'Mean Reversion', ta: { rsi_lte: 22, pct_sma50_lte: -15 } },
  ob_bear:          { name: 'OB Bear (Oversold)',     group: 'Mean Reversion', ta: { rsi_lte: 30, pct_sma50_lte: -7  } },
  oversold_bounce:  { name: 'Oversold Bounce',        group: 'Mean Reversion', ta: { rsi_lte: 35, stoch_k_lte: 25 } },
  deep_oversold:    { name: 'Deep Oversold',          group: 'Mean Reversion', ta: { rsi_lte: 25 } },
  stoch_oversold:   { name: 'Stoch Oversold',         group: 'Mean Reversion', ta: { stoch_k_lte: 20, rsi_lte: 45 } },
  rsi_recovery:     { name: 'RSI Recovery',           group: 'Mean Reversion', ta: { rsi_gte: 35, rsi_lte: 50, macd_h_gt: 0 } },
  overbought:       { name: 'Overbought Alert',       group: 'Mean Reversion', ta: { rsi_gte: 70, stoch_k_gte: 75 } },
  // ── Trend Following (11) ─────────────────────────────────────────
  // Pair: Golden / Death Cross — SMA50 vs SMA200
  golden_cross:     { name: 'Golden Cross',           group: 'Trend Following', ta: { __special: 'golden_cross'   } },
  death_cross:      { name: 'Death Cross',            group: 'Trend Following', ta: { __special: 'death_cross'    } },
  // Pair: EMA Stack alignment — 9 / 20 / 50 all pointing same direction
  ema_stack_bull:   { name: 'EMA Stack Bull',         group: 'Trend Following', ta: { __special: 'ema_stack_bull' } },
  ema_stack_bear:   { name: 'EMA Stack Bear',         group: 'Trend Following', ta: { __special: 'ema_stack_bear' } },
  // Minervini Trend Template (simplified): price > SMA50 > SMA200, ADX > 20, RSI > 50
  minervini_lite:   { name: 'Trend Template',         group: 'Trend Following', ta: { __special: 'minervini_lite' } },
  // 200 MA filters
  above_200ma:      { name: 'Above 200 MA',           group: 'Trend Following', ta: { __special: 'above_200ma'   } },
  below_200ma:      { name: '200 MA Breakdown',       group: 'Trend Following', ta: { __special: 'below_200ma'   } },
  // Uptrend pullback to 50 MA (classic re-entry): price > SMA200, within ±5% of SMA50
  pullback_50ma:    { name: 'Pullback to 50 MA',      group: 'Trend Following', ta: { __special: 'pullback_50ma'  } },
  // TDF (Trend Duration Forecast) stages
  tdf_early_up:     { name: 'Early Uptrend',          group: 'Trend Following', ta: { tdf_direction_eq: 'long', tdf_progress_pct_lte: 40 } },
  tdf_mid_up:       { name: 'Riding the Trend',       group: 'Trend Following', ta: { tdf_direction_eq: 'long', tdf_progress_pct_gte: 40, tdf_progress_pct_lte: 70 } },
  tdf_late_up:      { name: 'Trend Completion',       group: 'Trend Following', ta: { tdf_direction_eq: 'long', tdf_progress_pct_gte: 70 } },
  // ── Volatility / Range (6) ───────────────────────────────────────
  low_vol_squeeze:  { name: 'Volatility Squeeze',     group: 'Volatility',      ta: { adx14_lte: 20, rsi_gte: 40, rsi_lte: 60 } },
  pre_breakout:     { name: 'Pre-Breakout Coil',      group: 'Volatility',      ta: { adx14_gte: 15, adx14_lte: 25, rsi_gte: 45, rsi_lte: 55 } },
  range_expansion:  { name: 'Range Expansion',        group: 'Volatility',      ta: { adx14_gte: 40 } },
  high_momentum:    { name: 'High Momentum',          group: 'Volatility',      ta: { adx14_gte: 35, macd_h_gt: 0 } },
  bb_breakout:      { name: 'Bollinger Breakout',     group: 'Volatility',      ta: { boll_pos_gte: 88, adx14_gte: 20 } },
  bb_reversal:      { name: 'BB Lower Band Bounce',   group: 'Volatility',      ta: { boll_pos_lte: 12, rsi_gte: 25, rsi_lte: 40 } },
  // ── VizSignal ★ — StockVizor proprietary B→S swing signal ───────
  // Two-pass: Pass 1 detects pivot troughs (RSI ≤ 46 gate) → B signal.
  //           Pass 2 scans for 3 consecutive red candles after each B → S signal.
  // Backtest (100 stocks, 2022-2025): FRESH 62.7% acc@20d +3.25% avg
  //   ACTIVE 57.1% +1.75%  WATCH 53.2% +1.07%  (clean tier gradient)
  // SELL variants kept internal for position-exit testing only.
  smart_candle_fresh:    { name: 'VizSignal Fresh ★',  group: 'VizSignal ★',   ta: { __special: 'smart_candle_fresh'    } },
  smart_candle_active:   { name: 'VizSignal Active ★', group: 'VizSignal ★',   ta: { __special: 'smart_candle_active'   } },
  smart_candle_buy:      { name: 'VizSignal Buy ★',    group: 'VizSignal ★',   ta: { __special: 'smart_candle_buy'      } },
  smart_candle_all:      { name: 'VizSignal All ★',    group: 'VizSignal ★',   ta: { __special: 'smart_candle_all'      } },
  smart_candle_sell:     { name: 'VizSignal Exit ★',   group: 'VizSignal ★',   ta: { __special: 'smart_candle_sell'     } },
  smart_candle_sell_raw: { name: 'VizSignal Exit Raw ★',group: 'VizSignal ★',  ta: { __special: 'smart_candle_sell_raw' } },
};

// Convert strategy ta-config keys into PostgREST query params.
// Key format: fieldname + suffix (_gte/_lte/_gt/_lt/_eq).
// PostgREST filter syntax: col=op.val  e.g. rsi=gte.50  macd_h=gt.0
function buildTAQueryParams(ta, latestDate) {
  // No explicit select= — PostgREST returns all columns, avoids column-not-found errors
  const parts = [`trading_date=eq.${latestDate}`, 'limit=2000'];
  const SUFFIXES = ['_gte', '_lte', '_gt', '_lt', '_eq'];
  for (const [key, val] of Object.entries(ta)) {
    if (key.startsWith('__')) continue;
    for (const sfx of SUFFIXES) {
      if (key.endsWith(sfx)) {
        const col = key.slice(0, -sfx.length);
        const op  = sfx.slice(1); // gte | lte | gt | lt | eq
        // PostgREST format: col=op.val  (NOT col.op=val)
        parts.push(`${col}=${op}.${encodeURIComponent(val)}`);
        break;
      }
    }
  }
  return parts.join('&');
}

// Build a candidate query for on-demand RSI/MACD enrichment.
// Applies the strategy's non-missing-column filters so we find tickers
// that are LIKELY to match the full strategy once the missing col is filled.
// e.g. for rsi_breakout (rsi 50-65, macd_h>0, adx≥20): finds tickers with
//      macd_h>0 AND adx≥20 AND rsi IS NULL — exactly the candidates that
//      would pass if they happen to have RSI in range.
const MAX_ENRICH_TICKERS = 40; // matches enrichMissingIndicators hard cap

function buildEnrichCandidateQuery(ta, latestDate, missingCol) {
  const parts = [
    `trading_date=eq.${latestDate}`,
    `${missingCol}=is.null`,
    'select=ticker,adx14',
    'order=adx14.desc.nullslast',
    `limit=${MAX_ENRICH_TICKERS}`,
  ];
  const SUFFIXES = ['_gte', '_lte', '_gt', '_lt', '_eq'];
  for (const [key, val] of Object.entries(ta)) {
    if (key.startsWith('__')) continue;
    for (const sfx of SUFFIXES) {
      if (key.endsWith(sfx)) {
        const col = key.slice(0, -sfx.length);
        if (col === missingCol) break; // skip filters for the col being fetched
        const op = sfx.slice(1);
        parts.push(`${col}=${op}.${encodeURIComponent(val)}`);
        break;
      }
    }
  }
  return parts.join('&');
}

async function handleScreener(request, env, url, ctx) {
  const SUPA_URL  = env.SUPABASE_URL;
  const SUPA_KEY  = env.SUPABASE_SERVICE_KEY || env.SUPABASE_ANON_KEY; // service key for upsert
  const POLY_KEY  = env.POLYGON_KEY;

  const rest = url.pathname.slice('/api/screener/'.length);

  // ── /api/screener/strategies ─────────────────────────────────────
  if (rest === 'strategies') {
    const grouped = {};
    for (const [id, s] of Object.entries(SCREENER_STRATEGIES)) {
      if (!grouped[s.group]) grouped[s.group] = [];
      grouped[s.group].push({ id, name: s.name });
    }
    return jsonResp({ groups: grouped });
  }

  // ── /api/screener/run ─────────────────────────────────────────────
  if (rest === 'run') {
    const stratId  = url.searchParams.get('strategy');
    const universe = url.searchParams.get('type') || 'stocks';

    if (!stratId || !SCREENER_STRATEGIES[stratId]) {
      return errorResp('Unknown or missing strategy', 400);
    }

    // Route through Durable Object — single-flight coordinator.
    // 100 concurrent cold requests = 1 Supabase query, 99 await the same
    // promise. Warm requests hit DO in-memory cache at ~1ms.
    const doId   = env.SCREENER_DO.idFromName(`${stratId}:${universe}`);
    const doStub = env.SCREENER_DO.get(doId);
    return doStub.fetch(
      new Request(`https://screener-do/run?strategy=${stratId}&type=${universe}`)
    );
  }

  return errorResp('Unknown screener route', 404);
}

// ═══════════════════════════════════════════════════════════════════
// DASHBOARD ROUTES  — /api/dashboard/*
// Serves v.html's four internal API calls without exposing Supabase
// keys or Polygon key to the browser.
// ═══════════════════════════════════════════════════════════════════

// ── Low-level Supabase REST fetch ────────────────────────────────
async function supaFetch(supaUrl, supaKey, table, qParams) {
  if (!supaUrl || !supaKey) return null;
  try {
    const r = await fetch(`${supaUrl}/rest/v1/${table}?${qParams}`, {
      headers: {
        apikey: supaKey,
        Authorization: `Bearer ${supaKey}`,
        Accept: 'application/json',
      },
    });
    if (!r.ok) return null;
    return r.json();
  } catch { return null; }
}

// ── Signal computation from TA values ───────────────────────────
function computeSignal(ta, price) {
  const indicators = [];

  // RSI vs 50
  if (ta.rsi != null) {
    const bull = ta.rsi > 50;
    indicators.push({ bull, label: `RSI ${ta.rsi.toFixed(0)} ${bull ? 'above' : 'below'} 50` });
  }
  // Price vs 50-day SMA
  if (ta.sma50 != null && price != null) {
    const bull = price > ta.sma50;
    indicators.push({ bull, label: bull ? 'Price above 50-day SMA' : 'Price below 50-day SMA' });
  }
  // Price vs 200-day SMA
  if (ta.sma200 != null && price != null) {
    const bull = price > ta.sma200;
    indicators.push({ bull, label: bull ? 'Above 200-day moving average' : 'Below 200-day moving average' });
  }
  // MACD histogram
  if (ta.macd_h != null) {
    const bull = ta.macd_h > 0;
    indicators.push({ bull, label: bull ? 'MACD momentum positive' : 'MACD momentum negative' });
  }
  // 5-day momentum
  if (ta.mom5 != null) {
    const bull = ta.mom5 > 0;
    indicators.push({ bull, label: bull ? '5-day momentum rising' : '5-day momentum falling' });
  }

  const outOf = Math.min(indicators.length, 5);
  if (outOf === 0) return { bias: 'Neutral', confluence: 0, outOf: 5, factors: [] };

  const bullCount = indicators.filter(i => i.bull).length;
  const bearCount = outOf - bullCount;

  let bias, confluence;
  if (bullCount > bearCount) {
    bias = 'Bullish'; confluence = bullCount;
    // Bullish factors first so i < confluence renders them as "fired"
    indicators.sort((a, b) => (b.bull ? 1 : 0) - (a.bull ? 1 : 0));
  } else if (bearCount > bullCount) {
    bias = 'Bearish'; confluence = bearCount;
    // Bearish factors first
    indicators.sort((a, b) => (a.bull ? 1 : 0) - (b.bull ? 1 : 0));
  } else {
    bias = 'Neutral'; confluence = bullCount;
  }

  return {
    bias,
    confluence,
    outOf,
    factors: indicators.slice(0, 5).map(i => i.label),
  };
}

// ── Router ───────────────────────────────────────────────────────
async function handleDashboard(request, env, url) {
  const SUPA_URL = env.SUPABASE_URL;
  const SUPA_KEY = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY;
  const POLY_KEY = env.POLYGON_KEY;

  // Strip prefix, split into segments
  const rest = url.pathname.slice('/api/dashboard/'.length); // e.g. "ticker/AAPL"
  const seg  = rest.split('/');                               // ["ticker","AAPL"]

  // ── /api/dashboard/ticker/{sym} ──────────────────────────────
  if (seg[0] === 'ticker' && seg[1]) {
    const sym = decodeURIComponent(seg[1]).toUpperCase();

    const [taRows, qRows] = await Promise.all([
      supaFetch(SUPA_URL, SUPA_KEY, 'ta_cache',
        `ticker=eq.${encodeURIComponent(sym)}&order=trading_date.desc&limit=1`),
      supaFetch(SUPA_URL, SUPA_KEY, 'quote_cache',
        `symbol=eq.${encodeURIComponent(sym)}&limit=1`),
    ]);

    const ta = (taRows && taRows[0]) || {};
    const q  = (qRows  && qRows[0])  || {};
    const price = q.last_price ?? ta.price ?? null;

    // Polygon news (best-effort; only rendered for admin user)
    let news = [];
    if (POLY_KEY) {
      try {
        const nr = await fetch(
          `https://api.polygon.io/v2/reference/news?ticker=${encodeURIComponent(sym)}&limit=5&apiKey=${POLY_KEY}`,
          { headers: { 'User-Agent': 'StockVizor/1.0' } }
        );
        if (nr.ok) {
          const nj = await nr.json();
          news = (nj.results || []).map(n => ({
            headline:     n.title,
            publisher:    n.publisher?.name || 'News',
            published_at: n.published_utc,
            sentiment:    (n.insights || []).find(ins => ins.ticker === sym)?.sentiment || 'neutral',
          }));
        }
      } catch { /* non-fatal */ }
    }

    const signal = computeSignal({
      rsi:    ta.rsi    ?? null,
      sma50:  ta.sma50  ?? null,
      sma200: ta.sma200 ?? null,
      macd_h: ta.macd_h ?? null,
      mom5:   ta.mom5   ?? null,
    }, price);

    return jsonResp({
      symbol:     sym,
      price,
      change_abs: q.change_abs ?? null,
      change_pct: q.change_pct ?? null,
      sma20:      null,               // not stored in ta_cache; v.html computes from bars if needed
      sma50:      ta.sma50   ?? null,
      sma200:     ta.sma200  ?? null,
      rsi:        ta.rsi     ?? null,
      macd_h:     ta.macd_h  ?? null,
      adx14:      ta.adx14   ?? null,
      stoch_k:    ta.stoch_k ?? null,
      mom5:       ta.mom5    ?? null,
      pivot_s1:   ta.pivot_s1 ?? null,
      pivot_s2:   ta.pivot_s2 ?? null,
      pivot_r1:   ta.pivot_r1 ?? null,
      pivot_r2:   ta.pivot_r2 ?? null,
      target1:    ta.tg1     ?? null,
      target2:    ta.tg2     ?? null,
      signal,
      news,
    });
  }

  // ── /api/dashboard/quotes?tickers=A,B,... ───────────────────
  if (seg[0] === 'quotes') {
    const tickers = (url.searchParams.get('tickers') || '')
      .split(',').map(t => t.trim().toUpperCase()).filter(Boolean);
    if (!tickers.length) return jsonResp({});

    const rows = await supaFetch(SUPA_URL, SUPA_KEY, 'quote_cache',
      `symbol=in.(${tickers.join(',')})&select=symbol,last_price,change_abs,change_pct`);

    const out = {};
    for (const r of (rows || [])) {
      const pct = r.change_pct ?? 0;
      out[r.symbol] = {
        price:  r.last_price  != null ? r.last_price.toFixed(2)                                        : '—',
        change: r.change_abs  != null ? (r.change_abs >= 0 ? '+' : '') + r.change_abs.toFixed(2)       : '—',
        pct:    r.change_pct  != null ? (r.change_pct >= 0 ? '+' : '') + r.change_pct.toFixed(2) + '%' : '—',
        dir:    pct >= 0 ? 'bull' : 'bear',
      };
    }
    return jsonResp(out);
  }

  // ── /api/dashboard/sparklines?tickers=A,B&days=10 ───────────
  if (seg[0] === 'sparklines') {
    const tickers = (url.searchParams.get('tickers') || '')
      .split(',').map(t => t.trim().toUpperCase()).filter(Boolean);
    const days = Math.min(30, Math.max(2, parseInt(url.searchParams.get('days') || '10', 10)));

    if (!tickers.length || !POLY_KEY) return jsonResp({});

    // Use 2× calendar days to ensure we cover weekends/holidays
    const toDate   = new Date();
    const fromDate = new Date(toDate);
    fromDate.setDate(fromDate.getDate() - days * 2);
    const from = fromDate.toISOString().slice(0, 10);
    const to   = toDate.toISOString().slice(0, 10);

    const results = await Promise.all(tickers.map(async sym => {
      try {
        const r = await fetch(
          `https://api.polygon.io/v2/aggs/ticker/${encodeURIComponent(sym)}/range/1/day/${from}/${to}` +
          `?adjusted=true&sort=asc&limit=${days + 10}&apiKey=${POLY_KEY}`,
          { headers: { 'User-Agent': 'StockVizor/1.0' } }
        );
        if (!r.ok) return [sym, null];
        const j = await r.json();
        const closes = (j.results || []).slice(-days).map(b => b.c);
        return [sym, closes.length ? closes : null];
      } catch { return [sym, null]; }
    }));

    const out = {};
    for (const [sym, closes] of results) {
      if (closes) out[sym] = closes;
    }
    return jsonResp(out);
  }

  // ── /api/dashboard/index ─────────────────────────────────────
  if (seg[0] === 'index') {
    // SPY, QQQ, DIA, IWM, GLD are in quote_cache (from quote-fan-out)
    const CACHED_SYMS = ['SPY', 'QQQ', 'DIA', 'IWM', 'GLD'];
    const rows = await supaFetch(SUPA_URL, SUPA_KEY, 'quote_cache',
      `symbol=in.(${CACHED_SYMS.join(',')})&select=symbol,last_price,change_pct`);

    const out = {};
    for (const r of (rows || [])) {
      const pct = r.change_pct ?? 0;
      out[r.symbol] = {
        price: r.last_price != null ? r.last_price.toFixed(2)                                         : '—',
        pct:   r.change_pct != null ? (r.change_pct >= 0 ? '+' : '') + r.change_pct.toFixed(2) + '%' : '—',
        dir:   pct >= 0 ? 'bull' : 'bear',
      };
    }

    // VIX from Polygon snapshot (best-effort — not in quote_cache)
    if (POLY_KEY) {
      try {
        const r = await fetch(
          `https://api.polygon.io/v2/snapshot/locale/us/markets/stocks/tickers?tickers=VIX&apiKey=${POLY_KEY}`,
          { headers: { 'User-Agent': 'StockVizor/1.0' } }
        );
        if (r.ok) {
          const j = await r.json();
          const vix = (j.tickers || []).find(t => t.ticker === 'VIX');
          if (vix) {
            const day  = vix.day     || {};
            const prev = vix.prevDay || {};
            const lp   = (day.c || 0) > 0 ? day.c : (prev.c || null);
            const cp   = vix.todaysChangePerc ?? null;
            if (lp) {
              out['VIX'] = {
                price: lp.toFixed(2),
                pct:   cp != null ? (cp >= 0 ? '+' : '') + cp.toFixed(2) + '%' : '—',
                dir:   (cp ?? 0) >= 0 ? 'bull' : 'bear',
              };
            }
          }
        }
      } catch { /* non-fatal */ }
    }

    return jsonResp(out);
  }

  return errorResp('Unknown dashboard route', 404);
}

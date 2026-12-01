/*!
 * sv-helpers.js — StockVizor shared helper bundle
 * Concatenation of: auth-tier.js · sv-header.js · sv-footer.js
 *
 * Single blocking script so the browser makes one request instead of three.
 * Cached across pages — download once, reuse on every page navigation.
 *
 * To rebuild after editing any source file:
 *   cat auth-tier.js sv-header.js sv-footer.js > sv-helpers.js  (then strip duplicate font injection)
 */

/* ─────────────────────────────────────────────────────────────────────────────
 * auth-tier.js
 * ────────────────────────────────────────────────────────────────────────── */

(function (global) {
  'use strict';

  async function loadTierFeatures(_sb, tierId) {
    if (!_sb || !tierId) return { features: {}, limits: {} };
    try {
      const { data, error } = await _sb
        .from('subscription_tiers')
        .select('features, limits')
        .eq('id', tierId)
        .single();
      if (error) {
        console.warn('[auth-tier] load err:', error.message);
        return { features: {}, limits: {} };
      }
      return { features: data?.features || {}, limits: data?.limits || {} };
    } catch (e) {
      console.warn('[auth-tier] load exception:', e);
      return { features: {}, limits: {} };
    }
  }

  function hasFeature(features, key) {
    if (!features || !key) return false;
    if (features[key] === true) return true;
    const parts = key.split('.');
    let v = features;
    for (const p of parts) {
      if (v == null || typeof v !== 'object') return false;
      v = v[p];
    }
    return v === true;
  }

  function getLimit(limits, key) {
    if (!limits || !key) return 0;
    return limits[key] ?? 0;
  }

  function hasTF(features, tf) {
    const allowed = features?.timeframes;
    if (!allowed || !Array.isArray(allowed)) return true;
    return allowed.includes(String(tf));
  }

  function showUpgradePrompt(featureLabel, currentTier) {
    const existing = document.getElementById('svUpgradePrompt');
    if (existing) existing.remove();
    let targetTier = 'Premium', targetColor = '#8b5cf6';
    const m = document.createElement('div');
    m.id = 'svUpgradePrompt';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.75);z-index:9999;display:flex;align-items:center;justify-content:center;font-family:system-ui,Segoe UI,sans-serif;';
    m.innerHTML = `
      <div style="background:#0e1525;border:1px solid #1e2d45;border-radius:10px;padding:28px;max-width:400px;width:90%;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,0.6);">
        <div style="font-size:32px;margin-bottom:12px;">🔒</div>
        <div style="font-size:17px;font-weight:700;color:#e2e8f0;margin-bottom:8px;">${featureLabel} is a ${targetTier} feature</div>
        <div style="font-size:13px;color:#9ab0c4;margin-bottom:18px;line-height:1.5;">Upgrade your subscription to unlock this feature.</div>
        <button id="svUpgradeBtn" style="width:100%;padding:11px;border:none;border-radius:6px;background:${targetColor};color:#fff;font-size:13px;font-weight:700;cursor:pointer;margin-bottom:8px;">Upgrade to ${targetTier}</button>
        <button id="svUpgradeCancel" style="width:100%;padding:8px;border:1px solid #2d3d5a;background:transparent;color:#9ab0c4;font-size:12px;cursor:pointer;border-radius:6px;">Maybe Later</button>
      </div>`;
    document.body.appendChild(m);
    document.getElementById('svUpgradeBtn').addEventListener('click', function () {
      alert('Contact info@stockvizor.com to upgrade your subscription.');
      m.remove();
    });
    document.getElementById('svUpgradeCancel').addEventListener('click', function () { m.remove(); });
  }

  function requireTier(features, currentTier, key, label) {
    if (hasFeature(features, key)) return true;
    showUpgradePrompt(label || key, currentTier);
    return false;
  }

  function tierLabel(tier) {
    if (tier === 'premium') return '◆ Premium';
    if (tier === 'pro') return '✦ Pro';
    return 'Free';
  }
  function tierColor(tier) {
    if (tier === 'premium') return '#8b5cf6';
    if (tier === 'pro') return '#3b82f6';
    return '#9ab0c4';
  }

  var _STS  = 'sv_ts';
  var _IDLE = 1200000;
  function _sTouch() {
    var n = Date.now(), t = +localStorage.getItem(_STS) || 0;
    if (n - t > 30000) try { localStorage.setItem(_STS, n); } catch(e) {}
  }
  function _sExpired() {
    var t = +localStorage.getItem(_STS) || 0;
    return t > 0 && (Date.now() - t) > _IDLE;
  }
  function _sClear() {
    ['sv_uid','sv_email','sv_consent_ok','sv_tier','sv_ts'].forEach(function(k) {
      try { localStorage.removeItem(k); } catch(e) {}
    });
  }
  function stGuard(sb) {
    if (_sExpired()) {
      _sClear();
      if (sb) try { sb.auth.signOut(); } catch(e) {}
      window.location.replace('/');
      return false;
    }
    _sTouch();
    setInterval(function() {
      if (_sExpired()) {
        _sClear();
        if (sb) try { sb.auth.signOut(); } catch(e) {}
        window.location.replace('/');
      }
    }, 60000);
    ['click','keydown','scroll','touchstart'].forEach(function(ev) {
      document.addEventListener(ev, _sTouch, { passive: true, capture: true });
    });
    return true;
  }

  global.SVTier = { loadTierFeatures, hasFeature, hasTF, getLimit, requireTier, showUpgradePrompt, tierLabel, tierColor, stGuard };
})(window);

/* ─────────────────────────────────────────────────────────────────────────────
 * sv-header.js
 * ────────────────────────────────────────────────────────────────────────── */

(function (G) {
  'use strict';

  var TIER = {
    admin:   { label:'Admin',   icon:'admin_panel_settings', color:'#F59E0B', border:'rgba(245,158,11,.4)'   },
    premium: { label:'Premium', icon:'workspace_premium',    color:'#A78BFA', border:'rgba(167,139,250,.4)'  },
    pro:     { label:'Pro',     icon:'bolt',                 color:'#38BDF8', border:'rgba(56,189,248,.4)'   },
    free:    { label:'Free',    icon:'',                     color:'#64748B', border:'rgba(100,116,139,.35)' },
  };

  var DEFAULT_TAPE = [
    'AAPL','MSFT','NVDA','AMZN','GOOGL','META','TSLA','JPM','V','UNH',
    'XOM','JNJ','WMT','MA','HD','CVX','ORCL','NFLX','ADBE','CRM',
    'AMD','INTC','DIS','BAC','KO','PFE','GS','AVGO','QCOM','IBM'
  ];

  var IDX_SYMS = ['SPY','QQQ','DIA','IWM','VIX','GLD','TNX'];
  var _db = [];
  var _cfg = {};

  var CSS = [
    '#sv-hdr,#sv-hdr *{box-sizing:border-box;margin:0;-webkit-font-smoothing:antialiased}',
    '@keyframes svh-flip{from{transform:rotateY(0)}to{transform:rotateY(360deg)}}',
    '@keyframes svh-tape{from{transform:translateX(0)}to{transform:translateX(-50%)}}',
    '@keyframes svh-pulse{0%,100%{opacity:1}50%{opacity:.25}}',
    '#sv-hdr{position:fixed;top:0;left:0;right:0;z-index:9000;font-family:Inter,system-ui,sans-serif;font-size:13px;}',
    '#svh-nav{height:56px;background:rgba(6,9,18,.96);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid #1E2A42;display:flex;align-items:center;padding:0 24px;}',
    '#svh-nav-inner{display:flex;align-items:center;justify-content:space-between;width:100%;max-width:1440px;margin:0 auto;}',
    '.svh-left{display:flex;align-items:center;gap:32px;}',
    '.svh-right{display:flex;align-items:center;gap:12px;}',
    '.svh-logo-wrap{perspective:160px;width:32px;height:32px;flex-shrink:0;}',
    '.svh-logo-inner{width:32px;height:32px;position:relative;transform-style:preserve-3d;animation:svh-flip 6s ease-in-out infinite;}',
    '.svh-logo-face{position:absolute;inset:0;backface-visibility:hidden;border-radius:8px;overflow:hidden;}',
    '.svh-logo-back{transform:rotateY(180deg);}',
    '@media(prefers-reduced-motion:reduce){.svh-logo-inner{animation:none}}',
    '.svh-brand{display:flex;align-items:center;gap:8px;text-decoration:none;flex-shrink:0;}',
    '.svh-brand-name{font-weight:800;font-size:16px;letter-spacing:-.4px;line-height:1;}',
    '.svh-brand-s{color:#16A34A;}.svh-brand-v{color:#DC2626;}',
    '.svh-links{display:flex;align-items:center;gap:4px;}',
    '.svh-link{font-size:13px;font-weight:400;color:#94A3B8;font-family:Inter,system-ui,sans-serif;padding:4px 12px;border-radius:6px;cursor:pointer;text-decoration:none;border:none;background:transparent;line-height:1.4;transition:color .15s,background .15s;white-space:nowrap;display:inline-block;}',
    '.svh-link:hover{color:#F5F5F4;background:rgba(255,255,255,.06);}',
    '.svh-link.svh-active{color:#14B8A6;border-bottom:2px solid #14B8A6;border-radius:6px 6px 0 0;padding-bottom:4px;}',
    '.svh-srch-wrap{position:relative;display:flex;align-items:center;}',
    '.svh-srch-ico{position:absolute;left:8px;font-family:"Material Symbols Outlined";font-size:15px;font-style:normal;line-height:1;color:#64748B;pointer-events:none;user-select:none;font-weight:400;font-variation-settings:"FILL" 0,"wght" 400;}',
    '#svh-search{font-family:Inter,system-ui,sans-serif;font-size:14px;background:#1a211f;border:1px solid #1E2A42;border-radius:6px;padding:6px 12px 6px 32px;color:#F5F5F4;outline:none;width:192px;transition:border-color .15s,width .2s;}',
    '#svh-search:focus{border-color:#2D3F5F;width:220px;}',
    '#svh-search::placeholder{color:#4A5568;}',
    '#svh-drop{position:absolute;top:calc(100% + 4px);left:0;min-width:260px;background:#0A1018;border:1px solid #1E2A42;border-radius:6px;box-shadow:0 12px 40px rgba(0,0,0,.7);max-height:240px;overflow-y:auto;z-index:9100;display:none;}',
    '.svh-sugg{padding:8px 12px;cursor:pointer;border-bottom:1px solid #1E2A42;display:grid;grid-template-columns:56px 1fr;gap:4px;align-items:center;transition:background .1s;}',
    '.svh-sugg:last-child{border-bottom:none;}',
    '.svh-sugg:hover{background:rgba(255,255,255,.04);}',
    '.svh-sugg-t{font-family:"JetBrains Mono",monospace;font-weight:700;font-size:11px;color:#F5F5F4;}',
    '.svh-sugg-n{font-size:10px;color:#64748B;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    '#svh-mkt{display:flex;align-items:center;gap:6px;border:1px solid #1E2A42;border-radius:6px;padding:4px 8px;font-family:"JetBrains Mono",monospace;font-size:12px;color:#94A3B8;white-space:nowrap;flex-shrink:0;}',
    '#svh-mkt-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0;background:#4B5563;}',
    '#svh-mkt-dot.open{background:#14B8A6;animation:svh-pulse 2s infinite;box-shadow:0 0 6px #14B8A6;}',
    '#svh-mkt-dot.pre,#svh-mkt-dot.after{background:#F59E0B;animation:svh-pulse 2s infinite;box-shadow:0 0 6px #F59E0B;}',
    '#svh-tier{font-size:12px;font-weight:600;letter-spacing:normal;padding:4px 10px;border-radius:6px;border:1px solid;cursor:pointer;display:none;align-items:center;gap:5px;flex-shrink:0;font-family:Inter,system-ui,sans-serif;background:transparent;}',
    '#svh-tier .svh-tier-ico{font-family:"Material Symbols Outlined";font-size:14px;font-style:normal;line-height:1;font-weight:400;user-select:none;font-variation-settings:"FILL" 0,"wght" 400;}',
    '#svh-signout{background:transparent;border:none;cursor:pointer;padding:6px;border-radius:6px;color:#64748B;display:flex;align-items:center;justify-content:center;transition:color .15s,background .15s;}',
    '#svh-signout:hover{color:#F5F5F4;background:rgba(255,255,255,.06);}',
    '#svh-signout .svh-ms{font-family:"Material Symbols Outlined";font-size:18px;font-style:normal;line-height:1;user-select:none;}',
    '#svh-avatar{width:32px;height:32px;border-radius:50%;flex-shrink:0;background:#0B1221;border:1.5px solid rgba(255,255,255,.13);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;cursor:pointer;user-select:none;font-family:"JetBrains Mono",Inter,system-ui,sans-serif;letter-spacing:-.5px;}',
    '#svh-avatar .av-i1{color:#16A34A;}',
    '#svh-avatar .av-i2{color:#DC2626;}',
    '#svh-tape{height:30px;background:#060912;border-bottom:1px solid #1E2A42;overflow:hidden;position:relative;}',
    '#svh-tape-track{display:inline-flex;align-items:center;white-space:nowrap;height:30px;animation:svh-tape 38s linear infinite;will-change:transform;}',
    '#svh-tape-track:hover{animation-play-state:paused;}',
    '.svh-tape-item{display:inline-flex;align-items:center;gap:6px;padding:0 20px;height:30px;border-right:1px solid #1A2334;cursor:default;}',
    '.svh-ti-sym{font-family:"JetBrains Mono",monospace;font-weight:700;color:#F5F5F4;font-size:11px;}',
    '.svh-ti-px{font-family:"JetBrains Mono",monospace;color:#94A3B8;font-size:11px;}',
    '.svh-ti-chg{font-family:"JetBrains Mono",monospace;font-size:10px;}',
    '.svh-up{color:#14B8A6;}.svh-dn{color:#F43F5E;}',
    '#svh-idx{background:#060912;border-bottom:1px solid #1E2A42;display:flex;align-items:center;}',
    '#svh-idx-inner{max-width:1440px;margin:0 auto;padding:8px 24px;display:flex;align-items:center;gap:24px;overflow-x:auto;width:100%;}',
    '#svh-idx-inner::-webkit-scrollbar{height:0;}',
    '.svh-idx-item{display:flex;align-items:center;gap:5px;white-space:nowrap;flex-shrink:0;}',
    '.svh-idx-sym{font-size:11px;color:#64748B;font-weight:600;font-family:Inter,system-ui,sans-serif;}',
    '.svh-idx-px{font-family:"JetBrains Mono",monospace;font-size:12px;color:#F5F5F4;}',
    '.svh-idx-chg{font-family:"JetBrains Mono",monospace;font-size:12px;}',
    '.svh-idx-delay{margin-left:auto;font-size:9px;color:#2D3748;white-space:nowrap;flex-shrink:0;}',
  ].join('');

  function buildHTML(activeTab) {
    var R = window.__SV_ROUTES || {};
    var tabs = [
      { id:'dashboard', label:'Dashboard',  href: R.dash     || '/v'       },
      { id:'screener',  label:'Screener',   href: R.screener || '/s'       },
      { id:'charts',    label:'Charts',     href: R.charts   || '/charts'  },
      { id:'rotation',  label:'Rotation',   href: R.rotation || '/r'       },
      { id:'backtest',  label:'Backtest', href: R.backtest || '/backtest'},
      { id:'research',  label:'Research',   href:'/research'               },
    ];
    var links = tabs.map(function(t) {
      var cls = 'svh-link' + (t.id === activeTab ? ' svh-active' : '');
      return '<a class="' + cls + '" href="' + t.href + '">' + t.label + '</a>';
    }).join('');
    var idxItems = IDX_SYMS.map(function(s) {
      return '<span class="svh-idx-item">' +
        '<span class="svh-idx-sym">' + s + '</span>' +
        '<span class="svh-idx-px" id="svh-ip-' + s + '">—</span>' +
        '<span class="svh-idx-chg" id="svh-ic-' + s + '">—</span>' +
      '</span>';
    }).join('');
    return (
      '<nav id="svh-nav"><div id="svh-nav-inner"><div class="svh-left">' +
        '<a href="/" class="svh-brand"><div class="svh-logo-wrap"><div class="svh-logo-inner">' +
          '<div class="svh-logo-face"><img src="/logo-icon.png" alt="SV" style="width:32px;height:32px;display:block;"></div>' +
          '<div class="svh-logo-face svh-logo-back"><img src="/logo-icon.png" alt="" style="width:32px;height:32px;display:block;"></div>' +
        '</div></div>' +
        '<span class="svh-brand-name"><span class="svh-brand-s">Stock</span><span class="svh-brand-v">Vizor</span></span></a>' +
        '<div class="svh-links">' + links + '</div></div>' +
        '<div class="svh-right">' +
          '<div class="svh-srch-wrap"><span class="svh-srch-ico">search</span>' +
            '<input id="svh-search" type="text" placeholder="Search ticker…" autocomplete="off" spellcheck="false"/>' +
            '<div id="svh-drop"></div></div>' +
          '<div id="svh-mkt"><span id="svh-mkt-dot"></span><span id="svh-mkt-lbl">—</span><span id="svh-clock" style="color:#F5F5F4">—</span></div>' +
          '<span id="svh-tier">—</span>' +
          '<button id="svh-signout" title="Sign out"><span class="svh-ms">logout</span></button>' +
          '<div id="svh-avatar">—</div>' +
        '</div>' +
      '</div></nav>' +
      '<div id="svh-tape"><div id="svh-tape-track"><span style="color:#374151;font-size:10px;padding:0 24px;line-height:30px;">Loading…</span></div></div>' +
      '<div id="svh-idx"><div id="svh-idx-inner">' + idxItems + '<span class="svh-idx-delay">Delayed · 15 min</span></div></div>'
    );
  }

  function tickClock() {
    var clk = document.getElementById('svh-clock');
    var dot = document.getElementById('svh-mkt-dot');
    var lbl = document.getElementById('svh-mkt-lbl');
    if (!clk) return;
    var now = new Date();
    var et  = new Date(now.toLocaleString('en-US', { timeZone:'America/New_York' }));
    var hh  = String(et.getHours()).padStart(2,'0');
    var mm  = String(et.getMinutes()).padStart(2,'0');
    var ss  = String(et.getSeconds()).padStart(2,'0');
    clk.textContent = hh + ':' + mm + ':' + ss + ' ET';
    var day  = et.getDay(), mins = et.getHours() * 60 + et.getMinutes();
    var state = 'closed';
    if (day > 0 && day < 6) {
      if (mins >= 570 && mins < 960)       state = 'open';
      else if (mins >= 240 && mins < 570)  state = 'pre';
      else if (mins >= 960 && mins < 1200) state = 'after';
    }
    var labels = { open:'Market Open', pre:'Pre-Market', after:'After Hours', closed:'Market Closed' };
    if (dot) dot.className = state;
    if (lbl) lbl.textContent = labels[state] || '—';
  }

  function loadIndex() {
    fetch('/api/dashboard/index').then(function(r) {
      if (!r.ok) throw new Error();
      return r.json();
    }).then(function(data) {
      Object.keys(data).forEach(function(sym) {
        var q  = data[sym];
        var pEl = document.getElementById('svh-ip-' + sym);
        var cEl = document.getElementById('svh-ic-' + sym);
        if (pEl) pEl.textContent = q.price;
        if (cEl) { cEl.textContent = q.pct; cEl.className = 'svh-idx-chg ' + (q.dir === 'bull' ? 'svh-up' : 'svh-dn'); }
      });
    }).catch(function() {});
  }

  function loadTape(tickers) {
    var syms = (tickers && tickers.length ? tickers : DEFAULT_TAPE).slice(0, 40);
    fetch('/api/dashboard/quotes?tickers=' + syms.join(',')).then(function(r) {
      if (!r.ok) throw new Error();
      return r.json();
    }).then(function(data) {
      var html = syms.map(function(sym) {
        var q = data[sym];
        if (!q) return '';
        var cls   = q.dir === 'bull' ? 'svh-up' : 'svh-dn';
        var arrow = q.dir === 'bull' ? '▲' : '▼';
        return '<span class="svh-tape-item"><span class="svh-ti-sym">' + sym + '</span>' +
          '<span class="svh-ti-px">' + q.price + '</span>' +
          '<span class="svh-ti-chg ' + cls + '">' + arrow + q.pct + '</span></span>';
      }).filter(Boolean).join('');
      if (!html) return;
      var track = document.getElementById('svh-tape-track');
      if (track) track.innerHTML = html + html;
    }).catch(function() {});
  }

  function initSearch() {
    var inp  = document.getElementById('svh-search');
    var drop = document.getElementById('svh-drop');
    if (!inp || !drop) return;
    inp.addEventListener('input', function() {
      var q = inp.value.trim().toUpperCase();
      drop.style.display = 'none';
      if (!q) return;
      var matches;
      if (_db.length) {
        matches = _db
          .filter(function(r) { return r.t.startsWith(q) || r.n.toUpperCase().indexOf(q) !== -1; })
          .map(function(r) { return { r: r, rank: r.t === q ? 0 : r.t.startsWith(q) ? 1 : 2 }; })
          .sort(function(a, b) { return a.rank - b.rank || a.r.t.localeCompare(b.r.t); })
          .slice(0, 8).map(function(x) { return x.r; });
      } else {
        matches = [{ t: q, n: 'Search for ' + q }];
      }
      if (!matches.length) return;
      drop.innerHTML = matches.map(function(r) {
        return '<div class="svh-sugg" data-t="' + r.t + '"><span class="svh-sugg-t">' + r.t + '</span><span class="svh-sugg-n">' + r.n + '</span></div>';
      }).join('');
      drop.style.display = 'block';
      drop.querySelectorAll('.svh-sugg').forEach(function(el) {
        el.addEventListener('click', function() { inp.value = ''; drop.style.display = 'none'; handleSelect(el.dataset.t); });
      });
    });
    inp.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' && inp.value.trim()) {
        var sym = inp.value.trim().toUpperCase();
        inp.value = ''; drop.style.display = 'none';
        handleSelect(sym);
      }
      if (e.key === 'Escape') { inp.value = ''; drop.style.display = 'none'; }
    });
    document.addEventListener('click', function(e) {
      if (!inp.contains(e.target) && !drop.contains(e.target)) drop.style.display = 'none';
    }, true);
  }

  function handleSelect(sym) {
    if (_cfg.onTickerSelect) _cfg.onTickerSelect(sym);
    else window.location.href = '/v?ticker=' + encodeURIComponent(sym);
  }

  var SVHeader = {
    mount: function(cfg) {
      cfg = cfg || {};
      _cfg = cfg;
      var mount = document.getElementById('sv-hdr');
      if (!mount) { console.warn('[SVHeader] no #sv-hdr element'); return this; }
      // Fonts already loaded by the page's <link> tag — no duplicate injection needed
      if (!document.getElementById('svh-css')) {
        var s = document.createElement('style');
        s.id = 'svh-css'; s.textContent = CSS;
        document.head.appendChild(s);
      }
      mount.innerHTML = buildHTML(cfg.activeTab || '');
      tickClock(); setInterval(tickClock, 1000);
      loadIndex(); setInterval(loadIndex, 5 * 60 * 1000);
      loadTape(cfg.tapeTickers || null);
      var soBtn = document.getElementById('svh-signout');
      if (soBtn) soBtn.addEventListener('click', function() { if (cfg.onSignOut) cfg.onSignOut(); else window.location.href = '/'; });
      var tierEl = document.getElementById('svh-tier');
      if (tierEl) tierEl.addEventListener('click', function() {
        if ((tierEl.dataset.tier || '').toLowerCase() === 'admin') { var route = window.__SV_ADMIN_ROUTE; if (route) window.open(route, '_blank'); }
      });
      initSearch();
      return this;
    },
    setUser: function(opts) {
      opts = opts || {};
      var tier     = (opts.tier || 'free').toLowerCase();
      var initials = opts.initials || (opts.email ? opts.email.slice(0,2).toUpperCase() : '??');
      var tc       = TIER[tier] || TIER.free;
      var tierEl   = document.getElementById('svh-tier');
      var avatarEl = document.getElementById('svh-avatar');
      if (tierEl) {
        var iconHtml = tc.icon ? '<span class="svh-tier-ico">' + tc.icon + '</span>' : '';
        tierEl.innerHTML = iconHtml + tc.label;
        tierEl.style.color = tc.color; tierEl.style.background = 'transparent';
        tierEl.style.borderColor = tc.border; tierEl.style.display = 'inline-flex';
        tierEl.dataset.tier = tier;
        if (tier === 'admin') tierEl.title = 'Open admin console';
      }
      if (avatarEl) {
        var i1 = initials.slice(0, 1), i2 = initials.slice(1, 2);
        avatarEl.innerHTML = '<span class="av-i1">' + i1 + '</span>' + (i2 ? '<span class="av-i2">' + i2 + '</span>' : '');
      }
      return this;
    },
    setTape:     function(tickers) { loadTape(tickers); return this; },
    setTickerDB: function(db)      { _db = db || [];    return this; },
  };

  G.SVHeader = SVHeader;
})(window);

/* ─────────────────────────────────────────────────────────────────────────────
 * sv-footer.js
 * ────────────────────────────────────────────────────────────────────────── */

(function (G) {
  'use strict';
  var CSS = [
    '#sv-ftr{position:fixed;bottom:0;left:0;right:0;height:36px;z-index:9000;background:#020406;border-top:1px solid rgba(20,184,166,.18);display:flex;align-items:center;padding:0 22px;font-family:"Inter",system-ui,sans-serif;font-size:10px;color:rgba(100,116,139,.7);flex-shrink:0;}',
    '#sv-ftr::before{content:"";position:absolute;top:0;left:0;right:0;height:1px;background:linear-gradient(90deg,transparent 0%,rgba(20,184,166,.35) 30%,rgba(56,189,248,.25) 70%,transparent 100%);}',
    '.svf-brand{font-size:10px;font-weight:800;letter-spacing:.14em;color:rgba(20,184,166,.55);text-transform:uppercase;flex-shrink:0;}',
    '.svf-sep{color:rgba(100,116,139,.35);margin:0 8px}',
    '.svf-disclaimer{flex:1;text-align:center;font-size:10px;color:rgba(100,116,139,.55);letter-spacing:.015em;}',
    '.svf-links{display:flex;gap:14px;flex-shrink:0}',
    '.svf-link{color:rgba(100,116,139,.55);text-decoration:none;font-size:10px;letter-spacing:.03em;transition:color .15s;}',
    '.svf-link:hover{color:rgba(20,184,166,.8)}',
  ].join('');
  function injectCSS() {
    if (document.getElementById('svf-css')) return;
    var s = document.createElement('style'); s.id = 'svf-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }
  function mount() {
    injectCSS();
    var old = document.getElementById('sv-ftr'); if (old) old.remove();
    var div = document.createElement('div'); div.id = 'sv-ftr';
    div.innerHTML = '<span class="svf-brand">StockVizor</span><span class="svf-sep">·</span>' +
      '<div class="svf-disclaimer">Not investment advice. Analysis is informational only.</div>' +
      '<nav class="svf-links"><a class="svf-link" href="/privacy" tabindex="-1">Privacy</a><a class="svf-link" href="/terms" tabindex="-1">Terms</a></nav>';
    document.body.appendChild(div);
  }
  G.SVFooter = { mount: mount };
})(window);

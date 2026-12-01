/*!
 * hint-engine.js — StockVizor Guided Hints System  v1.0
 *
 * Usage:
 *   1. Each page: <script src="/hint-engine.js"></script>
 *   2. Register flows: HintEngine.defineFlows(pageId, flows)
 *   3. Set default: HintEngine.setDefaultFlow(flowId)
 *   4. Tour button in header calls SVTour.start() automatically.
 *
 * Step shape:
 *   { target, msg, pos='auto', advance='button', advanceOn, onShow }
 *   advance: 'button' | 'click' | 'auto:ms'
 *   advanceOn: CSS selector (for advance='click', defaults to target)
 */
(function (G) {
  'use strict';

  var LS_KEY = 'sv_hints_enabled';

  /* ── State ─────────────────────────────────────────────────────────────── */
  var _flows   = {};
  var _default = null;
  var _cur     = null;   // { flowId, stepIdx }
  var _cleanup = null;   // fn to remove current step's advance listener

  /* ── DOM refs ─────────────────────────────────────────────────────────── */
  var _overlay, _spot, _pill, _built = false;

  /* ══════════════════════════════════════════════════════════════════════════
   * CSS
   * ══════════════════════════════════════════════════════════════════════════ */
  var CSS = [
    /* overlay — full screen, above everything */
    '@keyframes he-pulse{0%,100%{box-shadow:0 0 0 5px rgba(251,191,36,.9),0 0 0 9999px rgba(0,0,0,.58)}',
    '50%{box-shadow:0 0 0 9px rgba(251,191,36,.45),0 0 0 9999px rgba(0,0,0,.58)}}',

    '@keyframes he-pill-in{from{opacity:0;transform:translateY(-6px) scale(.97)}to{opacity:1;transform:none}}',
    '@keyframes he-finish{0%{opacity:0;transform:scale(.85)}60%{transform:scale(1.06)}100%{opacity:1;transform:scale(1)}}',

    '#he-overlay{position:fixed;inset:0;z-index:99800;pointer-events:none}',
    '#he-spot{',
      'position:fixed;border-radius:8px;pointer-events:none;',
      'animation:he-pulse 2s ease-in-out infinite;transition:all .25s ease;',
    '}',

    /* pill */
    '#he-pill{',
      'position:fixed;z-index:99900;width:290px;',
      'background:#0B1020;border:1px solid rgba(251,191,36,.35);border-radius:10px;',
      'box-shadow:0 16px 48px rgba(0,0,0,.8),0 0 0 1px rgba(251,191,36,.08);',
      'font-family:Inter,system-ui,sans-serif;font-size:13px;',
      'animation:he-pill-in .2s ease;transition:top .22s ease,left .22s ease;',
      'overflow:visible;',
    '}',
    /* arrow */
    '#he-pill::before{',
      'content:"";position:absolute;width:0;height:0;border:8px solid transparent;',
    '}',
    '#he-pill.arrow-bottom::before{',
      'border-top-color:rgba(251,191,36,.35);bottom:-17px;left:50%;transform:translateX(-50%);border-bottom:none;',
    '}',
    '#he-pill.arrow-top::before{',
      'border-bottom-color:rgba(251,191,36,.35);top:-17px;left:50%;transform:translateX(-50%);border-top:none;',
    '}',
    '#he-pill.arrow-right::before{',
      'border-left-color:rgba(251,191,36,.35);right:-17px;top:50%;transform:translateY(-50%);border-right:none;',
    '}',
    '#he-pill.arrow-left::before{',
      'border-right-color:rgba(251,191,36,.35);left:-17px;top:50%;transform:translateY(-50%);border-left:none;',
    '}',

    '.he-head{',
      'display:flex;align-items:center;gap:7px;',
      'padding:10px 14px 8px;border-bottom:1px solid rgba(255,255,255,.06);',
    '}',
    '.he-icon{font-size:15px;flex-shrink:0}',
    '.he-step{font-size:9px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#FBBF24;flex:1}',
    '.he-skip{background:transparent;border:none;font-size:9px;color:#3A5070;cursor:pointer;padding:0;',
      'font-family:inherit;letter-spacing:.04em;transition:color .15s}',
    '.he-skip:hover{color:#7A90AA}',

    '.he-body{padding:12px 14px;line-height:1.55;color:#C8D8E8;font-size:12.5px}',

    '.he-foot{',
      'display:flex;align-items:center;justify-content:space-between;',
      'padding:8px 14px 10px;border-top:1px solid rgba(255,255,255,.06);gap:8px;',
    '}',
    '.he-prev{',
      'background:transparent;border:1px solid rgba(255,255,255,.1);',
      'color:#5A7090;font-size:10px;font-weight:600;padding:5px 12px;border-radius:5px;',
      'cursor:pointer;font-family:inherit;transition:all .15s;',
    '}',
    '.he-prev:hover{border-color:rgba(255,255,255,.2);color:#8AA0BC}',
    '.he-prev:disabled{opacity:.3;cursor:default}',
    '.he-next{',
      'background:linear-gradient(135deg,#FBBF24,#F59E0B);color:#1a0f00;',
      'border:none;font-size:11px;font-weight:700;padding:6px 16px;border-radius:5px;',
      'cursor:pointer;font-family:inherit;letter-spacing:.01em;transition:opacity .15s;',
    '}',
    '.he-next:hover{opacity:.88}',

    /* finish banner */
    '#he-finish{',
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:99950;',
      'background:#0B1020;border:1px solid rgba(251,191,36,.5);border-radius:14px;',
      'padding:28px 36px;text-align:center;min-width:300px;',
      'box-shadow:0 24px 64px rgba(0,0,0,.9),0 0 0 1px rgba(251,191,36,.12);',
      'animation:he-finish .35s ease;font-family:Inter,system-ui,sans-serif;',
    '}',
    '#he-finish-icon{font-size:36px;margin-bottom:10px}',
    '#he-finish-msg{font-size:16px;font-weight:700;color:#FFF7EA;margin-bottom:6px;line-height:1.3}',
    '#he-finish-sub{font-size:12px;color:#7A90AA;margin-bottom:18px}',
    '#he-finish-ok{',
      'background:linear-gradient(135deg,#FBBF24,#F59E0B);color:#1a0f00;',
      'border:none;font-size:12px;font-weight:800;padding:9px 28px;border-radius:7px;',
      'cursor:pointer;font-family:inherit;',
    '}',

    /* hints-toggle floating button (used on pages without a settings panel) */
    '#he-float-toggle{',
      'position:fixed;bottom:24px;right:24px;z-index:99000;',
      'display:flex;align-items:center;gap:6px;',
      'background:#0B1020;border:1px solid rgba(251,191,36,.28);border-radius:999px;',
      'padding:7px 14px;cursor:pointer;font-family:Inter,system-ui,sans-serif;',
      'font-size:11px;font-weight:600;color:#FBBF24;',
      'box-shadow:0 4px 20px rgba(0,0,0,.5);transition:all .15s;',
      'user-select:none;',
    '}',
    '#he-float-toggle:hover{background:#111828;border-color:rgba(251,191,36,.5)}',
    '#he-float-toggle.off{color:#3A5070;border-color:rgba(255,255,255,.1)}',
    '#he-float-toggle .he-ft-dot{',
      'width:7px;height:7px;border-radius:50%;background:#FBBF24;flex-shrink:0;transition:background .15s;',
    '}',
    '#he-float-toggle.off .he-ft-dot{background:#2E4560}',
  ].join('');

  /* ══════════════════════════════════════════════════════════════════════════
   * Build DOM once
   * ══════════════════════════════════════════════════════════════════════════ */
  function _build() {
    if (_built) return;
    _built = true;

    // inject CSS
    var s = document.createElement('style');
    s.id = 'he-css';
    s.textContent = CSS;
    document.head.appendChild(s);

    // overlay (just a z-index shield — actual darkening done by spot's box-shadow)
    _overlay = document.createElement('div');
    _overlay.id = 'he-overlay';
    _overlay.style.display = 'none';
    document.body.appendChild(_overlay);

    // spotlight
    _spot = document.createElement('div');
    _spot.id = 'he-spot';
    _spot.style.display = 'none';
    document.body.appendChild(_spot);

    // pill
    _pill = document.createElement('div');
    _pill.id = 'he-pill';
    _pill.style.display = 'none';
    _pill.innerHTML =
      '<div class="he-head">' +
        '<span class="he-icon">💡</span>' +
        '<span class="he-step" id="he-step-lbl"></span>' +
        '<button class="he-skip" id="he-skip-btn">Skip hints</button>' +
      '</div>' +
      '<div class="he-body" id="he-body"></div>' +
      '<div class="he-foot">' +
        '<button class="he-prev" id="he-prev-btn">← Back</button>' +
        '<button class="he-next" id="he-next-btn">Got it →</button>' +
      '</div>';
    document.body.appendChild(_pill);

    document.getElementById('he-skip-btn').addEventListener('click', dismiss);
    document.getElementById('he-prev-btn').addEventListener('click', function() {
      if (_cur && _cur.stepIdx > 0) { _cur.stepIdx -= 2; advance(); }
    });
    document.getElementById('he-next-btn').addEventListener('click', advance);
  }

  /* ══════════════════════════════════════════════════════════════════════════
   * Resolve target element
   * ══════════════════════════════════════════════════════════════════════════ */
  function _resolveTarget(sel) {
    if (!sel) return null;
    try { return document.querySelector(sel); } catch (e) { return null; }
  }

  /* ══════════════════════════════════════════════════════════════════════════
   * Spotlight + pill positioning
   * ══════════════════════════════════════════════════════════════════════════ */
  function _positionAround(el, preferredPos) {
    var pad = 10;
    var vw  = window.innerWidth;
    var vh  = window.innerHeight;

    // Spotlight rect
    var r;
    if (el) {
      r = el.getBoundingClientRect();
      _spot.style.cssText = [
        'display:block',
        'top:'    + Math.max(0, r.top    - pad) + 'px',
        'left:'   + Math.max(0, r.left   - pad) + 'px',
        'width:'  + (r.width  + pad * 2) + 'px',
        'height:' + (r.height + pad * 2) + 'px',
      ].join(';');
    } else {
      _spot.style.display = 'none';
      r = { top: vh/2, left: vw/2, width: 0, height: 0, bottom: vh/2, right: vw/2 };
    }

    // Compute pill position
    var pw = 290, ph = 140; // pill approx size
    var pos = preferredPos || 'auto';
    if (pos === 'auto') {
      // Pick side with most space
      var spaceBottom = vh - r.bottom - pad;
      var spaceTop    = r.top - pad;
      var spaceRight  = vw - r.right - pad;
      var spaceLeft   = r.left - pad;
      var best = 'bottom';
      var maxSpace = spaceBottom;
      if (spaceTop    > maxSpace) { best = 'top';    maxSpace = spaceTop;    }
      if (spaceRight  > maxSpace) { best = 'right';  maxSpace = spaceRight;  }
      if (spaceLeft   > maxSpace) { best = 'left';                            }
      pos = best;
    }

    var pillLeft, pillTop;
    var arrowClass = 'arrow-bottom';

    if (pos === 'bottom') {
      pillTop  = r.bottom + pad + 12;
      pillLeft = r.left + r.width / 2 - pw / 2;
      arrowClass = 'arrow-top';
    } else if (pos === 'top') {
      pillTop  = r.top - pad - ph - 16;
      pillLeft = r.left + r.width / 2 - pw / 2;
      arrowClass = 'arrow-bottom';
    } else if (pos === 'right') {
      pillTop  = r.top + r.height / 2 - ph / 2;
      pillLeft = r.right + pad + 12;
      arrowClass = 'arrow-left';
    } else { // left
      pillTop  = r.top + r.height / 2 - ph / 2;
      pillLeft = r.left - pad - pw - 16;
      arrowClass = 'arrow-right';
    }

    // Clamp to viewport
    pillLeft = Math.max(12, Math.min(vw - pw - 12, pillLeft));
    pillTop  = Math.max(12, Math.min(vh - ph - 12, pillTop));

    _pill.className = arrowClass;
    _pill.style.cssText = 'display:block;top:' + pillTop + 'px;left:' + pillLeft + 'px;';
  }

  /* ══════════════════════════════════════════════════════════════════════════
   * Render a step
   * ══════════════════════════════════════════════════════════════════════════ */
  function _renderStep() {
    var flow  = _flows[_cur.flowId];
    if (!flow) { dismiss(); return; }
    var step  = flow[_cur.stepIdx];
    var total = flow.length;
    var idx   = _cur.stepIdx;

    _build();

    // Show overlay
    _overlay.style.display = 'block';

    // Populate pill
    document.getElementById('he-step-lbl').textContent = 'Step ' + (idx + 1) + ' of ' + total;
    document.getElementById('he-body').textContent      = step.msg;
    document.getElementById('he-prev-btn').disabled     = idx === 0;

    // Scroll target into view
    var el = _resolveTarget(step.target);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      setTimeout(function() { _positionAround(el, step.pos || 'auto'); }, 120);
    } else {
      _positionAround(null, null);
    }

    // Optional callback
    if (step.onShow) step.onShow();

    // Wire advance
    if (_cleanup) { _cleanup(); _cleanup = null; }

    if (step.advance === 'click') {
      var sel = step.advanceOn || step.target;
      var handler = function(e) {
        var targets = document.querySelectorAll(sel);
        if (targets.length && Array.from(targets).some(function(t) { return t === e.target || t.contains(e.target); })) {
          advance();
        }
      };
      document.addEventListener('click', handler, true);
      _cleanup = function() { document.removeEventListener('click', handler, true); };
    } else if (typeof step.advance === 'string' && step.advance.startsWith('auto:')) {
      var ms = parseInt(step.advance.split(':')[1], 10) || 2000;
      var tid = setTimeout(advance, ms);
      _cleanup = function() { clearTimeout(tid); };
    }
    // 'button' advance: nothing extra — "Got it" button already bound
  }

  /* ══════════════════════════════════════════════════════════════════════════
   * Show finish banner
   * ══════════════════════════════════════════════════════════════════════════ */
  function _showFinish() {
    if (_spot) _spot.style.display = 'none';
    if (_pill) _pill.style.display = 'none';

    var fin = document.createElement('div');
    fin.id = 'he-finish';
    fin.innerHTML =
      '<div id="he-finish-icon">🎉</div>' +
      '<div id="he-finish-msg">Excellent job, well done!</div>' +
      '<div id="he-finish-sub">You\'ve completed this walkthrough.</div>' +
      '<button id="he-finish-ok">Close</button>';
    document.body.appendChild(fin);

    document.getElementById('he-finish-ok').addEventListener('click', function() {
      if (_overlay) _overlay.style.display = 'none';
      document.body.removeChild(fin);
    });

    // Auto-dismiss after 5s
    setTimeout(function() {
      if (_overlay) _overlay.style.display = 'none';
      if (document.body.contains(fin)) document.body.removeChild(fin);
    }, 5000);
  }

  /* ══════════════════════════════════════════════════════════════════════════
   * Public API
   * ══════════════════════════════════════════════════════════════════════════ */
  function isEnabled() {
    return localStorage.getItem(LS_KEY) !== '0';
  }

  function setEnabled(val) {
    localStorage.setItem(LS_KEY, val ? '1' : '0');
    // Update any float toggles on the page
    var ft = document.getElementById('he-float-toggle');
    if (ft) {
      ft.classList.toggle('off', !val);
      ft.querySelector('.he-ft-lbl').textContent = val ? 'Hints ON' : 'Hints OFF';
    }
    // Update settings panel toggle if present
    var stg = document.getElementById('he-stg-toggle');
    if (stg) stg.checked = !!val;
    // If disabling, dismiss any active flow
    if (!val) dismiss();
  }

  function defineFlows(pageId, flowMap) {
    Object.assign(_flows, flowMap);
  }

  function setDefaultFlow(flowId) {
    _default = flowId;
  }

  function start(flowId) {
    var id = flowId || _default;
    if (!id || !_flows[id]) return;
    if (!isEnabled()) return;
    _build();
    _cur = { flowId: id, stepIdx: 0 };
    _renderStep();
  }

  function advance() {
    if (!_cur) return;
    if (_cleanup) { _cleanup(); _cleanup = null; }
    _cur.stepIdx++;
    var flow = _flows[_cur.flowId];
    if (!flow || _cur.stepIdx >= flow.length) {
      // Done
      if (_pill) _pill.style.display = 'none';
      _showFinish();
      _cur = null;
    } else {
      _renderStep();
    }
  }

  function dismiss() {
    if (_cleanup) { _cleanup(); _cleanup = null; }
    _cur = null;
    if (_overlay) _overlay.style.display = 'none';
    if (_spot)    _spot.style.display    = 'none';
    if (_pill)    _pill.style.display    = 'none';
  }

  /* ══════════════════════════════════════════════════════════════════════════
   * Float toggle (for pages without a settings panel)
   * ══════════════════════════════════════════════════════════════════════════ */
  function mountFloatToggle() {
    if (document.getElementById('he-float-toggle')) return;
    _build(); // ensure CSS injected
    var enabled = isEnabled();
    var btn = document.createElement('button');
    btn.id = 'he-float-toggle';
    btn.className = enabled ? '' : 'off';
    btn.innerHTML =
      '<span class="he-ft-dot"></span>' +
      '<span class="he-ft-lbl">' + (enabled ? 'Hints ON' : 'Hints OFF') + '</span>';
    btn.addEventListener('click', function() {
      var next = !isEnabled();
      setEnabled(next);
      if (next) start();   // turning ON → immediately launch the tour
    });
    document.body.appendChild(btn);
  }

  /* ══════════════════════════════════════════════════════════════════════════
   * Exports
   * ══════════════════════════════════════════════════════════════════════════ */
  var HintEngine = {
    isEnabled:       isEnabled,
    setEnabled:      setEnabled,
    defineFlows:     defineFlows,
    setDefaultFlow:  setDefaultFlow,
    start:           start,
    advance:         advance,
    dismiss:         dismiss,
    mountFloatToggle: mountFloatToggle,
  };

  // SVTour = alias expected by the header Tour button
  var SVTour = {
    start: function() { start(); }
  };

  G.HintEngine = HintEngine;
  G.SVTour     = SVTour;

})(window);

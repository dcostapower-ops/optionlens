/*!
 * sv-footer.js — StockVizor Shared App Footer  v1.0
 *
 * Usage in each page:
 *   1. In <head>: <script src="/sv-footer.js"></script>
 *   2. Call SVFooter.mount() anywhere after DOM is ready
 *      (typically at the end of your auth init or at bottom of <body>)
 *
 * The footer is position:fixed at the very bottom of the viewport.
 * Add padding-bottom:40px to scrollable content to avoid overlap.
 */
(function (G) {
  'use strict';

  var CSS = [
    '#sv-ftr{',
      'position:fixed;bottom:0;left:0;right:0;height:36px;z-index:9000;',
      'background:#020406;',
      'border-top:1px solid rgba(20,184,166,.18);',
      'display:flex;align-items:center;',
      'padding:0 22px;',
      'font-family:"Inter",system-ui,sans-serif;',
      'font-size:10px;',
      'color:rgba(100,116,139,.7);',
      'flex-shrink:0;',
    '}',
    '#sv-ftr::before{',
      'content:"";position:absolute;top:0;left:0;right:0;height:1px;',
      'background:linear-gradient(90deg,transparent 0%,rgba(20,184,166,.35) 30%,rgba(56,189,248,.25) 70%,transparent 100%);',
    '}',
    '.svf-brand{',
      'font-size:10px;font-weight:800;letter-spacing:.14em;',
      'color:rgba(20,184,166,.55);text-transform:uppercase;',
      'flex-shrink:0;',
    '}',
    '.svf-sep{color:rgba(100,116,139,.35);margin:0 8px}',
    '.svf-disclaimer{',
      'flex:1;text-align:center;',
      'font-size:10px;color:rgba(100,116,139,.55);',
      'letter-spacing:.015em;',
    '}',
    '.svf-links{display:flex;gap:14px;flex-shrink:0}',
    '.svf-link{',
      'color:rgba(100,116,139,.55);text-decoration:none;',
      'font-size:10px;letter-spacing:.03em;',
      'transition:color .15s;',
    '}',
    '.svf-link:hover{color:rgba(20,184,166,.8)}',
  ].join('');

  function injectCSS() {
    if (document.getElementById('svf-css')) return;
    var s = document.createElement('style');
    s.id = 'svf-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function mount() {
    injectCSS();
    // Remove any existing footer
    var old = document.getElementById('sv-ftr');
    if (old) old.remove();

    var div = document.createElement('div');
    div.id = 'sv-ftr';
    div.innerHTML =
      '<span class="svf-brand">StockVizor</span>' +
      '<span class="svf-sep">·</span>' +
      '<div class="svf-disclaimer">Not investment advice. Analysis is informational only.</div>' +
      '<nav class="svf-links">' +
        '<a class="svf-link" href="/privacy" tabindex="-1">Privacy</a>' +
        '<a class="svf-link" href="/terms"   tabindex="-1">Terms</a>' +
      '</nav>';

    document.body.appendChild(div);
  }

  G.SVFooter = { mount: mount };
})(window);

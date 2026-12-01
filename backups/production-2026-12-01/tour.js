/*!
 * tour.js — StockVizor Comprehensive Flash Mockup Tour  v4.0
 * Walks a new user through every page and every feature with virtual cursor,
 * button highlights, and detailed explanations. Self-contained IIFE.
 *
 * Chapters: Landing / Sign-up · Header · Dashboard · Screener · Charts ·
 *           VizAI + VizPlan · Research + Done
 *
 * Usage: SVTour.start()
 */
(function () {
  'use strict';
  var G = (typeof window !== 'undefined') ? window : this;
  if (G.SVTour && G.SVTour._v4) return;

  // ────────────────────────────────────────────────────────────────────────────
  // PALETTE
  // ────────────────────────────────────────────────────────────────────────────
  var BG = '#0B1220', BG2 = '#0F172A', PANEL = '#0E1626', LINE = '#1F2937';
  var TXT = '#E5E7EB', SUB = '#94A3B8', MUTED = '#64748B';
  var CYAN = '#38BDF8', TEAL = '#14B8A6', GREEN = '#22C55E', RED = '#EF4444';
  var AMBER = '#F59E0B', GOLD = '#FBBF24', VIOLET = '#A78BFA', ROSE = '#F43F5E';
  var SVG_GREEN = '#16A34A', SVG_RED = '#DC2626';

  var ROOT, SCREEN, INFO_TITLE, INFO_DESC, INFO_CAPTION, INFO_CHAPTER, CURSOR, CLICKFX, PROG;
  var DOTS, BTN_PREV, BTN_NEXT, BTN_PAUSE, STEPNUM;
  var _step = 0, _running = false, _paused = false, _actionTimers = [];
  var _state = {};

  // Global pacing multiplier — increase to slow tour, decrease to speed up
  var SPEED = 1.8;
  // Settle pause inserted before each scene-to-scene transition (ms, pre-multiplier)
  var SETTLE_MS = 1800;
  // Typing speed (ms per character, pre-multiplier)
  var TYPE_MS = 130;
  // VizAI streaming speed (ms per chunk, pre-multiplier)
  var STREAM_MS = 36;

  // ────────────────────────────────────────────────────────────────────────────
  // CSS
  // ────────────────────────────────────────────────────────────────────────────
  var CSS = [
    '#svt-root{position:fixed;inset:0;z-index:99999;display:none;font-family:Inter,system-ui,sans-serif;color:' + TXT + ';}',
    '#svt-root.on{display:block;}',
    '#svt-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.78);backdrop-filter:blur(4px);}',
    '#svt-modal{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(97vw,1120px);height:min(94vh,680px);',
      'background:' + BG + ';border:1px solid ' + LINE + ';border-radius:14px;box-shadow:0 24px 80px rgba(0,0,0,.7);display:flex;flex-direction:column;overflow:hidden;animation:svt-fadein .25s ease;}',
    '@keyframes svt-fadein{from{opacity:0;transform:translate(-50%,-50%) scale(.97);}to{opacity:1;transform:translate(-50%,-50%) scale(1);}}',

    '.svt-head{display:flex;align-items:center;justify-content:space-between;padding:11px 18px;border-bottom:1px solid ' + LINE + ';background:' + BG2 + ';flex-shrink:0;}',
    '.svt-head .l{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}',
    '.svt-brand{font-weight:800;font-size:14px;letter-spacing:-.3px;}',
    '.svt-brand .s{color:' + SVG_GREEN + ';}.svt-brand .v{color:' + SVG_RED + ';}',
    '.svt-tag{font-size:10px;padding:2px 7px;border-radius:4px;background:rgba(56,189,248,.12);border:1px solid rgba(56,189,248,.4);color:' + CYAN + ';font-weight:600;letter-spacing:.5px;}',
    '.svt-chap{font-size:10px;padding:2px 7px;border-radius:4px;background:rgba(167,139,250,.1);border:1px solid rgba(167,139,250,.35);color:' + VIOLET + ';font-weight:600;}',
    '.svt-step-num{font-size:11px;color:' + SUB + ';}',
    '.svt-close{cursor:pointer;color:' + SUB + ';background:none;border:1px solid ' + LINE + ';border-radius:6px;padding:4px 10px;font-size:12px;}',
    '.svt-close:hover{color:' + TXT + ';border-color:#334155;}',

    '.svt-body{flex:1;display:flex;min-height:0;}',
    '.svt-screen{flex:1;position:relative;background:' + BG + ';overflow:hidden;border-right:1px solid ' + LINE + ';}',
    '.svt-info{width:340px;padding:18px 20px 0;display:flex;flex-direction:column;background:' + BG2 + ';flex-shrink:0;}',
    '.svt-caption{font-size:10px;color:' + CYAN + ';font-weight:700;letter-spacing:1.2px;text-transform:uppercase;margin-bottom:6px;}',
    '.svt-title{font-size:18px;font-weight:700;color:' + TXT + ';margin-bottom:12px;line-height:1.3;}',
    '.svt-desc{font-size:12.5px;color:' + SUB + ';line-height:1.6;overflow-y:auto;flex:1;padding-right:6px;}',
    '.svt-desc::-webkit-scrollbar{width:5px;}',
    '.svt-desc::-webkit-scrollbar-thumb{background:#334155;border-radius:3px;}',
    '.svt-desc b{color:' + TXT + ';}',
    '.svt-desc .hl{color:' + CYAN + ';font-weight:600;}',
    '.svt-desc .gl{color:' + GREEN + ';font-weight:600;}',
    '.svt-desc .vl{color:' + VIOLET + ';font-weight:600;}',
    '.svt-desc ul{margin:6px 0 8px 0;padding-left:16px;}',
    '.svt-desc li{margin-bottom:3px;}',
    '.svt-desc .kbd{display:inline-block;background:#1E293B;border:1px solid #334155;color:' + TXT + ';font-family:ui-monospace,monospace;font-size:10px;padding:1px 5px;border-radius:3px;}',
    '.svt-info-foot{margin-top:12px;padding:12px 0;border-top:1px solid ' + LINE + ';display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}',
    '.svt-dots{display:flex;gap:3px;flex-wrap:wrap;max-width:170px;}',
    '.svt-dot{width:6px;height:6px;border-radius:50%;background:#334155;cursor:pointer;transition:background .15s,transform .15s;}',
    '.svt-dot.on{background:' + CYAN + ';transform:scale(1.4);}',
    '.svt-dot.done{background:#475569;}',
    '.svt-nav{display:flex;gap:6px;}',
    '.svt-btn{font-family:Inter,sans-serif;font-size:11px;font-weight:600;padding:6px 12px;border-radius:6px;cursor:pointer;background:#1E293B;color:' + TXT + ';border:1px solid #334155;transition:all .15s;}',
    '.svt-btn:hover{background:#293548;border-color:#475569;}',
    '.svt-btn.pri{background:' + CYAN + ';color:#0B1220;border-color:' + CYAN + ';}',
    '.svt-btn.pri:hover{background:#7DD3FC;border-color:#7DD3FC;}',

    '.svt-prog{height:2px;background:#0B1220;border-top:1px solid ' + LINE + ';flex-shrink:0;}',
    '.svt-prog-fill{height:100%;width:0;background:linear-gradient(90deg,' + CYAN + ',' + GREEN + ');}',

    '.svt-cursor{position:absolute;left:0;top:0;width:22px;height:22px;pointer-events:none;z-index:100;transition:transform .55s cubic-bezier(.2,.7,.3,1);transform:translate(20px,20px);}',
    '.svt-cursor svg{filter:drop-shadow(0 2px 4px rgba(0,0,0,.6));}',

    '.svt-click{position:absolute;left:0;top:0;border:2px solid ' + CYAN + ';border-radius:8px;pointer-events:none;opacity:0;z-index:99;}',
    '.svt-click.on{animation:svt-click-pulse .65s ease-out forwards;}',
    '@keyframes svt-click-pulse{0%{opacity:1;box-shadow:0 0 0 0 rgba(56,189,248,.55);}80%{opacity:1;box-shadow:0 0 0 16px rgba(56,189,248,0);}100%{opacity:0;}}',

    '.svt-halo{position:absolute;left:0;top:0;border:2px dashed ' + CYAN + ';border-radius:8px;pointer-events:none;opacity:0;z-index:98;transition:all .25s ease;}',
    '.svt-halo.on{opacity:.85;}',

    '@keyframes svt-blink{50%{opacity:0;}}',
    '@keyframes svt-flip{from{transform:rotateY(0);}to{transform:rotateY(360deg);}}',
    '@keyframes svt-tape{from{transform:translateX(0);}to{transform:translateX(-50%);}}',
    '@keyframes svt-pulse{0%,100%{opacity:1;}50%{opacity:.3;}}',
    '@keyframes svt-fade{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}',
    '.svt-screen .mk{position:absolute;inset:0;animation:svt-fade .3s ease;}',

    /* ── LANDING ── */
    '.lnd{position:absolute;inset:0;background:radial-gradient(ellipse at center,#0E1626 0%,#06090F 80%);overflow:hidden;}',
    '.lnd-bg{position:absolute;inset:0;opacity:.18;background:linear-gradient(135deg,rgba(22,163,74,.35),rgba(220,38,38,.25));mix-blend-mode:screen;}',
    '.lnd-nav{position:absolute;top:0;left:0;right:0;height:56px;background:rgba(6,9,18,.85);border-bottom:1px solid #1E2A42;display:flex;align-items:center;padding:0 28px;justify-content:space-between;}',
    '.lnd-brand-name{font-weight:800;font-size:18px;letter-spacing:-.5px;}',
    '.lnd-cta{display:flex;gap:8px;}',
    '.lnd-btn{font-size:12px;font-weight:600;padding:7px 14px;border-radius:6px;cursor:pointer;background:transparent;border:1px solid #1E2A42;color:' + TXT + ';}',
    '.lnd-btn.pri{background:' + TEAL + ';border-color:' + TEAL + ';color:#06090F;}',
    '.lnd-hero{position:absolute;left:50%;top:48%;transform:translate(-50%,-50%);width:90%;max-width:600px;text-align:center;}',
    '.lnd-hero h1{font-size:34px;font-weight:800;color:' + TXT + ';margin:0 0 10px;letter-spacing:-1px;line-height:1.1;}',
    '.lnd-hero h1 span{color:' + TEAL + ';}',
    '.lnd-hero p{font-size:14px;color:' + SUB + ';margin:0 0 20px;line-height:1.55;}',
    '.lnd-feats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:18px;}',
    '.lnd-feat{padding:10px;border:1px solid ' + LINE + ';border-radius:7px;background:rgba(15,23,42,.6);font-size:11px;color:' + SUB + ';}',
    '.lnd-feat b{display:block;color:' + CYAN + ';font-size:11px;margin-bottom:3px;}',

    /* ── AUTH MODAL ── */
    '.auth{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:380px;background:' + PANEL + ';border:1px solid ' + LINE + ';border-radius:12px;padding:26px;box-shadow:0 24px 80px rgba(0,0,0,.65);z-index:50;}',
    '.auth-tabs{display:flex;border-bottom:1px solid ' + LINE + ';margin-bottom:18px;}',
    '.auth-tab{flex:1;padding:8px 0;text-align:center;font-size:12px;font-weight:600;color:' + SUB + ';cursor:pointer;border-bottom:2px solid transparent;}',
    '.auth-tab.act{color:' + TEAL + ';border-color:' + TEAL + ';}',
    '.auth-lbl{font-size:11px;color:' + SUB + ';margin-bottom:6px;font-weight:600;}',
    '.auth-fld{height:36px;border:1px solid #1F2937;background:#0B1220;border-radius:6px;padding:0 11px;font-size:12px;color:' + TXT + ';font-family:ui-monospace,monospace;display:flex;align-items:center;margin-bottom:13px;}',
    '.auth-fld.act{border-color:' + TEAL + ';box-shadow:0 0 0 2px rgba(20,184,166,.18);}',
    '.auth-cur{display:inline-block;width:1px;height:13px;background:' + TEAL + ';margin-left:1px;animation:svt-blink 1s step-end infinite;}',
    '.auth-cta{height:38px;border-radius:7px;background:' + TEAL + ';color:#06090F;text-align:center;line-height:38px;font-size:12px;font-weight:700;cursor:pointer;}',
    '.auth-foot{margin-top:11px;font-size:10px;color:' + MUTED + ';text-align:center;}',

    /* ── DISCLAIMER ── */
    '.dsc{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:440px;background:' + PANEL + ';border:1px solid ' + AMBER + ';border-radius:12px;padding:22px;z-index:60;box-shadow:0 24px 80px rgba(0,0,0,.6);}',
    '.dsc h{margin:0 0 8px;font-size:14px;font-weight:700;color:' + AMBER + ';display:flex;align-items:center;gap:6px;}',
    '.dsc-bd{font-size:11.5px;color:' + SUB + ';line-height:1.55;margin-bottom:14px;}',
    '.dsc-cb{display:flex;gap:8px;margin-bottom:9px;font-size:11px;color:' + TXT + ';align-items:flex-start;cursor:pointer;}',
    '.dsc-box{width:14px;height:14px;border:1.5px solid #475569;border-radius:3px;margin-top:1px;flex-shrink:0;display:flex;align-items:center;justify-content:center;}',
    '.dsc-cb.ck .dsc-box{background:' + TEAL + ';border-color:' + TEAL + ';}',
    '.dsc-cb.ck .dsc-box::after{content:"✓";color:#06090F;font-size:10px;font-weight:900;}',
    '.dsc-cta{margin-top:14px;height:36px;border-radius:7px;background:' + TEAL + ';color:#06090F;text-align:center;line-height:36px;font-size:12px;font-weight:700;cursor:pointer;}',
    '.dsc-cta.dis{background:#1E293B;color:' + MUTED + ';cursor:not-allowed;}',

    /* ── PLAN PICKER ── */
    '.plans{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:30px;background:radial-gradient(ellipse at top,#0F172A,#06090F);}',
    '.plans h{font-size:20px;font-weight:700;color:' + TXT + ';margin:0 0 6px;}',
    '.plans-sub{font-size:12px;color:' + SUB + ';margin-bottom:22px;}',
    '.plans-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;width:100%;max-width:620px;}',
    '.plan{padding:16px 14px;border:1px solid ' + LINE + ';border-radius:10px;background:' + PANEL + ';position:relative;cursor:pointer;transition:all .2s;}',
    '.plan.act{border-color:' + TEAL + ';box-shadow:0 0 0 2px rgba(20,184,166,.18);}',
    '.plan-name{font-size:11px;color:' + SUB + ';font-weight:700;letter-spacing:1px;text-transform:uppercase;}',
    '.plan-price{font-size:24px;font-weight:800;color:' + TXT + ';margin:6px 0 4px;}',
    '.plan-price small{font-size:11px;color:' + SUB + ';font-weight:500;}',
    '.plan-feats{font-size:10.5px;color:' + SUB + ';line-height:1.7;margin:8px 0 12px;}',
    '.plan-feats div{padding:2px 0;}',
    '.plan-cta{height:32px;border-radius:6px;background:' + TEAL + ';color:#06090F;font-size:11px;font-weight:700;text-align:center;line-height:32px;cursor:pointer;}',
    '.plan-cta.alt{background:transparent;border:1px solid #334155;color:' + TXT + ';}',
    '.plan-rec{position:absolute;top:-7px;right:10px;background:' + GOLD + ';color:#06090F;font-size:9px;font-weight:800;padding:2px 7px;border-radius:3px;letter-spacing:.5px;}',

    /* ── APP HEADER (real reproduction) ── */
    '.ahd{position:absolute;top:0;left:0;right:0;height:120px;background:#06090F;border-bottom:1px solid #1E2A42;z-index:10;}',
    '.ahd-nav{height:56px;display:flex;align-items:center;padding:0 24px;justify-content:space-between;border-bottom:1px solid #1E2A42;}',
    '.ahd-l{display:flex;align-items:center;gap:24px;}',
    '.ahd-r{display:flex;align-items:center;gap:10px;}',
    '.ahd-logo{width:28px;height:28px;border-radius:6px;background:linear-gradient(135deg,' + TEAL + ',' + CYAN + ');display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:900;color:#06090F;animation:svt-flip 6s ease-in-out infinite;transform-style:preserve-3d;}',
    '.ahd-brand{font-size:15px;font-weight:800;letter-spacing:-.4px;}',
    '.ahd-brand .s{color:' + SVG_GREEN + ';}.ahd-brand .v{color:' + SVG_RED + ';}',
    '.ahd-links{display:flex;gap:4px;}',
    '.ahd-link{font-size:12px;color:' + SUB + ';padding:4px 11px;border-radius:5px;cursor:pointer;font-weight:500;}',
    '.ahd-link.act{color:' + TEAL + ';border-bottom:2px solid ' + TEAL + ';border-radius:5px 5px 0 0;}',
    '.ahd-srch{position:relative;}',
    '.ahd-srch input{height:30px;background:#1a211f;border:1px solid #1E2A42;border-radius:6px;padding:0 10px 0 26px;color:' + TXT + ';font-size:12px;width:170px;outline:none;}',
    '.ahd-srch input.act{border-color:' + TEAL + ';width:200px;}',
    '.ahd-srch::before{content:"🔍";position:absolute;left:8px;top:50%;transform:translateY(-50%);font-size:11px;opacity:.5;}',
    '.ahd-mkt{display:flex;align-items:center;gap:5px;border:1px solid #1E2A42;border-radius:6px;padding:4px 8px;font-family:ui-monospace,monospace;font-size:11px;color:' + SUB + ';}',
    '.ahd-mkt-dot{width:6px;height:6px;border-radius:50%;background:' + TEAL + ';animation:svt-pulse 2s infinite;}',
    '.ahd-tier{font-size:10px;font-weight:700;color:' + AMBER + ';border:1px solid rgba(245,158,11,.4);padding:3px 8px;border-radius:5px;}',
    '.ahd-tour{font-size:10px;font-weight:600;color:' + CYAN + ';border:1px solid rgba(56,189,248,.4);padding:3px 8px;border-radius:5px;background:rgba(56,189,248,.06);}',
    '.ahd-out{font-size:14px;color:' + MUTED + ';cursor:pointer;padding:4px;}',
    '.ahd-av{width:28px;height:28px;border-radius:50%;background:#0B1221;border:1.5px solid rgba(255,255,255,.15);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;font-family:ui-monospace,monospace;}',
    '.ahd-av .a1{color:' + SVG_GREEN + ';}.ahd-av .a2{color:' + SVG_RED + ';}',

    '.ahd-tape{height:30px;background:#060912;border-bottom:1px solid #1E2A42;overflow:hidden;position:relative;}',
    '.ahd-tape-track{display:inline-flex;align-items:center;height:30px;animation:svt-tape 36s linear infinite;white-space:nowrap;}',
    '.ahd-ti{display:inline-flex;align-items:center;gap:6px;padding:0 18px;height:30px;border-right:1px solid #1A2334;}',
    '.ahd-ti b{font-family:ui-monospace,monospace;font-size:10.5px;color:' + TXT + ';}',
    '.ahd-ti .px{font-family:ui-monospace,monospace;font-size:10.5px;color:' + SUB + ';}',
    '.ahd-ti .ch{font-family:ui-monospace,monospace;font-size:10px;}',
    '.ahd-ti .up{color:' + TEAL + ';}.ahd-ti .dn{color:' + ROSE + ';}',

    '.ahd-idx{height:34px;background:#060912;display:flex;align-items:center;padding:0 24px;gap:20px;font-family:ui-monospace,monospace;font-size:11px;}',
    '.ahd-idx-i{display:flex;align-items:center;gap:5px;}',
    '.ahd-idx-i .s{color:' + MUTED + ';font-weight:600;font-size:10.5px;}',
    '.ahd-idx-i .p{color:' + TXT + ';}',
    '.ahd-idx-i .c{font-size:10px;}',
    '.ahd-idx-d{margin-left:auto;font-size:9px;color:#2D3748;}',

    /* ── DROPDOWN (search autocomplete) ── */
    '.ahd-drop{position:absolute;top:36px;right:0;min-width:240px;background:#0A1018;border:1px solid #1E2A42;border-radius:6px;padding:4px 0;z-index:20;box-shadow:0 12px 32px rgba(0,0,0,.7);}',
    '.ahd-sg{padding:7px 12px;display:grid;grid-template-columns:60px 1fr;gap:6px;cursor:pointer;border-bottom:1px solid #1E2A42;}',
    '.ahd-sg:last-child{border-bottom:none;}',
    '.ahd-sg .t{font-family:ui-monospace,monospace;font-weight:700;font-size:11px;color:' + TXT + ';}',
    '.ahd-sg .n{font-size:10px;color:' + SUB + ';}',

    /* ── APP BODY (used by Dashboard, Charts, Screener) ── */
    '.abd{position:absolute;top:120px;left:0;right:0;bottom:0;display:flex;}',

    /* VizWatch panel (left) */
    '.vw{width:200px;background:' + PANEL + ';border-right:1px solid ' + LINE + ';display:flex;flex-direction:column;flex-shrink:0;overflow:hidden;}',
    '.vw h{padding:11px 12px;font-size:11.5px;font-weight:700;color:' + CYAN + ';border-bottom:1px solid ' + LINE + ';margin:0;display:flex;align-items:center;gap:6px;}',
    '.vw-add{padding:8px 10px;border-bottom:1px solid ' + LINE + ';display:flex;gap:6px;}',
    '.vw-input{flex:1;height:24px;border:1px solid #1F2937;background:#0B1220;border-radius:5px;padding:0 7px;font-size:10.5px;color:' + TXT + ';display:flex;align-items:center;font-family:ui-monospace,monospace;}',
    '.vw-input.act{border-color:' + CYAN + ';box-shadow:0 0 0 2px rgba(56,189,248,.15);}',
    '.vw-add-btn{height:24px;padding:0 9px;background:' + CYAN + ';color:#0B1220;border-radius:5px;font-size:10px;font-weight:700;display:flex;align-items:center;cursor:pointer;}',
    '.vw-sec{padding:8px 0 4px 12px;font-size:9px;text-transform:uppercase;letter-spacing:1px;color:' + MUTED + ';font-weight:700;}',
    '.vw-row{padding:7px 12px;display:flex;align-items:center;gap:7px;cursor:pointer;border-bottom:1px solid rgba(31,41,55,.4);}',
    '.vw-row.act{background:rgba(56,189,248,.07);border-left:2px solid ' + CYAN + ';padding-left:10px;}',
    '.vw-tk{flex:1;font-size:11px;font-weight:700;color:' + TXT + ';font-family:ui-monospace,monospace;}',
    '.vw-px{font-size:10px;color:' + TXT + ';font-family:ui-monospace,monospace;}',
    '.vw-ch{font-size:9px;font-family:ui-monospace,monospace;}',
    '.vw-ch.up{color:' + GREEN + ';}',
    '.vw-ch.dn{color:' + RED + ';}',
    '.vw-star{color:' + MUTED + ';font-size:11px;cursor:pointer;}',
    '.vw-star.on{color:' + GOLD + ';}',
    '.vw-sig{font-size:9px;font-weight:800;font-family:ui-monospace,monospace;padding:1px 4px;border-radius:3px;}',
    '.vw-sig.bp{background:rgba(34,197,94,.15);color:' + GREEN + ';}',
    '.vw-sig.b{background:rgba(56,189,248,.15);color:' + CYAN + ';}',
    '.vw-sig.s{background:rgba(245,158,11,.15);color:' + AMBER + ';}',
    '.vw-sig.sp{background:rgba(239,68,68,.15);color:' + RED + ';}',

    /* Center column (chart) */
    '.cc{flex:1;display:flex;flex-direction:column;min-width:0;}',
    '.cc-tb{height:38px;background:' + BG2 + ';border-bottom:1px solid ' + LINE + ';display:flex;align-items:center;padding:0 12px;gap:8px;flex-shrink:0;}',
    '.cc-sym{font-size:14px;font-weight:700;color:' + TXT + ';font-family:ui-monospace,monospace;}',
    '.cc-pr{font-size:12px;color:' + GREEN + ';font-family:ui-monospace,monospace;}',
    '.cc-ohlc{font-size:9.5px;color:' + SUB + ';font-family:ui-monospace,monospace;display:flex;gap:7px;margin-left:6px;}',
    '.cc-ohlc span b{color:' + TXT + ';}',
    '.cc-tf{margin-left:14px;display:flex;gap:3px;}',
    '.cc-tf span{font-size:9.5px;padding:3px 8px;border-radius:4px;color:' + SUB + ';cursor:pointer;border:1px solid transparent;font-weight:600;}',
    '.cc-tf span.act{color:' + CYAN + ';background:rgba(56,189,248,.1);border-color:rgba(56,189,248,.4);}',
    '.cc-ind{margin-left:8px;display:flex;gap:3px;}',
    '.cc-ind span{font-size:9.5px;padding:3px 7px;border-radius:4px;color:' + SUB + ';cursor:pointer;border:1px solid #1F2937;font-weight:600;}',
    '.cc-ind span.act{color:' + AMBER + ';background:rgba(245,158,11,.08);border-color:rgba(245,158,11,.4);}',
    '.cc-actions{margin-left:auto;display:flex;gap:5px;}',
    '.cc-act{font-size:9.5px;padding:4px 9px;border-radius:5px;border:1px solid rgba(56,189,248,.4);background:rgba(56,189,248,.06);color:' + CYAN + ';cursor:pointer;font-weight:600;}',
    '.cc-act.purp{border-color:rgba(167,139,250,.4);background:rgba(167,139,250,.06);color:' + VIOLET + ';}',

    '.cc-chart{flex:1;background:' + BG + ';position:relative;min-height:0;}',

    /* Drawing tools strip */
    '.cc-draw{position:absolute;left:8px;top:8px;display:flex;flex-direction:column;gap:4px;background:rgba(15,23,42,.92);border:1px solid ' + LINE + ';border-radius:6px;padding:5px;z-index:7;}',
    '.cc-draw span{width:24px;height:24px;display:flex;align-items:center;justify-content:center;font-size:11px;color:' + SUB + ';cursor:pointer;border-radius:4px;}',
    '.cc-draw span.act{background:' + CYAN + ';color:#06090F;}',

    /* Right widget rail (Dashboard) */
    '.rw{width:260px;background:' + PANEL + ';border-left:1px solid ' + LINE + ';overflow:hidden;flex-shrink:0;display:flex;flex-direction:column;padding:10px;gap:10px;}',
    '.rw-card{background:#0B1220;border:1px solid ' + LINE + ';border-radius:7px;padding:9px 11px;}',
    '.rw-card h{margin:0 0 6px;font-size:10px;color:' + CYAN + ';font-weight:700;letter-spacing:.6px;text-transform:uppercase;display:flex;align-items:center;gap:5px;}',
    '.rw-conv{font-size:22px;font-weight:800;color:' + TXT + ';line-height:1;display:flex;align-items:baseline;gap:4px;}',
    '.rw-conv small{font-size:11px;color:' + SUB + ';font-weight:500;}',
    '.rw-emoji{font-size:18px;margin-left:auto;}',
    '.rw-fac{font-size:10.5px;color:' + SUB + ';margin-top:6px;line-height:1.55;}',
    '.rw-fac div{display:flex;justify-content:space-between;padding:2px 0;border-top:1px solid rgba(31,41,55,.4);}',
    '.rw-fac div:first-child{border-top:none;}',
    '.rw-fac span:last-child{font-family:ui-monospace,monospace;color:' + TXT + ';}',
    '.rw-fac .v{color:' + GREEN + ';}',
    '.rw-fac .r{color:' + RED + ';}',

    /* Targets bar */
    '.tg-bar{height:30px;position:relative;margin:8px 0 4px;}',
    '.tg-line{position:absolute;left:5%;right:5%;top:50%;height:2px;background:#1F2937;}',
    '.tg-mk{position:absolute;top:50%;width:10px;height:10px;border-radius:50%;transform:translate(-50%,-50%);border:2px solid ' + BG + ';}',
    '.tg-mk-lbl{position:absolute;top:14px;font-size:8px;color:' + SUB + ';transform:translateX(-50%);font-family:ui-monospace,monospace;font-weight:700;}',
    '.tg-mk-px{position:absolute;top:-12px;font-size:8px;color:' + TXT + ';transform:translateX(-50%);font-family:ui-monospace,monospace;}',
    '.tg-tbl{margin-top:14px;font-size:10px;color:' + SUB + ';font-family:ui-monospace,monospace;line-height:1.6;}',
    '.tg-tbl div{display:flex;justify-content:space-between;}',

    /* Tech meters strip */
    '.tms{height:30px;border-top:1px solid ' + LINE + ';background:' + BG2 + ';display:flex;align-items:center;padding:0 10px;gap:9px;font-size:10px;font-family:ui-monospace,monospace;color:' + SUB + ';overflow:hidden;flex-shrink:0;}',
    '.tms b{color:' + GREEN + ';font-weight:700;}',
    '.tms .bear{color:' + RED + ';}',
    '.tms .neut{color:' + MUTED + ';}',

    /* VizAI panel */
    '.vai{position:absolute;right:8px;top:8px;width:260px;max-height:90%;background:rgba(15,23,42,.97);border:1px solid rgba(167,139,250,.45);border-radius:8px;padding:10px 12px;font-size:10.5px;color:' + TXT + ';z-index:8;overflow:hidden;}',
    '.vai-hd{display:flex;align-items:center;gap:6px;font-weight:700;color:' + VIOLET + ';font-size:10.5px;margin-bottom:7px;border-bottom:1px solid rgba(167,139,250,.2);padding-bottom:6px;}',
    '.vai-bd{font-size:10px;color:' + SUB + ';line-height:1.55;}',
    '.vai-bd .v{color:' + GREEN + ';font-weight:600;}',
    '.vai-bd .r{color:' + RED + ';font-weight:600;}',
    '.vai-bd .c{color:' + CYAN + ';font-weight:600;}',
    '.vai-cur{display:inline-block;width:6px;height:11px;background:' + VIOLET + ';animation:svt-blink 1s step-end infinite;vertical-align:middle;margin-left:1px;}',
    '.vai-bdg{margin-left:auto;font-size:8.5px;background:rgba(34,197,94,.2);color:' + GREEN + ';padding:2px 5px;border-radius:3px;letter-spacing:.5px;}',

    /* VizPlan form */
    '.vpf{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:300px;background:' + PANEL + ';border:1px solid rgba(56,189,248,.5);border-radius:10px;padding:16px;box-shadow:0 12px 40px rgba(0,0,0,.55);z-index:9;}',
    '.vpf h{font-size:13px;font-weight:700;color:' + CYAN + ';margin:0 0 12px;}',
    '.vpf .row{display:flex;gap:8px;margin-bottom:9px;}',
    '.vpf .col{flex:1;}',
    '.vpf-lbl{font-size:9.5px;color:' + SUB + ';margin-bottom:3px;font-weight:600;}',
    '.vpf-fld{height:28px;border:1px solid #1F2937;background:#0B1220;border-radius:5px;padding:0 9px;font-size:10.5px;color:' + TXT + ';display:flex;align-items:center;font-family:ui-monospace,monospace;}',
    '.vpf-fld.act{border-color:' + CYAN + ';box-shadow:0 0 0 2px rgba(56,189,248,.15);}',
    '.vpf-tog{display:flex;border:1px solid #1F2937;border-radius:5px;overflow:hidden;}',
    '.vpf-tog span{flex:1;text-align:center;font-size:9.5px;padding:6px 0;color:' + SUB + ';font-weight:700;}',
    '.vpf-tog span.act{background:rgba(34,197,94,.15);color:' + GREEN + ';}',
    '.vpf-gen{height:32px;border-radius:6px;background:' + CYAN + ';color:#0B1220;text-align:center;line-height:32px;font-size:11px;font-weight:700;cursor:pointer;margin-top:6px;}',
    '.vpf-stat{font-size:9.5px;color:' + SUB + ';line-height:1.5;}',
    '.vpf-stat span{font-family:ui-monospace,monospace;}',

    /* ── SCREENER ── */
    '.sc{position:absolute;top:120px;left:0;right:0;bottom:0;display:flex;}',
    '.sc-fl{width:240px;background:' + PANEL + ';border-right:1px solid ' + LINE + ';flex-shrink:0;overflow:hidden;display:flex;flex-direction:column;padding:12px;gap:9px;}',
    '.sc-fl h{margin:0 0 4px;font-size:11px;font-weight:700;color:' + CYAN + ';letter-spacing:.5px;text-transform:uppercase;}',
    '.sc-tog{display:flex;border:1px solid #1F2937;border-radius:5px;overflow:hidden;}',
    '.sc-tog span{flex:1;text-align:center;font-size:10px;padding:5px 0;color:' + SUB + ';font-weight:600;cursor:pointer;}',
    '.sc-tog span.act{background:rgba(20,184,166,.15);color:' + TEAL + ';}',
    '.sc-presets{display:grid;grid-template-columns:1fr 1fr;gap:5px;}',
    '.sc-pre{font-size:9.5px;padding:6px 7px;border:1px solid ' + LINE + ';border-radius:5px;color:' + TXT + ';cursor:pointer;text-align:center;background:#0B1220;font-weight:600;line-height:1.2;}',
    '.sc-pre.act{border-color:' + TEAL + ';color:' + TEAL + ';background:rgba(20,184,166,.08);}',
    '.sc-fld{display:flex;flex-direction:column;gap:3px;}',
    '.sc-fld .l{font-size:9.5px;color:' + SUB + ';font-weight:600;}',
    '.sc-fld .i{height:26px;border:1px solid #1F2937;background:#0B1220;border-radius:4px;padding:0 7px;font-size:10px;color:' + TXT + ';display:flex;align-items:center;font-family:ui-monospace,monospace;}',
    '.sc-fld .i.act{border-color:' + TEAL + ';}',
    '.sc-run{margin-top:auto;height:34px;border-radius:6px;background:' + TEAL + ';color:#06090F;text-align:center;line-height:34px;font-size:12px;font-weight:700;cursor:pointer;}',

    '.sc-rt{flex:1;display:flex;flex-direction:column;min-width:0;overflow:hidden;}',
    '.sc-bar{height:38px;background:' + BG2 + ';border-bottom:1px solid ' + LINE + ';display:flex;align-items:center;padding:0 14px;gap:14px;font-size:11px;color:' + SUB + ';}',
    '.sc-bar b{color:' + TXT + ';}',
    '.sc-bar .pill{padding:2px 7px;border-radius:3px;font-size:10px;font-weight:600;}',
    '.sc-bar .gp{background:rgba(34,197,94,.15);color:' + GREEN + ';}',
    '.sc-bar .rp{background:rgba(239,68,68,.15);color:' + RED + ';}',
    '.sc-bar .csv{margin-left:auto;font-size:10px;padding:4px 9px;border:1px solid ' + LINE + ';border-radius:5px;color:' + TXT + ';cursor:pointer;}',
    '.sc-pb{height:2px;background:#0B1220;}',
    '.sc-pb-fill{height:100%;background:' + TEAL + ';width:0;transition:width .3s ease;}',
    '.sc-tbl{flex:1;overflow:hidden;display:flex;flex-direction:column;}',
    '.sc-th{background:' + BG2 + ';display:grid;grid-template-columns:60px 70px 70px 50px 50px 60px 70px 60px 60px;gap:10px;padding:7px 14px;font-size:9px;color:' + MUTED + ';font-weight:700;letter-spacing:.5px;text-transform:uppercase;border-bottom:1px solid ' + LINE + ';}',
    '.sc-tr{display:grid;grid-template-columns:60px 70px 70px 50px 50px 60px 70px 60px 60px;gap:10px;padding:7px 14px;font-size:10.5px;color:' + TXT + ';font-family:ui-monospace,monospace;border-bottom:1px solid rgba(31,41,55,.4);cursor:pointer;}',
    '.sc-tr:hover{background:rgba(56,189,248,.04);}',
    '.sc-tr .up{color:' + GREEN + ';}.sc-tr .dn{color:' + RED + ';}',
    '.sc-tr .badge{padding:1px 5px;border-radius:3px;font-size:9px;font-weight:700;text-align:center;}',
    '.sc-tr .badge.bp{background:rgba(34,197,94,.15);color:' + GREEN + ';}',
    '.sc-tr .badge.b{background:rgba(56,189,248,.15);color:' + CYAN + ';}',
    '.sc-tr .badge.s{background:rgba(245,158,11,.15);color:' + AMBER + ';}',
    '.sc-tr .badge.sp{background:rgba(239,68,68,.15);color:' + RED + ';}',

    '.sc-hov{position:absolute;width:260px;background:' + PANEL + ';border:1px solid ' + GREEN + ';border-radius:8px;padding:10px 12px;z-index:30;font-size:10.5px;color:' + TXT + ';box-shadow:0 12px 32px rgba(0,0,0,.6);}',
    '.sc-hov h{margin:0 0 5px;font-size:12px;color:' + GREEN + ';font-weight:700;}',
    '.sc-hov .why{margin-top:6px;font-size:10px;color:' + SUB + ';}',
    '.sc-hov .why div{padding:2px 0;}',

    /* ── PREFERENCES PANEL ── */
    '.pf{position:absolute;right:0;top:120px;bottom:0;width:300px;background:' + PANEL + ';border-left:1px solid ' + LINE + ';overflow-y:auto;padding:14px;z-index:7;}',
    '.pf h{margin:0 0 5px;font-size:13px;font-weight:700;color:' + TXT + ';}',
    '.pf-sec{margin:14px 0 6px;font-size:10px;color:' + MUTED + ';font-weight:700;letter-spacing:1px;text-transform:uppercase;}',
    '.pf-row{display:flex;gap:5px;flex-wrap:wrap;}',
    '.pf-chip{padding:6px 10px;border:1px solid ' + LINE + ';border-radius:5px;background:#0B1220;font-size:10px;color:' + SUB + ';cursor:pointer;font-weight:600;}',
    '.pf-chip.act{border-color:' + CYAN + ';color:' + CYAN + ';background:rgba(56,189,248,.08);}',
    '.pf-sw{display:grid;grid-template-columns:1fr 1fr;gap:6px;}',
    '.pf-sw .pf-chip{text-align:center;}',
    '.pf-tog{display:flex;justify-content:space-between;align-items:center;font-size:10.5px;color:' + TXT + ';padding:6px 0;border-bottom:1px solid rgba(31,41,55,.4);}',
    '.pf-tog .sw{width:28px;height:14px;background:#1E293B;border-radius:7px;position:relative;}',
    '.pf-tog .sw::after{content:"";position:absolute;width:10px;height:10px;background:' + SUB + ';border-radius:50%;left:2px;top:2px;transition:all .15s;}',
    '.pf-tog.on .sw{background:' + TEAL + ';}',
    '.pf-tog.on .sw::after{left:16px;background:#fff;}',

    /* ── INDICATORS PANEL ── */
    '.ind-pn{position:absolute;left:8px;top:240px;width:200px;background:rgba(15,23,42,.97);border:1px solid ' + LINE + ';border-radius:7px;padding:9px;z-index:7;}',
    '.ind-pn h{margin:0 0 8px;font-size:10.5px;color:' + AMBER + ';font-weight:700;}',
    '.ind-pn .ind-row{display:flex;justify-content:space-between;align-items:center;font-size:10px;color:' + SUB + ';padding:4px 0;border-top:1px solid rgba(31,41,55,.4);}',
    '.ind-pn .ind-row:first-of-type{border-top:none;}',
    '.ind-pn .ind-row .sw{width:22px;height:11px;background:#1E293B;border-radius:6px;position:relative;}',
    '.ind-pn .ind-row .sw::after{content:"";position:absolute;width:8px;height:8px;background:' + SUB + ';border-radius:50%;left:1.5px;top:1.5px;transition:all .15s;}',
    '.ind-pn .ind-row.on .sw{background:' + AMBER + ';}',
    '.ind-pn .ind-row.on .sw::after{left:12px;background:#fff;}',
    '.ind-pn .ind-row.on{color:' + TXT + ';}',

    /* ── TABS BAR (charts page) ── */
    '.tb{height:30px;background:' + BG2 + ';border-top:1px solid ' + LINE + ';display:flex;align-items:center;padding:0 4px;flex-shrink:0;}',
    '.tb-tab{height:24px;display:flex;align-items:center;padding:0 11px;font-size:10.5px;color:' + SUB + ';border-right:1px solid ' + LINE + ';cursor:pointer;font-weight:600;font-family:ui-monospace,monospace;}',
    '.tb-tab.act{background:' + BG + ';color:' + CYAN + ';border-bottom:2px solid ' + CYAN + ';}',
    '.tb-add{font-size:14px;color:' + SUB + ';padding:0 10px;cursor:pointer;}',
    '.tb-save{margin-left:auto;font-size:10px;padding:3px 9px;border:1px solid ' + LINE + ';border-radius:4px;color:' + TXT + ';cursor:pointer;margin-right:6px;}',

    /* ── RESEARCH ── */
    '.rs{position:absolute;top:120px;left:0;right:0;bottom:0;background:' + BG + ';display:flex;flex-direction:column;align-items:center;padding:50px 30px;overflow:hidden;}',
    '.rs-i{font-size:44px;margin-bottom:8px;}',
    '.rs h{font-size:24px;font-weight:700;color:' + TXT + ';margin:0 0 6px;}',
    '.rs p{font-size:12px;color:' + SUB + ';margin:0 0 22px;text-align:center;max-width:480px;}',
    '.rs-chips{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-bottom:22px;max-width:520px;}',
    '.rs-chip{font-size:10px;padding:5px 10px;border:1px solid ' + LINE + ';border-radius:14px;color:' + SUB + ';display:flex;align-items:center;gap:5px;}',
    '.rs-chip .d{width:6px;height:6px;border-radius:50%;}',
    '.rs-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;width:100%;max-width:680px;}',
    '.rs-c{background:' + PANEL + ';border:1px solid ' + LINE + ';border-radius:7px;padding:10px;}',
    '.rs-c .tg{font-size:9px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;margin-bottom:5px;}',
    '.rs-c .tk{font-size:11px;font-weight:700;font-family:ui-monospace,monospace;color:' + TXT + ';margin-bottom:3px;}',
    '.rs-c .h{font-size:10.5px;color:' + TXT + ';margin-bottom:4px;line-height:1.3;}',
    '.rs-c .e{font-size:9.5px;color:' + SUB + ';line-height:1.45;}',

    /* ── DONE ── */
    '.dn{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:30px;background:radial-gradient(ellipse at center,#0F172A,#06090F);}',
    '.dn h{font-size:28px;font-weight:800;color:' + TEAL + ';margin:0 0 6px;text-align:center;}',
    '.dn p{font-size:13px;color:' + SUB + ';margin:0 0 22px;text-align:center;}',
    '.dn-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%;max-width:520px;}',
    '.dn-c{background:' + PANEL + ';border:1px solid ' + LINE + ';border-radius:7px;padding:9px 12px;font-size:11px;color:' + SUB + ';display:flex;align-items:center;gap:8px;}',
    '.dn-c .ck{color:' + GREEN + ';font-weight:800;}',
    '.dn-cta{margin-top:18px;padding:12px 26px;background:' + TEAL + ';color:#06090F;border-radius:7px;font-size:13px;font-weight:800;cursor:pointer;}',

    /* Tour button (sv-header fallback) */
    '#svh-tour{display:inline-flex;align-items:center;gap:5px;font-family:Inter,system-ui,sans-serif;font-size:12px;font-weight:600;color:' + CYAN + ';border:1px solid rgba(56,189,248,.35);background:rgba(56,189,248,.06);padding:5px 11px;border-radius:6px;cursor:pointer;white-space:nowrap;flex-shrink:0;}',
    '#svh-tour:hover{background:rgba(56,189,248,.14);border-color:rgba(56,189,248,.6);color:#7DD3FC;}',
    '#svh-tour .svt-play-icon{font-size:8px;line-height:1;opacity:.85;}'
  ].join('');

  // ────────────────────────────────────────────────────────────────────────────
  // SHARED RENDERERS — App header (used by Dashboard, Charts, Screener)
  // ────────────────────────────────────────────────────────────────────────────
  function rHeader(activeTab, opts) {
    opts = opts || {};
    var tabs = ['Dashboard','Screener','Charts','Research'];
    var tape = ['AAPL','MSFT','NVDA','AMZN','GOOGL','META','TSLA','JPM','V','XOM','JNJ','WMT','MA','HD'];
    var quotes = {
      AAPL:[232.18,1.24],MSFT:[432.05,0.62],NVDA:[142.71,2.14],AMZN:[201.34,-0.41],GOOGL:[178.92,0.88],
      META:[582.21,1.06],TSLA:[358.77,-1.22],JPM:[251.40,0.34],V:[316.85,-0.18],XOM:[118.60,0.92],
      JNJ:[156.18,-0.24],WMT:[97.42,0.66],MA:[543.10,0.41],HD:[412.05,0.18]
    };
    var indices = [['SPY',584.32,0.41],['QQQ',512.06,0.62],['DIA',440.18,0.18],['IWM',233.42,1.21],['VIX',14.82,-3.40],['GLD',262.10,0.55],['TNX',4.32,-0.18]];

    var tapeHTML = tape.map(function(t){
      var q = quotes[t]; var up = q[1] >= 0;
      return '<span class="ahd-ti"><b>'+t+'</b><span class="px">'+q[0].toFixed(2)+'</span><span class="ch '+(up?'up':'dn')+'">'+(up?'▲':'▼')+Math.abs(q[1]).toFixed(2)+'%</span></span>';
    }).join('');

    var idxHTML = indices.map(function(i){
      var up = i[2] >= 0;
      return '<span class="ahd-idx-i"><span class="s">'+i[0]+'</span><span class="p">'+i[1].toFixed(2)+'</span><span class="c '+(up?'svh-up':'svh-dn')+'" style="color:'+(up?TEAL:ROSE)+';">'+(up?'+':'')+i[2].toFixed(2)+'%</span></span>';
    }).join('');

    var dropHTML = '';
    if (opts.showSearchDrop) {
      dropHTML =
        '<div class="ahd-drop">' +
          '<div class="ahd-sg" data-id="sgAAPL"><span class="t">AAPL</span><span class="n">Apple Inc.</span></div>' +
          '<div class="ahd-sg"><span class="t">AMD</span><span class="n">Advanced Micro Devices</span></div>' +
          '<div class="ahd-sg"><span class="t">AMZN</span><span class="n">Amazon.com Inc.</span></div>' +
        '</div>';
    }

    return '<div class="ahd">' +
      '<div class="ahd-nav">' +
        '<div class="ahd-l">' +
          '<div style="display:flex;align-items:center;gap:9px;">' +
            '<div class="ahd-logo">SV</div>' +
            '<div class="ahd-brand"><span class="s">Stock</span><span class="v">Vizor</span></div>' +
          '</div>' +
          '<div class="ahd-links">' +
            tabs.map(function(t){
              var id = t.toLowerCase();
              return '<span class="ahd-link'+(t===activeTab?' act':'')+'" data-id="nav-'+id+'">'+t+'</span>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="ahd-r">' +
          '<div class="ahd-srch"><input data-id="hsearch" class="'+(opts.fSearch?'act':'')+'" placeholder="Search ticker…" value="'+(opts.searchText||'')+'" />'+dropHTML+'</div>' +
          '<div class="ahd-mkt"><span class="ahd-mkt-dot"></span>Market Open · 10:24 ET</div>' +
          '<div class="ahd-tier">⚡ Premium</div>' +
          '<div class="ahd-tour" data-id="hdtour">▶ Tour</div>' +
          '<div class="ahd-out" data-id="hdout">⎋</div>' +
          '<div class="ahd-av"><span class="a1">F</span><span class="a2">D</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="ahd-tape"><div class="ahd-tape-track">'+tapeHTML+tapeHTML+'</div></div>' +
      '<div class="ahd-idx">'+idxHTML+'<span class="ahd-idx-d">Delayed · 15 min</span></div>' +
    '</div>';
  }

  // ────────────────────────────────────────────────────────────────────────────
  // PAGE RENDERERS
  // ────────────────────────────────────────────────────────────────────────────

  // ── Landing
  function rLanding(s) {
    return '<div class="lnd">' +
      '<div class="lnd-bg"></div>' +
      '<div class="lnd-nav">' +
        '<div style="display:flex;align-items:center;gap:9px;">' +
          '<div class="ahd-logo" style="width:30px;height:30px;font-size:13px;">SV</div>' +
          '<div class="lnd-brand-name"><span style="color:'+SVG_GREEN+';">Stock</span><span style="color:'+SVG_RED+';">Vizor</span></div>' +
        '</div>' +
        '<div class="lnd-cta">' +
          '<div class="lnd-btn" data-id="signin">Sign In</div>' +
          '<div class="lnd-btn pri" data-id="getstart">Get Started Free</div>' +
        '</div>' +
      '</div>' +
      '<div class="lnd-hero">' +
        '<h1>Trade with <span>conviction</span>, not guesswork.</h1>' +
        '<p>StockVizor pairs an AI analyst, multi-indicator confluence, and adaptive trade-plan generation into one workspace built for US retail investors.</p>' +
        '<div class="lnd-feats">' +
          '<div class="lnd-feat"><b>⟡ VizAI</b>Stream AI analysis on any ticker, with conviction scoring and risk callouts.</div>' +
          '<div class="lnd-feat"><b>◈ VizWatch</b>Personal watchlist with live prices, signals, and starred favorites.</div>' +
          '<div class="lnd-feat"><b>⟡ VizPlan</b>Auto-generated trade plans with entry, stop, and target levels.</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  // ── Auth modal (sign-up)
  function rAuthModal(s) {
    var mode = s.authMode || 'signup';
    return rLanding(s) +
      '<div style="position:absolute;inset:0;background:rgba(6,9,18,.85);z-index:40;"></div>' +
      '<div class="auth">' +
        '<div class="auth-tabs">' +
          '<div class="auth-tab '+(mode==='signin'?'act':'')+'" data-id="atSignin">Sign In</div>' +
          '<div class="auth-tab '+(mode==='signup'?'act':'')+'" data-id="atSignup">Get Started</div>' +
        '</div>' +
        '<div class="auth-lbl">Email</div>' +
        '<div class="auth-fld'+(s.fEmail?' act':'')+'" data-id="aEmail"><span data-typ="email">'+(s.email||'')+'</span>'+(s.fEmail?'<span class="auth-cur"></span>':'')+'</div>' +
        '<div class="auth-lbl">Password</div>' +
        '<div class="auth-fld'+(s.fPwd?' act':'')+'" data-id="aPwd"><span data-typ="pwd">'+(s.pwd||'')+'</span>'+(s.fPwd?'<span class="auth-cur"></span>':'')+'</div>' +
        (mode==='signup' ? (
          '<div class="auth-lbl">Display Name</div>' +
          '<div class="auth-fld'+(s.fName?' act':'')+'" data-id="aName"><span data-typ="name">'+(s.name||'')+'</span>'+(s.fName?'<span class="auth-cur"></span>':'')+'</div>'
        ) : '') +
        '<div class="auth-cta" data-id="aSubmit">'+(mode==='signup'?'Create Free Account':'Sign In →')+'</div>' +
        '<div class="auth-foot">By signing up you agree to the disclaimer on the next screen.</div>' +
      '</div>';
  }

  // ── Disclaimer
  function rDisclaimer(s) {
    var ck1 = s.ck1 ? 'ck':'', ck2 = s.ck2 ? 'ck':'';
    var enabled = s.ck1 && s.ck2;
    return '<div class="lnd"><div class="lnd-bg"></div></div>' +
      '<div style="position:absolute;inset:0;background:rgba(6,9,18,.85);z-index:40;"></div>' +
      '<div class="dsc">' +
        '<h>⚠️ Risk Disclaimer & Terms</h>' +
        '<div class="dsc-bd">StockVizor provides analysis tools and educational content only. We are not a brokerage; we do not execute trades or provide personalized financial advice. All trading involves risk of loss. By continuing you confirm you have read and understood:</div>' +
        '<div class="dsc-cb '+ck1+'" data-id="dsCk1"><div class="dsc-box"></div><div>I understand StockVizor signals are <b>educational tools</b>, not investment recommendations, and that I am solely responsible for my trading decisions.</div></div>' +
        '<div class="dsc-cb '+ck2+'" data-id="dsCk2"><div class="dsc-box"></div><div>I have read and accept the <b>Terms of Service</b> and <b>Privacy Policy</b>.</div></div>' +
        '<div class="dsc-cta '+(enabled?'':'dis')+'" data-id="dsCta">I Agree &amp; Continue →</div>' +
      '</div>';
  }

  // ── Plan picker
  function rPlans(s) {
    var sel = s.planSel || null;
    return '<div class="plans">' +
      '<h>Choose your plan</h>' +
      '<div class="plans-sub">All plans include a 5-day Premium trial. Cancel anytime.</div>' +
      '<div class="plans-grid">' +
        '<div class="plan'+(sel==='free'?' act':'')+'" data-id="pFree">' +
          '<div class="plan-name">Free Trial</div>' +
          '<div class="plan-price">$0<small> / 5 days</small></div>' +
          '<div class="plan-feats">' +
            '<div>✓ Premium for 5 days</div>' +
            '<div>✓ VizAI 10 calls/day</div>' +
            '<div>✓ All charts & indicators</div>' +
            '<div>✓ VizWatch up to 10 tickers</div>' +
          '</div>' +
          '<div class="plan-cta" data-id="pFreeCta">Start Free Trial</div>' +
        '</div>' +
        '<div class="plan'+(sel==='pro'?' act':'')+'" data-id="pPro">' +
          '<div class="plan-rec">RECOMMENDED</div>' +
          '<div class="plan-name">Pro</div>' +
          '<div class="plan-price">$19<small> / month</small></div>' +
          '<div class="plan-feats">' +
            '<div>✓ Unlimited VizAI</div>' +
            '<div>✓ VizPlan trade plans</div>' +
            '<div>✓ Drawing tools & multi-tab</div>' +
            '<div>✓ Screener with all presets</div>' +
            '<div>✓ Telegram alerts</div>' +
          '</div>' +
          '<div class="plan-cta">Start Pro</div>' +
        '</div>' +
        '<div class="plan'+(sel==='premium'?' act':'')+'" data-id="pPrem">' +
          '<div class="plan-name">Premium</div>' +
          '<div class="plan-price">$39<small> / month</small></div>' +
          '<div class="plan-feats">' +
            '<div>✓ Everything in Pro</div>' +
            '<div>✓ Prediction Cone & WBR</div>' +
            '<div>✓ Options Analyzer</div>' +
            '<div>✓ Priority AI access</div>' +
            '<div>✓ API access</div>' +
          '</div>' +
          '<div class="plan-cta alt">Subscribe Premium</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  // ── Dashboard (full /v layout)
  function rDashboard(s) {
    var watchTickers = s.watch || [];
    var favs = watchTickers.filter(function(t){ return t.fav; });
    var others = watchTickers.filter(function(t){ return !t.fav; });
    var rowsHTML = '';
    function rRow(t, active){
      var ch = t.chg || 0; var sign = ch>=0?'+':'';
      var sig = t.sig || '';
      var sigCls = sig === 'B+' ? 'bp' : sig === 'B' ? 'b' : sig === 'S' ? 's' : sig === 'S+' ? 'sp' : '';
      return '<div class="vw-row'+(t.tk===active?' act':'')+'" data-id="row-'+t.tk+'">' +
        '<span class="vw-star'+(t.fav?' on':'')+'" data-id="star-'+t.tk+'">'+(t.fav?'★':'☆')+'</span>' +
        '<span class="vw-tk">'+t.tk+'</span>' +
        (sig ? '<span class="vw-sig '+sigCls+'">'+sig+'</span>' : '') +
        '<span class="vw-ch '+(ch>=0?'up':'dn')+'">'+sign+ch.toFixed(2)+'%</span>' +
      '</div>';
    }
    if (favs.length) { rowsHTML += '<div class="vw-sec">★ Favorites</div>'; favs.forEach(function(t){ rowsHTML+=rRow(t,s.activeTk); }); }
    if (others.length) { rowsHTML += '<div class="vw-sec">Watchlist</div>'; others.forEach(function(t){ rowsHTML+=rRow(t,s.activeTk); }); }
    if (!watchTickers.length) rowsHTML += '<div style="padding:24px 12px;text-align:center;color:'+MUTED+';font-size:11px;">Type a symbol above and click +Add.</div>';

    var widgets = '';
    if (s.activeTk) {
      widgets =
        '<div class="rw-card" data-id="cardSig">' +
          '<h>⟡ Signal Details</h>' +
          '<div class="rw-conv">'+(s.conv||'4.2')+' <small>/ 5 conviction</small><span class="rw-emoji">🟢</span></div>' +
          '<div style="font-size:9px;color:'+SUB+';margin-top:3px;">Strong Buy · Multi-indicator confluence</div>' +
          '<div class="rw-fac">' +
            '<div><span>RSI (14)</span><span class="v">62 · Bullish</span></div>' +
            '<div><span>MACD</span><span class="v">+0.84 · Above signal</span></div>' +
            '<div><span>SMA 50/200</span><span class="v">Golden Cross</span></div>' +
            '<div><span>ADX</span><span>28 · Trending</span></div>' +
            '<div><span>Volume</span><span class="v">+18% vs avg</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="rw-card" data-id="cardTg">' +
          '<h>◈ Targets · Prediction Cone</h>' +
          '<div class="tg-bar">' +
            '<div class="tg-line"></div>' +
            '<div class="tg-mk" style="left:8%;background:'+RED+';"></div><div class="tg-mk-px" style="left:8%;">228.4</div><div class="tg-mk-lbl" style="left:8%;color:'+RED+';">S2</div>' +
            '<div class="tg-mk" style="left:25%;background:'+AMBER+';"></div><div class="tg-mk-px" style="left:25%;">230.1</div><div class="tg-mk-lbl" style="left:25%;color:'+AMBER+';">S1</div>' +
            '<div class="tg-mk" style="left:45%;background:'+CYAN+';"></div><div class="tg-mk-px" style="left:45%;">232.2</div><div class="tg-mk-lbl" style="left:45%;color:'+CYAN+';font-weight:800;">NOW</div>' +
            '<div class="tg-mk" style="left:65%;background:'+TEAL+';"></div><div class="tg-mk-px" style="left:65%;">234.0</div><div class="tg-mk-lbl" style="left:65%;color:'+TEAL+';">R1</div>' +
            '<div class="tg-mk" style="left:80%;background:'+GREEN+';"></div><div class="tg-mk-px" style="left:80%;">236.5</div><div class="tg-mk-lbl" style="left:80%;color:'+GREEN+';">R2</div>' +
            '<div class="tg-mk" style="left:95%;background:'+VIOLET+';"></div><div class="tg-mk-px" style="left:95%;">240.0</div><div class="tg-mk-lbl" style="left:95%;color:'+VIOLET+';">T1</div>' +
          '</div>' +
          '<div class="tg-tbl">' +
            '<div><span>Upside to T1</span><span style="color:'+GREEN+';">+3.4%</span></div>' +
            '<div><span>Downside to S2</span><span style="color:'+RED+';">-1.6%</span></div>' +
            '<div><span>Reward / Risk</span><span style="color:'+TEAL+';">2.13×</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="rw-card" data-id="cardMet">' +
          '<h>📊 Tech Meters</h>' +
          '<div class="rw-fac" style="margin-top:0;">' +
            '<div><span>RSI Momentum</span><span class="v">Strong</span></div>' +
            '<div><span>MACD Trend</span><span class="v">Bullish</span></div>' +
            '<div><span>ADX Strength</span><span>Moderate</span></div>' +
            '<div><span>Bollinger</span><span>Mid-band</span></div>' +
            '<div><span>Stochastic</span><span class="r">Overbought</span></div>' +
          '</div>' +
        '</div>';
    } else {
      widgets = '<div style="padding:30px 14px;text-align:center;color:'+MUTED+';font-size:11px;">Select a ticker from VizWatch to see live signals, targets, and meters.</div>';
    }

    return rHeader('Dashboard', s) +
      '<div class="abd">' +
        '<div class="vw">' +
          '<h>◈ VizWatch <span style="color:'+MUTED+';font-weight:500;font-size:9px;margin-left:auto;">'+watchTickers.length+'</span></h>' +
          '<div class="vw-add">' +
            '<div class="vw-input'+(s.fAdd?' act':'')+'" data-id="addInput"><span data-typ="add">'+(s.addText||'')+'</span>'+(s.fAdd?'<span class="auth-cur"></span>':'')+'</div>' +
            '<div class="vw-add-btn" data-id="addBtn">+ Add</div>' +
          '</div>' +
          '<div style="flex:1;overflow:hidden;">'+rowsHTML+'</div>' +
        '</div>' +
        '<div class="cc">' +
          '<div class="cc-tb">' +
            (s.activeTk ? (
              '<div class="cc-sym">'+s.activeTk+'</div>' +
              '<div class="cc-pr">$'+s.activePxN+'</div>' +
              '<div class="cc-ohlc"><span>O <b>231.40</b></span><span>H <b>233.18</b></span><span>L <b>230.85</b></span><span>C <b>232.18</b></span><span>V <b>54.2M</b></span></div>' +
              '<div class="cc-tf">' +
                '<span class="'+(s.tf==='1D'?'act':'')+'" data-id="tf1d">1D</span>' +
                '<span class="'+(s.tf==='1W'?'act':'')+'" data-id="tf1w">1W</span>' +
                '<span class="'+(s.tf==='1M'?'act':'')+'" data-id="tf1m">1M</span>' +
              '</div>' +
              '<div class="cc-ind">' +
                '<span class="'+(s.sma20?'act':'')+'" data-id="sma20">SMA20</span>' +
                '<span class="'+(s.sma50?'act':'')+'" data-id="sma50">SMA50</span>' +
                '<span class="'+(s.sma200?'act':'')+'" data-id="sma200">SMA200</span>' +
              '</div>'
            ) : '<div style="font-size:11px;color:'+MUTED+';">Select a ticker from VizWatch →</div>') +
          '</div>' +
          '<div class="cc-chart">' +
            (s.activeTk ? rChart(s) : '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:'+MUTED+';font-size:13px;">Pick a ticker to view its chart</div>') +
            (s.showVai ? rVai(s) : '') +
            (s.showVpf ? rVpf(s) : '') +
          '</div>' +
        '</div>' +
        '<div class="rw">'+widgets+'</div>' +
      '</div>';
  }

  // ── Charts page (full /charts layout)
  function rCharts(s) {
    var inds = s.inds || {sc:false,bb:false,kc:false,dc:false,sq:false};
    var indPanel = s.showInds ?
      '<div class="ind-pn">' +
        '<h>⚡ Indicators</h>' +
        '<div class="ind-row '+(inds.sc?'on':'')+'" data-id="iSc"><span>Smart Candles</span><span class="sw"></span></div>' +
        '<div class="ind-row '+(inds.bb?'on':'')+'" data-id="iBb"><span>Bollinger Bands</span><span class="sw"></span></div>' +
        '<div class="ind-row '+(inds.kc?'on':'')+'" data-id="iKc"><span>Keltner Channel</span><span class="sw"></span></div>' +
        '<div class="ind-row '+(inds.dc?'on':'')+'" data-id="iDc"><span>Donchian Channel</span><span class="sw"></span></div>' +
        '<div class="ind-row '+(inds.sq?'on':'')+'" data-id="iSq"><span>TTM Squeeze</span><span class="sw"></span></div>' +
        '<div class="ind-row" data-id="iSt"><span>Stochastic</span><span class="sw"></span></div>' +
        '<div class="ind-row" data-id="iWb"><span>Williams %R</span><span class="sw"></span></div>' +
      '</div>' : '';

    var drawTools = '<div class="cc-draw">' +
      '<span class="'+(s.draw==='hl'?'act':'')+'" data-id="dHl" title="Horizontal Line">━</span>' +
      '<span class="'+(s.draw==='tl'?'act':'')+'" data-id="dTl" title="Trendline">╱</span>' +
      '<span class="'+(s.draw==='fb'?'act':'')+'" data-id="dFb" title="Fibonacci">⌘</span>' +
      '<span class="'+(s.draw==='rc'?'act':'')+'" data-id="dRc" title="Rectangle">▭</span>' +
    '</div>';

    var prefs = s.showPrefs ?
      '<div class="pf">' +
        '<h>⚙ Preferences</h>' +
        '<div class="pf-sec">Background</div>' +
        '<div class="pf-row">' +
          '<div class="pf-chip act" data-id="bgNavy">Deep Navy</div>' +
          '<div class="pf-chip" data-id="bgBlack">Pitch Black</div>' +
          '<div class="pf-chip">Midnight</div>' +
          '<div class="pf-chip">Charcoal</div>' +
        '</div>' +
        '<div class="pf-sec">Accent</div>' +
        '<div class="pf-row">' +
          '<div class="pf-chip act" style="color:'+TEAL+';border-color:'+TEAL+';">Teal</div>' +
          '<div class="pf-chip">Blue</div>' +
          '<div class="pf-chip">Purple</div>' +
          '<div class="pf-chip">Gold</div>' +
          '<div class="pf-chip">Rose</div>' +
        '</div>' +
        '<div class="pf-sec">Chart Type</div>' +
        '<div class="pf-sw">' +
          '<div class="pf-chip act">Cinematic 3D</div>' +
          '<div class="pf-chip">Normal</div>' +
          '<div class="pf-chip">Monochrome</div>' +
          '<div class="pf-chip">Heikin Ashi</div>' +
        '</div>' +
        '<div class="pf-sec">Drawing Line Weight</div>' +
        '<div class="pf-row">' +
          '<div class="pf-chip">1px</div>' +
          '<div class="pf-chip act">1.5px</div>' +
          '<div class="pf-chip">2px</div>' +
          '<div class="pf-chip">3px</div>' +
        '</div>' +
        '<div class="pf-sec">Widgets</div>' +
        '<div class="pf-tog on"><span>Indices Strip</span><span class="sw"></span></div>' +
        '<div class="pf-tog on"><span>Signal Levels</span><span class="sw"></span></div>' +
        '<div class="pf-tog on"><span>Tech Meters</span><span class="sw"></span></div>' +
        '<div class="pf-tog"><span>ATR Forecast</span><span class="sw"></span></div>' +
      '</div>' : '';

    var tabsHTML = '<div class="tb">' +
      (s.tabs || ['AAPL']).map(function(t,i){
        return '<div class="tb-tab'+(i===(s.activeTabIdx||0)?' act':'')+'" data-id="tab-'+t+'">'+t+'</div>';
      }).join('') +
      '<span class="tb-add" data-id="tabAdd">+</span>' +
      '<div class="tb-save" data-id="tabSave">Save Tabs</div>' +
    '</div>';

    return rHeader('Charts', s) +
      '<div class="abd" style="right:'+(s.showPrefs?'300px':'0')+';">' +
        '<div class="vw">' +
          '<h>◈ VizWatch</h>' +
          '<div class="vw-row act"><span class="vw-star on">★</span><span class="vw-tk">AAPL</span><span class="vw-sig bp">B+</span></div>' +
          '<div class="vw-row"><span class="vw-star on">★</span><span class="vw-tk">NVDA</span><span class="vw-sig b">B</span></div>' +
          '<div class="vw-row"><span class="vw-star">☆</span><span class="vw-tk">MSFT</span><span class="vw-sig b">B</span></div>' +
          '<div class="vw-row"><span class="vw-star">☆</span><span class="vw-tk">SPY</span></div>' +
        '</div>' +
        '<div class="cc">' +
          '<div class="cc-tb">' +
            '<div class="cc-sym">'+s.activeTk+'</div>' +
            '<div class="cc-pr">$'+s.activePxN+'</div>' +
            '<div class="cc-ohlc"><span>O <b>231.40</b></span><span>H <b>233.18</b></span><span>L <b>230.85</b></span></div>' +
            '<div class="cc-tf">' +
              '<span class="'+(s.tf==='15M'?'act':'')+'" data-id="tf15m">15M</span>' +
              '<span class="'+(s.tf==='1D'?'act':'')+'" data-id="tf1d">1D</span>' +
              '<span class="'+(s.tf==='1W'?'act':'')+'" data-id="tf1w">1W</span>' +
              '<span class="'+(s.tf==='1M'?'act':'')+'" data-id="tf1m">1M</span>' +
            '</div>' +
            '<div class="cc-actions">' +
              '<div class="cc-act" data-id="indBtn">⚡ Indicators</div>' +
              '<div class="cc-act" data-id="prefBtn">⚙ Preferences</div>' +
            '</div>' +
          '</div>' +
          '<div class="cc-chart">' +
            rChart(s) +
            drawTools +
            indPanel +
          '</div>' +
          tabsHTML +
        '</div>' +
      '</div>' +
      prefs;
  }

  // ── Screener page
  function rScreener(s) {
    var preset = s.preset || '';
    var rows = s.results || [];
    var hovBdg = s.hoverBadge;
    var hov = hovBdg ?
      '<div class="sc-hov" style="left:'+hovBdg.x+'px;top:'+hovBdg.y+'px;">' +
        '<h>🟢🟢 Strong Buy</h>' +
        '<div style="font-size:10px;color:'+SUB+';">Confluence score: <b style="color:'+TXT+';">4.2 / 5</b></div>' +
        '<div class="why"><div style="color:'+TXT+';font-weight:700;margin-top:6px;font-size:10.5px;">Why this signal</div>' +
          '<div>✓ RSI 62 — bullish momentum</div>' +
          '<div>✓ MACD above signal line</div>' +
          '<div>✓ Price above SMA50 &amp; SMA200</div>' +
          '<div>✓ ADX 28 — trending</div>' +
          '<div>✗ Stochastic overbought (caution)</div>' +
        '</div>' +
      '</div>' : '';

    return rHeader('Screener', s) +
      '<div class="sc">' +
        '<div class="sc-fl">' +
          '<h>Asset Type</h>' +
          '<div class="sc-tog"><span class="'+(s.asset==='stocks'?'act':'')+'" data-id="asStocks">Stocks</span><span class="'+(s.asset==='etfs'?'act':'')+'" data-id="asEtfs">ETFs</span></div>' +
          '<h>Quick Presets</h>' +
          '<div class="sc-presets">' +
            '<div class="sc-pre '+(preset==='gc'?'act':'')+'" data-id="prGc">Golden Cross</div>' +
            '<div class="sc-pre '+(preset==='dc'?'act':'')+'" data-id="prDc">Death Cross</div>' +
            '<div class="sc-pre '+(preset==='vcp'?'act':'')+'" data-id="prVcp">◈ VCP</div>' +
            '<div class="sc-pre '+(preset==='ro'?'act':'')+'" data-id="prRo">RSI Oversold</div>' +
            '<div class="sc-pre '+(preset==='sq'?'act':'')+'" data-id="prSq">TTM Squeeze</div>' +
            '<div class="sc-pre '+(preset==='mb'?'act':'')+'" data-id="prMb">MACD Bullish</div>' +
          '</div>' +
          '<h>Filters</h>' +
          '<div class="sc-fld"><div class="l">Price min/max</div><div style="display:flex;gap:4px;"><div class="i" style="flex:1;">$5</div><div class="i" style="flex:1;">$500</div></div></div>' +
          '<div class="sc-fld"><div class="l">Volume (min)</div><div class="i">1,000,000</div></div>' +
          '<div class="sc-fld"><div class="l">RSI range</div><div style="display:flex;gap:4px;"><div class="i" style="flex:1;">30</div><div class="i" style="flex:1;">70</div></div></div>' +
          '<div class="sc-fld"><div class="l">Sector</div><div class="i">All sectors ▾</div></div>' +
          '<div class="sc-run" data-id="scRun">▶ Run Screener</div>' +
        '</div>' +
        '<div class="sc-rt">' +
          '<div class="sc-bar">' +
            '<span>Universe: <b>2,847</b></span>' +
            '<span>Showing: <b>'+rows.length+'</b></span>' +
            (rows.length ? '<span class="pill gp">'+(s.bullCount||0)+' bullish</span><span class="pill rp">'+(s.bearCount||0)+' bearish</span>' : '<span style="color:'+MUTED+';">— Run a scan to populate —</span>') +
            '<span class="csv" data-id="csvBtn">⤓ Export CSV</span>' +
          '</div>' +
          '<div class="sc-pb"><div class="sc-pb-fill" style="width:'+(s.scPb||0)+'%;"></div></div>' +
          '<div class="sc-tbl">' +
            '<div class="sc-th">' +
              '<span data-id="thT">Ticker</span>' +
              '<span data-id="thP">Price</span>' +
              '<span data-id="thC">Chg %</span>' +
              '<span>Sig</span>' +
              '<span data-id="thR">RSI '+(s.sortBy==='rsi'?'▼':'')+'</span>' +
              '<span>%SMA20</span>' +
              '<span>%SMA200</span>' +
              '<span>Vol×</span>' +
              '<span>ADX</span>' +
            '</div>' +
            (rows.length ? rows.map(function(r,i){
              return '<div class="sc-tr" data-id="rrow-'+r.tk+'">' +
                '<span><b style="color:'+TXT+';">'+r.tk+'</b></span>' +
                '<span>'+r.px+'</span>' +
                '<span class="'+(r.chg>=0?'up':'dn')+'">'+(r.chg>=0?'+':'')+r.chg.toFixed(2)+'%</span>' +
                '<span><span class="badge '+(r.sig==='B+'?'bp':r.sig==='B'?'b':r.sig==='S'?'s':'sp')+'" data-id="bdg-'+r.tk+'">'+r.sig+'</span></span>' +
                '<span>'+r.rsi+'</span>' +
                '<span class="'+(r.s20>=0?'up':'dn')+'">'+(r.s20>=0?'+':'')+r.s20+'%</span>' +
                '<span class="'+(r.s200>=0?'up':'dn')+'">'+(r.s200>=0?'+':'')+r.s200+'%</span>' +
                '<span>'+r.vol+'×</span>' +
                '<span>'+r.adx+'</span>' +
              '</div>';
            }).join('') : '<div style="padding:40px;text-align:center;color:'+MUTED+';font-size:12px;">Set filters and click <b style="color:'+TEAL+';">Run Screener</b> to scan the universe.</div>') +
          '</div>' +
        '</div>' +
        hov +
      '</div>';
  }

  // ── Research page
  function rResearch(s) {
    return rHeader('Research', s) +
      '<div class="rs">' +
        '<div class="rs-i">📊</div>' +
        '<h>Research Center</h>' +
        '<p>Deep-dive analysis, stock thesis notes, sector breakdowns, and earnings commentary — all in one place. Coming soon.</p>' +
        '<div class="rs-chips">' +
          '<div class="rs-chip"><span class="d" style="background:'+CYAN+';"></span>Stock Thesis Notes</div>' +
          '<div class="rs-chip"><span class="d" style="background:'+VIOLET+';"></span>Sector Rotation</div>' +
          '<div class="rs-chip"><span class="d" style="background:'+AMBER+';"></span>Earnings Analysis</div>' +
          '<div class="rs-chip"><span class="d" style="background:'+TEAL+';"></span>Macro Commentary</div>' +
          '<div class="rs-chip"><span class="d" style="background:'+RED+';"></span>Risk Watchlist</div>' +
          '<div class="rs-chip"><span class="d" style="background:'+GREEN+';"></span>Screener Playbooks</div>' +
        '</div>' +
        '<div class="rs-cards">' +
          '<div class="rs-c"><div class="tg" style="color:'+CYAN+';">THESIS</div><div class="tk">NVDA</div><div class="h">Blackwell ramp + AI infra demand</div><div class="e">B100/B200 supply normalizing in Q2; hyperscaler capex guides up 18% YoY…</div></div>' +
          '<div class="rs-c"><div class="tg" style="color:'+VIOLET+';">SECTOR</div><div class="tk">XLF · KRE</div><div class="h">Regional bank underperformance</div><div class="e">CRE exposure + NIM compression weigh on KRE relative to XLF; rotation watch…</div></div>' +
          '<div class="rs-c"><div class="tg" style="color:'+TEAL+';">MACRO</div><div class="tk">TNX</div><div class="h">Yields pressure multiples</div><div class="e">10Y above 4.3% historically caps S&amp;P forward P/E near 19×; positioning data…</div></div>' +
        '</div>' +
      '</div>';
  }

  // ── Done
  function rDone(s) {
    return '<div class="dn">' +
      '<h>You\'ve seen the full StockVizor.</h>' +
      '<p>From sign-up to trade plan — every feature, every page.</p>' +
      '<div class="dn-grid">' +
        '<div class="dn-c"><span class="ck">✓</span> Sign-up flow with disclaimer &amp; plan picker</div>' +
        '<div class="dn-c"><span class="ck">✓</span> Animated header: tabs, search, market clock</div>' +
        '<div class="dn-c"><span class="ck">✓</span> Ticker tape &amp; index strip (live)</div>' +
        '<div class="dn-c"><span class="ck">✓</span> VizWatch with favorites and signal badges</div>' +
        '<div class="dn-c"><span class="ck">✓</span> Multi-timeframe charts &amp; SMA overlays</div>' +
        '<div class="dn-c"><span class="ck">✓</span> Signal Details: confluence + factors</div>' +
        '<div class="dn-c"><span class="ck">✓</span> Targets &amp; Prediction Cone</div>' +
        '<div class="dn-c"><span class="ck">✓</span> Screener: presets, filters, hover-why panel</div>' +
        '<div class="dn-c"><span class="ck">✓</span> Charts page: 10+ indicators, drawing tools</div>' +
        '<div class="dn-c"><span class="ck">✓</span> Preferences: themes, accents, line weights</div>' +
        '<div class="dn-c"><span class="ck">✓</span> Multi-tab workspace (save layouts)</div>' +
        '<div class="dn-c"><span class="ck">✓</span> VizAI streaming &amp; VizPlan trade plans</div>' +
      '</div>' +
      '<div class="dn-cta" data-id="dnCta">Start using StockVizor →</div>' +
    '</div>';
  }

  // ── Chart SVG (reused by Dashboard + Charts)
  function rChart(s) {
    var data = s.tf === '1M' || s.tf === '1W'
      ? [220,222,219,224,226,228,225,229,231,230,233,231,235,234,237,236,239,237,240,238,241,242,240,243,242,244,243,245,244,232]
      : s.tf === '15M'
      ? [231.4,231.6,231.5,231.9,232.1,232.0,231.8,232.3,232.5,232.4,232.7,232.6,232.4,232.5,232.6,232.3,232.5,232.4,232.6,232.2,232.4,232.18]
      : [228,229,228,230,231,229,232,233,231,234,232,235,234,236,235,237,236,235,237,236,238,237,232];
    var lo = Math.min.apply(null, data) - 1;
    var hi = Math.max.apply(null, data) + 1;
    var n = data.length;
    function xp(i) { return ((i + 0.5) / n) * 100; }
    function yp(v) { return ((hi - v) / (hi - lo)) * 100; }
    var bodies = '';
    for (var i = 0; i < n; i++) {
      var v = data[i];
      var prev = i ? data[i-1] : v;
      var open = prev, close = v;
      var high = Math.max(open, close) + 0.5;
      var low = Math.min(open, close) - 0.5;
      var up = close >= open;
      var bx = xp(i) - (90 / n / 2);
      var bw = 90 / n;
      var bt = yp(Math.max(open, close));
      var bb = yp(Math.min(open, close));
      var bh = Math.max(0.6, bb - bt);
      var clr = up ? GREEN : RED;
      bodies += '<line x1="' + xp(i) + '" y1="' + yp(high) + '" x2="' + xp(i) + '" y2="' + yp(low) + '" stroke="' + clr + '" stroke-width=".25" />';
      bodies += '<rect x="' + bx + '" y="' + bt + '" width="' + bw + '" height="' + bh + '" fill="' + clr + '" />';
    }
    var smaLines = '';
    function smaLine(period, color){
      if (n <= period) return '';
      var pts = '';
      for (var j = period-1; j < n; j++) {
        var sum = 0;
        for (var k = 0; k < period; k++) sum += data[j-k];
        pts += xp(j) + ',' + yp(sum/period) + ' ';
      }
      return '<polyline points="' + pts + '" fill="none" stroke="' + color + '" stroke-width=".4" stroke-linejoin="round" />';
    }
    if (s.sma20 !== false) smaLines += smaLine(5, AMBER);
    if (s.sma50)           smaLines += smaLine(10, CYAN);
    if (s.sma200)          smaLines += smaLine(20, VIOLET);

    var bb = '';
    if (s.inds && s.inds.bb) {
      var upPts = '', dnPts = '';
      for (var p = 4; p < n; p++) {
        var avg = (data[p]+data[p-1]+data[p-2]+data[p-3]+data[p-4]) / 5;
        upPts += xp(p) + ',' + yp(avg+1.8) + ' ';
        dnPts += xp(p) + ',' + yp(avg-1.8) + ' ';
      }
      bb = '<polyline points="' + upPts + '" fill="none" stroke="' + VIOLET + '" stroke-width=".25" stroke-dasharray="1,1" />' +
           '<polyline points="' + dnPts + '" fill="none" stroke="' + VIOLET + '" stroke-width=".25" stroke-dasharray="1,1" />';
    }

    var overlay = '';
    if (s.showPlan) {
      var entry = data[n-1];
      var stop = entry - 4;
      var t1 = entry + 4;
      var t2 = entry + 8;
      overlay += '<rect x="0" y="' + yp(entry) + '" width="100" height="' + (yp(stop) - yp(entry)) + '" fill="rgba(239,68,68,.06)" />';
      overlay += '<rect x="0" y="' + yp(t2) + '" width="100" height="' + (yp(entry) - yp(t2)) + '" fill="rgba(34,197,94,.06)" />';
      overlay += '<line x1="0" y1="' + yp(entry) + '" x2="100" y2="' + yp(entry) + '" stroke="' + CYAN + '" stroke-width=".25" stroke-dasharray="2,2" />';
      overlay += '<line x1="0" y1="' + yp(stop) + '" x2="100" y2="' + yp(stop) + '" stroke="' + RED + '" stroke-width=".25" stroke-dasharray="2,2" />';
      overlay += '<line x1="0" y1="' + yp(t1) + '" x2="100" y2="' + yp(t1) + '" stroke="' + GREEN + '" stroke-width=".25" stroke-dasharray="2,2" />';
      overlay += '<line x1="0" y1="' + yp(t2) + '" x2="100" y2="' + yp(t2) + '" stroke="' + GREEN + '" stroke-width=".25" stroke-dasharray="2,2" />';
      overlay += '<rect x="84" y="' + (yp(entry) - 1.5) + '" width="15" height="3" fill="' + CYAN + '" />';
      overlay += '<text x="91.5" y="' + (yp(entry) + 0.7) + '" font-size="2" font-weight="700" fill="#0B1220" text-anchor="middle">ENTRY</text>';
      overlay += '<rect x="84" y="' + (yp(t1) - 1.5) + '" width="15" height="3" fill="' + GREEN + '" />';
      overlay += '<text x="91.5" y="' + (yp(t1) + 0.7) + '" font-size="2" font-weight="700" fill="#0B1220" text-anchor="middle">EXIT T1</text>';
      overlay += '<rect x="84" y="' + (yp(t2) - 1.5) + '" width="15" height="3" fill="' + GREEN + '" />';
      overlay += '<text x="91.5" y="' + (yp(t2) + 0.7) + '" font-size="2" font-weight="700" fill="#0B1220" text-anchor="middle">EXIT T2</text>';
      overlay += '<rect x="84" y="' + (yp(stop) - 1.5) + '" width="15" height="3" fill="' + RED + '" />';
      overlay += '<text x="91.5" y="' + (yp(stop) + 0.7) + '" font-size="2" font-weight="700" fill="#0B1220" text-anchor="middle">STOP</text>';
    }

    var draw = '';
    if (s.draw === 'hl') draw = '<line x1="0" y1="' + yp(data[n-1]+1.5) + '" x2="100" y2="' + yp(data[n-1]+1.5) + '" stroke="' + ROSE + '" stroke-width=".4" />';
    if (s.draw === 'tl') draw = '<line x1="10" y1="80" x2="92" y2="35" stroke="' + ROSE + '" stroke-width=".4" />';
    if (s.draw === 'fb') {
      draw = '';
      [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].forEach(function(f, idx){
        var ll = ['0%','23.6%','38.2%','50%','61.8%','78.6%','100%'][idx];
        var y = 30 + (60 * f);
        draw += '<line x1="0" y1="'+y+'" x2="100" y2="'+y+'" stroke="' + GOLD + '" stroke-width=".22" stroke-dasharray="1.5,1" />';
        draw += '<text x="2" y="'+(y-0.5)+'" font-size="1.6" fill="' + GOLD + '">'+ll+'</text>';
      });
    }
    if (s.draw === 'rc') draw = '<rect x="40" y="42" width="35" height="18" fill="rgba(244,63,94,.08)" stroke="' + ROSE + '" stroke-width=".3" />';

    return '<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;">' +
      '<defs><pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M 10 0 L 0 0 0 10" fill="none" stroke="#1F2937" stroke-width=".15"/></pattern></defs>' +
      '<rect width="100" height="100" fill="url(#grid)" />' +
      bodies + bb + smaLines + overlay + draw +
    '</svg>';
  }

  function rVai(s) {
    return '<div class="vai">' +
      '<div class="vai-hd">⟡ VizAI Analyze <span class="vai-bdg">'+(s.vaiDone?'COMPLETE':'STREAMING')+'</span></div>' +
      '<div class="vai-bd">'+(s.vaiText||'')+(s.vaiDone?'':'<span class="vai-cur"></span>')+'</div>' +
    '</div>';
  }

  function rVpf(s) {
    var shares = s.budget ? Math.floor(parseInt(s.budget,10)/232.18) : 0;
    return '<div class="vpf">' +
      '<h>⟡ VizAI Trade Plan</h>' +
      '<div class="row">' +
        '<div class="col"><div class="vpf-lbl">Direction</div><div class="vpf-tog"><span class="act">LONG</span><span>SHORT</span></div></div>' +
        '<div class="col"><div class="vpf-lbl">Entry</div><div class="vpf-fld">$232.18</div></div>' +
      '</div>' +
      '<div class="row">' +
        '<div class="col"><div class="vpf-lbl">Budget (USD)</div>' +
          '<div class="vpf-fld'+(s.fBudget?' act':'')+'" data-id="budgetFld"><span data-typ="budget">'+(s.budget||'')+'</span>'+(s.fBudget?'<span class="auth-cur"></span>':'')+'</div>' +
        '</div>' +
        '<div class="col"><div class="vpf-lbl">Risk Tolerance</div><div class="vpf-fld">2.0× ATR</div></div>' +
      '</div>' +
      '<div class="row" style="margin-top:4px;">' +
        '<div class="col vpf-stat">' +
          '<div>Stop: <span style="color:'+RED+';">$228.40</span></div>' +
          '<div>T1: <span style="color:'+GREEN+';">$235.96</span></div>' +
          '<div>T2: <span style="color:'+GREEN+';">$239.74</span></div>' +
        '</div>' +
        '<div class="col vpf-stat">' +
          '<div>Risk/Share: $3.78</div>' +
          '<div>Shares: <b style="color:'+TXT+';">'+shares+'</b></div>' +
          '<div>R/R: <b style="color:'+GREEN+';">2.00×</b></div>' +
        '</div>' +
      '</div>' +
      '<div class="vpf-gen" data-id="genBtn">Generate Trade Plan →</div>' +
    '</div>';
  }

  // ────────────────────────────────────────────────────────────────────────────
  // SCENES
  // ────────────────────────────────────────────────────────────────────────────
  // Common watchlist used across multiple scenes
  var WATCH_FULL = [
    { tk:'AAPL', px:'232.18', chg:1.24,  fav:true,  sig:'B+' },
    { tk:'NVDA', px:'142.71', chg:2.14,  fav:true,  sig:'B+' },
    { tk:'MSFT', px:'432.05', chg:0.62,  fav:false, sig:'B'  },
    { tk:'TSLA', px:'358.77', chg:-1.22, fav:false, sig:'S'  },
    { tk:'SPY',  px:'584.32', chg:0.41,  fav:false, sig:'B'  }
  ];

  var SCENES = [
    // ───────── CHAPTER 1 — Landing & Sign-up ─────────
    {
      chapter: 'Landing & Sign-up',
      title: 'Welcome to StockVizor',
      desc: 'StockVizor is a stock-and-ETF analysis SaaS for US retail investors. The landing page introduces the product with three pillar features: <span class="vl">⟡ VizAI</span> (AI analysis), <span class="hl">◈ VizWatch</span> (watchlist) and <span class="vl">⟡ VizPlan</span> (trade planning). The cursor will move to <span class="hl">Get Started Free</span> in a moment.',
      init: function(){ _state = {}; },
      render: rLanding,
      actions: [
        { at:1500, type:'cursorTo', target:'[data-id="getstart"]' },
        { at:2200, type:'click',    target:'[data-id="getstart"]' },
        { at:2700, type:'transition' }
      ]
    },
    {
      chapter: 'Landing & Sign-up',
      title: 'Sign-up modal',
      desc: 'A modal opens with two tabs (Sign In / Get Started). On the sign-up tab you provide <b>email</b>, <b>password</b>, and an optional <b>display name</b>. The cursor will type each one in turn, then click <span class="hl">Create Free Account</span>.',
      init: function(){ _state = { authMode:'signup', email:'', pwd:'', name:'' }; },
      render: rAuthModal,
      actions: [
        { at:600,  type:'cursorTo', target:'[data-id="aEmail"]' },
        { at:1100, type:'click',    target:'[data-id="aEmail"]' },
        { at:1200, type:'mutate', fn:function(){ _state.fEmail = true; }, rerender:true },
        { at:1400, type:'type',  target:'[data-typ="email"]', text:'fdcosta@yahoo.com', stateKey:'email' },
        { at:3500, type:'cursorTo', target:'[data-id="aPwd"]' },
        { at:4000, type:'click',    target:'[data-id="aPwd"]' },
        { at:4100, type:'mutate', fn:function(){ _state.fEmail=false; _state.fPwd=true; }, rerender:true },
        { at:4300, type:'type',  target:'[data-typ="pwd"]', text:'••••••••••', stateKey:'pwd' },
        { at:5800, type:'cursorTo', target:'[data-id="aName"]' },
        { at:6200, type:'click',    target:'[data-id="aName"]' },
        { at:6300, type:'mutate', fn:function(){ _state.fPwd=false; _state.fName=true; }, rerender:true },
        { at:6500, type:'type',  target:'[data-typ="name"]', text:'Franklin', stateKey:'name' },
        { at:7700, type:'cursorTo', target:'[data-id="aSubmit"]' },
        { at:8200, type:'click',    target:'[data-id="aSubmit"]' },
        { at:8800, type:'transition' }
      ]
    },
    {
      chapter: 'Landing & Sign-up',
      title: 'Risk disclaimer',
      desc: 'Before any account is created, every user accepts a two-part disclaimer: <b>(1)</b> StockVizor signals are educational, not advice; <b>(2)</b> Terms of Service and Privacy Policy are accepted. Both checkboxes are required before <span class="hl">I Agree &amp; Continue</span> activates.',
      init: function(){ _state = { ck1:false, ck2:false }; },
      render: rDisclaimer,
      actions: [
        { at:800,  type:'cursorTo', target:'[data-id="dsCk1"]' },
        { at:1300, type:'click',    target:'[data-id="dsCk1"]' },
        { at:1500, type:'mutate', fn:function(){ _state.ck1=true; }, rerender:true },
        { at:2400, type:'cursorTo', target:'[data-id="dsCk2"]' },
        { at:2900, type:'click',    target:'[data-id="dsCk2"]' },
        { at:3100, type:'mutate', fn:function(){ _state.ck2=true; }, rerender:true },
        { at:4000, type:'cursorTo', target:'[data-id="dsCta"]' },
        { at:4500, type:'click',    target:'[data-id="dsCta"]' },
        { at:5100, type:'transition' }
      ]
    },
    {
      chapter: 'Landing & Sign-up',
      title: 'Choose your plan',
      desc: 'Three tiers are offered: <span class="hl">Free Trial</span> (5 days of Premium, then Free), <span class="gl">Pro</span> ($19/mo — unlimited VizAI, VizPlan, drawing tools) and <span class="vl">Premium</span> ($39/mo — adds Prediction Cone, WBR, Options Analyzer). The cursor selects Free Trial.',
      init: function(){ _state = { planSel:null }; },
      render: rPlans,
      actions: [
        { at:1000, type:'cursorTo', target:'[data-id="pFree"]' },
        { at:1700, type:'click',    target:'[data-id="pFree"]' },
        { at:1900, type:'mutate', fn:function(){ _state.planSel='free'; }, rerender:true },
        { at:2900, type:'cursorTo', target:'[data-id="pFreeCta"]' },
        { at:3500, type:'click',    target:'[data-id="pFreeCta"]' },
        { at:4200, type:'transition' }
      ]
    },

    // ───────── CHAPTER 2 — Header & Global UI ─────────
    {
      chapter: 'Header & Global UI',
      title: 'The 120-pixel global header',
      desc: 'After sign-in, every page shares a 3-line header:<ul><li><b>Line 1 — Nav (56px):</b> animated <span class="hl">flipping logo</span>, brand "<span style="color:'+SVG_GREEN+';">Stock</span><span style="color:'+SVG_RED+';">Vizor</span>", four tabs (Dashboard / Screener / Charts / Research), ticker search, market clock, tier badge, Tour, sign-out, avatar.</li><li><b>Line 2 — Ticker tape (30px):</b> 30 popular tickers scrolling left.</li><li><b>Line 3 — Index strip (34px):</b> SPY · QQQ · DIA · IWM · VIX · GLD · TNX live (delayed 15 min).</li></ul>',
      init: function(){ _state = { activeTk:null, watch:WATCH_FULL.slice(0,3) }; },
      render: rDashboard,
      actions: [
        { at:1000, type:'cursorTo', target:'.ahd-logo' },
        { at:2400, type:'cursorTo', target:'[data-id="nav-dashboard"]' },
        { at:3500, type:'cursorTo', target:'[data-id="nav-screener"]' },
        { at:4400, type:'cursorTo', target:'[data-id="nav-charts"]' },
        { at:5300, type:'cursorTo', target:'[data-id="nav-research"]' },
        { at:6300, type:'cursorTo', target:'.ahd-mkt' },
        { at:7400, type:'cursorTo', target:'.ahd-tier' },
        { at:8300, type:'cursorTo', target:'[data-id="hdtour"]' },
        { at:9200, type:'cursorTo', target:'.ahd-av' },
        { at:10500, type:'transition' }
      ]
    },
    {
      chapter: 'Header & Global UI',
      title: 'Header search with autocomplete',
      desc: 'The search box accepts any US ticker. As you type, an autocomplete dropdown filters from a database of stocks and ETFs. <span class="kbd">Enter</span> or click a suggestion to load that ticker into the active page. <span class="kbd">Esc</span> closes the dropdown.',
      init: function(){ _state = { activeTk:null, watch:WATCH_FULL.slice(0,3), searchText:'', fSearch:false, showSearchDrop:false }; },
      render: rDashboard,
      actions: [
        { at:800,  type:'cursorTo', target:'[data-id="hsearch"]' },
        { at:1300, type:'click',    target:'[data-id="hsearch"]' },
        { at:1400, type:'mutate', fn:function(){ _state.fSearch=true; }, rerender:true },
        { at:1700, type:'type',  target:'[data-id="hsearch"]', text:'A', stateKey:'searchText', isInput:true },
        { at:2300, type:'mutate', fn:function(){ _state.searchText='A'; _state.showSearchDrop=true; }, rerender:true },
        { at:2700, type:'type',  target:'[data-id="hsearch"]', text:'A', stateKey:'searchText', isInput:true, append:'A' },
        { at:3500, type:'mutate', fn:function(){ _state.searchText='AA'; _state.showSearchDrop=true; }, rerender:true },
        { at:4200, type:'mutate', fn:function(){ _state.searchText='AAPL'; _state.showSearchDrop=true; }, rerender:true },
        { at:5300, type:'cursorTo', target:'[data-id="sgAAPL"]' },
        { at:5900, type:'click',    target:'[data-id="sgAAPL"]' },
        { at:6500, type:'transition' }
      ]
    },

    // ───────── CHAPTER 3 — Dashboard /v ─────────
    {
      chapter: 'Dashboard',
      title: 'Dashboard layout — three panes',
      desc: 'The Dashboard is the default landing page after sign-in. It uses three columns:<ul><li><b>Left (200px):</b> ◈ VizWatch — your personal watchlist with live prices and signal badges.</li><li><b>Center:</b> Main interactive chart with candles, SMAs, OHLCV bar and timeframe controls.</li><li><b>Right (260px):</b> Widget rail — Signal Details, Targets/Prediction Cone, Tech Meters.</li></ul>The cursor will pan across each pane.',
      init: function(){ _state = { activeTk:null, watch:WATCH_FULL.slice(0,4) }; },
      render: rDashboard,
      actions: [
        { at:1200, type:'cursorTo', target:'.vw' },
        { at:3500, type:'cursorTo', target:'.cc' },
        { at:5800, type:'cursorTo', target:'.rw' },
        { at:8200, type:'transition' }
      ]
    },
    {
      chapter: 'Dashboard',
      title: 'Add a ticker to VizWatch',
      desc: 'Type any US ticker into the <span class="hl">+ Add</span> field. As you type, an autocomplete suggests matches. Pressing the green <span class="hl">+ Add</span> button (or <span class="kbd">Enter</span>) inserts the ticker with its live price, day-change, and a Smart Signal badge (B+ / B / S / S+).',
      init: function(){ _state = { activeTk:null, watch:[], addText:'', fAdd:false }; },
      render: rDashboard,
      actions: [
        { at:700,  type:'cursorTo', target:'[data-id="addInput"]' },
        { at:1200, type:'click',    target:'[data-id="addInput"]' },
        { at:1300, type:'mutate', fn:function(){ _state.fAdd=true; }, rerender:true },
        { at:1500, type:'type',  target:'[data-typ="add"]', text:'AAPL', stateKey:'addText' },
        { at:2700, type:'cursorTo', target:'[data-id="addBtn"]' },
        { at:3200, type:'click',    target:'[data-id="addBtn"]' },
        { at:3400, type:'mutate', fn:function(){
          _state.fAdd = false; _state.addText = '';
          _state.watch = [{ tk:'AAPL', px:'232.18', chg:1.24, fav:false, sig:'B+' }];
        }, rerender:true },
        { at:4400, type:'mutate', fn:function(){
          _state.watch = WATCH_FULL.map(function(t){ return Object.assign({},t,{fav:false}); });
        }, rerender:true },
        { at:6200, type:'transition' }
      ]
    },
    {
      chapter: 'Dashboard',
      title: 'Star favorites · click row to load chart',
      desc: 'Clicking the <span class="hl">☆</span> icon stars a ticker — favorites jump to the top under the ★ Favorites heading. Clicking anywhere on a row loads its full chart in the center pane and populates the right-rail widgets.',
      init: function(){ _state = { activeTk:null, watch:WATCH_FULL.map(function(t){ return Object.assign({},t,{fav:false}); }) }; },
      render: rDashboard,
      actions: [
        { at:700,  type:'cursorTo', target:'[data-id="star-AAPL"]' },
        { at:1200, type:'click',    target:'[data-id="star-AAPL"]' },
        { at:1400, type:'mutate', fn:function(){ _state.watch[0].fav = true; }, rerender:true },
        { at:2300, type:'cursorTo', target:'[data-id="star-NVDA"]' },
        { at:2800, type:'click',    target:'[data-id="star-NVDA"]' },
        { at:3000, type:'mutate', fn:function(){ _state.watch.forEach(function(t){ if(t.tk==='NVDA') t.fav=true; }); }, rerender:true },
        { at:4000, type:'cursorTo', target:'[data-id="row-AAPL"]' },
        { at:4600, type:'click',    target:'[data-id="row-AAPL"]' },
        { at:4800, type:'mutate', fn:function(){ _state.activeTk='AAPL'; _state.activePxN='232.18 +1.24%'; _state.tf='1D'; _state.sma20=true; }, rerender:true },
        { at:7000, type:'transition' }
      ]
    },
    {
      chapter: 'Dashboard',
      title: 'Multi-timeframe chart',
      desc: 'The toolbar offers three timeframes on the Dashboard: <span class="hl">1D</span> (intraday), <span class="hl">1W</span> (week of intraday data), <span class="hl">1M</span> (one month of daily candles). The cursor cycles each option to show the chart redraws live. The OHLCV bar updates accordingly.',
      init: function(){ _state = { activeTk:'AAPL', activePxN:'232.18 +1.24%', tf:'1D', sma20:true,
        watch:WATCH_FULL.map(function(t){ return Object.assign({},t,{fav:t.tk==='AAPL'||t.tk==='NVDA'}); }) }; },
      render: rDashboard,
      actions: [
        { at:800,  type:'cursorTo', target:'[data-id="tf1d"]' },
        { at:2000, type:'cursorTo', target:'[data-id="tf1w"]' },
        { at:2600, type:'click',    target:'[data-id="tf1w"]' },
        { at:2800, type:'mutate', fn:function(){ _state.tf='1W'; }, rerender:true },
        { at:4500, type:'cursorTo', target:'[data-id="tf1m"]' },
        { at:5100, type:'click',    target:'[data-id="tf1m"]' },
        { at:5300, type:'mutate', fn:function(){ _state.tf='1M'; }, rerender:true },
        { at:7500, type:'transition' }
      ]
    },
    {
      chapter: 'Dashboard',
      title: 'SMA overlays · 20 / 50 / 200',
      desc: 'Three moving-average overlays toggle independently: <span style="color:'+AMBER+';">SMA20</span> (short-term momentum), <span style="color:'+CYAN+';">SMA50</span> (medium trend), <span style="color:'+VIOLET+';">SMA200</span> (long-term regime). When SMA50 crosses above SMA200, that\'s a <b>Golden Cross</b> — bullish.',
      init: function(){ _state = { activeTk:'AAPL', activePxN:'232.18 +1.24%', tf:'1M', sma20:true,
        watch:WATCH_FULL.map(function(t){ return Object.assign({},t,{fav:t.tk==='AAPL'||t.tk==='NVDA'}); }) }; },
      render: rDashboard,
      actions: [
        { at:800,  type:'cursorTo', target:'[data-id="sma50"]' },
        { at:1400, type:'click',    target:'[data-id="sma50"]' },
        { at:1600, type:'mutate', fn:function(){ _state.sma50=true; }, rerender:true },
        { at:3000, type:'cursorTo', target:'[data-id="sma200"]' },
        { at:3600, type:'click',    target:'[data-id="sma200"]' },
        { at:3800, type:'mutate', fn:function(){ _state.sma200=true; }, rerender:true },
        { at:6000, type:'transition' }
      ]
    },
    {
      chapter: 'Dashboard',
      title: 'Signal Details · confluence scoring',
      desc: 'The top right widget aggregates all major indicators into a single <span class="gl">conviction score</span> on a 0–5 scale. Five factors contribute:<ul><li>RSI(14) — momentum strength</li><li>MACD vs signal line</li><li>SMA50 vs SMA200 (regime)</li><li>ADX — trend strength</li><li>Volume vs 20-day average</li></ul>An emoji and one-line summary make the verdict glanceable.',
      init: function(){ _state = { activeTk:'AAPL', activePxN:'232.18 +1.24%', tf:'1M', sma20:true, sma50:true, sma200:true, conv:'4.2',
        watch:WATCH_FULL.map(function(t){ return Object.assign({},t,{fav:t.tk==='AAPL'||t.tk==='NVDA'}); }) }; },
      render: rDashboard,
      actions: [
        { at:800,  type:'cursorTo', target:'[data-id="cardSig"]' },
        { at:7000, type:'transition' }
      ]
    },
    {
      chapter: 'Dashboard',
      title: 'Targets · Prediction Cone',
      desc: 'The Targets bar shows six price levels arranged on a horizontal axis:<ul><li><span style="color:'+RED+';">S2 / S1</span> — support levels (downside)</li><li><span style="color:'+CYAN+';">NOW</span> — current price marker</li><li><span style="color:'+TEAL+';">R1 / R2</span> — resistance levels (near upside)</li><li><span style="color:'+VIOLET+';">T1</span> — Prediction Cone target (forecast)</li></ul>Below the bar, distance to each level and the implied reward/risk ratio.',
      init: function(){ _state = { activeTk:'AAPL', activePxN:'232.18 +1.24%', tf:'1M', sma20:true, sma50:true, sma200:true, conv:'4.2',
        watch:WATCH_FULL.map(function(t){ return Object.assign({},t,{fav:t.tk==='AAPL'||t.tk==='NVDA'}); }) }; },
      render: rDashboard,
      actions: [
        { at:800,  type:'cursorTo', target:'[data-id="cardTg"]' },
        { at:7000, type:'cursorTo', target:'[data-id="cardMet"]' },
        { at:11500, type:'transition' }
      ]
    },

    // ───────── CHAPTER 4 — Screener /s ─────────
    {
      chapter: 'Screener',
      title: 'Screener page · filter sidebar + results',
      desc: 'Click <span class="hl">Screener</span> in the nav to scan the entire US stock or ETF universe. Layout:<ul><li><b>Left (240px):</b> Asset / Timeframe toggles, 8 quick presets, custom filters (price, volume, RSI, sector), <b>Run Screener</b> button.</li><li><b>Right:</b> Results bar (counts), progress strip, sortable table, Export CSV.</li></ul>',
      init: function(){ _state = { asset:'stocks', scTf:'EOD', preset:null, results:[], scPb:0 }; },
      render: rScreener,
      actions: [
        { at:1500, type:'cursorTo', target:'[data-id="nav-screener"]' },
        { at:3500, type:'cursorTo', target:'.sc-fl' },
        { at:6500, type:'cursorTo', target:'.sc-rt' },
        { at:9000, type:'transition' }
      ]
    },
    {
      chapter: 'Screener',
      title: 'Asset Type · Quick Presets',
      desc: 'Choose <span class="hl">Stocks</span> or <span class="hl">ETFs</span>, then pick a one-click preset that pre-configures filters and auto-runs the scan:<ul><li><b>Golden Cross / Death Cross</b> — SMA50/200 regime change</li><li><b>◈ VCP (Volatility Contraction)</b> — Stage-2 uptrend setup (Minervini-style)</li><li><b>RSI Oversold Bounce</b> — RSI &lt; 35 + bullish bias</li><li><b>TTM Squeeze</b> — low ADX + neutral RSI compression</li><li><b>MACD Bullish Cross</b> — fresh momentum entry</li></ul>Each preset maps to a backend strategy ID and fetches results via the /api/screener/run endpoint.',
      init: function(){ _state = { asset:'stocks', scTf:'EOD', preset:null, results:[], scPb:0 }; },
      render: rScreener,
      actions: [
        { at:800,  type:'cursorTo', target:'[data-id="asEtfs"]' },
        { at:1800, type:'cursorTo', target:'[data-id="asStocks"]' },
        { at:2800, type:'cursorTo', target:'[data-id="prGc"]' },
        { at:3700, type:'cursorTo', target:'[data-id="prVcp"]' },
        { at:4600, type:'cursorTo', target:'[data-id="prRo"]' },
        { at:5500, type:'cursorTo', target:'[data-id="prSq"]' },
        { at:6400, type:'cursorTo', target:'[data-id="prMb"]' },
        { at:7300, type:'click',    target:'[data-id="prMb"]' },
        { at:7500, type:'mutate', fn:function(){ _state.preset='mb'; }, rerender:true },
        { at:9000, type:'transition' }
      ]
    },
    {
      chapter: 'Screener',
      title: 'Run scan · results populate',
      desc: 'Click <span class="hl">▶ Run Screener</span> and a thin teal progress bar animates while the universe is scanned (~2–4 sec on EOD data, longer on intraday). Results stream into the table sorted by signal strength. Bullish/bearish counts appear in the top bar.',
      init: function(){ _state = { asset:'stocks', scTf:'EOD', preset:'mb', results:[], scPb:0, bullCount:0, bearCount:0 }; },
      render: rScreener,
      actions: [
        { at:600,  type:'cursorTo', target:'[data-id="scRun"]' },
        { at:1200, type:'click',    target:'[data-id="scRun"]' },
        { at:1400, type:'mutate', fn:function(){ _state.scPb=12; }, rerender:true },
        { at:1900, type:'mutate', fn:function(){ _state.scPb=44; }, rerender:true },
        { at:2400, type:'mutate', fn:function(){ _state.scPb=72; }, rerender:true },
        { at:2900, type:'mutate', fn:function(){ _state.scPb=100; _state.bullCount=18; _state.bearCount=4;
          _state.results = [
            { tk:'NVDA', px:'142.71', chg:2.14,  sig:'B+', rsi:62,   s20:2.4, s200:18.2, vol:1.4, adx:32 },
            { tk:'AAPL', px:'232.18', chg:1.24,  sig:'B+', rsi:58,   s20:1.2, s200:14.6, vol:1.2, adx:28 },
            { tk:'AVGO', px:'212.04', chg:1.88,  sig:'B+', rsi:64,   s20:3.1, s200:21.4, vol:1.6, adx:34 },
            { tk:'MSFT', px:'432.05', chg:0.62,  sig:'B',  rsi:55,   s20:0.8, s200:9.4,  vol:0.9, adx:24 },
            { tk:'AMD',  px:'128.45', chg:1.05,  sig:'B',  rsi:54,   s20:0.5, s200:7.2,  vol:1.1, adx:22 },
            { tk:'TSLA', px:'358.77', chg:-1.22, sig:'S',  rsi:42,   s20:-1.4, s200:-4.8, vol:1.3, adx:18 },
            { tk:'INTC', px:'21.83',  chg:-0.84, sig:'S',  rsi:38,   s20:-2.1, s200:-12.4,vol:0.8, adx:14 }
          ];
        }, rerender:true },
        { at:5500, type:'transition' }
      ]
    },
    {
      chapter: 'Screener',
      title: 'Sort columns · click rows · hover badges',
      desc: 'Every header is clickable to sort ascending / descending (arrow indicator). Each row is clickable to jump to that ticker\'s Dashboard chart. <b>Hovering</b> a Signal badge reveals a "Why this signal" panel listing exactly which factors triggered the verdict.',
      init: function(){ _state = { asset:'stocks', scTf:'EOD', preset:'mb', scPb:100, bullCount:18, bearCount:4, sortBy:null,
        results: [
          { tk:'NVDA', px:'142.71', chg:2.14, sig:'B+', rsi:62, s20:2.4, s200:18.2, vol:1.4, adx:32 },
          { tk:'AAPL', px:'232.18', chg:1.24, sig:'B+', rsi:58, s20:1.2, s200:14.6, vol:1.2, adx:28 },
          { tk:'AVGO', px:'212.04', chg:1.88, sig:'B+', rsi:64, s20:3.1, s200:21.4, vol:1.6, adx:34 },
          { tk:'MSFT', px:'432.05', chg:0.62, sig:'B',  rsi:55, s20:0.8, s200:9.4,  vol:0.9, adx:24 },
          { tk:'AMD',  px:'128.45', chg:1.05, sig:'B',  rsi:54, s20:0.5, s200:7.2,  vol:1.1, adx:22 }
        ]
      }; },
      render: rScreener,
      actions: [
        { at:600,  type:'cursorTo', target:'[data-id="thR"]' },
        { at:1300, type:'click',    target:'[data-id="thR"]' },
        { at:1500, type:'mutate', fn:function(){ _state.sortBy='rsi';
          _state.results.sort(function(a,b){ return b.rsi - a.rsi; });
        }, rerender:true },
        { at:3000, type:'cursorTo', target:'[data-id="bdg-NVDA"]' },
        { at:3700, type:'mutate', fn:function(){ _state.hoverBadge = { x:430, y:120 }; }, rerender:true },
        { at:7500, type:'mutate', fn:function(){ _state.hoverBadge = null; }, rerender:true },
        { at:8000, type:'cursorTo', target:'[data-id="csvBtn"]' },
        { at:9000, type:'transition' }
      ]
    },

    // ───────── CHAPTER 5 — Charts /charts ─────────
    {
      chapter: 'Charts',
      title: 'Charts page · pro workspace',
      desc: 'The Charts page (<span class="kbd">/charts</span>) is the full-screen analysis workspace. Compared to the Dashboard chart, it adds:<ul><li><b>Drawing tools</b> rail (left)</li><li><b>Indicators panel</b> with 10+ overlays</li><li><b>Preferences panel</b> for theming</li><li><b>Multi-tab bar</b> at the bottom</li></ul>An additional 15-minute timeframe is also available here.',
      init: function(){ _state = { activeTk:'AAPL', activePxN:'232.18', tf:'1D', sma20:true, sma50:true, tabs:['AAPL','NVDA','MSFT'], activeTabIdx:0 }; },
      render: rCharts,
      actions: [
        { at:1500, type:'cursorTo', target:'.cc-draw' },
        { at:4000, type:'cursorTo', target:'[data-id="indBtn"]' },
        { at:6500, type:'cursorTo', target:'[data-id="prefBtn"]' },
        { at:9000, type:'cursorTo', target:'.tb' },
        { at:11500, type:'transition' }
      ]
    },
    {
      chapter: 'Charts',
      title: 'Indicators panel · 10+ overlays',
      desc: 'Click <span class="hl">⚡ Indicators</span> to open the overlays panel. Toggle any combination of: <span class="vl">Smart Candles</span>, Bollinger Bands, Keltner Channel, Donchian Channel, TTM Squeeze, Stochastic, Williams %R, MACD, RSI, ADX, OBV. Each is color-coded; toggles persist across sessions.',
      init: function(){ _state = { activeTk:'AAPL', activePxN:'232.18', tf:'1D', sma20:true, sma50:true, tabs:['AAPL','NVDA','MSFT'], activeTabIdx:0, showInds:false, inds:{} }; },
      render: rCharts,
      actions: [
        { at:700,  type:'cursorTo', target:'[data-id="indBtn"]' },
        { at:1300, type:'click',    target:'[data-id="indBtn"]' },
        { at:1500, type:'mutate', fn:function(){ _state.showInds=true; }, rerender:true },
        { at:2400, type:'cursorTo', target:'[data-id="iSc"]' },
        { at:3000, type:'click',    target:'[data-id="iSc"]' },
        { at:3200, type:'mutate', fn:function(){ _state.inds.sc=true; }, rerender:true },
        { at:4200, type:'cursorTo', target:'[data-id="iBb"]' },
        { at:4800, type:'click',    target:'[data-id="iBb"]' },
        { at:5000, type:'mutate', fn:function(){ _state.inds.bb=true; }, rerender:true },
        { at:6500, type:'cursorTo', target:'[data-id="iSq"]' },
        { at:7100, type:'click',    target:'[data-id="iSq"]' },
        { at:7300, type:'mutate', fn:function(){ _state.inds.sq=true; }, rerender:true },
        { at:9500, type:'transition' }
      ]
    },
    {
      chapter: 'Charts',
      title: 'Drawing tools · annotate the chart',
      desc: 'Four drawing tools are stacked on the left:<ul><li><b>━ Horizontal Line</b> — mark a key level</li><li><b>╱ Trendline</b> — connect highs/lows</li><li><b>⌘ Fibonacci Retracement</b> — auto-draw 0%, 23.6%, 38.2%, 50%, 61.8%, 78.6%, 100%</li><li><b>▭ Rectangle</b> — highlight zones / consolidations</li></ul>Each tool has a gear for color and line-weight settings.',
      init: function(){ _state = { activeTk:'AAPL', activePxN:'232.18', tf:'1D', sma20:true, sma50:true, tabs:['AAPL','NVDA','MSFT'], activeTabIdx:0, draw:null }; },
      render: rCharts,
      actions: [
        { at:600,  type:'cursorTo', target:'[data-id="dHl"]' },
        { at:1300, type:'click',    target:'[data-id="dHl"]' },
        { at:1500, type:'mutate', fn:function(){ _state.draw='hl'; }, rerender:true },
        { at:3500, type:'cursorTo', target:'[data-id="dTl"]' },
        { at:4100, type:'click',    target:'[data-id="dTl"]' },
        { at:4300, type:'mutate', fn:function(){ _state.draw='tl'; }, rerender:true },
        { at:6300, type:'cursorTo', target:'[data-id="dFb"]' },
        { at:6900, type:'click',    target:'[data-id="dFb"]' },
        { at:7100, type:'mutate', fn:function(){ _state.draw='fb'; }, rerender:true },
        { at:9100, type:'cursorTo', target:'[data-id="dRc"]' },
        { at:9700, type:'click',    target:'[data-id="dRc"]' },
        { at:9900, type:'mutate', fn:function(){ _state.draw='rc'; }, rerender:true },
        { at:11900, type:'transition' }
      ]
    },
    {
      chapter: 'Charts',
      title: 'Preferences · themes &amp; styling',
      desc: 'The Preferences panel (right side) controls every visual aspect:<ul><li><b>Background:</b> Deep Navy / Pitch Black / Midnight / Charcoal</li><li><b>Accent:</b> Teal / Blue / Purple / Gold / Rose</li><li><b>Chart type:</b> Cinematic 3D / Normal / Monochrome / Heikin Ashi</li><li><b>Line weights:</b> 1 / 1.5 / 2 / 3 px</li><li><b>Widget toggles:</b> Indices, Signal Levels, Tech Meters, ATR Forecast</li></ul>All preferences persist per user account.',
      init: function(){ _state = { activeTk:'AAPL', activePxN:'232.18', tf:'1D', sma20:true, sma50:true, tabs:['AAPL','NVDA','MSFT'], activeTabIdx:0, showPrefs:false }; },
      render: rCharts,
      actions: [
        { at:600,  type:'cursorTo', target:'[data-id="prefBtn"]' },
        { at:1200, type:'click',    target:'[data-id="prefBtn"]' },
        { at:1400, type:'mutate', fn:function(){ _state.showPrefs=true; }, rerender:true },
        { at:2800, type:'cursorTo', target:'[data-id="bgBlack"]' },
        { at:5000, type:'cursorTo', target:'.pf-sec' },
        { at:8000, type:'cursorTo', target:'.pf-sw' },
        { at:11500, type:'transition' }
      ]
    },
    {
      chapter: 'Charts',
      title: 'Multi-tab workspace',
      desc: 'Open up to 6 tickers as separate tabs (Pro feature). Each tab keeps its own timeframe, indicators, and drawings. Click <span class="hl">+</span> to add a tab; click <span class="hl">Save Tabs</span> to persist the layout (loaded automatically on next sign-in).',
      init: function(){ _state = { activeTk:'AAPL', activePxN:'232.18', tf:'1D', sma20:true, sma50:true, tabs:['AAPL','NVDA','MSFT'], activeTabIdx:0 }; },
      render: rCharts,
      actions: [
        { at:700,  type:'cursorTo', target:'[data-id="tab-NVDA"]' },
        { at:1400, type:'click',    target:'[data-id="tab-NVDA"]' },
        { at:1600, type:'mutate', fn:function(){ _state.activeTk='NVDA'; _state.activePxN='142.71'; _state.activeTabIdx=1; }, rerender:true },
        { at:3500, type:'cursorTo', target:'[data-id="tab-MSFT"]' },
        { at:4100, type:'click',    target:'[data-id="tab-MSFT"]' },
        { at:4300, type:'mutate', fn:function(){ _state.activeTk='MSFT'; _state.activePxN='432.05'; _state.activeTabIdx=2; }, rerender:true },
        { at:6000, type:'cursorTo', target:'[data-id="tabAdd"]' },
        { at:6800, type:'click',    target:'[data-id="tabAdd"]' },
        { at:7000, type:'mutate', fn:function(){ _state.tabs.push('SPY'); _state.activeTk='SPY'; _state.activePxN='584.32'; _state.activeTabIdx=3; }, rerender:true },
        { at:8200, type:'cursorTo', target:'[data-id="tabSave"]' },
        { at:8800, type:'click',    target:'[data-id="tabSave"]' },
        { at:10000, type:'transition' }
      ]
    },

    // ───────── CHAPTER 6 — VizAI + VizPlan ─────────
    {
      chapter: 'VizAI + VizPlan',
      title: '⟡ VizAI — streaming analysis',
      desc: 'Click <span class="vl">⟡ VizAI Analyze</span> on any chart and a side panel slides in. The AI streams a token-by-token read covering: <b>price action</b>, <b>indicator confluence</b>, <b>conviction (0–10)</b>, and <b>invalidation level</b>. A blinking cursor shows live streaming. Free tier: 10 calls/day. Pro/Premium: unlimited.',
      init: function(){ _state = { activeTk:'AAPL', activePxN:'232.18 +1.24%', tf:'1M', sma20:true, sma50:true, sma200:true, conv:'4.2',
        watch:WATCH_FULL.map(function(t){ return Object.assign({},t,{fav:t.tk==='AAPL'||t.tk==='NVDA'}); }),
        showVai:false, vaiText:'', vaiDone:false }; },
      render: rDashboard,
      actions: [
        { at:1200, type:'mutate', fn:function(){ _state.showVai=true; }, rerender:true },
        { at:1700, type:'streamVai', text:'AAPL is in a <span class="c">mid-trend uptrend</span>, riding the 50-day SMA with healthy ADX (28). Recent candles show <span class="v">strong follow-through</span> after the 232 breakout, but stochastics are entering overbought territory.\n\nConviction: <span class="v">HIGH (8/10)</span>. Risk: a close below <span class="r">228</span> invalidates the structure.' },
        { at:9500, type:'mutate', fn:function(){ _state.vaiDone=true; }, rerender:true },
        { at:11500, type:'transition' }
      ]
    },
    {
      chapter: 'VizAI + VizPlan',
      title: '⟡ VizPlan — auto trade plan',
      desc: 'VizPlan computes a complete trade plan from live volatility (ATR):<ul><li><b>Entry</b> — current price (or your override)</li><li><b>Stop</b> — entry minus 1× ATR (risk-aware)</li><li><b>T1 / T2</b> — entry plus 1× and 2× ATR</li><li><b>Shares</b> — auto-sized from your budget</li><li><b>R/R</b> — reward-to-risk ratio (target ≥ 2×)</li></ul>Type a budget, click Generate.',
      init: function(){ _state = { activeTk:'AAPL', activePxN:'232.18 +1.24%', tf:'1M', sma20:true, sma50:true, sma200:true, conv:'4.2',
        watch:WATCH_FULL.map(function(t){ return Object.assign({},t,{fav:t.tk==='AAPL'||t.tk==='NVDA'}); }),
        showVpf:false, budget:'', fBudget:false }; },
      render: rDashboard,
      actions: [
        { at:1000, type:'mutate', fn:function(){ _state.showVpf=true; }, rerender:true },
        { at:2000, type:'cursorTo', target:'[data-id="budgetFld"]' },
        { at:2700, type:'click',    target:'[data-id="budgetFld"]' },
        { at:2800, type:'mutate', fn:function(){ _state.fBudget=true; }, rerender:true },
        { at:3000, type:'type',  target:'[data-typ="budget"]', text:'5000', stateKey:'budget' },
        { at:5000, type:'mutate', fn:function(){ _state.fBudget=false; }, rerender:true },
        { at:5800, type:'cursorTo', target:'[data-id="genBtn"]' },
        { at:6500, type:'click',    target:'[data-id="genBtn"]' },
        { at:7500, type:'transition' }
      ]
    },
    {
      chapter: 'VizAI + VizPlan',
      title: 'Trade plan drawn on chart',
      desc: 'Generate publishes the plan onto the chart as four dashed levels:<ul><li><span style="color:'+CYAN+';">━━ ENTRY</span> — entry price</li><li><span style="color:'+RED+';">━━ STOP</span> — risk floor (red zone above)</li><li><span style="color:'+GREEN+';">━━ EXIT T1</span> — first target</li><li><span style="color:'+GREEN+';">━━ EXIT T2</span> — second target (green zone above)</li></ul>The plan persists if you switch timeframes; clear it from the panel.',
      init: function(){ _state = { activeTk:'AAPL', activePxN:'232.18 +1.24%', tf:'1M', sma20:true, sma50:true, sma200:true, conv:'4.2',
        watch:WATCH_FULL.map(function(t){ return Object.assign({},t,{fav:t.tk==='AAPL'||t.tk==='NVDA'}); }),
        showPlan:true }; },
      render: rDashboard,
      actions: [
        { at:7000, type:'transition' }
      ]
    },

    // ───────── CHAPTER 7 — Research + Done ─────────
    {
      chapter: 'Research + Done',
      title: 'Research Center · roadmap',
      desc: 'The Research tab is reserved for upcoming long-form content: stock thesis notes, sector rotation analysis, earnings commentary, macro themes, risk watchlists, and screener playbooks. The placeholder cards preview the format. Available in Premium when shipped.',
      init: function(){ _state = {}; },
      render: rResearch,
      actions: [
        { at:8000, type:'transition' }
      ]
    },
    {
      chapter: 'Research + Done',
      title: 'You\'ve seen the full StockVizor.',
      desc: 'Every page, every panel, every interactive control. You can replay any chapter from the dot row, jump back with <span class="kbd">←</span>, or close the tour with <span class="kbd">Esc</span>. Click <span class="hl">Start using StockVizor →</span> to begin.',
      init: function(){ _state = {}; },
      render: rDone,
      actions: []
    }
  ];

  // ────────────────────────────────────────────────────────────────────────────
  // ENGINE
  // ────────────────────────────────────────────────────────────────────────────
  function _build() {
    if (ROOT) return;
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    ROOT = document.createElement('div');
    ROOT.id = 'svt-root';
    ROOT.innerHTML =
      '<div id="svt-backdrop"></div>' +
      '<div id="svt-modal">' +
        '<div class="svt-head">' +
          '<div class="l">' +
            '<div class="svt-brand"><span class="s">Stock</span><span class="v">Vizor</span></div>' +
            '<div class="svt-tag">PRODUCT TOUR</div>' +
            '<div class="svt-chap" id="svt-chap"></div>' +
            '<div class="svt-step-num" id="svt-stepnum"></div>' +
          '</div>' +
          '<button class="svt-close" id="svt-close">Close ✕</button>' +
        '</div>' +
        '<div class="svt-body">' +
          '<div class="svt-screen" id="svt-screen"></div>' +
          '<div class="svt-info">' +
            '<div class="svt-caption" id="svt-caption"></div>' +
            '<div class="svt-title" id="svt-title"></div>' +
            '<div class="svt-desc" id="svt-desc"></div>' +
            '<div class="svt-info-foot">' +
              '<div class="svt-dots" id="svt-dots"></div>' +
              '<div class="svt-nav">' +
                '<button class="svt-btn" id="svt-prev">← Prev</button>' +
                '<button class="svt-btn" id="svt-pause">Pause</button>' +
                '<button class="svt-btn pri" id="svt-next">Next →</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="svt-prog"><div class="svt-prog-fill" id="svt-prog"></div></div>' +
      '</div>';
    document.body.appendChild(ROOT);

    SCREEN = ROOT.querySelector('#svt-screen');
    INFO_TITLE = ROOT.querySelector('#svt-title');
    INFO_DESC = ROOT.querySelector('#svt-desc');
    INFO_CAPTION = ROOT.querySelector('#svt-caption');
    INFO_CHAPTER = ROOT.querySelector('#svt-chap');
    PROG = ROOT.querySelector('#svt-prog');
    DOTS = ROOT.querySelector('#svt-dots');
    BTN_PREV = ROOT.querySelector('#svt-prev');
    BTN_NEXT = ROOT.querySelector('#svt-next');
    BTN_PAUSE = ROOT.querySelector('#svt-pause');
    STEPNUM = ROOT.querySelector('#svt-stepnum');

    var dotsHTML = '';
    for (var i = 0; i < SCENES.length; i++) {
      dotsHTML += '<div class="svt-dot" data-i="' + i + '" title="'+SCENES[i].title.replace(/"/g,'')+'"></div>';
    }
    DOTS.innerHTML = dotsHTML;

    ROOT.querySelector('#svt-close').addEventListener('click', _end);
    ROOT.querySelector('#svt-backdrop').addEventListener('click', _end);
    BTN_PREV.addEventListener('click', function(){ _go(_step - 1); });
    BTN_NEXT.addEventListener('click', function(){ _go(_step + 1); });
    BTN_PAUSE.addEventListener('click', _togglePause);
    DOTS.addEventListener('click', function(e){
      var i = e.target && e.target.getAttribute('data-i');
      if (i !== null && i !== undefined) _go(parseInt(i, 10));
    });
    document.addEventListener('keydown', _key);
  }

  function _key(e){
    if (!_running) return;
    if (e.key === 'Escape') _end();
    else if (e.key === 'ArrowRight') _go(_step + 1);
    else if (e.key === 'ArrowLeft') _go(_step - 1);
    else if (e.key === ' ') { e.preventDefault(); _togglePause(); }
  }

  function _start() {
    _build();
    ROOT.classList.add('on');
    _running = true;
    _paused = false;
    BTN_PAUSE.textContent = 'Pause';
    _go(0);
  }

  function _end() {
    if (!ROOT) return;
    _clearActions();
    _running = false;
    ROOT.classList.remove('on');
  }

  function _go(i) {
    if (i < 0) i = 0;
    if (i >= SCENES.length) i = SCENES.length - 1;
    _step = i;
    _clearActions();
    var s = SCENES[i];
    if (s.init) s.init();

    INFO_CAPTION.textContent = 'Step ' + (i+1) + ' of ' + SCENES.length;
    INFO_CHAPTER.textContent = s.chapter || '';
    INFO_TITLE.innerHTML = s.title;
    INFO_DESC.innerHTML = s.desc;

    _renderScreen();
    _updateDots();
    _resetCursor();
    _runActions(s.actions || []);
  }

  function _renderScreen() {
    var s = SCENES[_step];
    var html = s.render(_state);
    SCREEN.innerHTML = html +
      '<div class="svt-halo" id="svt-halo"></div>' +
      '<div class="svt-click" id="svt-clickfx"></div>' +
      '<div class="svt-cursor" id="svt-cursor">' +
        '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2 L3 17 L7 13 L10 19 L12 18 L9 12 L15 12 Z" fill="#fff" stroke="#0B1220" stroke-width="1"/></svg>' +
      '</div>';
    CURSOR  = SCREEN.querySelector('#svt-cursor');
    CLICKFX = SCREEN.querySelector('#svt-clickfx');
  }

  function _updateDots() {
    var ds = DOTS.querySelectorAll('.svt-dot');
    for (var i = 0; i < ds.length; i++) {
      ds[i].classList.toggle('on', i === _step);
      ds[i].classList.toggle('done', i < _step);
    }
    STEPNUM.textContent = '· Step ' + (_step + 1) + ' of ' + SCENES.length;
  }

  function _resetCursor() {
    if (!CURSOR) return;
    CURSOR.style.transition = 'none';
    CURSOR.style.transform = 'translate(20px,20px)';
    void CURSOR.offsetWidth;
    CURSOR.style.transition = 'transform .55s cubic-bezier(.2,.7,.3,1)';
  }

  function _runActions(actions) {
    _clearActions();
    var maxAt = 0;
    actions.forEach(function(a) {
      var at = (a.at || 0) * SPEED;
      if (at > maxAt) maxAt = at;
      var t = setTimeout(function(){ _exec(a); }, at);
      _actionTimers.push(t);
    });
    if (maxAt < 1) maxAt = 12000;
    PROG.style.transition = 'none';
    PROG.style.width = '0%';
    void PROG.offsetWidth;
    PROG.style.transition = 'width ' + maxAt + 'ms linear';
    setTimeout(function(){ PROG.style.width = '100%'; }, 30);
  }

  function _clearActions() {
    _actionTimers.forEach(function(t){ clearTimeout(t); clearInterval(t); });
    _actionTimers = [];
  }

  function _exec(a) {
    if (a.type === 'cursorTo') {
      var el = SCREEN.querySelector(a.target);
      if (el) _cursorTo(el);
    } else if (a.type === 'click') {
      var el2 = SCREEN.querySelector(a.target);
      if (el2) _click(el2);
    } else if (a.type === 'type') {
      _type(a.target, a.text, a.stateKey, a.isInput);
    } else if (a.type === 'mutate') {
      if (a.fn) a.fn();
      if (a.rerender) _renderScreen();
    } else if (a.type === 'streamVai') {
      _streamVai(a.text);
    } else if (a.type === 'transition') {
      // Settle pause so the user can read the final state before advancing
      var t = setTimeout(function(){
        if (_step + 1 < SCENES.length) _go(_step + 1);
      }, SETTLE_MS);
      _actionTimers.push(t);
    }
  }

  function _cursorTo(el) {
    if (!CURSOR) CURSOR = SCREEN.querySelector('#svt-cursor');
    if (!CURSOR) return;
    var r = el.getBoundingClientRect();
    var rs = SCREEN.getBoundingClientRect();
    var x = r.left - rs.left + r.width / 2 - 11;
    var y = r.top - rs.top + r.height / 2 - 11;
    CURSOR.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    var halo = SCREEN.querySelector('#svt-halo');
    if (halo) {
      halo.style.left = (r.left - rs.left - 4) + 'px';
      halo.style.top = (r.top - rs.top - 4) + 'px';
      halo.style.width = (r.width + 8) + 'px';
      halo.style.height = (r.height + 8) + 'px';
      halo.classList.add('on');
    }
  }

  function _click(el) {
    if (!CLICKFX) CLICKFX = SCREEN.querySelector('#svt-clickfx');
    if (!CLICKFX) return;
    var r = el.getBoundingClientRect();
    var rs = SCREEN.getBoundingClientRect();
    CLICKFX.style.left = (r.left - rs.left - 4) + 'px';
    CLICKFX.style.top = (r.top - rs.top - 4) + 'px';
    CLICKFX.style.width = (r.width + 8) + 'px';
    CLICKFX.style.height = (r.height + 8) + 'px';
    CLICKFX.classList.remove('on');
    void CLICKFX.offsetWidth;
    CLICKFX.classList.add('on');
    var halo = SCREEN.querySelector('#svt-halo');
    if (halo) halo.classList.remove('on');
  }

  function _type(targetSel, text, stateKey, isInput) {
    var i = 0;
    var iv = setInterval(function() {
      var el = SCREEN.querySelector(targetSel);
      if (!el) { clearInterval(iv); return; }
      i++;
      var sub = text.substring(0, i);
      if (isInput) el.value = sub;
      else         el.textContent = sub;
      if (stateKey) _state[stateKey] = sub;
      if (i >= text.length) clearInterval(iv);
    }, TYPE_MS);
    _actionTimers.push(iv);
  }

  function _streamVai(html) {
    var i = 0; var step = 3;
    var iv = setInterval(function() {
      _state.vaiText = html.substring(0, i);
      var bd = SCREEN.querySelector('.vai-bd');
      if (bd) bd.innerHTML = _state.vaiText + '<span class="vai-cur"></span>';
      i += step;
      if (i >= html.length) {
        _state.vaiText = html;
        if (bd) bd.innerHTML = _state.vaiText + '<span class="vai-cur"></span>';
        clearInterval(iv);
      }
    }, STREAM_MS);
    _actionTimers.push(iv);
  }

  function _togglePause() {
    if (!_running) return;
    _paused = !_paused;
    BTN_PAUSE.textContent = _paused ? 'Resume' : 'Pause';
    if (_paused) _clearActions();
    else _go(_step);
  }

  // PUBLIC API
  G.SVTour = {
    _v4: true,
    start: _start,
    end: _end,
    next: function(){ _go(_step + 1); },
    prev: function(){ _go(_step - 1); },
    goTo: function(i){ _go(i); }
  };
})();

// ==UserScript==
// @name         Teriash Obsidian
// @namespace    teriash.themes.obsidian
// @version      0.2.3
// @description  Niezalezny motyw NI: grafitowe plynne panele, przezroczyste belki, edytor ukladu.
// @author       Teriash
// @homepageURL  https://github.com/Teriash/obsidian-theme
// @updateURL    https://raw.githubusercontent.com/Teriash/obsidian-theme/main/teriash-obsidian.user.js
// @downloadURL  https://raw.githubusercontent.com/Teriash/obsidian-theme/main/teriash-obsidian.user.js
// @match        https://*.margonem.pl/*
// @match        https://*.margonem.com/*
// @exclude      https://forum.margonem.pl/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==
(() => {
  'use strict';
  if (window.top !== window.self) return;

  const VERSION = '0.2.3';
  const KEY = 'obsidian-settings-01';
  const GAME = '.game-window-positioner';
  const STYLE_ID = 'teriash-obsidian-style';
  const ROOT_ID = 'teriash-obsidian-controls';
  const BAG_HOST_ID = 'teriash-obsidian-bag-control';
  if (document.getElementById(STYLE_ID)) return;

  // Use native objects, sprites, game state, and click handlers, never clones.
  // No network requests, no canvas drawing hooks and no continuous scanning.
  const WIDGETS = ':is(.positioner.top,.positioner.bottom,.main-buttons-container,.top-buttons,.right-buttons,.left-buttons) :is(.widget-button,.button,button,[role="button"])';
  const INVENTORY = '.inventory_wrapper,.inventory-wrapper,.inventory-grid,.bags-navigation,.inventory-grid-bg,.bags-navigation-bg,.bag-slot-wrapper';
  const EQUIPMENT = '.interface-element-equipment,.interface-element-equipment-with-additional-bag';
  const STATS = '.character_wrapper .stats-wrapper,.main-column .stats-wrapper';
  const GROUPS = [
    {id:'profile', label:'Profil / lokacja', selector:'.interface-layer .positioner.top .hud-container', dy:12},
    {id:'minimap', label:'Minimapa', selector:'.interface-layer .mini-map', dx:-10,dy:8},
    {id:'action', label:'Życie / skróty', selector:'.bottom-panel-of-bottom-positioner', dy:-25},
    {id:'chat', label:'Czat', selector:'.new-chat-window, .chat-input-wrapper', multiple:true, dx:10,dy:0},
    {id:'equipment', label:'Wyposażenie / statystyki', selector:EQUIPMENT+','+STATS, multiple:true,dx:-10,dy:5},
    {id:'inventory', label:'Torby / przedmioty', selector:INVENTORY, multiple:true,dx:-10,dy:5},
    {id:'widgets-top-left', label:'Widgety ↖', selector:WIDGETS, multiple:true, corner:'tl', dx:10,dy:10},
    {id:'widgets-top-right', label:'Widgety ↗', selector:WIDGETS, multiple:true, corner:'tr', dx:-10,dy:10},
    {id:'widgets-bottom-left', label:'Widgety ↙', selector:WIDGETS, multiple:true, corner:'bl', dx:10,dy:-12},
    {id:'widgets-bottom-right', label:'Widgety ↘', selector:WIDGETS, multiple:true, corner:'br', dx:-10,dy:-12},
  ];
  const GROUP_SELECTOR = [...new Set(GROUPS.map(g=>g.selector))].join(',');
  const ACTION_PARTS = '.hp-indicator-wrapper,.hp-indicator,.exp-bar-wrapper,.bottom-panel-pointer-bg,.slots,.skill-usable-slots,.lagmeter,.battle-bars-wrapper';
  const NOT_HUD = '.border-window,.loot-window,.shop-wrapper,.tip-wrapper,.dialogue-window,.popup-menu';
  const defaults = {enabled:true,opacity:86,edit:false,offsets:{},hideInventory:false,nativeInventory:true,inventoryModeVersion:2,collapseBags:false,hideChat:false,showLauncher:true,dragNativeViewport:false,chatSize:null};
  const page = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
  let cfg = readSettings(), editing = false, game = null, gameCanvas = null, active = false;
  let mapState = null, mapBusy = false, mapTimer = 0, mapStartTimer = 0, mapRetries = 0, mapStatus = 'Przygotowywanie pełnej mapy…';
  let raf = 0, drag = null, chatResize = null, chatFrame = 0, groups = new Map(), observer = null, sizeObserver = null;
  let host = null, shadow = null, controls = null, handleLayer = null, resizeHandle = null, bagHost = null, bagToggle = null, menuOpen = false;
  const sizedChatNodes=new Set(), alignedModuleNodes=new Set(), realLayoutNodes=new Set();
  let inventoryLayoutFallback=false,itemPointerDown=false,pendingItemLayout=false,itemUnlockTimer=0;
  let guardedMapLayer=null, nativeMapDiagnostic=false,pendingMapResize=false;
  let dropGeometry=null,dragViewportPaused=false,dropGeometryFailed=false,dropReleaseStarted=false,itemPointerOrigin=null,itemMoved=false,dropGeometryApplied=false;
  let chatLayout=null, booted=false, chatRefresh=false, chatStyleObserver=null;
  const chatInline=new Map();
  function readSettings() {
    let v={};
    try { v = GM_getValue(KEY,{}) || {}; } catch (_) {}
    if (typeof v !== 'object') v={};
    const out = {...defaults,...v,edit:false,offsets:{}};
    out.opacity = Math.max(50,Math.min(96,Number(out.opacity)||86));
    for (const {id} of GROUPS) {
      const o=v.offsets?.[id];
      if (o && Number.isFinite(o.x) && Number.isFinite(o.y)) out.offsets[id]={x:o.x,y:o.y};
    }
    // Upgrade the old independent stats position without discarding the
    // player's equipment position, chat size or other saved offsets.
    const oldStats=v.offsets?.character;
    if(!out.offsets.equipment&&oldStats&&Number.isFinite(oldStats.x)&&Number.isFinite(oldStats.y))out.offsets.equipment={x:oldStats.x,y:oldStats.y};
    out.collapseBags=out.collapseBags===true;
    out.nativeInventory=v.inventoryModeVersion===2?v.nativeInventory!==false:true;
    out.inventoryModeVersion=2;
    out.dragNativeViewport=out.dragNativeViewport===true;
    const c=v.chatSize;
    out.chatSize=c&&Number.isFinite(c.width)&&Number.isFinite(c.height)?{width:Math.max(180,c.width),height:Math.max(110,c.height)}:null;
    return out;
  }
  function save() { try { GM_setValue(KEY,{...cfg,edit:false}); } catch (_) {} }
  const css = String.raw`
html.to-active {
  --to-alpha:.86;
  --to-surface:linear-gradient(155deg,rgba(36,38,43,var(--to-alpha)),rgba(12,14,17,var(--to-alpha)) 78%);
  --to-flat:rgba(13,15,18,var(--to-alpha));
  --to-inventory-surface:rgba(16,18,22,calc(var(--to-alpha,.86)*.65));
  --to-ink:#e0e1e3; --to-muted:#a5a9af; --to-edge:#45484d; --to-light:#73777c;
  --to-line:inset 0 0 0 1px #505359aa;
  --to-shadow:0 3px 9px #0007;
  --to-button:linear-gradient(155deg,#36393e,#191b20 52%,#111317);
}
/* Remove only decorative surfaces: keep native positioning, event targets and layout. */
html.to-active .game-window-positioner .layer.interface-layer :is(.main-column,.positioner.top > .bg,.positioner.top > .content > .bg,.positioner.bottom > .bg,.positioner.bottom > .content > .bg,.positioner.left > .bg,.positioner.left > .content > .bg,.positioner.right > .bg,.positioner.right > .content > .bg),
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner .bottom-panel-graphic,
html.to-active .game-window-positioner [data-to-decor="tray"] {
  background:transparent!important; border-color:transparent!important; border-image:none!important;
  box-shadow:none!important; outline:none!important;
}
html.to-active .game-window-positioner .layer.interface-layer :is(.positioner.top > .bg,.positioner.top > .content > .bg,.positioner.bottom > .bg,.positioner.bottom > .content > .bg,.positioner.left > .bg,.positioner.left > .content > .bg,.positioner.right > .bg,.positioner.right > .content > .bg)::before,
html.to-active .game-window-positioner .layer.interface-layer :is(.positioner.top > .bg,.positioner.top > .content > .bg,.positioner.bottom > .bg,.positioner.bottom > .content > .bg,.positioner.left > .bg,.positioner.left > .content > .bg,.positioner.right > .bg,.positioner.right > .content > .bg)::after,
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner .bottom-panel-graphic::before,
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner .bottom-panel-graphic::after {
  background:none!important; border-color:transparent!important; box-shadow:none!important;
}
html.to-active:not(.to-item-hold) .game-window-positioner .layer.interface-layer :is(.positioner.top > .bg,.positioner.top > .content > .bg,.positioner.bottom > .bg,.positioner.bottom > .content > .bg,.positioner.left > .bg,.positioner.left > .content > .bg):empty,
html.to-active:not(.to-item-hold) .game-window-positioner [data-to-decor="tray"]:empty:not(:where(.main-column *,.positioner.right *)) {pointer-events:none!important;}
/* No wide band. Small independent native-control groups. */
html.to-active .game-window-positioner .interface-layer .positioner.top .hud-container,
html.to-active .game-window-positioner [data-to-panel="profile"] {
  background:var(--to-surface)!important; border-image:none!important; border-color:var(--to-edge)!important;
  border-radius:7px!important; box-shadow:var(--to-line),var(--to-shadow)!important;
  color:var(--to-ink)!important;
}
html.to-active .game-window-positioner .hud-container :is(.herogold,.herocredits) {
  background:rgba(7,9,12,.56)!important; box-shadow:inset 0 0 0 1px #45484d80!important;
  border-color:transparent!important; border-image:none!important; border-radius:4px!important;
}
html.to-active .game-window-positioner .hud-container :is(.map-name,.herogold,.herocredits) {text-shadow:0 1px 2px #000!important;}
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner :is(.slots,.skill-usable-slots,.lagmeter,.bottom-panel-pointer-bg) {
  background:var(--to-surface)!important; border-image:none!important; border-color:transparent!important;
  box-shadow:var(--to-line),var(--to-shadow)!important; border-radius:6px!important;
}
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner .hp-indicator-wrapper {
  background:radial-gradient(circle at 38% 30%,#42454a,#0c0d10 76%)!important;
  border-radius:50%!important; box-shadow:0 0 0 1px #70747a,0 0 0 3px #17191c,0 4px 8px #000a!important;
}
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner .hp-indicator .hpp {color:#fff!important;text-shadow:0 1px 3px #000!important;}
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner :is(.exp-bar-wrapper .exp-progress .progress,.battle-bars-wrapper .battle-bar .background,.battle-bars-wrapper .battle-bar .bar-overflow) {
  background:#101216!important;box-shadow:inset 0 0 0 1px #666a7180!important;border-color:transparent!important;
}
/* Keep health, mana, energy, map-type and ping state graphics in their native colours. */
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner .exp-progress .progress:not(.noexp) .inner {background:linear-gradient(#c0c3c6,#6c7076)!important;}
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner .exp-progress .progress.noexp .inner {background:#4b4d51!important;}

/* Map frame only, never the map canvas. */
html.to-active .game-window-positioner .interface-layer .mini-map,
html.to-active .game-window-positioner .mini-map-controller,
html.to-active .game-window-positioner .mini-map .mini-local-map .hide-more .border-wrapper {
  border-color:var(--to-edge)!important;border-image:none!important;box-shadow:var(--to-line),var(--to-shadow)!important;
  border-radius:6px;
}
html.to-active .game-window-positioner .interface-layer .mini-map {background:var(--to-flat)!important;}

/* Inventory is painted by the dedicated inventory rules below. The
   surrounding module itself must not add another opaque backing. */
html.to-active .game-window-positioner :is(.inventory_wrapper,.inventory-wrapper) {
  background:transparent!important;border-image:none!important;border-color:transparent!important;
  box-shadow:none!important;
}
html.to-active .game-window-positioner :is(.equipment-wrapper-outline .equipment-outline-1,.equipment-wrapper-outline .equipment-outline-2,.equipment-wrapper-outline .equipment-outline-3,.equipment-wrapper-outline .equipment-outline-4) {
  background:#17191d!important; border-color:var(--to-edge)!important;
}
html.to-active .game-window-positioner .character_wrapper .stats-wrapper {background:var(--to-surface)!important;box-shadow:var(--to-line)!important;border-radius:5px;}
html.to-active .game-window-positioner .character_wrapper .stats-wrapper .header-title {background:var(--to-button)!important;color:var(--to-ink)!important;}

/* Chat colors still carry their original channel meaning. */
html.to-active .game-window-positioner :is(.new-chat-window,.chat-input-wrapper,.chat-input-wrapper .control-wrapper .menu-card .card-list) {
  background:var(--to-flat)!important;border-color:var(--to-edge)!important;border-image:none!important;
  border-radius:5px; box-shadow:var(--to-line),var(--to-shadow)!important;
}
html.to-active .game-window-positioner .new-chat-window .chat-message-wrapper {background:transparent!important;border-color:transparent!important;}
html.to-active .game-window-positioner .new-chat-window .new-chat-message:hover {background:#ffffff0b!important;}
html.to-active .game-window-positioner :is(.chat-input-wrapper .magic-input-wrapper,.chat-layer .magic-input-wrapper) {
  background:#15171a!important;border-color:var(--to-edge)!important;border-image:none!important;caret-color:#eee;
}
html.to-active .game-window-positioner .chat-input-wrapper :is(input,textarea) {color:var(--to-ink)!important;}

/* Buttons: keep original selected/disabled artwork for loot and other semantic controls.
   Only skin controls known to contain independent icon elements or normal text. */
html.to-active .game-window-positioner .widget-button:has(>.icon):not(:is(.loot-window,.loot-filter-window) *):not(.transparent) {
  background:var(--to-button)!important;border-color:var(--to-edge)!important;border-image:none!important;
  border-radius:5px;box-shadow:var(--to-line),0 2px 4px #0006!important;
}
html.to-active .game-window-positioner .widget-button:has(>.icon):not(.disabled,.disable):hover {
  box-shadow:inset 0 0 0 1px #b0b3b8,0 2px 4px #0006!important;
}
html.to-active .game-window-positioner .widget-button:has(>.icon):is(.window-is-open,.pressed,.active,.selected) {
  box-shadow:inset 0 0 0 1px #bec1c5,inset 0 -2px #a3a8b0!important;
}
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner :is(.slots .usable-slot,.skill-usable-slots .skill-usable-slot) {
  box-shadow:inset 0 0 0 1px #74777b80,inset 0 0 6px #0008!important;border-radius:3px;
}
html.to-active .game-window-positioner :is(.card-button-test,.chat-channel-card):not(:is(.loot-window,.loot-filter-window) *) {
  background:var(--to-button)!important;color:var(--to-ink)!important;box-shadow:var(--to-line)!important;
}
html.to-active .game-window-positioner :is(.card-button-test,.chat-channel-card):is(.active,.selected,.pressed) {
  box-shadow:inset 0 -2px #b3b8c0,inset 0 0 0 1px #85898e!important;
}

/* Secondary windows, preserve native inputs, icons and semantic button states. */
html.to-active .game-window-positioner .border-window:not(.transparent),
html.to-active .game-window-positioner .interface-element-border-window-frame {
  background:linear-gradient(145deg,#24272c,#14161a 72%)!important;border-image:none!important;
  border-radius:7px;box-shadow:var(--to-line),0 5px 16px #000b!important;color:var(--to-ink);
}
html.to-active .game-window-positioner .border-window:not(.transparent)> .content {
  background:#191b20!important;box-shadow:none!important;
}
html.to-active .game-window-positioner :is(.border-window .header-label-positioner .header-label,.interface-element-border-window-header-middle,.trade-window header .h_background .middle) {
  background:var(--to-button)!important;box-shadow:var(--to-line)!important;border-color:transparent!important;border-image:none!important;
}
html.to-active .game-window-positioner :is(.header-label .text,.trade-window header .h_content) {color:var(--to-ink)!important;text-shadow:0 1px 2px #000!important;}
html.to-active .game-window-positioner :is(.header-label .left-decor,.header-label .right-decor) {filter:grayscale(1) brightness(.66);}
html.to-active .game-window-positioner .scroll-wrapper .scrollbar-wrapper .track {background:#111317!important;border-radius:5px;box-shadow:inset 0 0 0 1px #3e4146!important;}
html.to-active .game-window-positioner .scroll-wrapper .scrollbar-wrapper .track .handle {background:linear-gradient(90deg,#565a60,#3b3e43)!important;border-radius:5px;}
html.to-active .game-window-positioner .popup-menu {background:#17191d!important;border-color:var(--to-edge)!important;box-shadow:var(--to-line),var(--to-shadow)!important;}
html.to-active .game-window-positioner .popup-menu .menu-item:hover {background:#ffffff10!important;}

/* Neutral frame for ordinary tips, rarity tips retain native semantic styling. */
html.to-active .game-window-positioner .tip-wrapper.normal-tip:not(:has(.item-head,.t_item)):not([data-type="t_item"]) {
  background:#121418!important;box-shadow:0 0 0 1px #676a70,0 0 0 3px #1a1c20,0 4px 9px #000a!important;border-radius:4px;
}
html.to-active .game-window-positioner .tip-wrapper.normal-tip:not(:has(.item-head,.t_item)):not([data-type="t_item"]) .content {background:#181a1e!important;color:var(--to-ink);}

/* Movement: additive CSS translation only, no reparenting or fake event dispatch. */
html.to-active .game-window-positioner [data-to-moved] {translate:calc(var(--to-x,0px) + var(--to-chat-anchor-x,0px) + var(--to-align-x,0px)) calc(var(--to-y,0px) + var(--to-chat-anchor-y,0px) + var(--to-align-y,0px))!important;}
html.to-active .game-window-positioner [data-to-unclip] {overflow:visible!important;}
html.to-active.to-hide-inv .game-window-positioner [data-to-panel="inventory"],
html.to-active.to-hide-inv .game-window-positioner [data-to-panel="equipment"],
html.to-active.to-hide-inv .game-window-positioner [data-to-panel="character"],
html.to-active.to-hide-chat .game-window-positioner [data-to-panel="chat"] {visibility:hidden!important;pointer-events:none!important;}
html.to-active.to-hide-inv .game-window-positioner :is([data-to-panel="inventory"],[data-to-panel="equipment"],[data-to-panel="character"]) *,
html.to-active.to-hide-chat .game-window-positioner [data-to-panel="chat"] * {visibility:hidden!important;pointer-events:none!important;}
/* 0.1.1 – remove the remaining silver dividing rails without removing
   their geometry or any resize hit target. The map remains a real native canvas. */
html.to-active .game-window-positioner .layer.interface-layer .main-column :is(.border:empty,.interface-element-vertical-wood:empty),
html.to-active .game-window-positioner .layer.interface-layer .main-column > .border,
html.to-active .game-window-positioner .layer.interface-layer .main-column > .content > .border,
html.to-active .game-window-positioner .layer.interface-layer .main-column .extended-stats > .border {
  background:transparent!important;border-color:transparent!important;border-image:none!important;
  outline:none!important;box-shadow:none!important;
}
html.to-active .game-window-positioner .layer.interface-layer .main-column :is(.border:empty,.interface-element-vertical-wood:empty)::before,
html.to-active .game-window-positioner .layer.interface-layer .main-column :is(.border:empty,.interface-element-vertical-wood:empty)::after,
html.to-active .game-window-positioner .layer.interface-layer .main-column > .border::before,
html.to-active .game-window-positioner .layer.interface-layer .main-column > .border::after {
  background:transparent!important;border-color:transparent!important;border-image:none!important;box-shadow:none!important;outline:none!important;
}
html.to-active .game-window-positioner .interface-layer :is(.positioner.left,.positioner.right) > .border:empty,
html.to-active .game-window-positioner .interface-layer :is(.positioner.left,.positioner.right) > .content > .border:empty {
  background:none!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;
}
/* XP/TTL: preserve native value and fill, remove only silver sprite ornaments. */
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner :is(.exp-bar-wrapper,.exp-bar-wrapper .exp-progress,.exp-bar-wrapper .exp-progress .overlay,.battle-bars-wrapper .battle-bar .overlay,.bottom-panel-pointer-bg,.pointer-exp-graphic,.pointer-ttl-graphic) {
  background:none!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;
}
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner :is(.exp-bar-wrapper,.exp-bar-wrapper .exp-progress,.exp-bar-wrapper .exp-progress .overlay,.pointer-exp-graphic,.pointer-ttl-graphic)::before,
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner :is(.exp-bar-wrapper,.exp-bar-wrapper .exp-progress,.exp-bar-wrapper .exp-progress .overlay,.pointer-exp-graphic,.pointer-ttl-graphic)::after {
  background:none!important;border-image:none!important;box-shadow:none!important;
}
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner .exp-bar-wrapper .exp-progress .progress {
  background:#101216d9!important;border-radius:4px!important;box-shadow:inset 0 0 0 1px #505359!important;
}
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner .exp-bar-wrapper .exp-progress .progress .inner {
  border-radius:3px!important;
}
html.to-active .game-window-positioner .bottom-panel-pointer-bg :is(.pointer-exp,.pointer-ttl) {
  background:var(--to-flat)!important;border-image:none!important;border-color:transparent!important;
  box-shadow:inset 0 0 0 1px #4e5157!important;border-radius:4px!important;color:#dfe0e3!important;
}
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner .hp-indicator-wrapper {
  background:#15171a!important;border-color:transparent!important;border-image:none!important;
  box-shadow:0 0 0 1px #4a4d52,0 3px 9px #0009!important;
}
/* Use the native slots' own dimensions; preserve item/skill icons in their children. */
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner :is(.slots .usable-slot,.skill-usable-slots .skill-usable-slot):not(.item):not(:has(>img)) {
  background-color:#101215!important;border-color:#404349!important;border-image:none!important;box-shadow:inset 0 0 0 1px #474b50aa!important;
}
html.to-active .game-window-positioner .bottom-panel-of-bottom-positioner :is(.slots .usable-slot,.skill-usable-slots .skill-usable-slot):not(.item):not([style*="background-image"]):not([style*="background:"]):not(:has(>img)) {
  background-image:linear-gradient(145deg,#22252a,#101215 75%)!important;
}
/* UI groups float as separate squares; don't alter the icon sprite or semantic colours. */
html.to-active .game-window-positioner :is(.main-buttons-container,.top-buttons,.right-buttons,.left-buttons) {
  background:transparent!important;border-image:none!important;box-shadow:none!important;
}
html.to-active .game-window-positioner :is(.positioner.top,.positioner.bottom,.main-buttons-container,.top-buttons,.right-buttons,.left-buttons) .widget-button:has(.icon):not(.transparent):not(:is(.loot-window,.loot-filter-window) *) {
  background:linear-gradient(160deg,#26292ee8,#101215e8)!important;border-color:transparent!important;
  border-image:none!important;border-radius:6px!important;box-shadow:inset 0 0 0 1px #4e5155,0 2px 6px #0006!important;
}
html.to-active .game-window-positioner :is(.positioner.top,.positioner.bottom,.main-buttons-container,.top-buttons,.right-buttons,.left-buttons) .widget-button:has(.icon):not(.transparent)::before {
  background:none!important;border-image:none!important;
}
html.to-active .game-window-positioner :is(.positioner.top,.positioner.bottom,.main-buttons-container,.top-buttons,.right-buttons,.left-buttons) .widget-button:has(.icon):not(.transparent):not(.disabled,.disable):hover {
  box-shadow:inset 0 0 0 1px #a6aab0,0 2px 6px #0008!important;
}
html.to-active .game-window-positioner :is(.positioner.top,.positioner.bottom,.main-buttons-container,.top-buttons,.right-buttons,.left-buttons) .widget-button:has(.icon):is(.window-is-open,.active,.pressed,.selected) {
  box-shadow:inset 0 0 0 1px #a6aab0,inset 0 -2px #c5c8cd!important;
}
html.to-active .game-window-positioner :is([data-to-panel="widgets-top-left"],[data-to-panel="widgets-top-right"],[data-to-panel="widgets-bottom-left"],[data-to-panel="widgets-bottom-right"]):not(.transparent) {
  border-radius:6px;outline:none!important;box-shadow:inset 0 0 0 1px #505359aa,0 2px 6px #0006!important;
}
html.to-active .game-window-positioner :is([data-to-panel="widgets-top-left"],[data-to-panel="widgets-top-right"],[data-to-panel="widgets-bottom-left"],[data-to-panel="widgets-bottom-right"]):is(.active,.selected,.pressed,.window-is-open) {
  box-shadow:inset 0 0 0 1px #a5a9af,inset 0 -2px #c5c8cd!important;
}
html.to-active .game-window-positioner .hud-container :is(.herogold,.herocredits) {
  background:#1012159e!important;box-shadow:inset 0 0 0 1px #3b3e4388!important;
}
html.to-active .game-window-positioner .hud-container :is(.button,.widget-button,.btn-min,.plus-button,.add-button) {
  filter:grayscale(.82) brightness(.98);
}
html.to-active .game-window-positioner .hud-container :is(.button,.widget-button,.btn-min,.plus-button,.add-button):hover {
  filter:grayscale(.4) brightness(1.13);
}
/* Independent, lightly framed inventory and stats surfaces, no outer column rail. */
html.to-active .game-window-positioner .main-column :is(.inventory-grid-bg,.bags-navigation-bg):not(:is(.item,.eq-slot) *) {
  border-image:none!important;border-color:#33363b!important;
}
html.to-active .game-window-positioner .main-column .bags-navigation-bg {
  background:var(--to-flat)!important;box-shadow:inset 0 0 0 1px #45484d80!important;border-radius:4px;
}
html.to-active .game-window-positioner .main-column .stats-wrapper {
  background:var(--to-surface)!important;border-image:none!important;border-color:transparent!important;box-shadow:var(--to-line),var(--to-shadow)!important;border-radius:6px;
}
html.to-active .game-window-positioner .main-column .stats-wrapper .header-title {
  background:none!important;color:#dedfe2!important;border-image:none!important;box-shadow:none!important;
}
html.to-active .game-window-positioner .main-column .stats-wrapper .header-title-wrapper {
  border-color:transparent!important;border-image:none!important;box-shadow:none!important;background:transparent!important;
}
/* Keep the real browser and NI input path intact while an item is held.
   Outside a drag, click-through works in the empty right column regardless
   of whether inventory geometry is native or floating. */
html.to-active:not(.to-item-hold) .game-window-positioner :is(.positioner.top,.positioner.bottom,.positioner.left):not(:has(.main-column,.positioner.right,.inventory_wrapper,.inventory-wrapper)),
html.to-active:not(.to-item-hold) .game-window-positioner :is(.positioner.top,.positioner.bottom,.positioner.left) > :is(.content,.background,.bg,.border):not(:has(.main-column,.positioner.right,.inventory_wrapper,.inventory-wrapper)),
html.to-active:not(.to-item-hold) .game-window-positioner :is(.chat-layer,.bottom-panel-of-bottom-positioner,.main-buttons-container,.top-buttons,.right-buttons,.left-buttons):not(:where(.main-column *,.positioner.right *)),
html.to-active:not(.to-item-hold) .game-window-positioner :is(.positioner.top,.positioner.bottom) > .content > :is(.background,.bg,.border),
html.to-active:not(.to-item-hold) .game-window-positioner :is(.bottom-panel-graphic,[data-to-decor="tray"],[data-to-pass]):not(:where(.main-column,.main-column *,.positioner.right,.positioner.right *)),
html.to-active:not(.to-item-hold) .game-window-positioner .interface-layer :is(.positioner.top,.positioner.bottom,.positioner.left) > .content > .border:empty {
  pointer-events:none!important;
}
html.to-active:not(.to-item-hold) .game-window-positioner :is(.positioner.right,.main-column,.inventory_wrapper,.inventory-wrapper,.character_wrapper),
html.to-active:not(.to-item-hold) .game-window-positioner :is(.main-column,.positioner.right) > :is(.content,.background,.bg,.border),
html.to-active:not(.to-item-hold) .game-window-positioner :is(.main-column,.positioner.right) > .content > :is(.background,.bg,.border),
html.to-active:not(.to-item-hold) .game-window-positioner :is(.inventory-grid-bg:empty,.bags-navigation-bg:empty,[data-to-pass]):is(.main-column *,.positioner.right *) {
  pointer-events:none!important;
}
/* Restore actual UI hit targets during ordinary play. Leave drag helpers
   to the native client during the held-item gesture. */
html.to-active:not(.to-item-hold) .game-window-positioner :is(.positioner,.chat-layer) :where(
  .hud-container,.mini-map,.mini-map-controller,.new-chat-window,.chat-input-wrapper,
  .widget-button,.button,.btn,.usable-slot,.skill-usable-slot,.hp-indicator,.hp-indicator-wrapper,
  .exp-progress,.pointer-exp,.pointer-ttl,.lagmeter,.battle-bar,.buff,
  .border-window,.loot-window,.shop-wrapper,.popup-menu,.dialogue-window,.scrollbar-wrapper,
  .menu-item,.card-button-test,.chat-channel-card,.magic-input-wrapper,.control-wrapper,
  [tip-id],[data-tip-type],[role="button"],button,input,textarea,select,a,[contenteditable="true"]
):not(:where(.main-column,.main-column *,.positioner.right,.positioner.right *,.inventory_wrapper *,.inventory-wrapper *,.inventory-grid *,.bag-slot-wrapper *,.item,.item *)) {pointer-events:auto!important;}
html.to-active:not(.to-item-hold) .game-window-positioner :is(.main-column,.positioner.right) :where(
  .inventory-grid,.bags-navigation,.bag-slot-wrapper,.eq-slot,.equipment-wrapper-outline,.stats-wrapper,
  .widget-button,.button,.btn,.item,.slot,.item-slot,[tip-id],[data-tip-type],[role="button"],button,input,textarea,select,a
):not(:where(.ui-draggable-dragging,.dragged-item,.drag-helper,.item-dragging,.dragging-item,.dragging.item,.ui-draggable-dragging *,.dragged-item *,.drag-helper *,.item-dragging *,.dragging-item *,.dragging.item *)) {pointer-events:auto!important;}
/* The full-size canvas extends behind the right-hand HUD. During an item
   gesture only, do not let the game layer compete with a real bag/grid/
   equipment drop target. The map is still drawn at the same size, and
   actual map drops remain owned by NI. */
html.to-active .game-window-positioner .game-layer[data-to-drop-guard],
html.to-active .game-window-positioner .game-layer[data-to-drop-guard] #GAME_CANVAS {
  pointer-events:none!important;
}
/* A resizable chat retains its bottom edge and native controls. */
html.to-active .game-window-positioner [data-to-chat-size] {
  box-sizing:border-box!important;width:var(--to-chat-w)!important;max-width:none!important;min-width:0!important;
}
html.to-active .game-window-positioner [data-to-chat-size="window"],
html.to-active .game-window-positioner [data-to-chat-size="viewport"] {
  height:var(--to-chat-h)!important;max-height:none!important;min-height:0!important;
}
html.to-active .game-window-positioner [data-to-chat-size="window"]:not([data-to-moved]) {
  translate:var(--to-chat-anchor-x,0px) var(--to-chat-anchor-y,0px)!important;
}
html.to-active .game-window-positioner [data-to-chat-size="input"]:not([data-to-moved]) {
  translate:var(--to-chat-anchor-x,0px) var(--to-chat-anchor-y,0px)!important;
}
/* A recreated chat is prepared before it becomes visible. Never force a
   native hidden chat open: the gate only hides unprepared nodes. */
html.to-active.to-chat-custom .game-window-positioner :is(.new-chat-window,.chat-input-wrapper):not([data-to-chat-ready]),
html.to-active.to-chat-custom .game-window-positioner :is(.new-chat-window,.chat-input-wrapper):not([data-to-chat-ready]) * {visibility:hidden!important;}
html.to-active .game-window-positioner :is(.new-chat-window,.chat-input-wrapper)[data-to-chat-size] {transition:none!important;}
/* Hidden panels must win over the click-through exceptions. */
html.to-active.to-hide-inv .game-window-positioner :is([data-to-panel="inventory"],[data-to-panel="equipment"],[data-to-panel="character"],.inventory-grid,.bags-navigation,.bag-slot-wrapper),
html.to-active.to-hide-inv .game-window-positioner :is([data-to-panel="inventory"],[data-to-panel="equipment"],[data-to-panel="character"],.inventory-grid,.bags-navigation,.bag-slot-wrapper) *,
html.to-active.to-hide-chat .game-window-positioner :is(.new-chat-window,.chat-input-wrapper),
html.to-active.to-hide-chat .game-window-positioner :is(.new-chat-window,.chat-input-wrapper) * {visibility:hidden!important;pointer-events:none!important;}
/* Default full native map; don't scale the canvas. JS revalidates native resize. */
html.to-active .game-window-positioner .game-layer[data-to-map-expand] {
  left:var(--to-map-x)!important;top:var(--to-map-y)!important;right:auto!important;bottom:auto!important;
  width:var(--to-map-w)!important;height:var(--to-map-h)!important;max-width:none!important;max-height:none!important;
}
/* 0.2.3: separate the native game-layer rectangle (used by legacy NI
   drop tests) from the expanded real canvas. No resize or canvas drawing
   hook during this short lease. The canvas remains a child of game-layer. */
html.to-active .game-window-positioner .game-layer[data-to-map-expand][data-to-native-drop-bounds] {
  left:var(--to-native-drop-x)!important;top:var(--to-native-drop-y)!important;
  right:auto!important;bottom:auto!important;box-sizing:border-box!important;
  width:var(--to-native-drop-w)!important;height:var(--to-native-drop-h)!important;
  max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important;
  overflow:visible!important;
}
html.to-active .game-window-positioner .game-layer[data-to-native-drop-bounds] > #GAME_CANVAS[data-to-preserve-visual-map] {
  position:absolute!important;left:var(--to-visual-map-x)!important;top:var(--to-visual-map-y)!important;
  right:auto!important;bottom:auto!important;box-sizing:border-box!important;
  width:var(--to-visual-map-w)!important;height:var(--to-visual-map-h)!important;
  min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;
  margin:0!important;
}
/* 0.1.3 – complete Obsidian window system. NI selectors taken from the
   existing Galaxy theme, but no Galaxy textures, engine hooks or HUD geometry. */
html.to-active {
  --to-window:linear-gradient(155deg,rgba(37,40,44,var(--to-alpha)),rgba(15,17,20,var(--to-alpha)) 78%);
  --to-panel:#202327;--to-panel-dark:#17191d;--to-panel-darker:#121418;
  --to-raised:#292d32;--to-header:linear-gradient(180deg,#33373d,#202328);
  --to-active-fill:linear-gradient(150deg,#42474f,#2a2e34);
  --to-accent:#c7cbd0;--to-divider:#3d4147;--to-paper:#1a1d21;
}
/* Prepaint the exact known NI tray surfaces; no geometry or deferred markers. */
html.to-active .game-window-positioner .layer.interface-layer :is(.positioner.top,.positioner.bottom,.positioner.left,.positioner.right) > :is(.bg,.background,.border),
html.to-active .game-window-positioner .layer.interface-layer :is(.positioner.top,.positioner.bottom,.positioner.left,.positioner.right) > .content > :is(.bg,.background,.border),
html.to-active .game-window-positioner .layer.interface-layer .main-column > :is(.bg,.background,.border),
html.to-active .game-window-positioner .layer.interface-layer .main-column > .content > :is(.bg,.background,.border),
html.to-active .game-window-positioner .positioner.bottom :is(.interface-element-bottom-bar-background,.interface-element-bottom-bar-background-stretch):not(:is(.border-window,.widget-button,.button,.loot-window,.shop-wrapper) *) {
  background:transparent!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;
}
/* Game windows may be mounted directly under body, not the HUD root. A single
   translucent frame is used for regular, transparent and compact windows. */
html.to-active body :is(.border-window,.border-window.transparent,.interface-element-border-window-frame,.battle-controller .graphics .battle-border,.additional-skill-panel .graphics .additional-skill-panel-border,.trade-window,.matchmaking-panel) {
  background:var(--to-window) border-box!important;border-image:none!important;border-color:transparent!important;
  border-radius:7px!important;outline:none!important;box-shadow:inset 0 0 0 1px #636970a0,0 6px 21px #000a!important;color:var(--to-ink)!important;
}
html.to-active body :is(.border-window,.dialogue-window,.trade-window) :is(.border-image,.interface-element-box-shadow-transparent-window) {
  background:transparent!important;border-color:transparent!important;border-image:none!important;box-shadow:none!important;outline:none!important;
}
html.to-active body .border-window > .content,
html.to-active body .border-window:not(.transparent) > .content,
html.to-active .game-window-positioner .border-window:not(.transparent) > .content {
  background:transparent!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;color:var(--to-ink);
}
html.to-active body :is(.border-window,.trade-window,.dialogue-window) :is(.header-label-positioner,.header-label,.h_background,.h_content) {
  border-image:none!important;border-color:transparent!important;
}
html.to-active body :is(.border-window .header-label-positioner .header-label,.interface-element-border-window-header-middle,.trade-window header .h_background .middle,.dialogue-window .h_background .middle) {
  background:var(--to-header) border-box!important;box-shadow:inset 0 0 0 1px #60656c80!important;border-radius:4px!important;border-image:none!important;color:var(--to-ink)!important;
}
html.to-active body :is(.border-window .header-label .left-decor,.border-window .header-label .right-decor,.trade-window header .h_background .left,.trade-window header .h_background .right,.dialogue-window .h_background .left,.dialogue-window .h_background .right) {
  background:none!important;border-image:none!important;box-shadow:none!important;filter:none!important;
}
html.to-active body :is(.header-label-positioner .header-label .text,.trade-window header .h_content,.dialogue-window .h_content) {color:#ebedef!important;text-shadow:0 1px 2px #000!important;}
html.to-active body .border-window .close-button-corner-decor {background:none!important;border-image:none!important;box-shadow:none!important;}
html.to-active body .border-window .close-button-corner-decor .close-button {
  background:linear-gradient(45deg,transparent 45%,#d1d5da 45%,#d1d5da 55%,transparent 55%) center/52% 52% no-repeat,linear-gradient(-45deg,transparent 45%,#d1d5da 45%,#d1d5da 55%,transparent 55%) center/52% 52% no-repeat,#25282d!important;
  border-image:none!important;border-color:transparent!important;box-shadow:inset 0 0 0 1px #5e646b!important;border-radius:4px;filter:none!important;
}
html.to-active body .border-window .close-button-corner-decor .close-button:hover {background-color:#60393c!important;box-shadow:inset 0 0 0 1px #ba8587!important;}
/* Shared NI sprite primitives: preserve border widths, native dimensions and glyphs. */
html.to-active body :is(.interface-element-background-color-1,.interface-element-background-color-2,.interface-element-middle-1-background,.interface-element-middle-1-background-stretch,.interface-element-middle-2-background,.interface-element-middle-2-background-stretch,.interface-element-wood-box-background,.interface-element-green-box-background,.interface-element-green-box-background-stretch) {
  background:var(--to-panel-dark) border-box!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;
}
html.to-active body :is(.interface-element-background-color-3,.interface-element-background-color-4,.interface-element-middle-3-background,.interface-element-middle-3-background-stretch,.interface-element-middle-4-background) {
  background:var(--to-panel) border-box!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;
}
html.to-active body :is(.interface-element-header-1-background,.interface-element-header-1-background-stretch,.interface-element-header-2-background,.interface-element-header-2-background-stretch,.interface-element-table-header-1-background,.interface-element-table-header-3-background,.interface-element-header-3,.cards-header-wrapper .header-background-graphic) {
  background:var(--to-header) border-box!important;border-image:none!important;border-color:transparent!important;box-shadow:inset 0 -1px var(--to-divider)!important;color:var(--to-ink)!important;
}
html.to-active body :is(.interface-element-bottom-bar-background,.interface-element-bottom-bar-background-stretch):not(:is(.positioner.top,.positioner.bottom) *) {
  background:var(--to-panel-dark) border-box!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;
}
html.to-active body :is(.interface-element-card-background,.interface-element-card-background-stretch,.interface-element-active-card-background,.interface-element-active-card-background-stretch,.interface-element-active-card-border-image,.tabs-nav .card,.cards-header-wrapper .cards-header .card,.card-button-test):not(:is(.loot-window,.loot-filter-window) *) {
  background:var(--to-button) border-box!important;border-image:none!important;border-color:transparent!important;color:var(--to-ink)!important;box-shadow:inset 0 0 0 1px #4c5158!important;border-radius:4px;
}
html.to-active body :is(.tabs-nav .card,.cards-header-wrapper .cards-header .card,.card-button-test):is(.active,.selected,.current,.pressed):not(:is(.loot-window,.loot-filter-window) *),
html.to-active body :is(.interface-element-active-card-background,.interface-element-active-card-background-stretch,.interface-element-active-card-border-image):not(:is(.loot-window,.loot-filter-window) *) {
  background:var(--to-active-fill) border-box!important;box-shadow:inset 0 -2px var(--to-accent),inset 0 0 0 1px #727880!important;color:#fff!important;
}
html.to-active body :is(.border-window,.trade-window,.shop-wrapper,.matchmaking-panel) :is(.interface-element-vertical-wood,.interface-element-line-1-background) {background:#3a3e44!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;}
html.to-active body :is(.interface-element-grid-border,.interface-element-grid-border-light,.interface-element-table-3,.interface-element-table-td-3-border,.interface-element-table-header-3-border) {border-color:var(--to-divider)!important;outline-color:var(--to-divider)!important;}
/* Large windows: clan, treasury, skills, settings, ranking, quests, world,
   mail, auction, deposit, crafting, trade, shop, premium, society and addons. */
html.to-active body :is(.clan,.settings-window,.skills-window,.left-grouped-list-and-right-description-window,.divide-panel,.trade-window,.auction-window,.depo,.depo-window,.mails-window,.mail-window,.market-window,.shop-wrapper,.craft-window,.barter-window,.premium-panel,.world-window,.tasks-window,.ranking,.stats-and-history,.addons-panel,.gold-shop,.draconite-shop,.window-list-edit) :is(.left-column,.middle-column,.right-column,.clan-info,.card-content,.scroll-pane,.main-column-auction,.table-content,.section-content,.description-wrapper,.window-content,.official-page,.content-paper,.paper-background,.content-background) {
  background:var(--to-panel-dark)!important;border-image:none!important;border-color:var(--to-divider)!important;
}
html.to-active body :is(.clan-treasury-content,.clan-members-content,.clan-list-content,.clan-manage-content,.clan-info-content,.clan-official-page-content,.clan-priv-page-content,.clan-recruit-content,.clan-other-recruit-content,.clan-list-find-content,.shop-wrapper .shop-content,.all-pages .main-wnd,.window-list-edit .con,.mails-window .content-header,.mails-window .footer) {background:var(--to-panel-dark)!important;border-image:none!important;border-color:var(--to-divider)!important;color:var(--to-ink);}
html.to-active body :is(.border-window,.clan,.settings-window,.skills-window,.trade-window,.auction-window,.depo,.premium-panel,.matchmaking-panel,.shop-wrapper) :is(.background-wrapper,.paper-background,.content-background,.inner-background,.list-background,.table-background,.frame-bg,.wrapper-bg,.description-wrapper,.announcement-wrapper) {background:var(--to-panel-dark)!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;}
html.to-active body :is(.clan,.settings-window,.skills-window,.divide-panel,.premium-panel,.auction-window,.mails-window,.trade-window,.depo,.matchmaking-panel,.world-window,.tasks-window,.ranking,.addons-panel) :is(.header-background,.header-wrapper,.content-header,.table-header,.list-label-wrapper,.list-label,.points-header-wrapper,.skills-points-wrapper,.sub-header,.group-name,.section-name,.left-column-header,.normal-tr > th) {
  background:var(--to-header)!important;border-image:none!important;border-color:var(--to-divider)!important;box-shadow:none!important;color:var(--to-ink)!important;
}
html.to-active body :is(.clan,.settings-window,.skills-window,.divide-panel,.cards-header-wrapper,.list-label-wrapper,.points-header-wrapper,.skills-points-wrapper) :is([class*="header-left"],[class*="header-right"],[class*="header-middle"],[class*="header_left"],[class*="header_right"],[class*="header_middle"]) {background:var(--to-header)!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;}
html.to-active body :is(.clan,.settings-window,.skills-window,.divide-panel,.auction-window,.depo,.mails-window,.premium-panel,.world-window,.tasks-window,.matchmaking-panel,.ranking,.addons-panel,.trade-window,.shop-wrapper,.border-window .c-table) :is(.normal-tr > div,.thin-tr > div,.list-row,.option-row,.row,.option,.drop-down-menu-item,.left-column-list-item,.one-item-on-divide-list,.offer-item,.one-mail-wraper,.auction-search-item,.one-addon-on-list,.one-build,.one-handheld-build):not(:is(.item,.slot,.eq-slot,.loot-item-wrapper,.team-member,.party-member,.party__member) *) {
  background:var(--to-panel)!important;border-color:var(--to-divider)!important;box-shadow:none!important;
}
html.to-active body :is(.clan,.settings-window,.skills-window,.divide-panel,.auction-window,.depo,.mails-window,.premium-panel,.world-window,.tasks-window,.matchmaking-panel,.ranking,.addons-panel,.trade-window,.shop-wrapper,.border-window .c-table) :is(.normal-tr:nth-child(even)>div,.thin-tr:nth-child(even)>div,.list-row:nth-child(even),.option-row:nth-child(even),.row:nth-child(even)) {background:#24272c!important;}
html.to-active body :is(.clan,.settings-window,.skills-window,.divide-panel,.auction-window,.depo,.mails-window,.premium-panel,.world-window,.tasks-window,.matchmaking-panel,.ranking,.addons-panel,.trade-window,.shop-wrapper,.border-window .c-table) :is(.normal-tr > div,.thin-tr > div,.list-row,.option-row,.row,.option,.drop-down-menu-item,.left-column-list-item,.one-item-on-divide-list,.offer-item,.one-mail-wraper,.auction-search-item,.one-addon-on-list,.one-build,.one-handheld-build):is(.selected,.active,.current,.chosen,.is-active,.is-selected,.ui-selected,[aria-selected="true"],[data-selected="true"]):not(.disable,.disabled) {
  background:var(--to-active-fill)!important;box-shadow:inset 3px 0 var(--to-accent)!important;color:#f0f1f3!important;
}
html.to-active body :is(.settings-window,.left-grouped-list-and-right-description-window) .left-column :is(.label,.left-column-list-label,.group-name,.category,.section-name):has(.main-header,.list-label-wrapper,.left-column-list-label) {background:transparent!important;box-shadow:none!important;}
html.to-active body :is(.settings-window,.left-grouped-list-and-right-description-window) .left-column :is(.label,.left-column-list-label) {background:transparent!important;box-shadow:none!important;}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper) :is(.c-table table th,th,.hunting-statistics-table-header th) {background:var(--to-header)!important;border-color:var(--to-divider)!important;color:var(--to-ink);}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper) :is(td,.c-table table td) {border-color:var(--to-divider)!important;}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper) :is(.hover-td:hover,.hover-tr:hover,.hover-tr:hover td,.menu-item:hover,.list-row:hover) {background-color:#343941!important;}
/* Uniform inputs / search, keep native search and clear glyphs. */
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper,.chat-input-wrapper) :is(input:not([type=checkbox]):not([type=radio]):not([type=color]):not([type=range]):not([type=button]):not([type=submit]),textarea,select,.magic-input-wrapper,.search-component .default) {
  background:#101216!important;color:#e9ebed!important;border-image:none!important;border-color:#575c64!important;box-shadow:inset 0 0 0 1px #41454c!important;caret-color:#e8ebee;accent-color:#adb4bd;
}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper,.chat-input-wrapper) :is(input,textarea,select)::placeholder {color:#a7adb5!important;opacity:1;}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper,.chat-input-wrapper) :is(input,textarea,select):focus,
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper,.chat-input-wrapper) :is(.magic-input-wrapper,.search-component):focus-within {border-color:#a1a7b0!important;box-shadow:inset 0 0 0 1px #a1a7b0!important;}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper) :is(.search-component,.search-wrapper,.search-input-wrapper,.input-wrapper):not(input) {background-color:transparent!important;border-image:none!important;box-shadow:none!important;}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper) :is(input[type=checkbox],input[type=radio],input[type=range]) {accent-color:#b3b8c0;}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper) :is(.checkbox-custom [type=checkbox]+label::before,.radio-custom [type=radio]+label::before,.check-box) {border-color:#686f78!important;}
/* Text buttons use the same material; icon-only buttons retain their native
   image. Loot decisions are intentionally excluded from recolouring. */
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper,.popup-menu) :is(.button,.btn-min,.widget-button,button,[role="button"]):not(:is(.loot-window,.loot-filter-window) *):not(.transparent,.disable,.disabled) {
  color:var(--to-ink)!important;border-image:none!important;border-color:#52575e!important;box-shadow:inset 0 0 0 1px #50555d!important;border-radius:4px;
}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper,.popup-menu) :is(button:not(:empty),.button:has(.text,.label,.button-label,.icon),.button:not(:empty):not(:has(img,canvas,svg,.item)),.widget-button:has(>.icon),.card-button-test):not(:is(.loot-window,.loot-filter-window) *):not(.transparent) {
  background:var(--to-button)!important;
}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper,.popup-menu) :is(.button,.btn-min,.widget-button,button,[role="button"]):not(:is(.loot-window,.loot-filter-window) *):not(.disabled,.disable):hover {box-shadow:inset 0 0 0 1px #b8bdc4,0 2px 6px #0006!important;}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper,.popup-menu) :is(.button,.btn-min,.widget-button,button,[role="button"]):is(.active,.selected,.pressed,.chosen,.checked,[aria-pressed="true"],[aria-selected="true"],[data-selected="true"]):not(:is(.loot-window,.loot-filter-window) *):not(.disabled,.disable) {box-shadow:inset 0 0 0 2px #b4bac2,inset 0 -2px #a8aeb6!important;}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper) :is(.button,.widget-button).green:not(:is(.loot-window,.loot-filter-window) *) {box-shadow:inset 0 -2px #7cb296,inset 0 0 0 1px #535a58!important;}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper) :is(.button,.widget-button).red:not(:is(.loot-window,.loot-filter-window) *) {box-shadow:inset 0 -2px #c38989,inset 0 0 0 1px #635254!important;}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper) :is(.button,.widget-button).green:is(.active,.pressed,.selected):not(:is(.loot-window,.loot-filter-window) *) {box-shadow:inset 0 0 0 2px #9dd5b7!important;}
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper) :is(.button,.widget-button).red:is(.active,.pressed,.selected):not(:is(.loot-window,.loot-filter-window) *) {box-shadow:inset 0 0 0 2px #e5a1a1!important;}
/* Clan treasury, outfit stage, statistics, skills and currency boxes. */
html.to-active body .clan :is(.clan-name,.clan-name .name,.atribute-name,.clan-find-header-0,.clan-find-header-1,.clan-find-header-2,.clan-recruit-header-0,.clan-recruit-header-1,.clan-recruit-header-2) {color:var(--to-ink)!important;}
html.to-active body .clan :is(.clan-manage-content .label-box,.clan-treasury-content .table-wrapper,.clan-treasury-content .payments-bar-wrapper,.clan-treasury-content .manage-money-wrapper) {background:var(--to-panel-dark)!important;border-image:none!important;box-shadow:none!important;}
html.to-active body .clan .to-outfit-stage {background:radial-gradient(ellipse at 50% 34%,#454a51 0%,#202328 48%,#15171a 82%)!important;border-image:none!important;border-color:#41464d!important;box-shadow:inset 0 0 0 1px #484d55!important;}
html.to-active body .clan .to-outfit-stage :is(.background-wrapper,.paper-background,.content-background,.inner-background) {background:transparent!important;border-image:none!important;box-shadow:none!important;}
html.to-active body :is(.extended-stats .scroll-pane h3,.extended-stats .scroll-pane .stat-group h4,.skills-window .list-label .label,.cost-component .amount,.depo .available-slots) {color:var(--to-accent)!important;}
html.to-active body :is(.skill .icon-background,.skill .val-background) {background:var(--to-panel)!important;border-color:var(--to-divider)!important;box-shadow:inset 0 0 0 1px #4b5057!important;}
html.to-active body .skill.chosen .icon-background {box-shadow:inset 0 0 0 2px var(--to-accent)!important;}
html.to-active body :is(.trade-window,.depo,.depo-window,.barter-window,.shop-wrapper) :is(.gold-left,.gold-right,.credits-left,.credits-right,.hero-credits,.other-credits,.price-wrapper,.price,.hero-prize,.other-prize,.sell,.buy,.show,.watch) {background-color:var(--to-panel-darker)!important;border-color:var(--to-divider)!important;border-image:none!important;}
/* Otchłań: individual native tiles on a single quiet surface. */
html.to-active body .matchmaking-panel.matchmaking-panel :is(.all-pages,.main-wnd,.matchmaking-menu,.matchmaking-menu-content,.content,.section,.scroll-pane,.scroll-wrapper,.background-wrapper,.paper-background,.content-background,.border-image) {background:transparent!important;border-color:transparent!important;border-image:none!important;box-shadow:none!important;}
html.to-active body .matchmaking-panel .matchmaking-tile.matchmaking-tile {background:radial-gradient(ellipse at 50% 28%,#4c515a80,transparent 72%),linear-gradient(145deg,#2c3036,#17191e) border-box!important;border-color:transparent!important;border-image:none!important;box-shadow:inset 0 0 0 1px #5b6169,0 3px 9px #0007!important;border-radius:6px;color:var(--to-ink)!important;}
html.to-active body .matchmaking-panel .matchmaking-tile:hover {background:radial-gradient(ellipse at 50% 28%,#72798280,transparent 72%),linear-gradient(145deg,#393e45,#202328)!important;box-shadow:inset 0 0 0 1px #a0a6af,0 3px 9px #0007!important;}
html.to-active body .matchmaking-panel .matchmaking-tile :is(.matchmaking-tile-header-wrapper,.matchmaking-tile-header,.label,.title,.text) {background:transparent!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;}
html.to-active body .matchmaking-panel .warning-points {background:linear-gradient(#473e37,#28231f)!important;border-image:none!important;border-color:#74604d!important;box-shadow:inset 0 0 0 1px #8c765f!important;color:#f1dec6!important;}
html.to-active body :is(.matchmaking-progress-stage,.matchmaking-summary) :is(.result-panel,.price-info,.bar-and-item-side .measure,.summary-content,.wood-bar) {background:var(--to-panel)!important;border-image:none!important;border-color:var(--to-divider)!important;}
/* Modal/compact widgets: no nested opaque panels or original cream paper.
   Class names are assigned from native window headings before the next paint. */
html.to-active body :is(.border-window.to-compact,.border-window.transparent,.interface-element-border-window-frame.to-compact,.border-window.to-simple-dialog,.border-window.mAlert) {
  background:var(--to-window) border-box!important;border-image:none!important;border-color:transparent!important;box-shadow:inset 0 0 0 1px #656a728c,0 5px 16px #0009!important;
}
html.to-active body :is(.to-compact,.to-simple-dialog,.border-window.transparent,.border-window.mAlert) :is(.border-image,.interface-element-box-shadow-transparent-window,.content > .wrapper,.content > .container,.content > .section,.content > .content,.background-wrapper,.paper-background,.paper-1,.paper-2,.content-background,.inner-background,.window-content,.inner-content,.interface-element-middle-1-background,.interface-element-middle-1-background-stretch,.interface-element-middle-2-background,.interface-element-middle-2-background-stretch,.interface-element-middle-3-background,.interface-element-middle-3-background-stretch,.interface-element-middle-4-background,.interface-element-background-color-1,.interface-element-background-color-2,.interface-element-background-color-3,.interface-element-background-color-4,.interface-element-wood-box-background,.interface-element-green-box-background,.interface-element-green-box-background-stretch):not(:is(.item,.slot,.eq-slot,.button,.widget-button,.icon,.search-component,.mini-map,.map,.handheld-map) *) {
  background:transparent!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;outline:none!important;
}
html.to-active body :is(.to-compact,.border-window.transparent) :is(.scroll-wrapper,.scroll-pane,.party__wrapper,.list-wrapper,.characters-list,.relog-list,.details-wrapper,.items-content) {background:transparent!important;border-image:none!important;box-shadow:none!important;}
html.to-active body :is(.to-simple-dialog,.border-window.mAlert) > .content {background:transparent!important;color:var(--to-ink)!important;}
html.to-active body :is(.to-simple-dialog,.border-window.mAlert) .content > :is(div,section):not(:is(button,.button,.widget-button,.icon,.item,.close-button,.header-label-positioner)) {background:transparent!important;border-color:transparent!important;border-image:none!important;box-shadow:none!important;outline:none!important;}
html.to-active body :is(.to-simple-dialog,.border-window.mAlert) .content :is(.message,.text,.description,.dialog-text,.message-text,.message-content) {color:var(--to-ink)!important;text-shadow:none!important;}
/* Footer ornaments only: no inner rectangular border, no change to position. */
html.to-active body :is(.border-window,.settings-window,.skills-window,.world-window,.premium-panel,.left-grouped-list-and-right-description-window,.trade-window,.auction-window,.depo,.depo-window,.matchmaking-panel,.loot-window,.shop-wrapper,.mails-window) :is(.bottom-bar,.bottom-bar-wrapper,.bottom-row-panel,.bottom-part,.premium-bottom-panel,.premium-footer,.ranking-bottom-panel,.matchmaking-menu-bottom-panel,.auction-bottom-panel,.payments-bar-wrapper,.manage-money-wrapper) {border-color:transparent!important;border-image:none!important;box-shadow:none!important;outline:none!important;}
html.to-active body :is(.border-window,.settings-window,.skills-window,.world-window,.premium-panel,.left-grouped-list-and-right-description-window,.trade-window,.auction-window,.depo,.depo-window,.matchmaking-panel,.loot-window,.shop-wrapper,.mails-window) :is(.interface-element-bottom-bar-background,.interface-element-bottom-bar-background-stretch),
html.to-active body :is(.border-window,.settings-window,.skills-window,.world-window,.premium-panel,.left-grouped-list-and-right-description-window,.trade-window,.auction-window,.depo,.depo-window,.matchmaking-panel,.loot-window,.shop-wrapper,.mails-window) :is(.interface-element-bottom-bar-background,.interface-element-bottom-bar-background-stretch)::before,
html.to-active body :is(.border-window,.settings-window,.skills-window,.world-window,.premium-panel,.left-grouped-list-and-right-description-window,.trade-window,.auction-window,.depo,.depo-window,.matchmaking-panel,.loot-window,.shop-wrapper,.mails-window) :is(.interface-element-bottom-bar-background,.interface-element-bottom-bar-background-stretch)::after {background:transparent!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;outline:none!important;}
html.to-active body .to-console :is(.interface-element-vertical-wood,.border,.interface-element-line-1-background):empty {background:transparent!important;border-color:transparent!important;border-image:none!important;box-shadow:none!important;}
html.to-active body .shop-wrapper .shop-background :is(.paper-1,.paper-2) {background:var(--to-panel-dark)!important;border-image:none!important;}
html.to-active body .shop-wrapper .shop-content .shop-items.scrollable .scroll-pane {background:linear-gradient(to right,#46484b60 1px,transparent 1px),linear-gradient(to bottom,#46484b60 1px,transparent 1px),#111316!important;background-size:33px 33px!important;}
html.to-active body .loot-window .loot-item-wrapper {background:var(--to-panel)!important;border-color:var(--to-divider)!important;box-shadow:none!important;}
html.to-active body .loot-window :is(.bottom-wrapper,.bottom-bar-wrapper,.bottom-bar) {background:transparent!important;border-image:none!important;box-shadow:none!important;}
/* Tips: darken content without replacing rarity borders, labels or icon art. */
html.to-active body :is(.tip-wrapper,.t_item) .content {background:linear-gradient(145deg,#26292d,#14161a 75%)!important;color:var(--to-ink);}
html.to-active body :is(.tip-wrapper,.t_item) .item-head {background:var(--to-header)!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;}
html.to-active body :is(.tip-wrapper,.t_item) :is(.item-tip-section,hr) {border-color:transparent!important;border-image:none!important;box-shadow:none!important;}
html.to-active body :is(.tip-wrapper,.t_item) hr {background:none!important;}
html.to-active body :is(.tip-wrapper,.t_item) :is(.item-tip-section,.item-head) :is([style*="color: white"],[style*="color: rgb(255, 255, 255)"],[color="white"],[color="#ffffff" i],[color="#fff" i]) {color:#e0e2e5!important;}
html.to-active body :is(.tip-wrapper,.t_item) :is(.item-tip-section,.item-head) :is([style*="color: gray"],[style*="color: grey"],[style*="color: rgb(128, 128, 128)"],[color="gray"],[color="grey"]) {color:#a9afb6!important;}
/* Dialogue, dropdowns, native context menus and chat composer submenus. */
html.to-active body :is(.dialogue-window .content,.dialogue-window .npc-dialogue-wrapper,.popup-menu,.dropdown-menu .menu-wrapper .wrapper .bck-wrapper,.chat-input-wrapper .control-wrapper .chat-config-wrapper,.chat-input-wrapper .control-wrapper .menu-card .card-list,.myAutoComplete) {background:var(--to-panel-dark)!important;border-image:none!important;border-color:var(--to-divider)!important;color:var(--to-ink);}
html.to-active body :is(.popup-menu .menu-item,.dropdown-menu .option,.chat-input-wrapper .control-wrapper .menu-card .card-list .input-channel-item,.dialogue-window-answer.answer):hover {background-color:#363b42!important;}
html.to-active body .chat-input-wrapper .control-wrapper .menu-card .card-list .input-channel-item:is(.active,.selected) {background:var(--to-active-fill)!important;box-shadow:inset 2px 0 var(--to-accent)!important;}
html.to-active body .scroll-wrapper .scrollbar-wrapper .track {background:#121418!important;box-shadow:inset 0 0 0 1px #383d43!important;border-radius:5px;}
html.to-active body .scroll-wrapper .scrollbar-wrapper .track .handle {background:linear-gradient(90deg,#666c74,#3e4248)!important;box-shadow:inset 0 0 0 1px #777e86!important;border-radius:5px;}

/* Win over the older HUD-scoped frame styles while preserving dimensions. */
html.to-active .game-window-positioner .border-window:not(.transparent),
html.to-active .game-window-positioner .border-window.transparent {background:var(--to-window) border-box!important;}
html.to-active .game-window-positioner .border-window .header-label-positioner .header-label {background:var(--to-header) border-box!important;border-image:none!important;box-shadow:inset 0 0 0 1px #60656c80!important;}
html.to-active .game-window-positioner .border-window .header-label :is(.left-decor,.right-decor) {background:none!important;filter:none!important;box-shadow:none!important;border-image:none!important;}
html.to-active body .border-window.to-simple-dialog :is(.content,.border-image,.interface-element-border-window-frame) {background:transparent!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;}
html.to-active body .border-window.to-simple-dialog .content :is(.background,.background-wrapper,.paper-background,.content-background,.inner-background):not(:is(button,.button,.widget-button,.icon,.item) *) {background:transparent!important;box-shadow:none!important;border-image:none!important;border-color:transparent!important;}

/* All floating button clusters are painted from their first native frame. */
html.to-active .game-window-positioner :is(.positioner.top,.positioner.bottom,.main-buttons-container,.top-buttons,.right-buttons,.left-buttons) :is(.widget-button,.button):not(.transparent):not(:is(.loot-window,.loot-filter-window,.border-window) *) {border-image:none!important;border-color:transparent!important;box-shadow:inset 0 0 0 1px #505359aa,0 2px 6px #0006!important;border-radius:6px;}
html.to-active .game-window-positioner :is(.positioner.top,.positioner.bottom,.main-buttons-container,.top-buttons,.right-buttons,.left-buttons) :is(.widget-button,.button):is(.active,.selected,.pressed,.window-is-open):not(.transparent):not(:is(.loot-window,.loot-filter-window,.border-window) *) {box-shadow:inset 0 0 0 1px #a5a9af,inset 0 -2px #c5c8cd!important;}
html.to-active .game-window-positioner .layer.interface-layer :is(.positioner.top,.positioner.bottom) .bg:not(:is(.hud-container,.widget-button,.button,.border-window,.loot-window,.item,.usable-slot,.skill-usable-slot,.mini-map) *) {background:transparent!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;}
html.to-active .game-window-positioner .layer.interface-layer :is(.positioner.top,.positioner.bottom) .bg:not(:is(.hud-container,.widget-button,.button,.border-window,.loot-window,.item,.usable-slot,.skill-usable-slot,.mini-map) *)::before,
html.to-active .game-window-positioner .layer.interface-layer :is(.positioner.top,.positioner.bottom) .bg:not(:is(.hud-container,.widget-button,.button,.border-window,.loot-window,.item,.usable-slot,.skill-usable-slot,.mini-map) *)::after {background:none!important;box-shadow:none!important;border-image:none!important;}

html.to-active body .border-window > :is(.interface-element-border-window-frame,.border-image),
html.to-active body .border-window .border-image .interface-element-border-window-frame {background:transparent!important;box-shadow:none!important;border-image:none!important;border-color:transparent!important;}
html.to-active body :is(.to-compact,.border-window.transparent) :is(.background,.panel-background,.window-background,.background-image,.interface-element-border-window-frame):not(:is(.item,.slot,.eq-slot,.button,.widget-button,.icon,.search-component,.mini-map,.map,.handheld-map,.header-label,.header-label-positioner,.party-member,.party__member) *) {background:transparent!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;}
html.to-active body :is(.one-clan-quest,.one-addon-on-list,.one-build,.one-handheld-build,.wanted-player,.wanted-mini .wanted-mini-player,.players-online__item,.server-parameters__item,.location-parameters__item,.buy-offers__item,.quest-box .info-wrapper,.trade-window .hero-show-item,.trade-window .other-watch-item,.outfit-selector-header .header-wrapper,.world-window__info,.shop-wrapper .shop-content .for-you-plug-disabled,.shop-wrapper .shop-content .for-you-txt,.shop-wrapper .shop-content .items-grid .label,.enhance__label,.extraction__label,.salvage__label,.ie-grid__label,.skill .label-background) {background-color:var(--to-panel)!important;border-color:var(--to-divider)!important;border-image:none!important;}
html.to-active body :is(.one-addon-on-list,.one-build,.one-handheld-build,.wanted-player,.players-online__item):hover {background-color:#30343a!important;}
html.to-active body :is(.one-build,.one-handheld-build,.one-item-on-divide-list).active {box-shadow:inset 2px 0 var(--to-accent)!important;background-color:#343941!important;}
html.to-active body :is(.to-console,.console-window) :is(.left-decor,.right-decor,.left-border,.right-border,.border-left,.border-right,.left-cap,.right-cap):not(:is(.header-label,.header-label-positioner,.button,.widget-button,.scrollbar-wrapper) *) {background:transparent!important;border-color:transparent!important;border-image:none!important;box-shadow:none!important;}
html.to-active body .shop-wrapper.shop-wrapper .shop-background :is(.paper-1,.paper-2) {background:transparent!important;box-shadow:none!important;border-color:transparent!important;}
html.to-active body .shop-wrapper.shop-wrapper :is(.bottom-bar-wrapper,.bottom-bar,.shop-footer,.shop-bottom-panel,.bottom-row-panel) {background:transparent!important;border-color:transparent!important;box-shadow:none!important;}

/* 0.1.5 – two compact floating inventory modules. No slot dimensions,
   item sprites, colour-coded rarity or native event targets are replaced. */
html.to-active .game-window-positioner :is([data-to-moved],[data-to-module-align]) {
  --to-align-x:0px;--to-align-y:0px;
}
html.to-active .game-window-positioner [data-to-module-align]:not([data-to-moved]) {
  translate:var(--to-align-x,0px) var(--to-align-y,0px)!important;
}
/* 0.2.0: inventory and equipment use physical layout offsets. A CSS
   translate affects the painted rectangle but not offsetLeft/offsetTop, which
   older native drag handlers may use. Preserve normal native position anchors. */
html.to-active .game-window-positioner [data-to-real-position][data-to-real-position][data-to-real-position] {
  position:var(--to-real-pos)!important;
  left:var(--to-real-left)!important;right:var(--to-real-right)!important;
  top:var(--to-real-top)!important;bottom:var(--to-real-bottom)!important;
  translate:none!important;
}
html.to-active .game-window-positioner [data-to-panel="equipment"]:is(.interface-element-equipment,.interface-element-equipment-with-additional-bag) {
  background:var(--to-flat)!important;border-color:transparent!important;border-image:none!important;
  border-radius:7px!important;box-shadow:0 0 0 5px var(--to-flat),0 0 0 6px #55596190,0 5px 13px #0006!important;
}
html.to-active .game-window-positioner [data-to-panel="equipment"] :is(.equipment-outline-1,.equipment-outline-2,.equipment-outline-3,.equipment-outline-4) {
  background:transparent!important;border-color:transparent!important;border-image:none!important;
}
html.to-active .game-window-positioner [data-to-panel="equipment"] .eq-slot:not(.item) {
  background-color:#101215b8!important;border-image:none!important;border-radius:4px;
  box-shadow:inset 0 0 0 1px #62666b66!important;
}
html.to-active .game-window-positioner [data-to-panel="equipment"] .eq-slot[data-st="10"]:not(:has(.item)) {
  background-color:transparent!important;box-shadow:none!important;
}
html.to-active .game-window-positioner :is([data-to-panel="equipment"].stats-wrapper,[data-to-panel="equipment"] .stats-wrapper) {
  background:var(--to-surface)!important;border-color:transparent!important;border-radius:7px!important;
  box-shadow:0 0 0 1px #55596190,0 4px 12px #0006!important;
  color:var(--to-ink)!important;
}
html.to-active .game-window-positioner :is([data-to-panel="equipment"].stats-wrapper,[data-to-panel="equipment"] .stats-wrapper) :is(.header-title-wrapper,.header-title) {
  background:transparent!important;border-color:transparent!important;border-image:none!important;
  box-shadow:none!important;color:#d9dce1!important;font-size:11px!important;
}
html.to-active .game-window-positioner :is([data-to-panel="equipment"].stats-wrapper,[data-to-panel="equipment"] .stats-wrapper) :is(.button,.btn,.green-button):not(.disabled):not(:has(>.icon)) {
  background:var(--to-button)!important;border-image:none!important;border-color:#565a60!important;
  border-radius:4px!important;color:#e3e5e8!important;box-shadow:inset 0 0 0 1px #4e515680!important;
}
/* Do not paint the shared full-height right column. Only the real bag and
   grid surfaces get a frame; the map can show through the gaps. */
html.to-active .game-window-positioner .main-column :is(.inventory_wrapper,.inventory-wrapper),
html.to-active .game-window-positioner [data-to-panel="inventory"]:is(.inventory_wrapper,.inventory-wrapper) {
  background:transparent!important;border-color:transparent!important;box-shadow:none!important;
}
html.to-active .game-window-positioner [data-to-bag-grid] {
  background-color:var(--to-inventory-surface)!important;border-color:#303238!important;border-image:none!important;
  border-radius:5px!important;box-shadow:0 0 0 2px #141619cc,0 0 0 3px #575a6180,0 3px 10px #0005!important;
}
/* 0.1.9: no decorative slot surfaces behind the actual bag icons.
   Keep the native row, individual hitboxes, original artwork and counters. */
html.to-active body .game-window-positioner :is(.bags-navigation,.bags-navigation-bg),
html.to-active body .game-window-positioner :is(.bags-navigation,.bags-navigation-bg)::before,
html.to-active body .game-window-positioner :is(.bags-navigation,.bags-navigation-bg)::after {
  background:transparent!important;border-color:transparent!important;border-image:none!important;
  box-shadow:none!important;outline:none!important;
}
html.to-active:not(.to-item-hold) .game-window-positioner .main-column .bags-navigation:not([data-to-bag-row]) {pointer-events:none!important;}
html.to-active body .game-window-positioner .bag-slot-wrapper:not(.item) {
  background-color:transparent!important;border-color:transparent!important;border-image:none!important;
  box-shadow:none!important;outline:none!important;
}
/* Only a bag wrapper with a separate native icon or a known GUI backing
   can safely lose its old background image. An unusual client drawing
   an actual bag directly on that node keeps its image. */
html.to-active body .game-window-positioner .bag-slot-wrapper[data-to-bag-slot-skin][data-to-bag-slot-skin],
html.to-active body .game-window-positioner .bag-slot-wrapper[data-to-bag-slot-skin][data-to-bag-slot-skin]::before,
html.to-active body .game-window-positioner .bag-slot-wrapper[data-to-bag-slot-skin][data-to-bag-slot-skin]::after {
  background-color:transparent!important;background-image:none!important;background-repeat:no-repeat!important;
  border-color:transparent!important;border-image:none!important;box-shadow:none!important;
}
/* Several NI builds have one more background child behind a bag icon.
   Clear only clearly decorative children, never the item sprite. */
html.to-active body .game-window-positioner .bag-slot-wrapper :is(.bag-slot-bg,.bag-slot-background,.bag-background,.slot-background,.background,.bg,.interface-element-one-item-slot,.interface-element-one-item-slot-2):not(.item):not(:is(.item *)):not(:has(.item,img,canvas,svg)):not([style*="background-image: url"]):not([style*="background-image:url"]) {
  background:transparent!important;border-color:transparent!important;border-image:none!important;box-shadow:none!important;
}
/* Native bag icons sometimes carry the default leather/stone slot on
   the actual item element, rather than a separate decorative sibling.
   Clear the fill, outline and shadows of that icon holder, not its artwork. */
html.to-active body .game-window-positioner :is(.bag-slot-wrapper,.bags-navigation) :is(.item,.bag-slot,.slot,.bag-icon,.item-icon)[data-to-bag-art],
html.to-active body .game-window-positioner [data-to-bag-art][data-to-bag-art][data-to-bag-art] {
  background-color:transparent!important;border-color:transparent!important;border-image:none!important;
  box-shadow:none!important;outline:none!important;
}
html.to-active body .game-window-positioner [data-to-bag-art-images][data-to-bag-art-images][data-to-bag-art-images] {
  background-image:var(--to-bag-art-images)!important;
}
html.to-active body .game-window-positioner [data-to-bag-before-clear]::before,
html.to-active body .game-window-positioner [data-to-bag-after-clear]::after {
  background:transparent!important;border-color:transparent!important;border-image:none!important;box-shadow:none!important;
}
/* 0.2.1: original NI bag-specific background sprite, confirmed by the
   Galaxy skin selector. In some NI layouts this is a sibling of the bag.
   Remove paint from this dedicated background element and its pseudo-
   layers only. Never remove the node, its size or event handlers. */
html.to-active body .game-window-positioner .main-column .interface-element-bag-eq-icon-background.interface-element-bag-eq-icon-background:not(.item),
html.to-active body .game-window-positioner .main-column .interface-element-bag-eq-icon-background.interface-element-bag-eq-icon-background:not(.item)::before,
html.to-active body .game-window-positioner .main-column .interface-element-bag-eq-icon-background.interface-element-bag-eq-icon-background:not(.item)::after,
html.to-active body .game-window-positioner :is(.bag-slot-wrapper,.bags-navigation) :is(.interface-element-bag-eq-icon-background,.interface-element-one-item-slot-background-to-repeat,.interface-element-one-black-tile,.interface-element-one-gray-tile):not(.item):not(:is(.item *)),
html.to-active body .game-window-positioner :is(.bag-slot-wrapper,.bags-navigation) :is(.interface-element-bag-eq-icon-background,.interface-element-one-item-slot-background-to-repeat,.interface-element-one-black-tile,.interface-element-one-gray-tile):not(.item):not(:is(.item *))::before,
html.to-active body .game-window-positioner :is(.bag-slot-wrapper,.bags-navigation) :is(.interface-element-bag-eq-icon-background,.interface-element-one-item-slot-background-to-repeat,.interface-element-one-black-tile,.interface-element-one-gray-tile):not(.item):not(:is(.item *))::after {
  background:transparent!important;border-color:transparent!important;border-image:none!important;
  box-shadow:none!important;outline:none!important;
}
/* Preserve a minimal indicator for the active bag, without a filled tile. */
html.to-active body .game-window-positioner .bag-slot-wrapper:not(.item):is(.selected,.active,.current,.chosen,.is-selected,.is-active,.selected-bag,.active-bag,.bag-selected,.bag-slot-selected,[data-selected="true"],[aria-selected="true"],[aria-current="true"],[data-active="true"]),
html.to-active body .game-window-positioner .bag-slot-wrapper:not(.item):has(> :is(.selected,.active,.selected-bag,.active-bag,.is-selected,[aria-selected="true"])) {
  background-color:transparent!important;box-shadow:inset 0 -2px #c5c8cf!important;
}
/* The existing whole-equipment switch still hides both groups; this new
   flag exclusively folds the bag navigation and item grid. */
html.to-active.to-collapse-bags .game-window-positioner [data-to-panel="inventory"],
html.to-active.to-collapse-bags .game-window-positioner [data-to-panel="inventory"] * {
  visibility:hidden!important;pointer-events:none!important;
}

/* Unknown grid geometry: keep its original texture rather than
   assuming a cell count. The normal 7x6 grid uses one translucent surface. */
html.to-active .game-window-positioner [data-to-native-grid-texture] {
  background-color:var(--to-inventory-surface)!important;
}
/* Native weapon-set and willingness-to-fight controls remain interactive
   and sit over their original empty corner slots, inside the equipment card. */
html.to-active:not(.to-item-hold) .game-window-positioner [data-to-eq-control] {
  pointer-events:auto!important;z-index:3!important;
}

/* 0.1.7: one exact rectangular lattice for all 42 cells, including empty
   ones. Fractional cell spacing follows the real grid box, not fixed pixels.
   No changes to native item geometry, sprites or rarity colours. */
html.to-active body .game-window-positioner [data-to-bag-grid][data-to-grid-skin][data-to-grid-skin][data-to-grid-skin][data-to-grid-skin][data-to-grid-skin] {
  background-color:var(--to-inventory-surface)!important;
  background-image:linear-gradient(to right,#53575d80 1px,transparent 1px),linear-gradient(to bottom,#53575d80 1px,transparent 1px)!important;
  background-size:var(--to-grid-cell-w,calc(100% / var(--to-grid-cols,7))) var(--to-grid-cell-h,calc(100% / var(--to-grid-rows,6)))!important;
  background-repeat:repeat!important;background-position:var(--to-grid-offset-x,0%) var(--to-grid-offset-y,0%)!important;
  background-origin:border-box!important;background-clip:border-box!important;
  background-blend-mode:normal!important;filter:none!important;
}
/* Only one background is allowed to be painted in a resolved inventory.
   The native grid-bg, stretched/repeated sprite and anonymous structural
   backings can otherwise each contribute opaque or stacked translucent paint.
   Neither the item layer nor its icons, rarity colours, or opacity are changed. */
html.to-active body .game-window-positioner [data-to-grid-clear][data-to-grid-clear][data-to-grid-clear][data-to-grid-clear][data-to-grid-clear],
html.to-active body .game-window-positioner [data-to-grid-clear][data-to-grid-clear][data-to-grid-clear][data-to-grid-clear][data-to-grid-clear]::before,
html.to-active body .game-window-positioner [data-to-grid-clear][data-to-grid-clear][data-to-grid-clear][data-to-grid-clear][data-to-grid-clear]::after {
  background:transparent!important;border-color:transparent!important;border-image:none!important;
  box-shadow:none!important;filter:none!important;outline:none!important;
}
html.to-active body .game-window-positioner [data-to-grid-skin]::before,
html.to-active body .game-window-positioner [data-to-grid-skin]::after {
  background:transparent!important;border-color:transparent!important;border-image:none!important;
  box-shadow:none!important;outline:none!important;
}
html.to-active body .game-window-positioner [data-to-panel="inventory"]:is([data-to-grid-skin],:has([data-to-grid-skin])) :is(.inventory-grid-bg,.interface-element-item-slot-grid-stretch,.interface-element-one-item-slot-background-to-repeat):not([data-to-bag-grid]):not(:is(.item,.eq-slot,.bag-slot-wrapper,.bags-navigation) *):not(:is(.item,.eq-slot,.bag-slot-wrapper)) {
  background:transparent!important;border-color:transparent!important;border-image:none!important;box-shadow:none!important;filter:none!important;
}
html.to-active body .game-window-positioner [data-to-grid-skin] :is(.interface-element-one-item-slot,.interface-element-one-item-slot-2,.interface-element-one-black-tile,.interface-element-one-gray-tile,.interface-element-one-item-slot-background-to-repeat,.slot,.item-slot):not(:is(.item,.eq-slot,.bag-slot-wrapper)):not(:has(.item,.eq-slot,.bag-slot-wrapper,img,canvas,svg)):not(:is(.item,.eq-slot,.bag-slot-wrapper,.bags-navigation) *):not([tip-id],[data-item-id],[data-item]):not([style*="background-image: url"]):not([style*="background-image:url"]) {
  background:transparent!important;border-color:transparent!important;border-image:none!important;
  box-shadow:none!important;filter:none!important;
}
html.to-active body .game-window-positioner :is(.inventory_wrapper,.inventory-wrapper):not([data-to-bag-grid]) {
  background:transparent!important;border-color:transparent!important;border-image:none!important;box-shadow:none!important;
}
/* Native tooltips already stack above the interface-layer. In clients
   where a tooltip layer is directly inside it, keep that layer above the
   small bag-switch host (z-index 1), without touching tooltip positioning. */
html.to-active .game-window-positioner .interface-layer > :is(.tip-layer,.sticky-tips-layer) {
  z-index:20!important;
}

`;

  function rootState() {
    const html=document.documentElement;if(!html)return false;
    const on=!!cfg.enabled&&!html.classList.contains('tg-v2');
    const flags=[['to-active',on],['to-native-inv',on&&(cfg.nativeInventory||inventoryLayoutFallback)],['to-item-hold',on&&itemPointerDown],['to-hide-inv',on&&cfg.hideInventory],['to-collapse-bags',on&&cfg.collapseBags],['to-hide-chat',on&&cfg.hideChat],['to-chat-custom',on&&!!(cfg.chatSize||cfg.offsets.chat)]];
    for(const [name,value] of flags)if(html.classList.contains(name)!==value)html.classList.toggle(name,value);
    const alpha=String(cfg.opacity/100);
    if(html.style.getPropertyValue('--to-alpha')!==alpha)html.style.setProperty('--to-alpha',alpha);
    return on;
  }
  function boot() {
    if(booted||!document.documentElement)return;
    if(document.getElementById(STYLE_ID))return;
    booted=true;
    // Inject at document-start, before Margonem creates its first HUD frame.
    const style=document.createElement('style');style.id=STYLE_ID;style.textContent=css;
    (document.head||document.documentElement).append(style);
    rootState();
    // Bootstrap and handle game-root replacement; no observer on chat text or attributes.
    const tree=new MutationObserver(records=>{
      if(document.documentElement.classList.contains('to-active')&&(game||document.querySelector(GAME)))styleWindowChanges(records);
      if (!game?.isConnected || !gameCanvas?.isConnected) {
        const found=findGame();if(found!==game) bindGame(found);else if(found){if(mapState)rollbackMap('Odtwarzanie pełnej mapy…',false);gameCanvas=found.querySelector('#GAME_CANVAS');scheduleFullMap();queueLayout();}
      } else if (records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&n.matches?.(GAME)))) {
        const found=findGame();if(found!==game)bindGame(found);
      }
    });
    tree.observe(document.documentElement,{childList:true,subtree:true});
    const conflict=new MutationObserver(()=>applyState());
    conflict.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
    window.addEventListener('resize',onResize,{passive:true});
    document.addEventListener('pointerdown',beginNativeItemPointer,true);
    document.addEventListener('pointermove',updateItemDropGuard,{capture:true,passive:true});
    document.addEventListener('pointerup',endNativeItemPointer,true);
    document.addEventListener('mouseup',endNativeItemPointer,true);
    document.addEventListener('dragend',endNativeItemPointer,true);
    document.addEventListener('pointercancel',endNativeItemPointer,true);
    window.addEventListener('blur',endNativeItemPointer);
    window.addEventListener('pageshow',()=>{if(game){queueLayout();if(!mapState)scheduleFullMap();}});
    try {
      GM_registerMenuCommand('Obsidian – ustawienia',()=>{if(game){menuOpen=true;renderMenu();}});
      GM_registerMenuCommand('Obsidian – włącz / wyłącz',()=>{cfg.enabled=!cfg.enabled;save();applyState();});
      GM_registerMenuCommand('Obsidian – przywróć układ',resetLayout);
    } catch (_) {}
    bindGame(findGame());
    if(document.documentElement.classList.contains('to-active'))styleExistingWindows();
  }
  function findGame() {
    const canvas=document.getElementById('GAME_CANVAS');
    return canvas?.closest(GAME)||null;
  }
  const WINDOW_ROOT='.border-window,.interface-element-border-window-frame';
  const WINDOW_TITLE='.header-label-positioner,.header-label';
  const COMPACT_TITLES=/^(Okno przelogowywania|Ekwipunek postaci|Grupa|Gracze na mapie|Sortownik|Podgląd|Szczegóły|Podręczna mapa|Minutnik|Wykrywanie na mapie|Poszukiwani gracze|Obserwowane zadania|Zagadka|Profil|Konsola)(?:\s|$)/i;
  const DIALOG_TITLES=/^(Wiadomość|Wylogowywanie|Przelogowywanie|Potwierdzenie|Uwaga|Komunikat)(?:\s|$)/i;
  const LARGE_WINDOWS='.settings-window,.clan,.skills-window,.left-grouped-list-and-right-description-window,.trade-window,.auction-window,.depo,.depo-window,.shop-wrapper,.craft-window,.mail-window,.mails-window,.premium-panel,.matchmaking-panel,.world-window,.tasks-window';
  function windowOwner(n){return n.closest('.border-window')||n.closest('.interface-element-border-window-frame');}
  function styleWindow(win){
    if(!win?.isConnected||win.closest('.tip-layer,.sticky-tips-layer'))return;
    if(!win.matches('.border-window')&&win.closest('.border-window'))return;
    const header=win.querySelector(WINDOW_TITLE),title=(header?.querySelector('.text')?.textContent||header?.textContent||'').trim().replace(/\s+/g,' ');
    const dialog=DIALOG_TITLES.test(title)||win.matches('.mAlert');
    const large=win.matches(LARGE_WINDOWS)||!!win.querySelector(LARGE_WINDOWS);
    let compact=!dialog&&!large&&COMPACT_TITLES.test(title);
    if(!dialog&&!large&&!compact&&title){const r=win.getBoundingClientRect();compact=r.width>=130&&r.width<=440&&r.height>=65&&r.height<=440;}
    for(const [cls,on] of [['to-simple-dialog',dialog],['to-compact',compact],['to-console',/^Konsola(?:\s|$)/i.test(title)]])if(win.classList.contains(cls)!==on)win.classList.toggle(cls,on);
  }
  function styleClanOutfit(pane){
    // Use the same native title/status anchors as Galaxy, but paint a neutral
    // background only; do not alter costume images, player sprites or labels.
    for(const n of pane.querySelectorAll('.outfit-card'))n.classList.add('to-outfit-stage');
    for(const el of pane.querySelectorAll('div,span,label')){
      if(el.childElementCount||!/^(Dostępny|Niedostępny|Załóż|Zdejmij)$/i.test(el.textContent.trim()))continue;
      for(let card=el.parentElement;card&&card!==pane;card=card.parentElement){
        const r=card.getBoundingClientRect(),t=card.textContent;
        if(r.width>=100&&r.width<=330&&r.height>=155&&/Załóż|Zdejmij/i.test(t)&&/Dostępny|Niedostępny/i.test(t)){card.classList.add('to-outfit-stage');break;}
      }
    }
  }
  function styleExistingWindows(){
    for(const win of document.querySelectorAll(WINDOW_ROOT))styleWindow(win);
    for(const pane of document.querySelectorAll('.clan-treasury-content'))styleClanOutfit(pane);
  }
  function styleWindowChanges(records){
    const windows=new Set(),clans=new Set();
    for(const r of records){
      const target=r.target.nodeType===1?r.target:r.target.parentElement;
      if(!target)continue;
      if(target.closest(WINDOW_TITLE)){const win=windowOwner(target);if(win)windows.add(win);}
      // New clan treasury markup, never re-evaluate ordinary amount changes.
      if(target.closest('.clan-treasury-content')&&[...r.addedNodes].some(n=>n.nodeType===1))clans.add(target.closest('.clan-treasury-content'));
      if(target.closest('.new-chat-window,.inventory-grid,.tip-layer,.sticky-tips-layer,.loot-item-wrapper'))continue;
      for(const n of r.addedNodes){
        if(n.nodeType!==1)continue;
        if(n.matches(WINDOW_ROOT)){windows.add(n);}
        if(n.matches(WINDOW_TITLE)){const win=windowOwner(n);if(win)windows.add(win);}
        if(n.matches('.clan-treasury-content'))clans.add(n);
        if(!n.childElementCount)continue;
        for(const win of n.querySelectorAll(WINDOW_ROOT))windows.add(win);
        for(const header of n.querySelectorAll(WINDOW_TITLE)){const win=windowOwner(header);if(win)windows.add(win);}
        for(const pane of n.querySelectorAll('.clan-treasury-content'))clans.add(pane);
      }
    }
    for(const win of windows)styleWindow(win);
    for(const pane of clans)if(pane.isConnected)styleClanOutfit(pane);
  }
  function owns(node) {return node instanceof Element&&game?.contains(node)&&!node.closest(NOT_HUD);}
  function bindGame(next) {
    if (next===game) return;
    rollbackMap('Natywny rozmiar mapy',false);
    cancelDrag();cancelChatResize(); observer?.disconnect();sizeObserver?.disconnect();
    clearTimeout(itemUnlockTimer);itemUnlockTimer=0;itemPointerDown=false;pendingItemLayout=false;restoreDropGeometry();setDropGuard(null);nativeMapDiagnostic=false;pendingMapResize=false;dragViewportPaused=false;dropReleaseStarted=false;dropGeometryFailed=false;dropGeometryApplied=false;itemPointerOrigin=null;itemMoved=false;clearGroups();host?.remove();bagHost?.remove();host=shadow=controls=handleLayer=resizeHandle=bagHost=bagToggle=null;game=next;gameCanvas=game?.querySelector('#GAME_CANVAS')||null;
    active=false;rootState();
    if (!game)return;
    makeControls();
    observer=new MutationObserver(records=>{
      if(!active)return;
      // Child changes matter only when a HUD root is added/removed. Chat messages,
      // item counters, tooltip text and class flips never trigger geometry scans.
      for(const r of records) for(const n of [...r.addedNodes,...r.removedNodes]){
        if(n.nodeType!==1)continue;
        if(n.matches('.new-chat-window,.chat-input-wrapper')||n.querySelector?.('.new-chat-window,.chat-input-wrapper')){chatRefresh=true;queueLayout();return;}
        if(r.target.closest?.('.new-chat-window')&&n.matches('.scroll-wrapper,.chat-message-wrapper,.chat-messages,.chat-messages-wrapper,.messages-wrapper')){chatRefresh=true;queueLayout();return;}
        if(r.target.closest?.('[data-to-panel="equipment"]')&&!r.target.closest?.('.item,.eq-slot')&&(n.matches('button,[tip-id],[data-tip-type]')||SET_CONTROL.test(controlDescriptor(n))||FIGHT_CONTROL.test(controlDescriptor(n)))){queueLayout();return;}
        if(r.target.closest?.('.bag-slot-wrapper')&&n.matches('.item,.bag-icon,.item-icon,.icon')){queueLayout();return;}
        if(r.target.closest?.('[data-to-panel="inventory"]')&&n.matches('.item,.bags-navigation-bg'))continue;
        if(n.matches(GROUP_SELECTOR)||n.matches('.positioner,.main-column,.chat-layer')||
           (!r.target.closest?.(GROUP_SELECTOR+',.tip-layer,.loot-window')&&n.querySelector(GROUP_SELECTOR))){
          queueLayout();return;
        }
      }
    });
    observer.observe(game,{childList:true,subtree:true});
    if (typeof ResizeObserver==='function')sizeObserver=new ResizeObserver(()=>queueLayout());
    applyState();
  }
  function applyState() {
    const on=rootState();if(!game)return;
    if(active!==on) {
      active=on;
      if(!active){clearTimeout(itemUnlockTimer);itemUnlockTimer=0;itemPointerDown=false;pendingItemLayout=false;restoreDropGeometry();setDropGuard(null);nativeMapDiagnostic=false;pendingMapResize=false;dragViewportPaused=false;dropReleaseStarted=false;dropGeometryFailed=false;dropGeometryApplied=false;itemPointerOrigin=null;itemMoved=false;rootState();cancelDrag();cancelChatResize();editing=false;rollbackMap('Motyw wyłączony',true);clearGroups();}
      else {queueLayout();scheduleFullMap();styleExistingWindows();}
    }
    if(host)host.hidden=!active&&!cfg.showLauncher&&!menuOpen;
    renderMenu();
  }
  // The target has to be in the actual native inventory, not merely in a
  // broad right-column bounding box. Ignore foreign modals and drag ghosts.
  const DROP_TARGETS='.inventory-grid,.bag-slot-wrapper,.eq-slot';
  const DROP_REGION='.main-column,.positioner.right,.inventory_wrapper,.inventory-wrapper,.character_wrapper,.interface-element-equipment,.interface-element-equipment-with-additional-bag';
  const DROP_GHOST='.ui-draggable-dragging,.dragged-item,.drag-helper,.item-dragging,.dragging-item,.dragging.item';
  const DROP_BLOCK='.border-window,.loot-window,.shop-wrapper,.dialogue-window,.popup-menu,.tip-layer,.sticky-tips-layer';
  function nativeDropTargetAt(x,y,allowGeometry=false){
    if(!game||cfg.hideInventory||!Number.isFinite(x)||!Number.isFinite(y))return null;
    const valid=t=>{
      if(!t||!t.closest(DROP_REGION)||!game.contains(t)||t.closest(DROP_BLOCK+','+DROP_GHOST))return false;
      if(cfg.collapseBags&&t.matches('.inventory-grid,.bag-slot-wrapper'))return false;
      const r=t.getBoundingClientRect();
      return r.width>2&&r.height>2&&x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom&&getComputedStyle(t).visibility!=='hidden'&&getComputedStyle(t).display!=='none';
    };
    for(const n of document.elementsFromPoint(x,y)){
      if(!game.contains(n))continue;
      if(n.closest(DROP_GHOST))continue;
      if(n.closest('.tip-layer,.sticky-tips-layer'))continue;
      if(n.closest(DROP_BLOCK))return null;
      const t=n.closest(DROP_TARGETS);
      if(valid(t))return t;
    }
    // A native client can temporarily mark a valid slot pointer-events:none
    // while holding an item. Use its visible physical rectangle only at
    // release, never broad inventory wrapper bounds or a hidden modal.
    if(allowGeometry)for(const t of game.querySelectorAll(DROP_TARGETS))if(valid(t))return t;
    return null;
  }
  const NATIVE_DROP_KEYS=['--to-native-drop-x','--to-native-drop-y','--to-native-drop-w','--to-native-drop-h'];
  const VISUAL_MAP_KEYS=['--to-visual-map-x','--to-visual-map-y','--to-visual-map-w','--to-visual-map-h'];
  const identityTransform=t=>{if(!t||t==='none')return true;try{const m=new DOMMatrixReadOnly(t);return m.isIdentity;}catch(_){return false;}};
  const rectClose=(a,b,tol=2)=>['left','top','width','height'].every(k=>Number.isFinite(a[k])&&Number.isFinite(b[k])&&Math.abs(a[k]-b[k])<=tol);
  function putRectVars(node,keys,values){
    for(let i=0;i<keys.length;i++)node.style.setProperty(keys[i],values[i]+'px');
  }
  function restoreDropGeometry(){
    if(!dropGeometry)return;
    const {layer,canvas}=dropGeometry;dropGeometry=null;
    layer.removeAttribute('data-to-native-drop-bounds');canvas.removeAttribute('data-to-preserve-visual-map');
    for(const k of NATIVE_DROP_KEYS)layer.style.removeProperty(k);
    for(const k of VISUAL_MAP_KEYS)canvas.style.removeProperty(k);
  }
  function splitNativeDropGeometry(state){
    if(dropGeometry?.layer===state?.layer)return true;
    if(dropGeometryFailed||!state?.ready||!state.layer?.isConnected||!state.canvas?.isConnected)return false;
    const {layer,canvas,before}=state,parent=layer.offsetParent;
    if(!parent||parent!==before.parent||canvas.parentElement!==layer)return false;
    const p=parent.getBoundingClientRect(),native=before.layerRect;
    // Do not assume the previous native coordinates after a zoom/window resize.
    if(!rectClose(p,before.parentRect,3)||parent.clientLeft!==before.clientLeft||parent.clientTop!==before.clientTop)return false;
    const sx=p.width/(parent.offsetWidth||p.width),sy=p.height/(parent.offsetHeight||p.height);
    if(!sx||!sy||Math.abs(sx-before.scaleX)>.01||Math.abs(sy-before.scaleY)>.01)return false;
    const cs=getComputedStyle(canvas),ls=getComputedStyle(layer);
    if(!identityTransform(cs.transform)||!identityTransform(ls.transform)||!isZeroTranslate(cs.translate||'none')||!isZeroTranslate(ls.translate||'none'))return false;
    const visual=canvas.getBoundingClientRect(),full=layer.getBoundingClientRect();
    if(!rectClose(visual,full,3)||visual.width<100||visual.height<100)return false;
    const localX=full.width/(layer.offsetWidth||full.width),localY=full.height/(layer.offsetHeight||full.height);
    if(!localX||!localY)return false;
    const width=canvas.width,height=canvas.height;
    const marginX=parseFloat(ls.marginLeft)||0,marginY=parseFloat(ls.marginTop)||0;
    const a=[(native.left-p.left)/sx-parent.clientLeft-marginX,(native.top-p.top)/sy-parent.clientTop-marginY,native.width/localX,native.height/localY];
    const b=[(visual.left-native.left)/localX-layer.clientLeft,(visual.top-native.top)/localY-layer.clientTop,visual.width/localX,visual.height/localY];
    if(![...a,...b].every(Number.isFinite))return false;
    dropGeometry={layer,canvas,visual,width,height};
    putRectVars(layer,NATIVE_DROP_KEYS,a);putRectVars(canvas,VISUAL_MAP_KEYS,b);
    canvas.setAttribute('data-to-preserve-visual-map','');
    layer.setAttribute('data-to-native-drop-bounds','');
    // Validate both the actual native drop bounds and the visible unchanged
    // drawing surface. Never change canvas.width/height or dispatch resize.
    if(!rectClose(layer.getBoundingClientRect(),native,2)||!rectClose(canvas.getBoundingClientRect(),visual,2)||canvas.width!==width||canvas.height!==height){
      restoreDropGeometry();return false;
    }
    return true;
  }
  function prepareDropBounds(e){
    if(!itemPointerDown||!itemMoved||dragViewportPaused||nativeMapDiagnostic||!mapState?.ready||!e)return;
    if(!nativeDropTargetAt(e.clientX,e.clientY,true)){restoreDropGeometry();return;}
    dropReleaseStarted=true;
    setDropGuard(mapState.layer);
    if(!splitNativeDropGeometry(mapState))dropGeometryFailed=true;
    else dropGeometryApplied=true;
  }
  function pauseNativeViewportForDrag(){
    // Optional compatibility: actual original viewport, proven by the
    // manual test. It is not the default and is used only for this gesture.
    if(!cfg.dragNativeViewport||!mapState||nativeMapDiagnostic||dragViewportPaused)return;
    dragViewportPaused=true;
    rollbackMap('Przenoszenie: chwilowy natywny rozmiar mapy',true);
  }
  function setDropGuard(layer){
    if(layer===guardedMapLayer)return;
    guardedMapLayer?.removeAttribute('data-to-drop-guard');
    guardedMapLayer=layer;
    if(layer)layer.setAttribute('data-to-drop-guard','');
  }
  function updateItemDropGuard(e){
    if(!active||!itemPointerDown||dropReleaseStarted)return;
    if(itemPointerOrigin&&Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)&&Math.hypot(e.clientX-itemPointerOrigin.x,e.clientY-itemPointerOrigin.y)>=3)itemMoved=true;
    if(e.type==='pointermove'&&itemMoved&&itemPointerOrigin?.fromItem&&cfg.dragNativeViewport)pauseNativeViewportForDrag();
    const target=nativeDropTargetAt(e.clientX,e.clientY);
    // Guard only an expanded map: leave the original NI map input unchanged.
    const layer=target&&mapState?.layer?.isConnected?mapState.layer:null;
    setDropGuard(layer);
  }
  function beginNativeItemPointer(e){
    if(!active||e.button!==0||!game?.contains(e.target))return;
    if(e.target.closest?.('.item,.inventory-grid,.bag-slot-wrapper,.eq-slot,.interface-element-equipment,.interface-element-equipment-with-additional-bag,.inventory_wrapper,.inventory-wrapper,.depo .grid,.trade-window .hero-show-item')){
      clearTimeout(itemUnlockTimer);itemUnlockTimer=0;
      restoreDropGeometry();dropReleaseStarted=false;dropGeometryFailed=false;dropGeometryApplied=false;itemMoved=false;
      itemPointerOrigin={x:e.clientX,y:e.clientY,fromItem:!!e.target.closest?.('.item,.bag-slot-wrapper,.eq-slot')};
      itemPointerDown=true;rootState();positionBagToggle();
      updateItemDropGuard(e);
    }
  }
  function endNativeItemPointer(e){
    if(!itemPointerDown)return;
    if(e?.type==='pointerup'||e?.type==='mouseup'||e?.type==='dragend'){
      if(!dropReleaseStarted){updateItemDropGuard(e);prepareDropBounds(e);}
      // The mouseup may arrive at a different location than pointerup.
      else if(Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)&&!nativeDropTargetAt(e.clientX,e.clientY,true)){
        restoreDropGeometry();setDropGuard(null);
      }
    }
    if(e?.type==='blur'||e?.type==='pointercancel'){restoreDropGeometry();setDropGuard(null);}
    clearTimeout(itemUnlockTimer);
    // pointerup precedes native mouseup; keep the native hit-test rules
    // through all native drop handlers and their immediate callbacks.
    itemUnlockTimer=setTimeout(()=>{
      itemUnlockTimer=0;itemPointerDown=false;restoreDropGeometry();setDropGuard(null);dropReleaseStarted=false;itemPointerOrigin=null;itemMoved=false;rootState();positionBagToggle();
      if(dropGeometryFailed&&mapState){mapStatus='Pełna mapa – natywne granice niezgodne; dostępny tryb zapasowy';renderMenu();}
      else if(dropGeometryApplied&&mapState){mapStatus='Pełna mapa aktywna · użyto natywnych granic';renderMenu();}
      if(dragViewportPaused){dragViewportPaused=false;if(active&&!nativeMapDiagnostic){mapStatus='Przywracanie pełnej mapy…';scheduleFullMap(50);renderMenu();}}
      if(pendingItemLayout){pendingItemLayout=false;queueLayout();}
      if(pendingMapResize){pendingMapResize=false;onResize();}
    },120);
  }
  function queueLayout() {
    if(!active)return;
    if(itemPointerDown){pendingItemLayout=true;return;}
    if(raf)return;
    raf=requestAnimationFrame(()=>{raf=0;if(itemPointerDown){pendingItemLayout=true;return;}if(active&&!drag&&!chatResize)syncLayout();});
  }
  function clearNode(n) {
    clearRealPosition(n);
    n.removeAttribute('data-to-panel');n.removeAttribute('data-to-moved');
    n.style.removeProperty('--to-x');n.style.removeProperty('--to-y');
  }
  function clearGroups() {
    restoreRealLayout();inventoryLayoutFallback=false;
    chatStyleObserver?.disconnect();chatStyleObserver=null;chatInline.clear();
    clearChatSize();chatLayout=null;chatRefresh=false;
    game?.querySelectorAll('[data-to-chat-ready]').forEach(n=>n.removeAttribute('data-to-chat-ready'));
    if(resizeHandle)resizeHandle.hidden=true;
    if(bagToggle)bagToggle.hidden=true;
    clearModuleAlignment();
    for(const list of groups.values())for(const n of list)clearNode(n);
    groups.clear();
    game?.querySelectorAll('[data-to-unclip],[data-to-decor],[data-to-pass]').forEach(n=>{
      n.removeAttribute('data-to-unclip');n.removeAttribute('data-to-decor');n.removeAttribute('data-to-pass');
    });
    sizeObserver?.disconnect();syncLayout.observed=false;
    handleLayer?.replaceChildren();
  }
  function rendered(n) {
    if(!n.isConnected||!n.getClientRects().length)return false;
    const r=n.getBoundingClientRect();return r.width>5&&r.height>5&&getComputedStyle(n).display!=='none';
  }
  function visible(n) {return rendered(n)&&getComputedStyle(n).visibility!=='hidden';}
  function bounds(nodes,allowHidden=false) {
    const measured=[];
    for(const n of nodes){
      if(!(allowHidden?rendered(n):visible(n))){
        if(n.matches(INVENTORY)&&getComputedStyle(n).display!=='none'&&getComputedStyle(n).visibility!=='hidden')measured.push(...[...n.querySelectorAll('.inventory-grid,.inventory-grid-bg,.bags-navigation,.bags-navigation-bg,.bag-slot-wrapper,.item')].filter(visible));
        continue;
      }
      measured.push(n);
      if(n.matches('.bottom-panel-of-bottom-positioner'))measured.push(...[...n.querySelectorAll(ACTION_PARTS)].filter(visible));
    }
    const rs=measured.map(n=>n.getBoundingClientRect());
    if(!rs.length)return null;
    return {left:Math.min(...rs.map(r=>r.left)),top:Math.min(...rs.map(r=>r.top)),right:Math.max(...rs.map(r=>r.right)),bottom:Math.max(...rs.map(r=>r.bottom))};
  }
  function screenBox() {
    const r=game.getBoundingClientRect();
    return {left:Math.max(0,r.left),top:Math.max(0,r.top),right:Math.min(innerWidth,r.right),bottom:Math.min(innerHeight,r.bottom)};
  }
  function clampDelta(b,dx,dy) {
    const s=screenBox(), margin=5;
    const clamp=(v,lo,hi)=>lo>hi?0:Math.max(lo,Math.min(hi,v));
    return {x:clamp(dx,s.left+margin-b.left,s.right-margin-b.right),y:clamp(dy,s.top+margin-b.top,s.bottom-margin-b.bottom)};
  }
  // The screen-space to CSS conversion also works for the native interface zoom.
  // Skip rotated or mirrored groups rather than displacing their hit areas incorrectly.
  function scaleOf(n) {
    let sx=1,sy=1;
    for(let p=n.parentElement;p&&p!==document.documentElement;p=p.parentElement){
      const s=getComputedStyle(p);
      if(s.transform!=='none'){
        try{const m=new DOMMatrixReadOnly(s.transform);if(Math.abs(m.b)>.001||Math.abs(m.c)>.001||m.a<=0||m.d<=0)return null;sx*=m.a;sy*=m.d;}catch(_){return null;}
      }
      if(s.scale&&s.scale!=='none'){
        const v=s.scale.split(/\s+/).map(Number);if(v.some(x=>!Number.isFinite(x)||x<=0))return null;sx*=v[0];sy*=v[1]??v[0];
      }
      const z=Number.parseFloat(s.zoom);if(Number.isFinite(z)&&z>0){sx*=z;sy*=z;}
    }
    return {x:sx,y:sy};
  }
  function isZeroTranslate(value) {
    return value==='none'||/^0(?:px|%)?(?:\s+0(?:px|%)?){0,2}$/.test(value);
  }
  const REAL_POSITION_KEYS=['--to-real-pos','--to-real-left','--to-real-right','--to-real-top','--to-real-bottom','--to-real-dx','--to-real-dy'];
  function clearRealPosition(n){
    if(!realLayoutNodes.delete(n))return;
    n.removeAttribute('data-to-real-position');
    for(const key of REAL_POSITION_KEYS)n.style.removeProperty(key);
  }
  function restoreRealLayout(){
    for(const n of [...realLayoutNodes]){
      clearRealPosition(n);
      n.removeAttribute('data-to-moved');n.removeAttribute('data-to-module-align');
      for(const key of ['--to-x','--to-y','--to-align-x','--to-align-y'])n.style.removeProperty(key);
    }
  }
  function physicalAxis(start,end,fallback,relative,delta){
    const px=v=>/^[-+]?(?:\d*\.)?\d+px$/.test(v);
    let a=px(start)?start:null,b=px(end)?end:null;
    if(!a&&!b)a=(relative?0:fallback)+'px';
    return {start:a?'calc('+a+' + var('+delta+'))':'auto',
      end:b?'calc('+b+' - var('+delta+'))':'auto'};
  }
  function prepareRealPosition(n){
    if(realLayoutNodes.has(n))return true;
    const st=getComputedStyle(n),pos=st.position;
    if(!['static','relative','absolute','fixed'].includes(pos)||!isZeroTranslate(st.translate||'none'))return false;
    const relative=pos==='relative'||pos==='static';
    const x=physicalAxis(pos==='static'?'auto':st.left,pos==='static'?'auto':st.right,n.offsetLeft-(parseFloat(st.marginLeft)||0),relative,'--to-real-dx');
    const y=physicalAxis(pos==='static'?'auto':st.top,pos==='static'?'auto':st.bottom,n.offsetTop-(parseFloat(st.marginTop)||0),relative,'--to-real-dy');
    const vars={'--to-real-pos':pos==='static'?'relative':pos,'--to-real-left':x.start,'--to-real-right':x.end,'--to-real-top':y.start,'--to-real-bottom':y.end,'--to-real-dx':'0px','--to-real-dy':'0px'};
    for(const [key,value] of Object.entries(vars))n.style.setProperty(key,value);
    n.setAttribute('data-to-real-position','');realLayoutNodes.add(n);
    return true;
  }
  function setRealOffset(n){
    const number=key=>parseFloat(n.style.getPropertyValue(key))||0;
    n.style.setProperty('--to-real-dx',(number('--to-x')+number('--to-align-x'))+'px');
    n.style.setProperty('--to-real-dy',(number('--to-y')+number('--to-align-y'))+'px');
  }
  function snapshotDropGeometry(n){
    const children=[...n.querySelectorAll('.inventory-grid,.bag-slot-wrapper,.eq-slot,.item')].filter(rendered);
    const targets=[n,...new Set([...children.slice(0,4),...children.slice(-2)])];
    return targets.map(node=>({node,rect:node.getBoundingClientRect(),parent:node.offsetParent,left:node.offsetLeft,top:node.offsetTop}));
  }
  function validateDropGeometry(snap,dx,dy,sc){
    for(let i=0;i<snap.length;i++){
      const {node,rect:r,parent,left,top}=snap[i],v=node.getBoundingClientRect();
      if(Math.abs(v.left-r.left-dx)>2.5||Math.abs(v.top-r.top-dy)>2.5||Math.abs(v.width-r.width)>2||Math.abs(v.height-r.height)>2)return false;
      // The moved root must also move in actual layout coordinates, not
      // merely in getBoundingClientRect as a CSS translate would.
      if(i===0&&node.offsetParent===parent&&(Math.abs((node.offsetLeft-left)*sc.x-dx)>2.5||Math.abs((node.offsetTop-top)*sc.y-dy)>2.5))return false;
    }
    return true;
  }
  function failInventoryLayout(){
    inventoryLayoutFallback=true;restoreRealLayout();rootState();
  }
  function moveGroup(nodes, offset, real=false) {
    if(real&&(cfg.nativeInventory||inventoryLayoutFallback))return;
    for(const n of nodes){
      if(real&&!rendered(n))continue;
      const scale=scaleOf(n);
      // Do not override a native individual translate property.
      const nativeTranslate=getComputedStyle(n).translate;
      if(!scale||(!n.hasAttribute('data-to-moved')&&!n.hasAttribute('data-to-chat-size')&&!n.hasAttribute('data-to-module-align')&&!isZeroTranslate(nativeTranslate||'none'))){if(real){failInventoryLayout();return;}continue;}
      if(Math.abs(offset.x)<.01&&Math.abs(offset.y)<.01)continue;
      const snap=real?snapshotDropGeometry(n):null;
      if(real&&!prepareRealPosition(n)){failInventoryLayout();return;}
      n.style.setProperty('--to-x',offset.x/scale.x+'px');
      n.style.setProperty('--to-y',offset.y/scale.y+'px');
      n.setAttribute('data-to-moved','');
      if(real){setRealOffset(n);if(!validateDropGeometry(snap,offset.x,offset.y,scale)){failInventoryLayout();return;}}
      for(let p=n.parentElement;p&&p!==game;p=p.parentElement){
        if(p.matches('.positioner,.positioner > .content,.main-column,.main-column > .content,.interface-layer,.chat-layer,.inventory_wrapper,.inventory-wrapper,.character_wrapper'))p.setAttribute('data-to-unclip','');
      }
    }
  }
  function widgetCorner(r,g) {
    if(r.width>130||r.height>130||r.width<8||r.height<8)return null;
    const x=(r.left+r.right)/2,y=(r.top+r.bottom)/2,left=x<(g.left+g.right)/2,top=y<(g.top+g.bottom)/2;
    const band=Math.min(420,(g.right-g.left)*.35);
    const nearSide=left?x<g.left+band:x>g.right-band;
    const nearBand=top?y<g.top+130:y>g.bottom-130;
    return nearSide&&nearBand?(top?'t':'b')+(left?'l':'r'):null;
  }
  // The parent of the bag navigation is sometimes shared with equipment.
  // In that case move the individual native bag and grid branches together,
  // including their backgrounds, without claiming the entire sidebar.
  function inventoryNodes(candidates) {
    const foreign='.interface-element-equipment,.interface-element-equipment-with-additional-bag,.stats-wrapper,.new-chat-window,.chat-input-wrapper,.mini-map,.border-window,[data-to-eq-control]';
    const safe=n=>!n.matches(foreign)&&!n.querySelector(foreign)&&getComputedStyle(n).display!=='contents';
    const valid=candidates.filter(n=>safe(n)&&!!n.closest('.main-column,.inventory_wrapper,.inventory-wrapper'));
    const selected=[];
    for(const n of valid){
      let root=n;
      // A sprite-only sibling must not be mistaken for the whole grid.
      // Prefer a tight container owning the actual slots and bags, too.
      if(n.matches('.inventory-grid-bg,.bags-navigation-bg,.bag-slot-wrapper')){
        const p=n.parentElement;
        if(p&&safe(p)&&!p.matches('.main-column,.main-column > .content,.positioner,.interface-layer')&&
           (p.matches(INVENTORY)||p.querySelector('.inventory-grid,.bags-navigation,.bag-slot-wrapper,.item'))){
          const r=p.getBoundingClientRect(),a=n.getBoundingClientRect();
          if(r.width>=a.width&&r.width<=Math.max(420,a.width+70)&&r.height<=Math.max(470,a.height+100))root=p;
        }
      }
      // A zero-size wrapper can own visible absolute children, but cannot
      // supply a handle itself. Prefer its individually rendered descendants.
      const r=root.getBoundingClientRect();
      if((r.width<6||r.height<6)&&!root.querySelector('.inventory-grid,.bags-navigation,.bag-slot-wrapper,.item'))continue;
      if(root.matches('.inventory_wrapper,.inventory-wrapper')){
        const parts=[...root.querySelectorAll('.inventory-grid,.inventory-grid-bg,.bags-navigation,.bags-navigation-bg,.bag-slot-wrapper')].filter(rendered);
        const b=bounds(parts,true);
        if(b&&r.height>b.bottom-b.top+100)continue;
      }
      if(!selected.includes(root))selected.push(root);
    }
    return selected.filter(n=>!selected.some(m=>m!==n&&m.contains(n)));
  }
  function clearModuleAlignment(){
    for(const n of alignedModuleNodes){
      n.removeAttribute('data-to-module-align');n.removeAttribute('data-to-bag-grid');n.removeAttribute('data-to-bag-row');n.removeAttribute('data-to-eq-control');n.removeAttribute('data-to-native-grid-texture');n.removeAttribute('data-to-grid-skin');n.removeAttribute('data-to-grid-clear');n.removeAttribute('data-to-bag-slot-skin');n.removeAttribute('data-to-bag-art');n.removeAttribute('data-to-bag-art-images');n.removeAttribute('data-to-bag-before-clear');n.removeAttribute('data-to-bag-after-clear');n.style.removeProperty('--to-bag-art-images');
      for(const key of ['--to-grid-cols','--to-grid-rows','--to-grid-cell-w','--to-grid-cell-h','--to-grid-offset-x','--to-grid-offset-y'])n.style.removeProperty(key);
      n.style.removeProperty('--to-align-x');n.style.removeProperty('--to-align-y');
    }
    alignedModuleNodes.clear();
  }
  function markModule(n,attr){
    alignedModuleNodes.add(n);n.setAttribute(attr,'');
  }
  function alignModule(n,dx,dy){
    if(!rendered(n)||cfg.nativeInventory||inventoryLayoutFallback||(Math.abs(dx)<.01&&Math.abs(dy)<.01))return;
    const sc=scaleOf(n);
    if(!sc||(!n.hasAttribute('data-to-module-align')&&!n.hasAttribute('data-to-moved')&&!isZeroTranslate(getComputedStyle(n).translate||'none'))){failInventoryLayout();return;}
    const snap=snapshotDropGeometry(n);
    if(!prepareRealPosition(n)){failInventoryLayout();return;}
    markModule(n,'data-to-module-align');
    n.style.setProperty('--to-align-x',((parseFloat(n.style.getPropertyValue('--to-align-x'))||0)+dx/sc.x)+'px');
    n.style.setProperty('--to-align-y',((parseFloat(n.style.getPropertyValue('--to-align-y'))||0)+dy/sc.y)+'px');
    setRealOffset(n);if(!validateDropGeometry(snap,dx,dy,sc)){failInventoryLayout();return;}
    for(let p=n.parentElement;p&&p!==game;p=p.parentElement)if(p.matches('.positioner,.positioner > .content,.main-column,.main-column > .content,.interface-layer,.inventory_wrapper,.inventory-wrapper,.character_wrapper,.bags-navigation'))p.setAttribute('data-to-unclip','');
  }
  const MODULE_GAP=9,RIGHT_MARGIN=14;
  function partsOf(nodes,selector){
    return [...new Set(nodes.flatMap(n=>[...(n.matches(selector)?[n]:[]),...n.querySelectorAll(selector)]))].filter(rendered);
  }
  // The number for a weapon set and the willingness-to-fight shield can be
  // native siblings of the equipment root. Restrict discovery to its two
  // right corners; do not touch the actual equipped items or their hitboxes.
  const SET_CONTROL=/weapon[-_ ]?set|weapons?[-_ ]?(?:switch|change)|(?:eq|equip(?:ment)?|skill)[-_ ]?set|(?:change|switch)[-_ ]?(?:eq[-_ ]?)?set|set[-_ ]?(?:weapon|switch|change|number)|zestaw(?:u|y)?(?:\s+broni)?|zmie[nń]\s+zestaw/i;
  const FIGHT_CONTROL=/willing(?:ness)?[-_ ]?(?:to[-_ ]?)?fight|fight[-_ ]?(?:ready|mode|will)|battle[-_ ]?(?:ready|mode|will)|pvp[-_ ]?(?:ready|switch|toggle|mode|shield)?|(?:war|fight)[-_ ]?shield|(?:ch[eę][cć]|gotowo[sś][cć])\s+(?:do\s+)?walki|tryb\s+walki/i;
  const CONTROL_BLOCK='.item,.bag-slot-wrapper,.bags-navigation,.inventory-grid,.inventory-grid-bg,.stats-wrapper,.border-window,.loot-window,.tip-wrapper,.mini-map';
  function controlDescriptor(n){
    return [n.getAttribute('class'),n.getAttribute('id'),n.getAttribute('title'),n.getAttribute('aria-label'),n.getAttribute('data-tooltip'),n.getAttribute('data-tip'),n.getAttribute('tip')].filter(Boolean).join(' ');
  }
  function cornerOfControl(r,a){
    const x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;
    if(r.width<5||r.height<5||r.width>46||r.height>46||x<a.left+a.width*.55||x>a.right+35)return null;
    if(y>=a.top-14&&y<=a.top+Math.min(45,a.height*.32))return 'set';
    if(y<=a.bottom+17&&y>=a.bottom-Math.min(45,a.height*.32))return 'fight';
    return null;
  }
  function equipmentControls(eq){
    if(!eq||!rendered(eq))return [];
    const scope=eq.closest('.main-column')||eq.closest('.character_wrapper')||eq.parentElement||eq;
    const a=eq.getBoundingClientRect(),choices={set:[],fight:[]};
    // Only the native side column is queried, and only on a layout update.
    for(const n of scope.querySelectorAll('div,span,button,a,img,svg,[role="button"],[tip-id]')){
      if(n===eq||n.contains(eq)||n.matches(EQUIPMENT)||n.closest(CONTROL_BLOCK))continue;
      const slot=n.closest('.eq-slot');
      // data-st=10 is a native special corner slot, not a worn item.
      if(slot&&slot.querySelector('.item'))continue;
      if(!rendered(n))continue;
      const r=n.getBoundingClientRect(),kind=cornerOfControl(r,a);
      if(!kind)continue;
      const desc=controlDescriptor(n),explicit=kind==='set'?SET_CONTROL.test(desc):FIGHT_CONTROL.test(desc);
      if(slot&&slot.getAttribute('data-st')!=='10'&&!explicit)continue;
      const label=(n.textContent||'').trim();
      const hint=n.hasAttribute('tip-id')||n.hasAttribute('data-tip-type')||n.matches('button,a,[role="button"]');
      const st=getComputedStyle(n);
      const interactive=hint||st.cursor==='pointer'||/cursor\/5n\./i.test(st.cursor||'');
      const sprite=!!st.backgroundImage&&st.backgroundImage!=='none'||n.matches('img,svg')||!!n.querySelector('img,svg');
      // Fallback for client builds without descriptive classes: a single
      // digit in the top-right and a small tooltip-bearing sprite in the
      // bottom-right. Do not select generic decorations or empty item slots.
      const number=kind==='set'&&/^[1-9]$/.test(label);
      const shield=kind==='fight'&&!label&&sprite&&interactive&&(r.width>=13&&r.height>=13);
      if(!explicit&&!number&&!shield)continue;
      // Prefer the actual native interactive wrapper over its inner text/icon.
      let target=n,score=(explicit?100:0)+(number?45:0)+(shield?28:0)+(interactive?15:0)+(hint?8:0);
      for(let p=n.parentElement;p&&p!==scope&&p!==eq;p=p.parentElement){
        if(p.closest(CONTROL_BLOCK)||p.matches(EQUIPMENT)||(p.matches('.eq-slot')&&p.getAttribute('data-st')!=='10'))break;
        const pr=p.getBoundingClientRect();
        if(cornerOfControl(pr,a)!==kind||pr.width>40||pr.height>40||p.querySelector('.item'))break;
        if(p.hasAttribute('tip-id')||p.hasAttribute('data-tip-type')||p.matches('button,a,[role="button"]')){
          target=p;score+=12;break;
        }
      }
      choices[kind].push({n:target,kind,score});
    }
    const result=[];
    for(const kind of ['set','fight']){
      const candidate=choices[kind].sort((a,b)=>b.score-a.score)[0];
      if(candidate&&!result.some(c=>c.n===candidate.n||c.n.contains(candidate.n)||candidate.n.contains(c.n)))result.push(candidate);
    }
    return result;
  }
  function alignEquipment(nodes,controls=[]){
    // Top-aligned native equipment and stats, on one independent move handle.
    const eq=nodes.find(n=>n.matches(EQUIPMENT)&&rendered(n));
    const stats=nodes.find(n=>n.matches(STATS)&&rendered(n));
    if(!eq)return;
    const a=eq.getBoundingClientRect();
    if(stats){
      const b=stats.getBoundingClientRect();
      alignModule(stats,a.right+MODULE_GAP+5-b.left,a.top-b.top);
    }
    // Rightmost normal item column supplies the exact horizontal centre of
    // the two vacant corner cells. Keep the original vertical placement.
    const cells=[...eq.querySelectorAll('.eq-slot')].filter(n=>rendered(n)&&n.getAttribute('data-st')!=='10'&&!controls.some(c=>c.n===n||n.contains(c.n)))
      .map(n=>n.getBoundingClientRect()).filter(r=>r.width>=15&&r.width<=65&&r.left>=a.left-5&&r.right<=a.right+5);
    const center=cells.length?Math.max(...cells.map(r=>(r.left+r.right)/2)):a.right-Math.min(20,a.width*.16);
    for(const {n} of controls){
      if(!rendered(n))continue;
      const r=n.getBoundingClientRect(),target=Math.min(center-r.width/2,a.right-5-r.width);
      // If the exact corner centre would cover another slot, try the smallest
      // leftward correction that still fits inside the card.
      const options=[target,a.right-5-r.width].map(x=>Math.max(a.left+4,Math.min(r.left,x)));
      const collides=left=>cells.some(c=>Math.min(left+r.width,c.right)-Math.max(left,c.left)>3&&Math.min(r.bottom,c.bottom)-Math.max(r.top,c.top)>3);
      const left=options.find(x=>!collides(x));
      if(left==null)continue;
      alignModule(n,left-r.left,0);
    }
  }
  // Standard NI bags have 7 columns and 6 rows. Accept wider native
  // multiples of that grid only when their rectangle has the matching
  // aspect ratio. Unknown layouts keep the native background untouched.
  function bagGridSpec(r){
    if(!r||r.width<=100||r.height<=80)return null;
    const rows=6,ratio=r.width/r.height;
    const cols=[7,14,21].sort((a,b)=>Math.abs(a/rows-ratio)-Math.abs(b/rows-ratio))[0];
    if(Math.abs(ratio-cols/rows)/(cols/rows)>.10)return null;
    return {cols,rows,cellWidth:r.width/cols,cellHeight:r.height/rows};
  }
  function fitGridAxis(centres,start,length,count){
    const nominal=length/count, pairs=centres.map(v=>({v:v-start,i:Math.round((v-start)/nominal-.5)}))
      .filter(p=>p.i>=0&&p.i<count&&Math.abs(p.v-(p.i+.5)*nominal)<=nominal*.23);
    if(pairs.length<2)return null;
    const median=a=>{const x=a.slice().sort((a,b)=>a-b),mid=(x.length-1)/2;return (x[Math.floor(mid)]+x[Math.ceil(mid)])/2;};
    const byIndex=new Map();
    for(const p of pairs){if(!byIndex.has(p.i))byIndex.set(p.i,[]);byIndex.get(p.i).push(p.v);}
    const cells=[...byIndex].map(([i,v])=>({i,v:median(v)})).sort((a,b)=>a.i-b.i);
    if(cells.length<2)return null;
    const span=cells[cells.length-1].i-cells[0].i;
    if(span<2)return null;
    const pitches=[];
    for(let i=0;i<cells.length;i++)for(let j=i+1;j<cells.length;j++)if(cells[j].i-cells[i].i>=2)
      pitches.push((cells[j].v-cells[i].v)/(cells[j].i-cells[i].i));
    const pitch=median(pitches),offset=median(cells.map(p=>p.v-(p.i+.5)*pitch));
    const tolerance=Math.max(1.5,nominal*.045);
    // Reject shifted icons, drag helpers, inconsistent pitches and incompatible
    // geometry; do not make a guess that would move the entire lattice.
    if(!Number.isFinite(pitch)||Math.abs(pitch-nominal)>nominal*.05||
       Math.abs(offset)>nominal*.15||Math.abs(offset+pitch*count-length)>nominal*.15||
       cells.some(p=>Math.abs(p.v-offset-(p.i+.5)*pitch)>tolerance))return null;
    return {size:pitch/length*100+'%',position:offset/(length-pitch)*100+'%'};
  }
  function calibrateBagGrid(grid,gr,spec){
    const rects=[...grid.querySelectorAll('.item')].filter(n=>rendered(n)&&!n.parentElement?.closest('.item')&&!n.closest('.ui-draggable-dragging,.dragged-item,.drag-helper,.bag-slot-wrapper')).map(n=>n.getBoundingClientRect())
      .filter(r=>r.width>=spec.cellWidth*.58&&r.width<=spec.cellWidth*1.12&&r.height>=spec.cellHeight*.58&&r.height<=spec.cellHeight*1.12&&r.left>=gr.left-2&&r.right<=gr.right+2&&r.top>=gr.top-2&&r.bottom<=gr.bottom+2);
    const x=fitGridAxis(rects.map(r=>(r.left+r.right)/2),gr.left,gr.width,spec.cols);
    const y=fitGridAxis(rects.map(r=>(r.top+r.bottom)/2),gr.top,gr.height,spec.rows);
    if(x){grid.style.setProperty('--to-grid-cell-w',x.size);grid.style.setProperty('--to-grid-offset-x',x.position);}
    if(y){grid.style.setProperty('--to-grid-cell-h',y.size);grid.style.setProperty('--to-grid-offset-y',y.position);}
  }
  function splitImageLayers(value){
    const layers=[];let start=0,depth=0,quote='',escape=false;
    for(let i=0;i<value.length;i++){
      const c=value[i];
      if(escape){escape=false;continue;}
      if(c==='\\'){escape=true;continue;}
      if(quote){if(c===quote)quote='';continue;}
      if(c==='"'||c==="'"){quote=c;continue;}
      if(c==='(')depth++;else if(c===')')depth=Math.max(0,depth-1);
      else if(c===','&&!depth){layers.push(value.slice(start,i).trim());start=i+1;}
    }
    layers.push(value.slice(start).trim());return layers;
  }
  const guiBagLayer=v=>/\/img\/gui\//i.test(v)&&!/(?:\/items?\/|\/item-icons?\/)/i.test(v);
  function cleanBagLayerImages(value,separateIcon){
    const layers=splitImageLayers(value||'none');
    const art=layers.some(v=>/^url\(/i.test(v)&&!guiBagLayer(v));
    const cleaned=layers.map(v=>(guiBagLayer(v)&&(art||separateIcon))||(/^[-\w]*gradient\(/i.test(v)&&(art||separateIcon))?'none':v);
    return cleaned.some((v,i)=>v!==layers[i])?cleaned.join(', '):null;
  }
  function skinBagSlot(slot){
    const candidates=[slot,...slot.querySelectorAll('.item,.bag-slot,.slot,.bag-icon,.item-icon,.icon,.bag-slot-bg,.bag-slot-background,.bag-background,.slot-background,.interface-element-bag-eq-icon-background,.interface-element-one-item-slot-background-to-repeat,.interface-element-one-black-tile,.interface-element-one-gray-tile,.interface-element-one-item-slot,.interface-element-one-item-slot-2,.background,.bg')];
    for(const n of candidates){
      if(n.matches('img,svg,canvas,.item-count,.item-amount,.amount,.count,.number,.counter')||n.closest('.item-count,.item-amount,.amount,.count,.number,.counter')||!rendered(n))continue;
      const image=getComputedStyle(n).backgroundImage||'none';
      const pseudoImages=[getComputedStyle(n,'::before').backgroundImage||'none',getComputedStyle(n,'::after').backgroundImage||'none'];
      const independentArt=images=>splitImageLayers(images).some(v=>/^url\(/i.test(v)&&!guiBagLayer(v));
      const childIcon=!!n.querySelector('.item,img,.bag-icon,.item-icon,.icon')||
        [...n.querySelectorAll('[style*="background-image"]')].some(c=>independentArt(getComputedStyle(c).backgroundImage||'none'))||
        pseudoImages.some(independentArt);
      const isDecor=n.matches('.bag-slot-bg,.bag-slot-background,.bag-background,.slot-background,.interface-element-bag-eq-icon-background,.interface-element-one-item-slot-background-to-repeat,.interface-element-one-black-tile,.interface-element-one-gray-tile,.interface-element-one-item-slot,.interface-element-one-item-slot-2,.background,.bg')&&!n.matches('.item,.bag-icon,.item-icon,.icon');
      const isWrapper=n===slot&&!n.matches('.item');
      markModule(n,'data-to-bag-art');
      const cleaned=cleanBagLayerImages(image,childIcon||isDecor||isWrapper);
      if(cleaned){n.style.setProperty('--to-bag-art-images',cleaned);markModule(n,'data-to-bag-art-images');}
      if(isWrapper&&!pseudoImages.some(independentArt)&&(image==='none'||childIcon&&!independentArt(image)))markModule(n,'data-to-bag-slot-skin');
      // Keep any actual artwork drawn in a pseudo-element. Strip only GUI
      // decoration with an independent icon already on this node or child.
      const hasArt=childIcon||splitImageLayers(image).some(v=>/^url\(/i.test(v)&&!guiBagLayer(v));
      for(const [pseudo,attr] of [['::before','data-to-bag-before-clear'],['::after','data-to-bag-after-clear']]){
        const v=getComputedStyle(n,pseudo).backgroundImage||'none';
        if((hasArt||isDecor)&&guiBagLayer(v)&&!splitImageLayers(v).some(k=>/^url\(/i.test(k)&&!guiBagLayer(k)))markModule(n,attr);
      }
    }
  }
  function sameGridBacking(r,g){
    const overlap=Math.max(0,Math.min(r.right,g.right)-Math.max(r.left,g.left))*Math.max(0,Math.min(r.bottom,g.bottom)-Math.max(r.top,g.top));
    const area=g.width*g.height;
    return area>0&&overlap/area>.75&&r.width<=g.width+12&&r.height<=g.height+12;
  }
  const INVENTORY_PAINT='.inventory-grid-bg,.interface-element-item-slot-grid-stretch,.interface-element-one-item-slot-background-to-repeat,.bags-navigation-bg,.slots-bg,.slots-background,.grid-bg,.grid-background,.bag-background,.background,.bg,.border';
  const INVENTORY_PAINT_BLOCK='.item,.eq-slot,.bag-slot-wrapper,.equipment-wrapper-outline,.character_wrapper,.stats-wrapper,.new-chat-window,.chat-input-wrapper,.mini-map,.widget-button,.button,button,a,input,textarea,img,svg,canvas,'+NOT_HUD;
  function paintCandidate(n){
    return n&&n.nodeType===1&&!n.matches(INVENTORY_PAINT_BLOCK)&&!n.closest('.item,.eq-slot,.bag-slot-wrapper,'+NOT_HUD);
  }
  function collectInventoryBackings(grid,nodes,backgrounds,gr){
    const layers=new Set(backgrounds), ancestors=new Set();
    // Find actual structural wrappers and their direct background siblings.
    // Stop at the shared UI column; never alter a separate window or map.
    for(let p=grid.parentElement,depth=0;p&&p!==game&&depth<6;p=p.parentElement,depth++){
      if(p.matches('.main-column,.positioner,.interface-layer,.layer')||p.matches(INVENTORY_PAINT_BLOCK)||p.querySelector('.interface-element-equipment,.interface-element-equipment-with-additional-bag,.stats-wrapper,.new-chat-window,.mini-map,'+NOT_HUD))break;
      ancestors.add(p);layers.add(p);
      for(const child of p.children)layers.add(child);
    }
    for(const root of [grid,...nodes]){
      layers.add(root);
      for(const n of root.children)layers.add(n);
      for(const n of root.querySelectorAll(INVENTORY_PAINT))layers.add(n);
    }
    for(const n of layers){
      if(n===grid||!paintCandidate(n)||!rendered(n))continue;
      if(n.matches('.bags-navigation,.bags-navigation-bg')||n.closest('.bags-navigation'))continue;
      // The grid container and its own paint-bearing ancestors can contain
      // items, but clearing their BACKGROUND cannot alter child item sprites.
      const r=n.getBoundingClientRect();
      const overlap=Math.max(0,Math.min(r.right,gr.right)-Math.max(r.left,gr.left))*Math.max(0,Math.min(r.bottom,gr.bottom)-Math.max(r.top,gr.top));
      const knownGridBacking=n.matches('.inventory-grid-bg,.interface-element-item-slot-grid-stretch,.interface-element-one-item-slot-background-to-repeat');
      if(ancestors.has(n)||sameGridBacking(r,gr)||
         (knownGridBacking&&(n.contains(grid)||overlap>gr.width*gr.height*.5))){
        markModule(n,'data-to-grid-clear');
      }
    }
  }
  function clearBagRowBackings(rows,slots,nodes){
    const b=bounds(slots,true)||bounds(rows,true);if(!b)return;
    const g={...b,width:b.right-b.left,height:b.bottom-b.top};
    if(g.width<35||g.height<15)return;
    const nearby=new Set([...rows,...partsOf(nodes,'.bags-navigation-bg')]);
    for(const row of rows){
      for(const n of row.children)nearby.add(n);
      if(row.parentElement&&!row.parentElement.matches('.main-column,.positioner,.interface-layer')){
        for(const n of row.parentElement.children)nearby.add(n);
      }
    }
    for(const slot of slots){
      // Some layouts use another frame wrapping the individual bag wrapper.
      const parent=slot.parentElement;
      if(parent&&!parent.matches('.main-column,.positioner,.interface-layer')){
        nearby.add(parent);
        for(const n of parent.children)nearby.add(n);
      }
    }
    for(const n of nearby){
      if(!paintCandidate(n)||!rendered(n)||n.matches('.inventory-grid,.inventory-grid-bg')||n.querySelector('.inventory-grid,.inventory-grid-bg'))continue;
      const r=n.getBoundingClientRect();
      // A shared narrow background/row or a tight per-bag wrapper. Never
      // select an item or the bag icon itself, and do not move any nodes.
      const tight=r.height<=g.height+12&&r.width<=g.width+18&&
        r.left>=g.left-15&&r.right<=g.right+15&&r.top>=g.top-8&&r.bottom<=g.bottom+8;
      if(n.matches('.bags-navigation-bg,.bags-navigation')||tight)markModule(n,'data-to-grid-clear');
    }
  }
  function applyBagGridSkin(grid,backgrounds,nodes=[grid]){
    markModule(grid,'data-to-bag-grid');
    const gr=grid.getBoundingClientRect(),spec=bagGridSpec(gr);
    if(!spec){
      const texture=getComputedStyle(grid).backgroundImage;
      if(texture&&texture!=='none')markModule(grid,'data-to-native-grid-texture');
      return;
    }
    markModule(grid,'data-to-grid-skin');
    grid.style.setProperty('--to-grid-cols',String(spec.cols));
    grid.style.setProperty('--to-grid-rows',String(spec.rows));
    calibrateBagGrid(grid,gr,spec);
    collectInventoryBackings(grid,nodes,backgrounds,gr);
  }
  function alignInventory(nodes){
    const grids=partsOf(nodes,'.inventory-grid');
    const backgrounds=partsOf(nodes,'.inventory-grid-bg');
    // The real grid, rather than a wrapper that may include a large empty area.
    const grid=grids.find(n=>n.getBoundingClientRect().width>100)||backgrounds.find(n=>n.getBoundingClientRect().width>100);
    if(!grid)return;
    const gr=grid.getBoundingClientRect();
    // Draw the 42 empty-cell boundaries from the actual native grid rectangle.
    applyBagGridSkin(grid,backgrounds,nodes);
    const rows=partsOf(nodes,'.bags-navigation').filter(n=>!n.contains(grid));
    const slots=partsOf(nodes,'.bag-slot-wrapper').filter(n=>!grid.contains(n));
    for(const slot of slots)skinBagSlot(slot);
    clearBagRowBackings(rows,slots,nodes);
    const row=rows[0];
    const slotBounds=bounds(slots,true);
    const rb=row?.getBoundingClientRect();
    const bar=slotBounds||rb;
    if(!bar)return;
    const dx=(gr.left+gr.right-bar.left-bar.right)/2,dy=gr.top-6-bar.bottom;
    // Small native tab bar can move as one. In layouts where the row fills the
    // whole column, move just the bag hit targets, not the broad wrapper.
    if(row&&rb&&rb.width<=bar.right-bar.left+24&&(!slots.length||slots.every(n=>row.contains(n)))){
      markModule(row,'data-to-bag-row');
      alignModule(row,dx,dy);
    }else if(slots.length){
      for(const n of slots){markModule(n,'data-to-bag-row');alignModule(n,dx,dy);}
    }else if(row){markModule(row,'data-to-bag-row');alignModule(row,dx,dy);}
  }
  function moduleBounds(id,nodes){
    // Use painted parts rather than full-size transparent wrappers for
    // alignment, clamping, handles and the fold switch.
    if(id==='inventory'){
      const parts=partsOf(nodes,'.inventory-grid,.inventory-grid-bg,.bags-navigation,.bag-slot-wrapper').filter(n=>!n.hasAttribute('data-to-grid-clear')&&(!n.matches('.bags-navigation')||!n.querySelector('.bag-slot-wrapper')));
      return bounds(parts.length?parts:nodes,true);
    }
    return bounds(nodes,true);
  }
  function defaultEquipmentOffset(b,g){
    return clampDelta(b,g.right-RIGHT_MARGIN-b.right,5);
  }
  function defaultInventoryOffset(b,g,headerBottom){
    const y=headerBottom==null?5:headerBottom+MODULE_GAP+5-b.top;
    // Small viewports retain the native arrangement if there is not enough
    // room to stack the two open modules at their original sizes.
    return clampDelta(b,g.right-RIGHT_MARGIN-b.right,b.bottom+y<=g.bottom-5?y:5);
  }
  function setBagsCollapsed(value){
    cfg.collapseBags=!!value;save();applyState();queueLayout();
  }
  function bagBarBounds(nodes){
    const slots=partsOf(nodes,'.bag-slot-wrapper').filter(n=>!n.closest('.inventory-grid'));
    if(slots.length)return bounds(slots,true);
    const rows=partsOf(nodes,'.bags-navigation').filter(n=>!n.querySelector('.inventory-grid'));
    return bounds(rows,true);
  }
  function bagTogglePosition(bar,g,w=58,h=25){
    let x=bar.left-w-3,y=(bar.top+bar.bottom-h)/2;
    if(x<g.left+5){
      if(bar.right+w+3<=g.right-5)x=bar.right+3;
      else {x=bar.left;y=bar.top-h-3;if(y<g.top+5)y=bar.bottom+3;}
    }
    return {x:Math.max(g.left+5,Math.min(x,g.right-w-5)),y:Math.max(g.top+5,Math.min(y,g.bottom-h-5))};
  }
  function bagHostPosition(x,y,mount){
    const r=mount.getBoundingClientRect(),sc=scaleOf(mount)||{x:1,y:1};
    return {x:(x-r.left)/sc.x,y:(y-r.top)/sc.y,inverseX:1/sc.x,inverseY:1/sc.y};
  }
  function positionBagToggle(){
    if(!game)return;
    if(!bagHost?.isConnected||!game.contains(bagHost))makeBagControl();
    if(!bagToggle)return;
    const nodes=groups.get('inventory')||[];
    const bar=bagBarBounds(nodes)||moduleBounds('inventory',nodes);
    bagToggle.hidden=!active||editing||itemPointerDown||cfg.hideInventory||!bar;
    if(bagToggle.hidden)return;
    const {x,y}=bagTogglePosition(bar,screenBox());
    const local=bagHostPosition(x,y,bagHost);
    bagToggle.style.left=local.x+'px';
    bagToggle.style.top=local.y+'px';
    bagToggle.style.transform='scale('+local.inverseX+','+local.inverseY+')';
    bagToggle.textContent=cfg.collapseBags?'Torby ▸':'Torby ▾';
    bagToggle.title=cfg.collapseBags?'Pokaż torby i przedmioty':'Zwiń torby i przedmioty';
    bagToggle.setAttribute('aria-label',bagToggle.title);
    bagToggle.setAttribute('aria-expanded',String(!cfg.collapseBags));
  }
  function clearChatSize(keepHidden=false){
    for(const n of sizedChatNodes){
      if(keepHidden&&n.isConnected&&!rendered(n))continue;
      n.removeAttribute('data-to-chat-size');
      for(const key of ['--to-chat-w','--to-chat-h','--to-chat-anchor-x','--to-chat-anchor-y'])n.style.removeProperty(key);
      sizedChatNodes.delete(n);
    }
  }
  function markChat(n,kind,w,h){
    const scale=scaleOf(n);if(!scale)return;
    sizedChatNodes.add(n);n.setAttribute('data-to-chat-size',kind);
    n.style.setProperty('--to-chat-w',Math.max(1,w/scale.x)+'px');
    if(h!=null)n.style.setProperty('--to-chat-h',Math.max(1,h/scale.y)+'px');
    // These are inherited CSS variables. A nested composer must start with
    // its own zero offset, not the translation of its resized parent.
    if(kind==='window'||kind==='input'){
      n.style.setProperty('--to-chat-anchor-x','0px');
      n.style.setProperty('--to-chat-anchor-y','0px');
    }
  }
  function chatLimits(w,h,g){
    return {width:Math.round(Math.min(Math.max(180,w),Math.max(80,g.right-g.left-16))),
      height:Math.round(Math.min(Math.max(110,h),Math.max(60,g.bottom-g.top-84)))};
  }
  function setChatAnchor(n,target){
    const sc=scaleOf(n);if(!sc)return;
    const r=n.getBoundingClientRect();
    const dx=target.left-r.left,dy=target.bottom-r.bottom;
    if(Math.abs(dx)>.1)n.style.setProperty('--to-chat-anchor-x',((parseFloat(n.style.getPropertyValue('--to-chat-anchor-x'))||0)+dx/sc.x)+'px');
    if(Math.abs(dy)>.1)n.style.setProperty('--to-chat-anchor-y',((parseFloat(n.style.getPropertyValue('--to-chat-anchor-y'))||0)+dy/sc.y)+'px');
  }
  const CHAT_INPUT='.chat-input-wrapper';
  function chatInputs(pane,nodes){return [...new Set([...nodes.filter(n=>n.matches(CHAT_INPUT)),...pane.querySelectorAll(CHAT_INPUT)])];}
  // The actual history window is the single source of truth for the
  // composer. The original composer coordinates are never persisted or used
  // as an anchor: the NI can position it in an entirely separate container.
  function dockChatInputs(pane,inputs){
    const p=pane.getBoundingClientRect();
    for(const n of inputs){
      if(!rendered(n)||!n.hasAttribute('data-to-chat-size'))continue;
      const r=n.getBoundingClientRect();
      // When the composer is already a child of the chat window, keep it
      // inside its bottom edge. Separate native composers go directly below.
      setChatAnchor(n,{left:p.left,bottom:p.bottom+(pane.contains(n)?0:r.height)});
    }
  }
  function applyChatSize(nodes){
    const pane=nodes.find(n=>n.matches('.new-chat-window')&&rendered(n));
    if(!pane)return;
    const r=pane.getBoundingClientRect(),g=screenBox();
    const inputs=chatInputs(pane,nodes).filter(rendered);
    const externalHeight=Math.max(0,...inputs.filter(n=>!pane.contains(n)).map(n=>n.getBoundingClientRect().height));
    const size=cfg.chatSize?chatLimits(cfg.chatSize.width,cfg.chatSize.height,g):{width:r.width,height:r.height};
    // Reserve room for the separate composer before clamping the group.
    size.height=Math.min(size.height,Math.max(60,g.bottom-g.top-10-externalHeight));
    const dx=size.width-r.width,dy=size.height-r.height;
    const viewports=[...pane.querySelectorAll('.scroll-wrapper,.chat-message-wrapper,.chat-messages,.chat-messages-wrapper,.messages-wrapper')].filter(n=>{
      const a=n.getBoundingClientRect();return rendered(n)&&a.height>r.height*.45&&a.width>r.width*.55&&a.height<=r.height+3&&!inputs.some(i=>n.contains(i));
    }).map(n=>({n,r:n.getBoundingClientRect()}));
    if(cfg.chatSize||Math.abs(dy)>.1){
      markChat(pane,'window',size.width,size.height);
      for(const {n,r:a} of viewports){
        const b=n.getBoundingClientRect();
        if(Math.abs(b.width-(a.width+dx))>2||Math.abs(b.height-(a.height+dy))>2)markChat(n,'viewport',a.width+dx,a.height+dy);
      }
      setChatAnchor(pane,r);
    }
    const p=pane.getBoundingClientRect();
    for(const n of inputs)markChat(n,'input',p.width,null);
    dockChatInputs(pane,inputs);
    // A native nested composer occupies the last row of the history panel.
    // Avoid letting the message viewport render underneath it.
    const nested=inputs.filter(n=>pane.contains(n));
    if(nested.length){
      const edge=Math.min(...nested.map(n=>n.getBoundingClientRect().top));
      for(const {n} of viewports){
        const b=n.getBoundingClientRect();
        if(b.bottom>edge+1&&edge>b.top)markChat(n,'viewport',b.width,edge-b.top);
      }
    }
  }
  function resetChatOffsets(nodes){
    for(const n of nodes){if(!rendered(n))continue;n.removeAttribute('data-to-moved');n.style.removeProperty('--to-x');n.style.removeProperty('--to-y');}
  }
  function unclipChat(nodes){
    for(const n of nodes)for(let p=n.parentElement;p&&p!==game;p=p.parentElement){
      if(p.matches('.positioner,.positioner > .content,.chat-layer,.interface-layer'))p.setAttribute('data-to-unclip','');
    }
  }
  function sameChatRect(a,b){return !!a&&!!b&&['left','top','width','height'].every(k=>Math.abs(a[k]-b[k])<1.5);}
  function syncChatGeometry(nodes,force=false){
    const pane=nodes.find(n=>n.matches('.new-chat-window')&&rendered(n));
    // Native C often switches display:none. Keep the existing size and translation
    // untouched while hidden, rather than resetting to the original game layout.
    if(!pane){unclipChat(nodes);return;}
    const inputs=chatInputs(pane,nodes).filter(rendered),all=[pane,...inputs];
    const g=screenBox(),sc=scaleOf(pane),key=JSON.stringify([cfg.chatSize,cfg.offsets.chat,g,sc]);
    const current=all.map(n=>n.getBoundingClientRect());
    if(!force&&!chatRefresh&&chatLayout?.key===key&&all.length===chatLayout.nodes.length&&all.every((n,i)=>n===chatLayout.nodes[i]&&sameChatRect(current[i],chatLayout.rects[i]))){unclipChat(nodes);return;}
    const scroll=[...pane.querySelectorAll('.scroll-wrapper,.scroll-pane,.chat-message-wrapper')].filter(n=>n.scrollHeight>n.clientHeight+1).map(n=>({n,top:n.scrollTop,bottom:n.scrollHeight-n.clientHeight-n.scrollTop<4}));
    clearChatSize(true);resetChatOffsets(nodes);
    applyChatSize(nodes);
    const b=bounds([...new Set([...nodes,...inputs])],true),a=pane.getBoundingClientRect();
    if(b){
      const wanted=chatResize?{x:chatResize.anchor.left-a.left,y:chatResize.anchor.bottom-a.bottom}:cfg.offsets.chat||{x:10,y:0};
      const delta=clampDelta(b,wanted.x,wanted.y);
      moveGroup(nodes,delta);if(chatResize)chatResize.effective=delta;
    }
    // Re-dock after the final group movement in case the composer and history
    // have different native containing blocks or UI scale.
    dockChatInputs(pane,inputs);
    for(const n of all)n.setAttribute('data-to-chat-ready','');
    unclipChat(nodes);
    for(const {n,top,bottom} of scroll)if(n.isConnected)n.scrollTop=bottom?n.scrollHeight-n.clientHeight:top;
    chatLayout={key,nodes:all,rects:all.map(n=>n.getBoundingClientRect())};chatRefresh=false;
    rememberChatInline(all);
  }
  const CHAT_VARS=['--to-chat-w','--to-chat-h','--to-chat-anchor-x','--to-chat-anchor-y','--to-x','--to-y'];
  function rememberChatInline(nodes){
    if(typeof MutationObserver!=='function')return;
    chatStyleObserver?.disconnect();chatInline.clear();
    for(const n of [...new Set([...nodes,...sizedChatNodes])])if(n.isConnected){
      const values=CHAT_VARS.map(k=>[k,n.style.getPropertyValue(k)]).filter(([,v])=>v);
      if(values.length)chatInline.set(n,values);
    }
    if(!chatInline.size)return;
    // Native show/hide occasionally rewrites an entire style attribute. Restore
    // only our own cached CSS variables in the microtask before painting.
    chatStyleObserver=new MutationObserver(records=>{
      if(!active||drag||chatResize)return;
      for(const r of records){const n=r.target,values=chatInline.get(n);if(!values||!n.isConnected)continue;
        for(const [k,v] of values)if(n.style.getPropertyValue(k)!==v)n.style.setProperty(k,v);
      }
    });
    for(const n of chatInline.keys())chatStyleObserver.observe(n,{attributes:true,attributeFilter:['style']});
  }
  function positionChatResize(){
    if(!resizeHandle)return;
    const pane=(groups.get('chat')||[]).find(n=>n.matches('.new-chat-window')&&visible(n));
    resizeHandle.hidden=!active||cfg.hideChat||!pane;
    if(resizeHandle.hidden)return;
    const r=pane.getBoundingClientRect();
    resizeHandle.style.left=Math.max(0,Math.min(innerWidth-16,r.right-16))+'px';
    resizeHandle.style.top=Math.max(0,Math.min(innerHeight-16,r.top))+'px';
  }
  function beginChatResize(e){
    if(!active||cfg.hideChat||drag||chatResize||e.button!==0)return;
    const pane=(groups.get('chat')||[]).find(n=>n.matches('.new-chat-window')&&visible(n));
    if(!pane)return;
    e.preventDefault();e.stopPropagation();
    const r=pane.getBoundingClientRect();
    chatResize={pointerId:e.pointerId,x:e.clientX,y:e.clientY,width:r.width,height:r.height,anchor:r,effective:null};
    resizeHandle.setPointerCapture(e.pointerId);
  }
  function moveChatResize(e){
    if(!chatResize||e.pointerId!==chatResize.pointerId)return;
    e.preventDefault();e.stopPropagation();
    const d=chatResize,g=screenBox();
    const maxW=Math.max(80,g.right-d.anchor.left-5),maxH=Math.max(60,d.anchor.bottom-g.top-5);
    const size=chatLimits(d.width+e.clientX-d.x,d.height-e.clientY+d.y,g);
    cfg.chatSize={width:Math.min(size.width,maxW),height:Math.min(size.height,maxH)};rootState();
    if(!chatFrame)chatFrame=requestAnimationFrame(()=>{chatFrame=0;if(chatResize&&active){syncChatGeometry(groups.get('chat')||[],true);positionChatResize();}});
  }
  function finishChatResize(e){
    if(!chatResize||e.pointerId!==chatResize.pointerId)return;
    e.stopPropagation();
    if(chatFrame){cancelAnimationFrame(chatFrame);chatFrame=0;syncChatGeometry(groups.get('chat')||[],true);}
    if(chatResize.effective)cfg.offsets.chat={...chatResize.effective};
    cancelChatResize();rootState();save();queueLayout();
  }
  function cancelChatResize(){
    if(chatFrame){cancelAnimationFrame(chatFrame);chatFrame=0;}
    if(!chatResize)return;
    const d=chatResize;chatResize=null;
    try{if(resizeHandle?.hasPointerCapture(d.pointerId))resizeHandle.releasePointerCapture(d.pointerId);}catch(_){}
  }
  function syncLayout() {
    if(!game||!active)return;
    if(itemPointerDown){pendingItemLayout=true;return;}
    restoreRealLayout();inventoryLayoutFallback=false;
    const oldNodes=[...groups.values()].flat(),oldChat=groups.get('chat')||[];
    for(const n of oldNodes)if(!oldChat.includes(n)){n.removeAttribute('data-to-moved');n.style.removeProperty('--to-x');n.style.removeProperty('--to-y');}
    clearModuleAlignment();
    game.querySelectorAll('[data-to-unclip]').forEach(n=>n.removeAttribute('data-to-unclip'));
    const next=new Map(),claimed=[],cache=new Map();
    let defaultHeaderBottom=null;
    for(const def of GROUPS) {
      if(!cache.has(def.selector))cache.set(def.selector,[...game.querySelectorAll(def.selector)].filter(owns));
      let candidates=cache.get(def.selector),controls=[];
      if(def.id==='equipment'){
        const eq=candidates.find(n=>n.matches(EQUIPMENT)&&rendered(n));
        controls=cfg.nativeInventory?[]:equipmentControls(eq).filter(c=>owns(c.n));
        for(const c of controls)markModule(c.n,'data-to-eq-control');
        candidates=[...new Set([...candidates,...controls.map(c=>c.n)])];
      }
      if(def.id==='inventory')candidates=inventoryNodes(candidates);
      if(def.corner){
        const g=screenBox();
        candidates=candidates.filter(n=>visible(n)&&widgetCorner(n.getBoundingClientRect(),g)===def.corner);
      }
      // Top-level group only. Never move a child and its parent separately.
      candidates=candidates.filter(n=>!candidates.some(m=>m!==n&&m.contains(n)));
      candidates=candidates.filter(n=>!claimed.some(m=>m.contains(n)||n.contains(m)));
      if(!def.multiple)candidates=candidates.length?[candidates.find(visible)||candidates[0]]:[];
      if(!candidates.length)continue;
      next.set(def.id,candidates);claimed.push(...candidates);
      for(const n of candidates)if(n.getAttribute('data-to-panel')!==def.id)n.setAttribute('data-to-panel',def.id);
      if(def.id==='chat'){syncChatGeometry(candidates);continue;}
      if(def.id==='equipment'||def.id==='inventory'){
        const g=screenBox();
        if(def.id==='equipment'){if(!cfg.nativeInventory&&!inventoryLayoutFallback)alignEquipment(candidates,controls);}else alignInventory(candidates);
        const b=moduleBounds(def.id,candidates);if(!b)continue;
        const preset=def.id==='equipment'?defaultEquipmentOffset(b,g):defaultInventoryOffset(b,g,defaultHeaderBottom);
        if(def.id==='equipment')defaultHeaderBottom=b.bottom+preset.y;
        const saved=cfg.offsets[def.id];
        moveGroup(candidates,saved?clampDelta(b,saved.x,saved.y):preset,true);
        continue;
      }
      const b=bounds(candidates);
      if(b)moveGroup(candidates,clampDelta(b,cfg.offsets[def.id]?.x??def.dx??0,cfg.offsets[def.id]?.y??def.dy??0));
    }
    for(const n of oldNodes)if(!claimed.includes(n))clearNode(n);
    const changed=oldNodes.length!==claimed.length||oldNodes.some(n=>!claimed.includes(n));
    groups=next;
    if(changed||!syncLayout.observed){
      sizeObserver?.disconnect();sizeObserver?.observe(game);
      for(const n of claimed)sizeObserver?.observe(n);
      syncLayout.observed=claimed.length>0;
    }
    // Extended native widget tray surfaces: only explicitly decorative, empty leaves.
    for(const n of game.querySelectorAll('.positioner.bottom :is(.bg,.background,.graphic,[class*="tray"][class*="background"])')){
      if(!n.children.length&&!n.textContent.trim()&&!n.closest('.bottom-panel-of-bottom-positioner,.widget-button,.button,.usable-slot,.item')&&!n.hasAttribute('tip-id')){
        const r=n.getBoundingClientRect();
        if(r.width>=90&&r.height>=12&&r.height<=150)n.setAttribute('data-to-decor','tray');
      }
    }
    rootState();
    if(cfg.nativeInventory||inventoryLayoutFallback)for(const n of game.querySelectorAll('.main-column[data-to-unclip],.positioner.right[data-to-unclip],.main-column [data-to-unclip],.positioner.right [data-to-unclip]'))n.removeAttribute('data-to-unclip');
    markPassThrough();positionLauncher();
    showHandles();positionChatResize();positionBagToggle();
  }

  function markPassThrough(){
    const g=screenBox();
    // Some NI variants contain an extra wide anonymous wrapper inside the
    // bands/column. Only inspect the shallow structural branches, not items,
    // add-on trees, chat messages or the canvas.
    game.querySelectorAll('[data-to-pass]').forEach(n=>n.removeAttribute('data-to-pass'));
    const selectors='.positioner.top > .content > div,.positioner.bottom > .content > div,.main-column > div,.main-column > .content > div';
    const protectedUi=NOT_HUD+',.new-chat-window,.chat-input-wrapper,.inventory-grid,.bags-navigation,.inventory_wrapper,.inventory-wrapper,.character_wrapper,.hud-container,.mini-map,.stats-wrapper,.widget-button,.button,.item,.slot,.bag-slot-wrapper,[tip-id],[data-to-panel],#GAME_CANVAS';
    for(const n of game.querySelectorAll(selectors)){
      if(n.matches(protectedUi)||n.querySelector('#GAME_CANVAS'))continue;
      const a=n.getBoundingClientRect();
      if(a.width>(g.right-g.left)*.64||a.height>(g.bottom-g.top)*.69)n.setAttribute('data-to-pass','');
    }
  }

  function positionLauncher() {
    if(!shadow||!game)return;
    const g=screenBox(), b=bounds(groups.get('widgets-top-left')||[]);
    const btn=shadow.getElementById('launch');
    // Keep the Obsidian switch out of native top-left button hitboxes.
    const x=Math.min(g.right-38,Math.max(g.left+10,b?b.right+10:g.left+Math.min(270,(g.right-g.left)*.22)));
    const y=g.top+10;
    btn.style.left=x+'px';btn.style.top=y+'px';
    controls.style.left=Math.max(g.left+8,Math.min(x,g.right-294))+'px';
    controls.style.top=y+35+'px';
  }

  function makeBagControl(){
    // Unlike the editor and settings window, this widget belongs to the
    // normal game HUD stacking context. Native tips and windows stay above it.
    bagHost?.remove();
    bagHost=document.createElement('div');bagHost.id=BAG_HOST_ID;
    bagHost.style.cssText='all:initial;position:absolute;left:0;top:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:1;';
    const layer=game.querySelector('.interface-layer.layer,.interface-layer')||game;
    layer.append(bagHost);
    const bagShadow=bagHost.attachShadow({mode:'open'});
    bagShadow.innerHTML=`
<style>
*{box-sizing:border-box}
button{position:absolute;pointer-events:auto;width:58px;height:25px;padding:0;text-align:center;transform-origin:top left;cursor:pointer;font:11px/23px Arial,sans-serif;color:#e2e4e6;background:linear-gradient(150deg,#33363beb,#141619ed);border:1px solid #5b6069;border-radius:5px;box-shadow:0 2px 5px #0007}
button:hover,button:focus-visible{border-color:#b6b9be;outline:none}
button[hidden]{display:none}
</style>
<button id="bag-toggle" type="button" hidden aria-expanded="true" aria-label="Zwiń torby i przedmioty">Torby ▾</button>`;
    bagToggle=bagShadow.getElementById('bag-toggle');
    const stopUi=e=>e.stopPropagation();
    bagToggle.addEventListener('click',e=>{e.stopPropagation();setBagsCollapsed(!cfg.collapseBags);});
    for(const ev of ['pointerdown','pointerup','mousedown','mouseup','dblclick','keydown','keyup','wheel','contextmenu'])bagToggle.addEventListener(ev,stopUi);
  }

  function makeControls() {
    host=document.createElement('div');host.id=ROOT_ID;host.style.cssText='all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483640;';
    shadow=host.attachShadow({mode:'open'});
    shadow.innerHTML=`
<style>
:host([hidden]){display:none!important}
*{box-sizing:border-box}
button,input{font:inherit}
button{color:#e2e4e6;background:linear-gradient(#2c2f34,#181a1d);border:1px solid #52565b;border-radius:5px;padding:7px 10px;cursor:pointer;text-align:left}
button:hover,button:focus-visible{border-color:#b6b9be;outline:none}
button:disabled{opacity:.42;cursor:default}
.launch{position:fixed;top:8px;left:8px;width:29px;height:29px;padding:0;text-align:center;pointer-events:auto;color:#eee;font:bold 16px Georgia;box-shadow:0 2px 6px #0009}
#menu{position:fixed;top:43px;left:8px;width:min(286px,calc(100vw - 16px));max-height:calc(100vh - 52px);overflow:auto;background:#181b1fee;color:#e3e5e8;border:1px solid #66696f;border-radius:8px;box-shadow:0 5px 20px #000a;pointer-events:auto;padding:12px;display:grid;gap:9px;font:12px/1.45 Arial,sans-serif}
#menu[hidden],.launch[hidden]{display:none}
.head{display:flex;align-items:center;justify-content:space-between;font-size:14px;font-weight:bold}
.head button{padding:1px 6px;line-height:20px}
small,.status{color:#b4b8be;font-size:11px}
label{display:flex;align-items:center;justify-content:space-between;gap:6px}
input[type=range]{width:122px;accent-color:#b7bcc3}
input[type=checkbox]{accent-color:#858a93}
.sep{border-top:1px solid #3c4047;padding-top:8px}
.handle{position:fixed;pointer-events:auto;padding:3px 7px;background:#1a1c20f5;border:1px dashed #c1c5cb;color:#ecedef;border-radius:4px;box-shadow:0 2px 5px #0009;font:11px Arial;cursor:grab;touch-action:none;white-space:nowrap;user-select:none;transform:translateX(-50%)}
.handle:active{cursor:grabbing}
.resize-chat{position:fixed;pointer-events:auto;width:16px;height:16px;padding:0;cursor:nesw-resize;touch-action:none;user-select:none;border:0;border-radius:0 4px 0 4px;background:linear-gradient(135deg,#25282d,#555960);color:#e6e8ed;font:13px/16px Arial;text-align:center;opacity:.8}
.resize-chat:hover,.resize-chat:active{opacity:1;background:#71757d}
.resize-chat[hidden]{display:none}
</style>
<button class="launch" id="launch" title="Ustawienia Obsidian" aria-label="Ustawienia Obsidian">O</button>
<section id="menu" hidden aria-label="Ustawienia Obsidian">
<div class="head"><span>Obsidian <small>v${VERSION}</small></span><button id="close" aria-label="Zamknij">×</button></div>
<label>Motyw aktywny <input id="enabled" type="checkbox"></label>
<label>Widoczność tła <input id="opacity" type="range" min="50" max="96"></label>
<button id="edit">Przesuwaj panele</button>
<button id="reset">Przywróć położenie</button>
<label class="sep">Ukryj ekwipunek <input id="inv" type="checkbox"></label>
<label>Zwiń torby i przedmioty <input id="fold-bags" type="checkbox"></label>
<label title="Natywne położenie NI. Odznacz, aby eksperymentalnie przesuwać ekwipunek. Klikalność mapy pozostaje niezależna.">Zgodność ekwipunku z NI <input id="native-inventory" type="checkbox"></label>
<label>Ukryj czat <input id="chat" type="checkbox"></label>
<div class="status sep" id="mapstatus"></div>
<label title="Zapasowo przywraca natywną mapę na czas przeciągania, a potem powiększa ją ponownie.">Zapasowe przenoszenie <input id="drag-native-map" type="checkbox"></label>
<button id="map-diag" title="Tymczasowy test do odświeżenia gry, porównuje upuszczanie na natywnej mapie.">Test natywnej mapy</button>
<small>Złap prawy górny narożnik czatu, aby zmienić jego rozmiar.</small>
<button id="reset-chat">Przywróć rozmiar czatu</button>
<label class="sep">Ikona ustawień <input id="launcher" type="checkbox"></label>
<small id="status"></small>
</section>
<div id="handles"></div>
<button class="resize-chat" id="resize-chat" hidden title="Zmień szerokość i wysokość czatu" aria-label="Zmień rozmiar czatu">↗</button>`;
    (document.body||document.documentElement).append(host);
    controls=shadow.getElementById('menu');handleLayer=shadow.getElementById('handles');resizeHandle=shadow.getElementById('resize-chat');makeBagControl();
    const el=id=>shadow.getElementById(id);
    const stopUi=e=>e.stopPropagation();
    for(const ev of ['pointerdown','pointerup','click','dblclick','mousedown','mouseup','wheel','keydown','keyup','contextmenu'])controls.addEventListener(ev,stopUi);
    const toggle=()=>{menuOpen=!menuOpen;renderMenu();};
    el('launch').addEventListener('click',e=>{e.stopPropagation();if(editing){editing=false;cancelDrag();showHandles();menuOpen=true;renderMenu();}else toggle();});
    for(const ev of ['pointerdown','pointerup','mousedown','mouseup','dblclick','keydown','keyup'])el('launch').addEventListener(ev,stopUi);
    el('close').addEventListener('click',toggle);
    el('enabled').addEventListener('change',e=>{cfg.enabled=e.target.checked;save();applyState();});
    el('opacity').addEventListener('input',e=>{cfg.opacity=Number(e.target.value);document.documentElement.style.setProperty('--to-alpha',String(cfg.opacity/100));});
    el('opacity').addEventListener('change',save);
    el('edit').addEventListener('click',()=>{editing=!editing;cancelDrag();if(editing)menuOpen=false;renderMenu();showHandles();});
    el('reset').addEventListener('click',resetLayout);
    el('inv').addEventListener('change',e=>{cfg.hideInventory=e.target.checked;save();applyState();queueLayout();});
    el('fold-bags').addEventListener('change',e=>setBagsCollapsed(e.target.checked));
    el('native-inventory').addEventListener('change',e=>{cfg.nativeInventory=e.target.checked;rootState();save();queueLayout();renderMenu();});
    el('chat').addEventListener('change',e=>{cancelChatResize();cfg.hideChat=e.target.checked;save();applyState();queueLayout();});
    el('launcher').addEventListener('change',e=>{cfg.showLauncher=e.target.checked;save();renderMenu();});
    el('map-diag').addEventListener('click',toggleNativeMapDiagnostic);
    el('drag-native-map').addEventListener('change',e=>{cfg.dragNativeViewport=e.target.checked;save();});
    el('reset-chat').addEventListener('click',()=>{cancelChatResize();cfg.chatSize=null;rootState();save();queueLayout();});
    resizeHandle.addEventListener('pointerdown',beginChatResize);
    resizeHandle.addEventListener('pointermove',moveChatResize);
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])resizeHandle.addEventListener(ev,finishChatResize);
    for(const ev of ['click','dblclick','mousedown','mouseup','contextmenu','wheel'])resizeHandle.addEventListener(ev,stopUi);
  }
  function renderMenu() {
    if(!shadow)return;
    const el=id=>shadow.getElementById(id);
    host.hidden=!active&&!cfg.showLauncher&&!menuOpen&&!editing;
    controls.hidden=!menuOpen;el('launch').hidden=!cfg.showLauncher&&!editing;
    el('launch').textContent=editing?'✓':'O';el('launch').title=editing?'Zakończ przesuwanie':'Ustawienia Obsidian';el('launch').setAttribute('aria-label',el('launch').title);
    el('enabled').checked=cfg.enabled;el('opacity').value=cfg.opacity;
    el('inv').checked=cfg.hideInventory;el('fold-bags').checked=cfg.collapseBags;el('native-inventory').checked=cfg.nativeInventory;el('chat').checked=cfg.hideChat;el('launcher').checked=cfg.showLauncher;
    for(const id of ['opacity','edit','reset','inv','fold-bags','native-inventory','chat','reset-chat'])el(id).disabled=!active;
    el('edit').textContent=editing?'Zakończ przesuwanie':'Przesuwaj panele';
    el('drag-native-map').checked=cfg.dragNativeViewport;el('drag-native-map').disabled=!active||itemPointerDown;
    el('mapstatus').textContent=mapStatus;el('map-diag').disabled=!active||itemPointerDown;el('map-diag').textContent=nativeMapDiagnostic?'Zakończ test – pełna mapa':'Test natywnej mapy';positionBagToggle();
    el('status').textContent=document.documentElement.classList.contains('tg-v2')?'Wyłącz Galaxy, aby uruchomić Obsidian.':!active?'Motyw wyłączony.':editing?'Przeciągnij uchwyty nad panelami.':inventoryLayoutFallback?'Natywne położenie ekwipunku (wykryto niezgodność geometrii).':cfg.nativeInventory?'Natywne położenie ekwipunku. Mapa klikalna w wolnych miejscach.':'Eksperymentalne przesuwanie ekwipunku. Układ zapisywany lokalnie.';
  }
  function showHandles() {
    if(!handleLayer||drag||chatResize)return;
    handleLayer.replaceChildren();
    if(!editing||!active)return;
    for(const def of GROUPS){
      if(['equipment','inventory'].includes(def.id)&&(cfg.nativeInventory||inventoryLayoutFallback))continue;
      const nodes=groups.get(def.id),b=nodes&&(['equipment','inventory'].includes(def.id)?(!cfg.hideInventory&&!(def.id==='inventory'&&cfg.collapseBags)?moduleBounds(def.id,nodes):null):bounds(nodes));
      if(!b)continue;
      const btn=document.createElement('button');btn.className='handle';btn.textContent=def.label;btn.title='Przeciągnij, aby przesunąć panel';
      btn.style.left=Math.max(42,Math.min(innerWidth-42,(b.left+b.right)/2))+'px';
      btn.style.top=(b.top<24?Math.min(innerHeight-24,b.bottom+3):b.top-20)+'px';
      btn.addEventListener('pointerdown',e=>beginDrag(e,def,btn));
      btn.addEventListener('click',e=>{e.stopPropagation();e.preventDefault();});
      for(const ev of ['mousedown','mouseup','dblclick','contextmenu','wheel'])btn.addEventListener(ev,e=>e.stopPropagation());
      handleLayer.append(btn);
    }
  }
  function beginDrag(e,def,btn) {
    if(!active||!editing||e.button!==0||drag||chatResize||itemPointerDown)return;
    const real=['equipment','inventory'].includes(def.id);
    if(real&&(cfg.nativeInventory||inventoryLayoutFallback))return;
    const nodes=groups.get(def.id),b=nodes&&(['equipment','inventory'].includes(def.id)?moduleBounds(def.id,nodes):bounds(nodes));
    if(!b)return;
    e.preventDefault();e.stopPropagation();
    const base=cfg.offsets[def.id]||{x:def.dx||0,y:def.dy||0};
    const current=nodes.map(n=>({n,x:parseFloat(n.style.getPropertyValue('--to-x'))||0,y:parseFloat(n.style.getPropertyValue('--to-y'))||0,scale:scaleOf(n)}));
    if(current.some(v=>!v.scale||(!v.n.hasAttribute('data-to-moved')&&!v.n.hasAttribute('data-to-chat-size')&&!v.n.hasAttribute('data-to-module-align')&&!isZeroTranslate(getComputedStyle(v.n).translate))))return;
    if(real){
      for(const {n,scale} of current){
        if(!rendered(n))continue;
        if(!realLayoutNodes.has(n)){
          const snap=snapshotDropGeometry(n);
          if(!prepareRealPosition(n)||!validateDropGeometry(snap,0,0,scale)){failInventoryLayout();queueLayout();return;}
        }
      }
    }
    if(def.id==='chat')chatStyleObserver?.disconnect();
    drag={id:def.id,real,btn,b,startX:e.clientX,startY:e.clientY,base,current,dx:0,dy:0,pointerId:e.pointerId};
    btn.setPointerCapture(e.pointerId);
    btn.addEventListener('pointermove',dragMove);
    btn.addEventListener('pointerup',dragEnd);
    btn.addEventListener('pointercancel',dragEnd);
    btn.addEventListener('lostpointercapture',dragEnd);
  }
  function dragMove(e) {
    if(!drag||e.pointerId!==drag.pointerId)return;
    e.preventDefault();e.stopPropagation();
    const d=drag,delta=clampDelta(d.b,e.clientX-d.startX,e.clientY-d.startY);
    d.dx=delta.x;d.dy=delta.y;
    for(const {n,x,y,scale} of d.current){
      if(d.real&&!realLayoutNodes.has(n))continue;
      n.style.setProperty('--to-x',x+delta.x/scale.x+'px');n.style.setProperty('--to-y',y+delta.y/scale.y+'px');n.setAttribute('data-to-moved','');
      if(d.real&&realLayoutNodes.has(n))setRealOffset(n);
      for(let p=n.parentElement;p&&p!==game;p=p.parentElement)if(p.matches('.positioner,.positioner > .content,.main-column,.main-column > .content,.interface-layer,.chat-layer,.inventory_wrapper,.inventory-wrapper,.character_wrapper'))p.setAttribute('data-to-unclip','');
    }
    d.btn.style.transform=`translate(calc(-50% + ${d.dx}px),${d.dy}px)`;
  }
  function dragEnd(e) {
    if(!drag||e.pointerId!==drag.pointerId)return;
    e.stopPropagation();
    const d=drag;
    // Store actual translated screen pixels (not unclamped persisted offsets).
    const v=d.real?d.current.find(v=>realLayoutNodes.has(v.n)):d.current[0];
    if(!v){cancelDrag();queueLayout();return;}
    cfg.offsets[d.id]={x:v.x*v.scale.x+d.dx,y:v.y*v.scale.y+d.dy};rootState();save();
    cancelDrag();queueLayout();
  }
  function cancelDrag() {
    if(!drag)return;
    const d=drag;drag=null;
    for(const [ev,fn] of [['pointermove',dragMove],['pointerup',dragEnd],['pointercancel',dragEnd],['lostpointercapture',dragEnd]])d.btn.removeEventListener(ev,fn);
    try{if(d.btn.hasPointerCapture(d.pointerId))d.btn.releasePointerCapture(d.pointerId);}catch(_){}
  }
  function resetLayout() {
    cancelDrag();cancelChatResize();cfg.chatSize=null;cfg.offsets={};cfg.hideInventory=false;cfg.collapseBags=false;cfg.hideChat=false;save();
    if(game){applyState();queueLayout();}
  }

  // Automatic native viewport expansion. CSS only changes the containing geometry.
  // The native resize handler must actually allocate a larger canvas and maintain
  // its coordinate scale. Otherwise the entire attempt is reverted.
  function toggleNativeMapDiagnostic(){
    if(!active||itemPointerDown)return;
    nativeMapDiagnostic=!nativeMapDiagnostic;
    if(nativeMapDiagnostic){
      rollbackMap('TEST: natywna mapa (tymczasowo)',true);
      queueLayout();
    }else{
      mapStatus='Przygotowywanie pełnej mapy…';
      scheduleFullMap(100);renderMenu();
    }
  }
  function rollbackMap(message,notifyNative) {
    restoreDropGeometry();setDropGuard(null);
    clearTimeout(mapTimer);clearTimeout(mapStartTimer);mapTimer=mapStartTimer=0;
    const state=mapState;mapState=null;mapBusy=false;mapStatus=message;
    if(state){
      state.layer.removeAttribute('data-to-map-expand');
      for(const key of ['--to-map-x','--to-map-y','--to-map-w','--to-map-h'])state.layer.style.removeProperty(key);
      if(notifyNative){mapBusy=true;window.dispatchEvent(new Event('resize'));mapBusy=false;}
    }
    renderMenu();
  }
  function scheduleFullMap(delay=350,reset=true){
    if(!active||nativeMapDiagnostic||dragViewportPaused)return;
    if(itemPointerDown){pendingMapResize=true;return;}
    if(reset)mapRetries=0;
    clearTimeout(mapStartTimer);
    mapStartTimer=setTimeout(()=>{mapStartTimer=0;tryExpandMap();},delay);
  }
  function retryFullMap(message){
    mapStatus=message;renderMenu();
    // The engine can initialize after DOM ready; limit retries, never poll forever.
    if(active&&mapRetries<5){mapRetries++;scheduleFullMap(250*mapRetries,false);}
  }
  function onResize() {
    if(itemPointerDown){pendingMapResize=true;return;}
    if(nativeMapDiagnostic){queueLayout();return;}
    if(mapBusy){queueLayout();return;}
    if(mapState){
      const r=mapState.layer.getBoundingClientRect(),g=screenBox();
      if(Math.abs(r.left-g.left)<3&&Math.abs(r.top-g.top)<3&&Math.abs(r.right-g.right)<3&&Math.abs(r.bottom-g.bottom)<3){queueLayout();return;}
      rollbackMap('Dostosowywanie mapy do okna…',true);
    }
    if(active)scheduleFullMap(200);
    queueLayout();
  }
  function tryExpandMap() {
    if(!active||mapBusy||mapState||nativeMapDiagnostic||dragViewportPaused)return;
    if(itemPointerDown){pendingMapResize=true;return;}
    const canvas=game.querySelector('#GAME_CANVAS'),layer=canvas?.closest('.game-layer'),parent=layer?.offsetParent;
    const fail=msg=>retryFullMap(msg);
    let engine;try{engine=page.Engine;}catch(_){return fail('Brak dostępu do silnika NI.');}
    if(!canvas||!layer||!parent||!engine||typeof engine.getCanvasViewSize!=='function')return fail('Brak zgodnego mechanizmu NI – pozostawiono natywną mapę.');
    const pos=getComputedStyle(layer).position;
    const r=canvas.getBoundingClientRect(),l=layer.getBoundingClientRect(),p=parent.getBoundingClientRect(),g=screenBox();
    if(!['absolute','fixed'].includes(pos)||pos==='fixed'||r.width<100||r.height<100||
       Math.abs(r.width-l.width)>3||Math.abs(r.height-l.height)>3||Math.abs(r.left-l.left)>3||Math.abs(r.top-l.top)>3)return fail('Układ mapy ma inną geometrię. Nie zmieniono rozdzielczości.');
    const sx=p.width/(parent.offsetWidth||p.width),sy=p.height/(parent.offsetHeight||p.height);
    if(!sx||!sy||g.right-g.left<r.width-2||g.bottom-g.top<r.height-2)return fail('Brak bezpiecznej przestrzeni na większą mapę.');
    if((g.right-g.left)*(g.bottom-g.top)<r.width*r.height*1.03){mapStatus='Pełna mapa aktywna';renderMenu();return;}
    const before={w:canvas.width,h:canvas.height,ratioX:canvas.width/r.width,ratioY:canvas.height/r.height,rect:r,layerRect:l,parentRect:p,
      parent,scaleX:sx,scaleY:sy,clientLeft:parent.clientLeft,clientTop:parent.clientTop};
    mapState={canvas,layer,before,ready:false};mapBusy=true;mapStatus='Sprawdzanie natywnej rozdzielczości…';renderMenu();
    layer.style.setProperty('--to-map-x',(g.left-p.left)/sx-parent.clientLeft+'px');
    layer.style.setProperty('--to-map-y',(g.top-p.top)/sy-parent.clientTop+'px');
    layer.style.setProperty('--to-map-w',(g.right-g.left)/sx+'px');
    layer.style.setProperty('--to-map-h',(g.bottom-g.top)/sy+'px');
    layer.setAttribute('data-to-map-expand','');
    window.dispatchEvent(new Event('resize'));
    mapTimer=setTimeout(()=>{
      if(!mapState||mapState.canvas!==canvas)return;
      const a=canvas.getBoundingClientRect(),ll=layer.getBoundingClientRect();
      let view=null;try{view=engine.getCanvasViewSize();}catch(_){}
      const grew=a.width*a.height>r.width*r.height*1.03&&canvas.width*canvas.height>before.w*before.h*1.03;
      const scaleOk=Math.abs(canvas.width/a.width/before.ratioX-1)<.025&&Math.abs(canvas.height/a.height/before.ratioY-1)<.025;
      const screen=screenBox();
      const stillSameScreen=Math.abs(g.right-screen.right)<3&&Math.abs(g.bottom-screen.bottom)<3&&Math.abs(g.left-screen.left)<3&&Math.abs(g.top-screen.top)<3;
      const fit=Math.abs(a.width-ll.width)<3&&Math.abs(a.height-ll.height)<3&&Math.abs(a.left-ll.left)<3&&Math.abs(a.top-ll.top)<3;
      if(!stillSameScreen){rollbackMap('Dostosowywanie mapy do okna…',true);scheduleFullMap(200);queueLayout();return;}
      if(!canvas.isConnected||!view||!grew||!scaleOk||!fit){rollbackMap('Silnik nie powiększył mapy poprawnie. Przywrócono oryginał.',true);queueLayout();return;}
      mapState.ready=true;mapBusy=false;mapStatus='Pełna mapa aktywna';renderMenu();queueLayout();
    },900);
  }
  if(document.documentElement)boot();else {const early=new MutationObserver(()=>{if(document.documentElement){early.disconnect();boot();}});early.observe(document,{childList:true});}
})();

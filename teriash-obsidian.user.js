// ==UserScript==
// @name         Teriash Obsidian
// @namespace    teriash.themes.obsidian
// @version      0.1.2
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

  const VERSION = '0.1.2';
  const KEY = 'obsidian-settings-01';
  const GAME = '.game-window-positioner';
  const STYLE_ID = 'teriash-obsidian-style';
  const ROOT_ID = 'teriash-obsidian-controls';
  if (document.getElementById(STYLE_ID)) return;

  // Use native objects, sprites, game state, and click handlers, never clones.
  // No network requests, no canvas drawing hooks and no continuous scanning.
  const WIDGETS = ':is(.positioner.top,.positioner.bottom,.main-buttons-container,.top-buttons,.right-buttons,.left-buttons) :is(.widget-button,.button,button,[role="button"])';
  const INVENTORY = '.inventory_wrapper,.inventory-wrapper,.inventory-grid,.bags-navigation,.inventory-grid-bg,.bags-navigation-bg,.bag-slot-wrapper';
  const GROUPS = [
    {id:'profile', label:'Profil / lokacja', selector:'.interface-layer .positioner.top .hud-container', dy:12},
    {id:'minimap', label:'Minimapa', selector:'.interface-layer .mini-map', dx:-10,dy:8},
    {id:'action', label:'Życie / skróty', selector:'.bottom-panel-of-bottom-positioner', dy:-25},
    {id:'chat', label:'Czat', selector:'.new-chat-window, .chat-input-wrapper', multiple:true, dx:10,dy:0},
    {id:'inventory', label:'Torby / ekwipunek', selector:INVENTORY, multiple:true,dx:-10,dy:5},
    {id:'equipment', label:'Wyposażenie', selector:'.interface-element-equipment, .interface-element-equipment-with-additional-bag', dx:-10,dy:5},
    {id:'character', label:'Statystyki postaci', selector:'.character_wrapper .stats-wrapper,.main-column .stats-wrapper', dx:-10,dy:5},
    {id:'widgets-top-left', label:'Widgety ↖', selector:WIDGETS, multiple:true, corner:'tl', dx:10,dy:10},
    {id:'widgets-top-right', label:'Widgety ↗', selector:WIDGETS, multiple:true, corner:'tr', dx:-10,dy:10},
    {id:'widgets-bottom-left', label:'Widgety ↙', selector:WIDGETS, multiple:true, corner:'bl', dx:10,dy:-12},
    {id:'widgets-bottom-right', label:'Widgety ↘', selector:WIDGETS, multiple:true, corner:'br', dx:-10,dy:-12},
  ];
  const GROUP_SELECTOR = [...new Set(GROUPS.map(g=>g.selector))].join(',');
  const ACTION_PARTS = '.hp-indicator-wrapper,.hp-indicator,.exp-bar-wrapper,.bottom-panel-pointer-bg,.slots,.skill-usable-slots,.lagmeter,.battle-bars-wrapper';
  const NOT_HUD = '.border-window,.loot-window,.shop-wrapper,.tip-wrapper,.dialogue-window,.popup-menu';
  const defaults = {enabled:true,opacity:86,edit:false,offsets:{},hideInventory:false,hideChat:false,showLauncher:true,chatSize:null};
  const page = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
  let cfg = readSettings(), editing = false, game = null, gameCanvas = null, active = false;
  let mapState = null, mapBusy = false, mapTimer = 0, mapStartTimer = 0, mapRetries = 0, mapStatus = 'Przygotowywanie pełnej mapy…';
  let raf = 0, drag = null, chatResize = null, chatFrame = 0, groups = new Map(), observer = null, sizeObserver = null;
  let host = null, shadow = null, controls = null, handleLayer = null, resizeHandle = null, menuOpen = false;
  const sizedChatNodes=new Set();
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
html.to-active .game-window-positioner .layer.interface-layer :is(.positioner.top > .bg,.positioner.top > .content > .bg,.positioner.bottom > .bg,.positioner.bottom > .content > .bg,.positioner.left > .bg,.positioner.left > .content > .bg,.positioner.right > .bg,.positioner.right > .content > .bg):empty,
html.to-active .game-window-positioner [data-to-decor="tray"]:empty {pointer-events:none!important;}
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

/* Bag grid stays native 33px cadence. Item rarity, quantities and bag artwork unchanged. */
html.to-active .game-window-positioner :is(.inventory_wrapper,.inventory-wrapper) {
  background:var(--to-surface)!important;border-image:none!important;border-color:transparent!important;
  border-radius:6px;box-shadow:var(--to-line),var(--to-shadow)!important;
}
html.to-active .game-window-positioner :is(.inventory_wrapper,.inventory-wrapper) .inventory-grid-bg,
html.to-active .game-window-positioner .inventory-grid.interface-element-item-slot-grid-stretch {
  background:linear-gradient(to right,#46484b60 1px,transparent 1px),linear-gradient(to bottom,#46484b60 1px,transparent 1px),#111316!important;
  background-size:33px 33px!important;
}
html.to-active .game-window-positioner :is(.inventory-grid,.inventory_wrapper,.inventory-wrapper) :is(.interface-element-one-item-slot,.interface-element-one-item-slot-2,.interface-element-one-black-tile,.interface-element-one-gray-tile):not(:is(.item,.bags-navigation,.bag-slot-wrapper) *) {
  background:#14161a!important;box-shadow:inset 0 0 0 1px #50525980!important;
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
html.to-active .game-window-positioner [data-to-moved] {translate:var(--to-x,0px) calc(var(--to-y,0px) + var(--to-chat-anchor-y,0px))!important;}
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
html.to-active .game-window-positioner .main-column .inventory-grid-bg:not(:is(.bags-navigation,.bag-slot-wrapper,.eq-slot,.item) *) {
  background:linear-gradient(to right,#46484b60 1px,transparent 1px),linear-gradient(to bottom,#46484b60 1px,transparent 1px),#111316!important;
  background-size:33px 33px!important;
}
/* Hit testing: the original map receives clicks in empty HUD areas. Keep
   actual controls and complete usable windows interactive; no synthetic clicks. */
html.to-active .game-window-positioner :is(.positioner.top,.positioner.bottom,.positioner.left,.positioner.right),
html.to-active .game-window-positioner :is(.positioner.top,.positioner.bottom,.positioner.left,.positioner.right) > :is(.content,.background,.bg,.border),
html.to-active .game-window-positioner :is(.main-column,.chat-layer,.inventory_wrapper,.inventory-wrapper,.character_wrapper,.bottom-panel-of-bottom-positioner,.main-buttons-container,.top-buttons,.right-buttons,.left-buttons),
html.to-active .game-window-positioner .main-column > :is(.content,.background,.bg,.border),
html.to-active .game-window-positioner .main-column > .content > :is(.background,.bg,.border),
html.to-active .game-window-positioner :is(.positioner.top,.positioner.bottom) > .content > :is(.background,.bg,.border),
html.to-active .game-window-positioner :is(.bottom-panel-graphic,.inventory-grid-bg:empty,.bags-navigation-bg:empty,[data-to-decor="tray"],[data-to-pass]),
html.to-active .game-window-positioner .interface-layer :is(.positioner.top,.positioner.bottom,.positioner.left,.positioner.right) > .content > .border:empty {
  pointer-events:none!important;
}
/* The HUD's actual controls, not their full-width/full-height containers. */
html.to-active .game-window-positioner :is(.positioner,.main-column,.chat-layer) :where(
  .hud-container,.mini-map,.mini-map-controller,.new-chat-window,.chat-input-wrapper,
  .inventory-grid,.bags-navigation,.bag-slot-wrapper,.eq-slot,.equipment-wrapper-outline,.stats-wrapper,
  .widget-button,.button,.btn,.usable-slot,.skill-usable-slot,.hp-indicator,.hp-indicator-wrapper,
  .exp-progress,.pointer-exp,.pointer-ttl,.lagmeter,.battle-bar,.item,.slot,.buff,
  .border-window,.loot-window,.shop-wrapper,.popup-menu,.dialogue-window,.scrollbar-wrapper,
  .menu-item,.card-button-test,.chat-channel-card,.magic-input-wrapper,.control-wrapper,
  [tip-id],[data-tip-type],[role="button"],button,input,textarea,select,a,[contenteditable="true"]
) {pointer-events:auto!important;}
html.to-active .game-window-positioner [data-to-panel="inventory"]:is(.inventory-grid,.bags-navigation,.bag-slot-wrapper) {pointer-events:auto!important;}
/* Restore native hit targets even if a third-party widget is nested in an
   otherwise transparent sidebar. Do not make the entire sidebar clickable. */
html.to-active .game-window-positioner .main-column :is([class*="lootlog"],[id*="lootlog"],[class*="timer"],[id*="timer"]) :where(button,input,select,a,[role="button"],.menu-item) {pointer-events:auto!important;}
/* A resizable chat retains its bottom edge and native controls. */
html.to-active .game-window-positioner [data-to-chat-size] {
  box-sizing:border-box!important;width:var(--to-chat-w)!important;max-width:none!important;min-width:0!important;
}
html.to-active .game-window-positioner [data-to-chat-size="window"],
html.to-active .game-window-positioner [data-to-chat-size="viewport"] {
  height:var(--to-chat-h)!important;max-height:none!important;min-height:0!important;
}
html.to-active .game-window-positioner [data-to-chat-size="window"]:not([data-to-moved]) {
  translate:0 var(--to-chat-anchor-y,0px)!important;
}
html.to-active .game-window-positioner [data-to-chat-size="input"]:not([data-to-moved]) {
  translate:0 var(--to-chat-anchor-y,0px)!important;
}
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
`;

  function boot() {
    if (document.getElementById(STYLE_ID)) return;
    const style=document.createElement('style');style.id=STYLE_ID;style.textContent=css;
    (document.head||document.documentElement).append(style);
    // Bootstrap and handle game-root replacement; no observer on chat text or attributes.
    const tree=new MutationObserver(records=>{
      if (!game?.isConnected || !gameCanvas?.isConnected) {
        const found=findGame();if(found!==game) bindGame(found);else if(found){if(mapState)rollbackMap('Odtwarzanie pełnej mapy…',false);gameCanvas=found.querySelector('#GAME_CANVAS');scheduleFullMap();queueLayout();}
      } else if (records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&n.matches?.(GAME)))) {
        const found=findGame();if(found!==game)bindGame(found);
      }
    });
    tree.observe(document.body||document.documentElement,{childList:true,subtree:true});
    const conflict=new MutationObserver(()=>{if(game) applyState();});
    conflict.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
    window.addEventListener('resize',onResize,{passive:true});
    window.addEventListener('pageshow',()=>{if(game){queueLayout();if(!mapState)scheduleFullMap();}});
    try {
      GM_registerMenuCommand('Obsidian – ustawienia',()=>{if(game){menuOpen=true;renderMenu();}});
      GM_registerMenuCommand('Obsidian – włącz / wyłącz',()=>{cfg.enabled=!cfg.enabled;save();applyState();});
      GM_registerMenuCommand('Obsidian – przywróć układ',resetLayout);
    } catch (_) {}
    bindGame(findGame());
  }
  function findGame() {
    const canvas=document.getElementById('GAME_CANVAS');
    return canvas?.closest(GAME)||null;
  }
  function owns(node) {return node instanceof Element&&game?.contains(node)&&!node.closest(NOT_HUD);}
  function bindGame(next) {
    if (next===game) return;
    rollbackMap('Natywny rozmiar mapy',false);
    cancelDrag();cancelChatResize(); observer?.disconnect();sizeObserver?.disconnect();
    clearGroups();host?.remove();host=shadow=controls=handleLayer=resizeHandle=null;game=next;gameCanvas=game?.querySelector('#GAME_CANVAS')||null;
    active=false; document.documentElement.classList.remove('to-active','to-hide-inv','to-hide-chat');
    if (!game)return;
    makeControls();
    observer=new MutationObserver(records=>{
      if(!active)return;
      // Child changes matter only when a HUD root is added/removed. Chat messages,
      // item counters, tooltip text and class flips never trigger geometry scans.
      for(const r of records) for(const n of [...r.addedNodes,...r.removedNodes]){
        if(n.nodeType!==1)continue;
        if(r.target.closest?.('[data-to-panel="inventory"]')&&n.matches('.bag-slot-wrapper,.item,.inventory-grid-bg,.bags-navigation-bg'))continue;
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
    if(!game)return;
    const html=document.documentElement;
    const conflict=html.classList.contains('tg-v2');
    const on=!!cfg.enabled&&!conflict;
    if(active!==on) {
      active=on;
      if(!active){cancelDrag();cancelChatResize();editing=false;rollbackMap('Motyw wyłączony',true);clearGroups();}
      else {queueLayout();scheduleFullMap();}
    }
    // Avoid class writes when unchanged, including our own conflict observer.
    for(const [name,on] of [['to-active',active],['to-hide-inv',active&&cfg.hideInventory],['to-hide-chat',active&&cfg.hideChat]]){
      if(html.classList.contains(name)!==on)html.classList.toggle(name,on);
    }
    const alpha=String(cfg.opacity/100);
    if(html.style.getPropertyValue('--to-alpha')!==alpha)html.style.setProperty('--to-alpha',alpha);
    if(host)host.hidden=!active&&!cfg.showLauncher&&!menuOpen;
    renderMenu();
  }
  function queueLayout() {
    if(!active||raf)return;
    raf=requestAnimationFrame(()=>{raf=0;if(active&&!drag&&!chatResize)syncLayout();});
  }
  function clearNode(n) {
    n.removeAttribute('data-to-panel');n.removeAttribute('data-to-moved');
    n.style.removeProperty('--to-x');n.style.removeProperty('--to-y');
  }
  function clearGroups() {
    clearChatSize();if(resizeHandle)resizeHandle.hidden=true;
    for(const list of groups.values())for(const n of list)clearNode(n);
    groups.clear();
    game?.querySelectorAll('[data-to-unclip],[data-to-decor],[data-to-pass]').forEach(n=>{
      n.removeAttribute('data-to-unclip');n.removeAttribute('data-to-decor');n.removeAttribute('data-to-pass');
    });
    sizeObserver?.disconnect();syncLayout.observed=false;
    handleLayer?.replaceChildren();
  }
  function visible(n) {
    if(!n.isConnected||!n.getClientRects().length)return false;
    const r=n.getBoundingClientRect(),s=getComputedStyle(n);
    return r.width>5&&r.height>5&&s.display!=='none'&&s.visibility!=='hidden';
  }
  function bounds(nodes) {
    const measured=[];
    for(const n of nodes){
      if(!visible(n)){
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
  function moveGroup(nodes, offset) {
    for(const n of nodes){
      const scale=scaleOf(n);
      // Do not override a native individual translate property.
      const nativeTranslate=getComputedStyle(n).translate;
      if(!scale||(!n.hasAttribute('data-to-moved')&&!n.hasAttribute('data-to-chat-size')&&!isZeroTranslate(nativeTranslate)))continue;
      if(Math.abs(offset.x)<.01&&Math.abs(offset.y)<.01)continue;
      n.style.setProperty('--to-x',offset.x/scale.x+'px');
      n.style.setProperty('--to-y',offset.y/scale.y+'px');
      n.setAttribute('data-to-moved','');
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
    const foreign='.interface-element-equipment,.interface-element-equipment-with-additional-bag,.stats-wrapper,.new-chat-window,.chat-input-wrapper,.mini-map,.border-window';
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
        const parts=[...root.querySelectorAll('.inventory-grid,.inventory-grid-bg,.bags-navigation,.bags-navigation-bg,.bag-slot-wrapper')].filter(visible);
        const b=bounds(parts);
        if(b&&r.height>b.bottom-b.top+100)continue;
      }
      if(!selected.includes(root))selected.push(root);
    }
    return selected.filter(n=>!selected.some(m=>m!==n&&m.contains(n)));
  }
  function clearChatSize(){
    for(const n of sizedChatNodes){
      n.removeAttribute('data-to-chat-size');
      for(const key of ['--to-chat-w','--to-chat-h','--to-chat-anchor-y'])n.style.removeProperty(key);
    }
    sizedChatNodes.clear();
  }
  function markChat(n,kind,w,h){
    const scale=scaleOf(n);if(!scale)return;
    sizedChatNodes.add(n);n.setAttribute('data-to-chat-size',kind);
    n.style.setProperty('--to-chat-w',Math.max(1,w/scale.x)+'px');
    if(h!=null)n.style.setProperty('--to-chat-h',Math.max(1,h/scale.y)+'px');
  }
  function chatLimits(w,h,g){
    return {width:Math.round(Math.min(Math.max(180,w),Math.max(80,g.right-g.left-16))),
      height:Math.round(Math.min(Math.max(110,h),Math.max(60,g.bottom-g.top-84)))};
  }
  function applyChatSize(nodes){
    if(!cfg.chatSize)return;
    const pane=nodes.find(n=>n.matches('.new-chat-window')&&visible(n));
    if(!pane)return;
    const r=pane.getBoundingClientRect(),size=chatLimits(cfg.chatSize.width,cfg.chatSize.height,screenBox());
    const dx=size.width-r.width,dy=size.height-r.height;
    // Capture only substantial native scroll viewports, never message rows.
    const viewports=[...pane.querySelectorAll('.scroll-wrapper,.chat-message-wrapper,.chat-messages,.chat-messages-wrapper,.messages-wrapper')].filter(n=>{
      const a=n.getBoundingClientRect();return visible(n)&&a.height>r.height*.45&&a.width>r.width*.55&&a.height<=r.height+3;
    }).map(n=>({n,r:n.getBoundingClientRect()}));
    const inputs=[...new Set([...nodes.filter(n=>n.matches('.chat-input-wrapper')),...pane.querySelectorAll('.chat-input-wrapper')])].filter(visible).map(n=>({n,r:n.getBoundingClientRect()}));
    markChat(pane,'window',size.width,size.height);
    // Native flex/percent dimensions can already react. Only correct viewports
    // whose dimensions did not follow the resized chat naturally.
    for(const {n,r:a} of viewports){
      const b=n.getBoundingClientRect();
      if(Math.abs(b.width-(a.width+dx))>2||Math.abs(b.height-(a.height+dy))>2)markChat(n,'viewport',a.width+dx,a.height+dy);
    }
    for(const {n,r:a} of inputs){
      const b=n.getBoundingClientRect();if(Math.abs(b.width-(a.width+dx))>2)markChat(n,'input',a.width+dx,null);
      const sc=scaleOf(n),now=n.getBoundingClientRect();
      const targetBottom=a.bottom+(pane.contains(n)?dy:0);
      if(sc&&Math.abs(targetBottom-now.bottom)>1){
        markChat(n,'input',a.width+dx,null);
        n.style.setProperty('--to-chat-anchor-y',(targetBottom-now.bottom)/sc.y+'px');
      }
    }
    const sc=scaleOf(pane),now=pane.getBoundingClientRect();
    if(sc)pane.style.setProperty('--to-chat-anchor-y',(r.bottom-now.bottom)/sc.y+'px');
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
    chatResize={pointerId:e.pointerId,x:e.clientX,y:e.clientY,width:r.width,height:r.height};
    resizeHandle.setPointerCapture(e.pointerId);
  }
  function moveChatResize(e){
    if(!chatResize||e.pointerId!==chatResize.pointerId)return;
    e.preventDefault();e.stopPropagation();
    const d=chatResize;cfg.chatSize=chatLimits(d.width+e.clientX-d.x,d.height-e.clientY+d.y,screenBox());
    if(!chatFrame)chatFrame=requestAnimationFrame(()=>{chatFrame=0;if(chatResize&&active)syncLayout();});
  }
  function finishChatResize(e){
    if(!chatResize||e.pointerId!==chatResize.pointerId)return;
    e.stopPropagation();cancelChatResize();save();queueLayout();
  }
  function cancelChatResize(){
    if(chatFrame){cancelAnimationFrame(chatFrame);chatFrame=0;}
    if(!chatResize)return;
    const d=chatResize;chatResize=null;
    try{if(resizeHandle?.hasPointerCapture(d.pointerId))resizeHandle.releasePointerCapture(d.pointerId);}catch(_){}
  }
  function syncLayout() {
    if(!game||!active)return;
    clearChatSize();
    const oldNodes=[...groups.values()].flat();
    for(const n of oldNodes){n.removeAttribute('data-to-moved');n.style.removeProperty('--to-x');n.style.removeProperty('--to-y');}
    game.querySelectorAll('[data-to-unclip]').forEach(n=>n.removeAttribute('data-to-unclip'));
    const next=new Map(),claimed=[],cache=new Map();
    for(const def of GROUPS) {
      if(!cache.has(def.selector))cache.set(def.selector,[...game.querySelectorAll(def.selector)].filter(owns));
      let candidates=cache.get(def.selector);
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
      if(def.id==='chat')applyChatSize(candidates);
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
    markPassThrough();positionLauncher();
    showHandles();positionChatResize();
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
<label>Ukryj czat <input id="chat" type="checkbox"></label>
<div class="status sep" id="mapstatus"></div>
<small>Złap prawy górny narożnik czatu, aby zmienić jego rozmiar.</small>
<button id="reset-chat">Przywróć rozmiar czatu</button>
<label class="sep">Ikona ustawień <input id="launcher" type="checkbox"></label>
<small id="status"></small>
</section>
<div id="handles"></div>
<button class="resize-chat" id="resize-chat" hidden title="Zmień szerokość i wysokość czatu" aria-label="Zmień rozmiar czatu">↗</button>`;
    (document.body||document.documentElement).append(host);
    controls=shadow.getElementById('menu');handleLayer=shadow.getElementById('handles');resizeHandle=shadow.getElementById('resize-chat');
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
    el('chat').addEventListener('change',e=>{cancelChatResize();cfg.hideChat=e.target.checked;save();applyState();queueLayout();});
    el('launcher').addEventListener('change',e=>{cfg.showLauncher=e.target.checked;save();renderMenu();});
    el('reset-chat').addEventListener('click',()=>{cancelChatResize();cfg.chatSize=null;save();queueLayout();});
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
    el('inv').checked=cfg.hideInventory;el('chat').checked=cfg.hideChat;el('launcher').checked=cfg.showLauncher;
    for(const id of ['opacity','edit','reset','inv','chat','reset-chat'])el(id).disabled=!active;
    el('edit').textContent=editing?'Zakończ przesuwanie':'Przesuwaj panele';
    el('mapstatus').textContent=mapStatus;
    el('status').textContent=document.documentElement.classList.contains('tg-v2')?'Wyłącz Galaxy, aby uruchomić Obsidian.':!active?'Motyw wyłączony.':editing?'Przeciągnij uchwyty nad panelami.':'Układ zapisywany lokalnie. Ukrywanie paneli nie zmienia danych gry.';
  }
  function showHandles() {
    if(!handleLayer||drag||chatResize)return;
    handleLayer.replaceChildren();
    if(!editing||!active)return;
    for(const def of GROUPS){
      const nodes=groups.get(def.id),b=nodes&&bounds(nodes);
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
    if(!active||!editing||e.button!==0||drag||chatResize)return;
    const nodes=groups.get(def.id),b=nodes&&bounds(nodes);
    if(!b)return;
    e.preventDefault();e.stopPropagation();
    const base=cfg.offsets[def.id]||{x:def.dx||0,y:def.dy||0};
    const current=nodes.map(n=>({n,x:parseFloat(n.style.getPropertyValue('--to-x'))||0,y:parseFloat(n.style.getPropertyValue('--to-y'))||0,scale:scaleOf(n)}));
    if(current.some(v=>!v.scale||(!v.n.hasAttribute('data-to-moved')&&!v.n.hasAttribute('data-to-chat-size')&&!isZeroTranslate(getComputedStyle(v.n).translate))))return;
    drag={id:def.id,btn,b,startX:e.clientX,startY:e.clientY,base,current,dx:0,dy:0,pointerId:e.pointerId};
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
      n.style.setProperty('--to-x',x+delta.x/scale.x+'px');n.style.setProperty('--to-y',y+delta.y/scale.y+'px');n.setAttribute('data-to-moved','');
      for(let p=n.parentElement;p&&p!==game;p=p.parentElement)if(p.matches('.positioner,.positioner > .content,.main-column,.main-column > .content,.interface-layer,.chat-layer,.inventory_wrapper,.inventory-wrapper,.character_wrapper'))p.setAttribute('data-to-unclip','');
    }
    d.btn.style.transform=`translate(calc(-50% + ${d.dx}px),${d.dy}px)`;
  }
  function dragEnd(e) {
    if(!drag||e.pointerId!==drag.pointerId)return;
    e.stopPropagation();
    const d=drag;
    // Store actual translated screen pixels (not unclamped persisted offsets).
    const v=d.current[0];
    cfg.offsets[d.id]={x:v.x*v.scale.x+d.dx,y:v.y*v.scale.y+d.dy};save();
    cancelDrag();queueLayout();
  }
  function cancelDrag() {
    if(!drag)return;
    const d=drag;drag=null;
    for(const [ev,fn] of [['pointermove',dragMove],['pointerup',dragEnd],['pointercancel',dragEnd],['lostpointercapture',dragEnd]])d.btn.removeEventListener(ev,fn);
    try{if(d.btn.hasPointerCapture(d.pointerId))d.btn.releasePointerCapture(d.pointerId);}catch(_){}
  }
  function resetLayout() {
    cancelDrag();cancelChatResize();cfg.chatSize=null;cfg.offsets={};cfg.hideInventory=false;cfg.hideChat=false;save();
    if(game){applyState();queueLayout();}
  }

  // Automatic native viewport expansion. CSS only changes the containing geometry.
  // The native resize handler must actually allocate a larger canvas and maintain
  // its coordinate scale. Otherwise the entire attempt is reverted.
  function rollbackMap(message,notifyNative) {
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
    if(!active)return;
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
    if(!active||mapBusy||mapState)return;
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
    const before={w:canvas.width,h:canvas.height,ratioX:canvas.width/r.width,ratioY:canvas.height/r.height,rect:r};
    mapState={canvas,layer,before};mapBusy=true;mapStatus='Sprawdzanie natywnej rozdzielczości…';renderMenu();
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
      mapBusy=false;mapStatus='Pełna mapa aktywna';renderMenu();queueLayout();
    },900);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();

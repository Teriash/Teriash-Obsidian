// ==UserScript==
// @name         Teriash Obsidian
// @namespace    teriash.themes.obsidian
// @version      0.2.21
// @description  Niezalezny motyw NI: grafitowe plynne panele, przezroczyste belki, edytor ukladu.
// @author       Teriash
// @homepageURL  https://github.com/Teriash/Teriash-Obsidian
// @updateURL    https://raw.githubusercontent.com/Teriash/Teriash-Obsidian/main/teriash-obsidian.user.js
// @downloadURL  https://raw.githubusercontent.com/Teriash/Teriash-Obsidian/main/teriash-obsidian.user.js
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

  const VERSION = '0.2.21';
  const KEY = 'obsidian-settings-01';
  const CAMERA_PROFILE_KEY = 'obsidian-camera-profile-01';
  const GAME = '.game-window-positioner';
  const STYLE_ID = 'teriash-obsidian-style';
  const ROOT_ID = 'teriash-obsidian-controls';
  const BAG_HOST_ID = 'teriash-obsidian-bag-control';
  if (document.getElementById(STYLE_ID)) return;

  // Use native objects, sprites, game state, and click handlers, never clones.
  // No network requests, no canvas drawing hooks and no continuous scanning.
  const WIDGETS = ':is(.positioner.top,.positioner.bottom,.main-buttons-container,.top-buttons,.right-buttons,.left-buttons,.bottom-buttons) :is(.widget-button,.button,button,[role="button"])';
  const INVENTORY = '.inventory_wrapper,.inventory-wrapper,.inventory-grid,.bags-navigation,.inventory-grid-bg,.bags-navigation-bg,.bag-slot-wrapper,.inventory_wrapper .scroll-pane,.inventory-wrapper .scroll-pane';
  const EQUIPMENT = '.equipment-wrapper,.equipment-wrapper-outline,.interface-element-equipment,.interface-element-equipment-with-additional-bag';
  const STATS = '.character_wrapper .stats-wrapper,.main-column .stats-wrapper,.positioner.right .stats-wrapper';
  const GROUPS = [
    {id:'core', label:'Obsidian Core', selector:'.interface-layer .positioner.top .hud-container,.bottom-panel-of-bottom-positioner',multiple:true},
    {id:'profile', label:'Profil / lokacja', selector:'.interface-layer .positioner.top .hud-container', dy:12},
    {id:'minimap', label:'Minimapa', selector:'.interface-layer .mini-map', dx:-10,dy:8},
    {id:'action', label:'Życie / skróty', selector:'.bottom-panel-of-bottom-positioner', dy:-25},
    {id:'chat', label:'Czat', selector:'.new-chat-window, .chat-input-wrapper', multiple:true, dx:10,dy:0},
    {id:'equipment', label:'Wyposażenie', selector:EQUIPMENT, multiple:true,dx:0,dy:0},
    {id:'stats', label:'Statystyki', selector:STATS, multiple:true,dx:0,dy:0},
    {id:'inventory', label:'Torby / przedmioty', selector:INVENTORY, multiple:true,dx:0,dy:0},
    {id:'widgets-top-left', label:'Widgety ↖', selector:WIDGETS, multiple:true, corner:'tl', dx:10,dy:10},
    {id:'widgets-top-right', label:'Widgety ↗', selector:WIDGETS, multiple:true, corner:'tr', dx:-10,dy:10},
    {id:'widgets-bottom-left', label:'Widgety ↙', selector:WIDGETS, multiple:true, corner:'bl', dx:10,dy:-12},
    {id:'widgets-bottom-right', label:'Widgety ↘', selector:WIDGETS, multiple:true, corner:'br', dx:-10,dy:-12},
  ];
  const GROUP_SELECTOR = [...new Set(GROUPS.map(g=>g.selector))].join(',');
  const ACTION_PARTS = '.hp-indicator-wrapper,.hp-indicator,.exp-bar-wrapper,.bottom-panel-pointer-bg,.slots,.skill-usable-slots,.lagmeter,.battle-bars-wrapper';
  const RIDDLE_UI = '.riddle-window,.riddle-widget,.riddle-container,.captcha-window,.captcha-widget,.captcha-container,[data-to-riddle-window]';
  const NOT_HUD = '.border-window,.loot-window,.shop-wrapper,.tip-wrapper,.dialogue-window,.popup-menu,'+RIDDLE_UI;
  const SHORTCUT_ITEMS = '.usable-item-container,.bottomItem,.usable-item-container .item';
  const SHORTCUT_LIVE = '.bottomItem,.usable-item-container.item,.usable-slot.item,.skill-usable-slot.item,.usable-item-container .item,.usable-slot .item,.skill-usable-slot .item';
  const DRAG_HELPER = '.ui-draggable-dragging,.dragged-item,.drag-helper,.item-dragging,.dragging-item,.dragging.item';
  const defaults = {enabled:true,opacity:86,edit:false,offsets:{},hideInventory:false,panelLayoutVersion:1,collapseBags:false,hideChat:false,showLauncher:true,chatSize:null,coreEnabled:true,coreScale:100,dockEnabled:true,dockScale:100,dockOpacity:88,dockFolded:{},edgeCamera:true};
  const page = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
  let cfg = readSettings(), editing = false, game = null, gameCanvas = null, active = false;
  let nativeStartup=null,initialViewportPass=false,initialCameraRefresh=false;
  let mapState = null, mapBusy = false, mapTimer = 0, mapStartTimer = 0, mapProbeTimer = 0, mapRetries = 0, mapStatus = 'Przygotowywanie pełnej mapy…';
  let raf = 0, layoutTimer=0, lastLayoutAt=-Infinity, drag = null, chatResize = null, chatFrame = 0, groups = new Map(), observer = null, sizeObserver = null;
  let host = null, shadow = null, controls = null, handleLayer = null, resizeHandle = null, bagHost = null, bagToggle = null, menuOpen = false;
  const dockStates=new Map();let dockLayer=null;
  const sizedChatNodes=new Set(), alignedModuleNodes=new Set();
  let itemPointerDown=false,pendingItemLayout=false,itemUnlockTimer=0;
  let pendingMapResize=false;
  const nativeDropHooks=new WeakMap();
  let chatLayout=null, booted=false, chatRefresh=false, chatStyleObserver=null,rightStyleObserver=null;
  const chatInline=new Map(),rightInline=new Map();
  const chatHitSurfaces=new WeakSet(),chatMapClickHooks=new WeakMap();
  function readSettings() {
    let v={};
    try { v = GM_getValue(KEY,{}) || {}; } catch (_) {}
    if (typeof v !== 'object') v={};
    const out = {...defaults,...v,edit:false,offsets:{}};
    out.opacity = Math.max(50,Math.min(96,Number(out.opacity)||86));
    out.coreEnabled=v.coreEnabled!==false;out.coreScale=coreScaleSetting(v.coreScale??100);
    out.edgeCamera=v.edgeCamera!==false;
    out.dockEnabled=v.dockEnabled!==false;out.dockScale=dockScaleSetting(v.dockScale??100);
    out.dockOpacity=Math.max(40,Math.min(96,Number(v.dockOpacity)||88));out.dockFolded={};
    for(const def of GROUPS)if(def.corner&&v.dockFolded?.[def.id]===true)out.dockFolded[def.id]=true;
    for (const {id} of GROUPS) {
      const o=v.offsets?.[id];
      if (o && Number.isFinite(o.x) && Number.isFinite(o.y)) out.offsets[id]={x:o.x,y:o.y};
    }
    // Before 0.2.6 equipment and stats shared one offset; in native mode
    // that offset was not applied. Split only previously enabled movement.
    if(v.panelLayoutVersion!==1){
      const native=v.inventoryModeVersion!==2||v.nativeInventory!==false;
      if(native){delete out.offsets.equipment;delete out.offsets.stats;}
      else if(out.offsets.equipment&&!out.offsets.stats)out.offsets.stats={...out.offsets.equipment};
      if(v.bagPositionVersion!==1&&native)delete out.offsets.inventory;
    }
    out.collapseBags=out.collapseBags===true;
    out.panelLayoutVersion=1;
    delete out.nativeInventory;delete out.inventoryModeVersion;delete out.bagPositionVersion;
    delete out.dragNativeViewport; // migrate obsolete 0.2.3 diagnostic option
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
html.to-active .game-window-positioner [data-to-moved] {translate:calc(var(--to-base-x,0px) + var(--to-x,0px) + var(--to-chat-anchor-x,0px)) calc(var(--to-base-y,0px) + var(--to-y,0px) + var(--to-chat-anchor-y,0px)) var(--to-base-z,0px)!important;}
html.to-active .game-window-positioner [data-to-unclip] {overflow:visible!important;}
html.to-active.to-hide-inv .game-window-positioner [data-to-panel="inventory"],
html.to-active.to-hide-inv .game-window-positioner [data-to-panel="equipment"],
html.to-active.to-hide-inv .game-window-positioner [data-to-panel="character"],
html.to-active.to-hide-inv .game-window-positioner [data-to-panel="stats"],
html.to-active.to-hide-chat .game-window-positioner [data-to-panel="chat"] {visibility:hidden!important;pointer-events:none!important;}
html.to-active.to-hide-inv .game-window-positioner :is([data-to-panel="inventory"],[data-to-panel="equipment"],[data-to-panel="stats"],[data-to-panel="character"]) *,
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
  .inventory-grid,.bags-navigation,.bag-slot-wrapper,.eq-slot,.equipment-wrapper,.equipment-wrapper-outline,.stats-wrapper,
  .widget-button,.button,.btn,.item,.slot,.item-slot,[tip-id],[data-tip-type],[role="button"],button,input,textarea,select,a
):not(:where(.ui-draggable-dragging,.dragged-item,.drag-helper,.item-dragging,.dragging-item,.dragging.item,.ui-draggable-dragging *,.dragged-item *,.drag-helper *,.item-dragging *,.dragging-item *,.dragging.item *)) {pointer-events:auto!important;}
/* 0.2.5: the chat's real history and composer rectangles receive mouse
   input even when their full-size parent layer is deliberately click-through.
   Leave the gaps outside these two panels open to the map. Only interactive
   controls and real viewports are restored; decorative overlays stay native. */
html.to-active:not(.to-hide-chat) .game-window-positioner :is(.new-chat-window,.chat-input-wrapper,.chat-layer .magic-input-wrapper),
html.to-active:not(.to-hide-chat) .game-window-positioner :is(.new-chat-window,.chat-input-wrapper,.chat-layer .magic-input-wrapper) :is(
  .chat-message-wrapper,.chat-messages,.chat-messages-wrapper,.messages-wrapper,.scroll-wrapper,.scroll-pane,
  .scrollbar-wrapper,.new-chat-message,.control-wrapper,.magic-input-wrapper,.chat-channel-card,
  .menu-card,.input-channel-item,.chat-config-wrapper,.widget-button,.button,.menu-item,
  input,textarea,button,select,a,[contenteditable="true"],[role="textbox"],[role="button"],[tip-id]
) {pointer-events:auto!important;}
/* Positioned composers can share the history's containing block. Keep their
   real text field above any overlapping message viewport without elevating
   the whole chat layer or overriding the native tooltip/window layers. */
html.to-active:not(.to-hide-chat) .game-window-positioner .new-chat-window .chat-input-wrapper {
  z-index:4!important;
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
html.to-active.to-hide-inv .game-window-positioner :is([data-to-panel="inventory"],[data-to-panel="equipment"],[data-to-panel="stats"],[data-to-panel="character"],.inventory-grid,.bags-navigation,.bag-slot-wrapper),
html.to-active.to-hide-inv .game-window-positioner :is([data-to-panel="inventory"],[data-to-panel="equipment"],[data-to-panel="stats"],[data-to-panel="character"],.inventory-grid,.bags-navigation,.bag-slot-wrapper) *,
html.to-active.to-hide-chat .game-window-positioner :is(.new-chat-window,.chat-input-wrapper),
html.to-active.to-hide-chat .game-window-positioner :is(.new-chat-window,.chat-input-wrapper) * {visibility:hidden!important;pointer-events:none!important;}
/* Default full native map; don't scale the canvas. JS revalidates native resize. */
html.to-active .game-window-positioner .game-layer[data-to-map-expand] {
  left:var(--to-map-x)!important;top:var(--to-map-y)!important;right:auto!important;bottom:auto!important;
  width:var(--to-map-w)!important;height:var(--to-map-h)!important;max-width:none!important;max-height:none!important;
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
/* Search: paint the whole native input strip, not only the input itself.
   The measured fallback also covers ranking/search rows without a standard class. */
html.to-active body :is(.border-window,.trade-window,.matchmaking-panel,.shop-wrapper) :is(.search-component,.search-wrapper,.search-input-wrapper,.search-panel,.find-input,.search-bar,.search-bar-wrapper,.search-row,.search-container):not(:is(input,textarea,[contenteditable="true"],button,a)),
html.to-active body [data-to-search-strip][data-to-search-strip] {
  background:#1b1e22 border-box!important;border-image:none!important;border-color:transparent!important;
  box-shadow:none!important;outline:none!important;
}
html.to-active body [data-to-search-strip][data-to-search-strip]:focus-within {
  background:#1b1e22 border-box!important;border-image:none!important;border-color:transparent!important;
  box-shadow:none!important;outline:none!important;
}
html.to-active body [data-to-search-backplate][data-to-search-backplate],
html.to-active body [data-to-search-backplate][data-to-search-backplate]::before,
html.to-active body [data-to-search-backplate][data-to-search-backplate]::after,
html.to-active body [data-to-search-strip][data-to-search-strip][data-to-search-decor-before]::before,
html.to-active body [data-to-search-strip][data-to-search-strip][data-to-search-decor-after]::after {
  background:transparent!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;outline:none!important;
}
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

/* NPC shop: the frame already supplies the Obsidian background.
   Avoid a second opaque rectangle overlapping the native bottom graphics. */
html.to-active body .shop-wrapper.shop-wrapper .shop-content,
html.to-active body .shop-wrapper.shop-wrapper .shop-background,
html.to-active body .border-window:has(.shop-wrapper) > .content,
html.to-active body .shop-wrapper.border-window > .content {
  background:transparent!important;box-shadow:none!important;border-image:none!important;
}
html.to-active body :is(.shop-wrapper.shop-wrapper,.border-window:has(.shop-wrapper)) :is(.bottom-wrapper,.bottom-bar-wrapper,.bottom-bar,.shop-footer,.shop-bottom-panel,.bottom-row-panel) {
  background:transparent!important;border-image:none!important;border-color:transparent!important;box-shadow:none!important;outline:none!important;
}
/* Draw the 33px native grid on the real stock area, including non-scrollable
   variants. Never paint over individual item sprites or rarity overlays. */
html.to-active body .shop-wrapper.shop-wrapper .shop-content .shop-items,
html.to-active body .shop-wrapper.shop-wrapper .shop-content .shop-items .scroll-pane:not(:has(.interface-element-item-slot-grid,.interface-element-item-slot-grid-stretch,.interface-element-one-item-slot-background-to-repeat)),
html.to-active body .shop-wrapper.shop-wrapper .shop-content :is(.interface-element-item-slot-grid,.interface-element-item-slot-grid-stretch,.interface-element-one-item-slot-background-to-repeat):not(.item,.shop-item):not(:is(.item,.shop-item) *) {
  background:linear-gradient(to right,#41454c 1px,transparent 1px),linear-gradient(to bottom,#41454c 1px,transparent 1px),#15171a!important;
  background-size:33px 33px!important;background-position:0 0!important;background-repeat:repeat!important;
}
html.to-active body .shop-wrapper.shop-wrapper .shop-content .shop-items .scroll-wrapper {background:transparent!important;}
html.to-active body .shop-wrapper.shop-wrapper .shop-content .shop-items :is(.interface-element-one-item-slot,.interface-element-one-item-slot-2,.interface-element-one-black-tile,.interface-element-one-gray-tile):empty:not(.item,.shop-item):not(:is(.item,.shop-item) *):not([tip-id],[data-tip-type],[data-item-id]) {
  background:#15171a!important;box-shadow:inset 0 0 0 1px #41454c!important;border-image:none!important;
}
/* Shop footer stacking follows the actual native branch. Only the
   positioned/flex/grid ancestors and the small native footer are raised. */
html.to-active body [data-to-shop-footer-path][data-to-shop-footer-path] {z-index:40!important;}
html.to-active body [data-to-shop-footer-leaf][data-to-shop-footer-leaf] {position:relative!important;z-index:41!important;}
html.to-active body [data-to-shop-footer-behind][data-to-shop-footer-behind]:not([data-to-shop-footer-path]) {z-index:0!important;}
html.to-active body [data-to-shop-footer-box][data-to-shop-footer-box] {
  overflow:visible!important;z-index:42!important;background:transparent!important;
  border-color:transparent!important;border-image:none!important;box-shadow:none!important;
}
/* 0.1.5 – two compact floating inventory modules. No slot dimensions,
   item sprites, colour-coded rarity or native event targets are replaced. */
html.to-active .game-window-positioner :is([data-to-panel="equipment"]:is(.interface-element-equipment,.interface-element-equipment-with-additional-bag),[data-to-panel="equipment"] :is(.interface-element-equipment,.interface-element-equipment-with-additional-bag)) {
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
html.to-active .game-window-positioner [data-to-panel="stats"].stats-wrapper {
  background:var(--to-surface)!important;border-color:transparent!important;border-radius:7px!important;
  box-shadow:0 0 0 1px #55596190,0 4px 12px #0006!important;
  color:var(--to-ink)!important;
}
html.to-active .game-window-positioner [data-to-panel="stats"].stats-wrapper :is(.header-title-wrapper,.header-title) {
  background:transparent!important;border-color:transparent!important;border-image:none!important;
  box-shadow:none!important;color:#d9dce1!important;font-size:11px!important;
}
html.to-active .game-window-positioner [data-to-panel="stats"].stats-wrapper :is(.button,.btn,.green-button):not(.disabled):not(:has(>.icon)) {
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
/* Decorative inventory layers must never steal a real item hit.
   Only verified backing nodes get this marker. Native drop receivers,
   item clip/scroll containers and item graphics stay intact. */
html.to-active body .game-window-positioner [data-to-inventory-decor-hit],
html.to-active body .game-window-positioner [data-to-inventory-decor-hit] :is(.slot,.item-slot,.interface-element-one-item-slot,.interface-element-one-item-slot-background-to-repeat):not(:has(.item)):not([tip-id]):not([data-tip-type]),
html.to-active body .game-window-positioner [data-to-inventory-decor-hit]::before,
html.to-active body .game-window-positioner [data-to-inventory-decor-hit]::after,
html.to-active body .game-window-positioner [data-to-grid-clear]::before,
html.to-active body .game-window-positioner [data-to-grid-clear]::after,
html.to-active body .game-window-positioner [data-to-grid-skin]::before,
html.to-active body .game-window-positioner [data-to-grid-skin]::after {
  pointer-events:none!important;
}
html.to-active:not(.to-hide-inv):not(.to-collapse-bags):not(.to-item-hold) body .game-window-positioner :is(.inventory_wrapper,.inventory-wrapper,.inventory-grid,[data-to-inventory-items]) .item:not(:is(.ui-draggable-dragging,.dragged-item,.drag-helper,.item-dragging,.dragging-item,.dragging.item) *):not(:is(.ui-draggable-dragging,.dragged-item,.drag-helper,.item-dragging,.dragging-item,.dragging.item)) {
  pointer-events:auto!important;
}
html.to-active body .game-window-positioner [data-to-inventory-items] {
  z-index:2!important;
}
/* Layer only the native periodic challenge above floating HUD elements.
   Its position, visibility, controls and interaction remain native. */
html.to-active body .game-window-positioner [data-to-riddle-front] {
  z-index:2147482000!important;
}
html.to-active body .game-window-positioner [data-to-riddle-front="static"] {
  position:relative!important;
}
html.to-active body .game-window-positioner [data-to-riddle-window] {
  pointer-events:auto!important;
}

/* Native tooltips already stack above the interface-layer. In clients
   where a tooltip layer is directly inside it, keep that layer above the
   small bag-switch host (z-index 1), without touching tooltip positioning. */
html.to-active .game-window-positioner .interface-layer > :is(.tip-layer,.sticky-tips-layer) {
  z-index:20!important;
}

/* Obsidian Core: original profile and shortcuts remain in their native
   ancestors. Only the two live meters are painted by the theme. */
html.to-active .game-window-positioner [data-to-core-pos]:not(:is(.ui-draggable-dragging,.dragged-item,.drag-helper,.item-dragging,.dragging-item,.dragging.item)) {
  translate:calc(var(--to-core-bx,0px) + var(--to-core-x,0px)) calc(var(--to-core-by,0px) + var(--to-core-y,0px)) var(--to-core-bz,0px)!important;
  scale:var(--to-core-sx,1) var(--to-core-sy,1)!important;
  transform-origin:top left!important;
}
html.to-active .game-window-positioner [data-to-core-root="profile"] {
  border-radius:8px 8px 2px 2px!important;
  overflow:visible!important;
}
html.to-active .game-window-positioner [data-to-core-root="action"] {
  background:transparent!important;box-shadow:none!important;border-color:transparent!important;
  overflow:visible!important;
}
html.to-active:not(.to-item-hold) .game-window-positioner [data-to-core-root="action"],
html.to-active:not(.to-item-hold) .game-window-positioner [data-to-core-tray] {pointer-events:none!important;}
html.to-active .game-window-positioner [data-to-core-tray] {overflow:visible!important;}
html.to-active .game-window-positioner [data-to-core-tray="span"] {
  background:transparent!important;box-shadow:none!important;border-color:transparent!important;
}
html.to-active .game-window-positioner [data-to-core-root="action"] [data-to-core-slot] {
  border-radius:5px!important;border-color:#494d54!important;
}
html.to-active:not(.to-item-hold) .game-window-positioner [data-to-core-slot],
html.to-active:not(.to-item-hold) .game-window-positioner [data-to-core-hit] {pointer-events:auto!important;}
html.to-active .game-window-positioner [data-to-core-hit]:not([data-to-core-hit="xp"]) {
  opacity:0!important;
  clip-path:inset(0)!important;
  overflow:hidden!important;
}
/* Keep the *actual* XP wrapper and its native tooltip owners visible to
   the input system. Only remove the artwork: the Core card paints the bar.
   Do not give the percentage-only label or its graphics the hover area. */
html.to-active body .game-window-positioner [data-to-core-xp-label][data-to-core-xp-label],
html.to-active body .game-window-positioner [data-to-core-xp-label][data-to-core-xp-label] * {
  opacity:0!important;pointer-events:none!important;
}
html.to-active body .game-window-positioner [data-to-core-xp-native][data-to-core-xp-native] {
  opacity:1!important;pointer-events:auto!important;overflow:visible!important;
  clip-path:none!important;z-index:12!important;
}
html.to-active body .game-window-positioner [data-to-core-xp-native][data-to-core-xp-native],
html.to-active body .game-window-positioner [data-to-core-xp-native][data-to-core-xp-native] :not(.tip-wrapper,.tip-wrapper *) {
  background:transparent!important;box-shadow:none!important;border-color:transparent!important;
  border-image:none!important;color:transparent!important;text-shadow:none!important;outline:none!important;
}
html.to-active body .game-window-positioner [data-to-core-xp-native][data-to-core-xp-native]::before,
html.to-active body .game-window-positioner [data-to-core-xp-native][data-to-core-xp-native]::after,
html.to-active body .game-window-positioner [data-to-core-xp-native][data-to-core-xp-native] :not(.tip-wrapper,.tip-wrapper *)::before,
html.to-active body .game-window-positioner [data-to-core-xp-native][data-to-core-xp-native] :not(.tip-wrapper,.tip-wrapper *)::after {
  background:none!important;box-shadow:none!important;border-color:transparent!important;
}
html.to-active body .game-window-positioner [data-to-core-xp-native] :is(.exp-progress,.progress,.overlay,[tip-id],[data-tip-type]):not(.pointer-exp,.pointer-exp *,.tip-wrapper,.tip-wrapper *),
html.to-active body .game-window-positioner [data-to-core-xp-owner][data-to-core-xp-owner] {
  pointer-events:auto!important;
}
html.to-active body .game-window-positioner [data-to-core-xp-owner] {
  opacity:1!important;z-index:5!important;
}
/* NI's .exp-progress tip owners can have zero width AND height, with
   absolutely positioned artwork in a zero-height wrapper. Give the
   actual tip owners a measurable box without changing wrapper flow.
   corePlace then scales/translates this box onto the visual EXP strip. */
html.to-active body .game-window-positioner [data-to-core-xp-shell][data-to-core-xp-shell] {
  opacity:1!important;pointer-events:none!important;overflow:visible!important;
  background:none!important;box-shadow:none!important;clip-path:none!important;
}
html.to-active body .game-window-positioner [data-to-core-xp-shell] [data-to-core-xp-surface][data-to-core-xp-surface] {
  box-sizing:border-box!important;width:250px!important;height:18px!important;
  min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;
  opacity:1!important;z-index:5!important;overflow:visible!important;clip-path:none!important;
  background:transparent!important;box-shadow:none!important;border-color:transparent!important;
  pointer-events:none!important;
}
html.to-active:not(.to-item-hold) body .game-window-positioner [data-to-core-xp-shell] [data-to-core-xp-surface][data-to-core-xp-surface] {
  pointer-events:auto!important;
}
html.to-active body .game-window-positioner [data-to-core-xp-shell] [data-to-core-xp-surface] :is(.progress,.overlay,.inner),
html.to-active body .game-window-positioner [data-to-core-xp-shell] [data-to-core-xp-surface] :is(.progress,.overlay,.inner) * {
  opacity:0!important;pointer-events:none!important;
}
/* The generic empty-shortcut hint is a separate, full-wing overlay,
   not a child of the occupied slot. It was above the real item even
   with the item's own z-index raised. Let hover/press reach the native
   slot/item; restore the original receiver only after drag initiation. */
html.to-active:not(.to-item-hold) body .game-window-positioner [data-to-core-root="action"] .slots-area-tip,
html.to-active body .game-window-positioner [data-to-core-root="action"]:has([data-to-core-shortcut-origin]) .slots-area-tip {
  pointer-events:none!important;
}
html.to-active:not(.to-item-hold) body .game-window-positioner [data-to-core-item-plane] {
  pointer-events:none!important;
}
html.to-active body .game-window-positioner [data-to-core-item-plane][data-to-core-item-plane],
html.to-active body .game-window-positioner [data-to-core-shortcut-front][data-to-core-shortcut-front] {
  z-index:12!important;
}
/* Real item views must retain mouse input even while the pointer is held.
   The empty-slot overlay only goes click-through when an actual item is
   present. During a drag its native drop surface is available again. */
html.to-active:not(.to-item-hold) body .game-window-positioner [data-to-core-slot-occupied][data-to-core-slot-occupied]:not([data-to-core-shortcut-live]),
html.to-active:not(.to-item-hold) body .game-window-positioner [data-to-core-slot-occupied][data-to-core-slot-occupied] :not([data-to-core-shortcut-live],[data-to-core-shortcut-live] *),
html.to-active body .game-window-positioner [data-to-core-shortcut-origin][data-to-core-shortcut-origin]:not([data-to-core-shortcut-live]),
html.to-active body .game-window-positioner [data-to-core-shortcut-origin][data-to-core-shortcut-origin] :not([data-to-core-shortcut-live],[data-to-core-shortcut-live] *) {
  pointer-events:none!important;
}
html.to-active body .game-window-positioner [data-to-core-shortcut-live][data-to-core-shortcut-live]:not(:is(.ui-draggable-dragging,.dragged-item,.drag-helper,.item-dragging,.dragging-item,.dragging.item)):not(:is(.ui-draggable-dragging,.dragged-item,.drag-helper,.item-dragging,.dragging-item,.dragging.item) *),
html.to-active body .game-window-positioner [data-to-core-shortcut-live][data-to-core-shortcut-live] :is(.item,.bottomItem,[tip-id],[data-tip-type],.usable-item-container):not(:is(.ui-draggable-dragging,.dragged-item,.drag-helper,.item-dragging,.dragging-item,.dragging.item)):not(:is(.ui-draggable-dragging,.dragged-item,.drag-helper,.item-dragging,.dragging-item,.dragging.item) *) {
  pointer-events:auto!important;z-index:13!important;
}
html.to-active body .game-window-positioner [data-to-core-item-host]:not(:is(.ui-draggable-dragging,.dragged-item,.drag-helper,.item-dragging,.dragging-item,.dragging.item)),
html.to-active body .game-window-positioner :is([data-to-core-slot],[data-to-core-slot-unit],[data-to-core-item-host]) :is(.usable-item-container,.bottomItem,.item):not(:is(.ui-draggable-dragging,.dragged-item,.drag-helper,.item-dragging,.dragging-item,.dragging.item)):not(:is(.ui-draggable-dragging,.dragged-item,.drag-helper,.item-dragging,.dragging-item,.dragging.item) *) {
  pointer-events:auto!important;
}
html.to-active body .game-window-positioner [data-to-core-item-host],
html.to-active body .game-window-positioner :is([data-to-core-slot],[data-to-core-slot-unit],[data-to-core-item-host]) :is(.bottomItem,.usable-item-container) {
  z-index:4!important;
}
html.to-active .game-window-positioner [data-to-core-hit][data-to-unclip]:not([data-to-core-hit="xp"]) {overflow:hidden!important;}
html.to-active body .game-window-positioner [data-to-core-xp-unavailable][data-to-core-xp-unavailable],
html.to-active body .game-window-positioner [data-to-core-xp-unavailable][data-to-core-xp-unavailable] * {
  opacity:0!important;pointer-events:none!important;
}
html.to-active:not(.to-item-hold) .game-window-positioner [data-to-core-pointer-shell] {pointer-events:none!important;}
html.to-active .game-window-positioner [data-to-core-pointer-shell] {background:transparent!important;box-shadow:none!important;border-color:transparent!important;}
html.to-active .game-window-positioner [data-to-core-currency-shell] {
  background:transparent!important;box-shadow:none!important;border-color:transparent!important;
}
html.to-active .game-window-positioner [data-to-core-field] {
  clip-path:inset(0)!important;white-space:nowrap!important;
  text-shadow:0 1px 2px #000!important;
}
html.to-active:not(.to-item-hold) .game-window-positioner [data-to-core-field] {pointer-events:auto!important;}
html.to-active .game-window-positioner [data-to-core-ping] {
  background:transparent!important;border-color:transparent!important;box-shadow:none!important;
  clip-path:inset(0)!important;
}
html.to-active:not(.to-item-hold) .game-window-positioner [data-to-core-ping] {pointer-events:auto!important;}
html.to-active [data-to-core-tip-offset] {
  translate:calc(var(--to-tip-bx,0px) + var(--to-tip-x,0px)) calc(var(--to-tip-by,0px) + var(--to-tip-y,0px)) var(--to-tip-bz,0px)!important;
}
html.to-active [data-to-core-tip-hidden] {visibility:hidden!important;pointer-events:none!important;}
html.to-active .game-window-positioner [data-to-core-card] {
  box-sizing:border-box!important;position:absolute!important;left:0!important;top:0!important;
  width:360px!important;height:38px!important;margin:0!important;padding:4px 34px 4px 6px!important;
  background:var(--to-surface)!important;box-shadow:inset 0 0 0 1px #505359aa,0 4px 10px #0006!important;
  border:0!important;border-radius:0 0 8px 8px!important;display:grid!important;
  grid-template-rows:16px 10px!important;gap:4px!important;pointer-events:none!important;
  font:10px/1 Arial,sans-serif!important;color:#eef0f4!important;
  z-index:3!important;overflow:hidden!important;
}
html.to-active .game-window-positioner [data-to-core-card][hidden] {display:none!important;}
html.to-active .game-window-positioner [data-to-core-card] * {box-sizing:border-box!important;pointer-events:none!important;}
html.to-active .game-window-positioner .to-core-health,
html.to-active .game-window-positioner .to-core-xp {
  position:relative!important;overflow:hidden!important;border-radius:4px!important;
  background:#321c23!important;box-shadow:inset 0 0 0 1px #71374080!important;
}
html.to-active .game-window-positioner .to-core-hpfill,
html.to-active .game-window-positioner .to-core-xpfill {
  position:absolute!important;inset:0 auto 0 0!important;width:var(--to-core-health-pct,0%)!important;
  background:linear-gradient(180deg,#b34b52,#74262e)!important;border-radius:3px!important;
}
html.to-active .game-window-positioner .to-core-hplabel {
  position:absolute!important;inset:0!important;display:grid!important;place-items:center!important;
  font:bold 11px/1 Arial,sans-serif!important;color:#fff!important;text-shadow:0 1px 2px #000!important;
}
html.to-active .game-window-positioner .to-core-meta {display:grid!important;grid-template-columns:minmax(0,1fr) 60px!important;gap:5px!important;}
html.to-active .game-window-positioner .to-core-xp {background:#292633!important;box-shadow:inset 0 0 0 1px #77708c66!important;}
html.to-active .game-window-positioner .to-core-xpfill {
  width:var(--to-core-exp-pct,0%)!important;background:linear-gradient(180deg,#b7a2eb,#66509b)!important;
}
html.to-active .game-window-positioner .to-core-xplabel {
  position:absolute!important;inset:0 4px!important;line-height:10px!important;color:#e3daf7!important;
  font-size:9px!important;white-space:nowrap!important;text-shadow:0 1px 2px #000!important;
}
html.to-active .game-window-positioner .to-core-ttl {font-size:9px!important;line-height:10px!important;text-align:right!important;color:#c4c6cf!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;}
html.to-active .game-window-positioner [data-to-core-card][data-to-core-low] .to-core-health {
  box-shadow:inset 0 0 0 2px #e7646b!important;
}
@media(prefers-reduced-motion:reduce){html.to-active .game-window-positioner [data-to-core-card][data-to-core-low] .to-core-health {animation:none!important;box-shadow:inset 0 0 0 2px #e7646b!important;}}


/* Four independent graphite docks. Native buttons remain real buttons
   in NI; adjoining, borderless tiles form one compact strip. */
html.to-active body .game-window-positioner [data-to-dock][data-to-dock] {
  background-color:rgba(22,25,30,var(--to-dock-alpha,.88))!important;
  border-color:transparent!important;border-image:none!important;
  border-radius:0!important;outline:none!important;
  box-shadow:inset 0 1px #60656e75,inset 0 -1px #60656e75!important;
  transition:none!important;
}
html.to-active body .game-window-positioner [data-to-dock][data-to-dock][data-to-dock-surface] {
  background-image:none!important;
}
html.to-active body .game-window-positioner [data-to-dock][data-to-dock][data-to-dock-surface]::before {
  background:none!important;border-image:none!important;box-shadow:none!important;
}
html.to-active body .game-window-positioner [data-to-dock][data-to-dock][data-to-dock-edge="left"] {border-radius:8px 0 0 8px!important;}
html.to-active body .game-window-positioner [data-to-dock][data-to-dock][data-to-dock-edge="right"] {border-radius:0 8px 8px 0!important;}
html.to-active body .game-window-positioner [data-to-dock][data-to-dock][data-to-dock-edge="both"] {border-radius:8px!important;}
html.to-active body .game-window-positioner [data-to-dock][data-to-dock]:not(.disabled,.disable):hover {
  background-color:#353b45ed!important;box-shadow:inset 0 1px #858d9a90,inset 0 -1px #858d9a90!important;
}
html.to-active body .game-window-positioner [data-to-dock][data-to-dock]:is(.active,.selected,.pressed,.window-is-open){
  background-color:#303640e8!important;box-shadow:inset 0 -2px #b4a1ef!important;
}
html.to-active body .game-window-positioner [data-to-dock]:not(.red,.green,.blue,.orange,.purple,.violet,.active,.selected,.pressed,.window-is-open,.disabled,.disable) .icon:not(.empty) {filter:grayscale(.95) brightness(1.25);}
html.to-active:not(.to-item-hold) body .game-window-positioner [data-to-dock]:not([data-to-dock-folded]){pointer-events:auto!important;}
html.to-active body .game-window-positioner [data-to-dock-folded],
html.to-active body .game-window-positioner [data-to-dock-folded] * {
  visibility:hidden!important;pointer-events:none!important;
}
html.to-active body .game-window-positioner [data-to-dock]:not(.active,.selected,.pressed,.window-is-open,.red,.green,.blue,.orange,.purple,.violet,.disabled,.disable) [data-to-dock-glyph="logout"] {background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M10%204H4v16h6%20M13%208l4%204-4%204%20M8%2012h9%22%20fill%3D%22none%22%20stroke%3D%22%23d7dce5%22%20stroke-width%3D%221.75%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")!important;background-size:74% 74%!important;background-position:center!important;background-repeat:no-repeat!important;filter:none!important;}
html.to-active body .game-window-positioner [data-to-dock]:not(.active,.selected,.pressed,.window-is-open,.red,.green,.blue,.orange,.purple,.violet,.disabled,.disable) [data-to-dock-glyph="settings"] {background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M12%205v2%20M12%2017v2%20M5%2012h2%20M17%2012h2%20M7%207l1.5%201.5%20M15.5%2015.5L17%2017%20M7%2017l1.5-1.5%20M15.5%208.5L17%207%20M12%208a4%204%200%201%200%200%208%204%204%200%201%200%200-8%22%20fill%3D%22none%22%20stroke%3D%22%23d7dce5%22%20stroke-width%3D%221.75%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")!important;background-size:74% 74%!important;background-position:center!important;background-repeat:no-repeat!important;filter:none!important;}
html.to-active body .game-window-positioner [data-to-dock]:not(.active,.selected,.pressed,.window-is-open,.red,.green,.blue,.orange,.purple,.violet,.disabled,.disable) [data-to-dock-glyph="clock"] {background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M12%204a8%208%200%201%200%200%2016%208%208%200%201%200%200-16%20M12%207v5l3%202%22%20fill%3D%22none%22%20stroke%3D%22%23d7dce5%22%20stroke-width%3D%221.75%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")!important;background-size:74% 74%!important;background-position:center!important;background-repeat:no-repeat!important;filter:none!important;}
html.to-active body .game-window-positioner [data-to-dock]:not(.active,.selected,.pressed,.window-is-open,.red,.green,.blue,.orange,.purple,.violet,.disabled,.disable) [data-to-dock-glyph="calendar"] {background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M5%206h14v14H5z%20M8%204v4%20M16%204v4%20M5%2010h14%20M8%2013h2%20M14%2013h2%20M8%2016h2%20M14%2016h2%22%20fill%3D%22none%22%20stroke%3D%22%23d7dce5%22%20stroke-width%3D%221.75%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")!important;background-size:74% 74%!important;background-position:center!important;background-repeat:no-repeat!important;filter:none!important;}
html.to-active body .game-window-positioner [data-to-dock]:not(.active,.selected,.pressed,.window-is-open,.red,.green,.blue,.orange,.purple,.violet,.disabled,.disable) [data-to-dock-glyph="world"] {background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M12%204a8%208%200%201%200%200%2016%208%208%200%201%200%200-16%20M4%2012h16%20M12%204c-4%204-4%2012%200%2016%20M12%204c4%204%204%2012%200%2016%22%20fill%3D%22none%22%20stroke%3D%22%23d7dce5%22%20stroke-width%3D%221.75%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")!important;background-size:74% 74%!important;background-position:center!important;background-repeat:no-repeat!important;filter:none!important;}
html.to-active body .game-window-positioner [data-to-dock]:not(.active,.selected,.pressed,.window-is-open,.red,.green,.blue,.orange,.purple,.violet,.disabled,.disable) [data-to-dock-glyph="mail"] {background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M4%206h16v12H4z%20M4%206l8%207%208-7%22%20fill%3D%22none%22%20stroke%3D%22%23d7dce5%22%20stroke-width%3D%221.75%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")!important;background-size:74% 74%!important;background-position:center!important;background-repeat:no-repeat!important;filter:none!important;}
html.to-active body .game-window-positioner [data-to-dock]:not(.active,.selected,.pressed,.window-is-open,.red,.green,.blue,.orange,.purple,.violet,.disabled,.disable) [data-to-dock-glyph="quests"] {background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M6%204h12v16H6z%20M9%208h6%20M9%2012h6%20M9%2016h4%22%20fill%3D%22none%22%20stroke%3D%22%23d7dce5%22%20stroke-width%3D%221.75%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")!important;background-size:74% 74%!important;background-position:center!important;background-repeat:no-repeat!important;filter:none!important;}
html.to-active body .game-window-positioner [data-to-dock]:not(.active,.selected,.pressed,.window-is-open,.red,.green,.blue,.orange,.purple,.violet,.disabled,.disable) [data-to-dock-glyph="search"] {background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M10%204a6%206%200%201%200%200%2012%206%206%200%201%200%200-12%20M15%2015l5%205%22%20fill%3D%22none%22%20stroke%3D%22%23d7dce5%22%20stroke-width%3D%221.75%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")!important;background-size:74% 74%!important;background-position:center!important;background-repeat:no-repeat!important;filter:none!important;}
html.to-active body .game-window-positioner [data-to-dock]:not(.active,.selected,.pressed,.window-is-open,.red,.green,.blue,.orange,.purple,.violet,.disabled,.disable) [data-to-dock-glyph="map"] {background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M4%206l5-2%206%202%205-2v14l-5%202-6-2-5%202z%20M9%204v14%20M15%206v14%22%20fill%3D%22none%22%20stroke%3D%22%23d7dce5%22%20stroke-width%3D%221.75%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")!important;background-size:74% 74%!important;background-position:center!important;background-repeat:no-repeat!important;filter:none!important;}
html.to-active body .game-window-positioner [data-to-dock]:not(.active,.selected,.pressed,.window-is-open,.red,.green,.blue,.orange,.purple,.violet,.disabled,.disable) [data-to-dock-glyph="clan"] {background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M12%204l7%203v6c0%203-3%206-7%207-4-1-7-4-7-7V7z%20M9%2012l2%202%204-4%22%20fill%3D%22none%22%20stroke%3D%22%23d7dce5%22%20stroke-width%3D%221.75%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")!important;background-size:74% 74%!important;background-position:center!important;background-repeat:no-repeat!important;filter:none!important;}
html.to-active body .game-window-positioner [data-to-dock]:not(.active,.selected,.pressed,.window-is-open,.red,.green,.blue,.orange,.purple,.violet,.disabled,.disable) [data-to-dock-glyph="crown"] {background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M4%207l4%205%204-7%204%207%204-5-2%2011H6z%20M6%2020h12%22%20fill%3D%22none%22%20stroke%3D%22%23d7dce5%22%20stroke-width%3D%221.75%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E")!important;background-size:74% 74%!important;background-position:center!important;background-repeat:no-repeat!important;filter:none!important;}

`;

  function rootState() {
    const html=document.documentElement;if(!html)return false;
    const on=!!cfg.enabled&&!html.classList.contains('tg-v2');
    const flags=[['to-active',on],['to-item-hold',on&&itemPointerDown],['to-hide-inv',on&&cfg.hideInventory],['to-collapse-bags',on&&cfg.collapseBags],['to-hide-chat',on&&cfg.hideChat],['to-chat-custom',on&&!!(cfg.chatSize||cfg.offsets.chat)]];
    for(const [name,value] of flags)if(html.classList.contains(name)!==value)html.classList.toggle(name,value);
    const alpha=String(cfg.opacity/100);
    if(html.style.getPropertyValue('--to-alpha')!==alpha)html.style.setProperty('--to-alpha',alpha);
    const dockAlpha=String(cfg.dockOpacity/100);
    if(html.style.getPropertyValue('--to-dock-alpha')!==dockAlpha)html.style.setProperty('--to-dock-alpha',dockAlpha);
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
      // Routine chat, inventory, tooltip and canvas activity cannot create
      // an independent HUD window. Avoid rescanning these every mutation.
      if(active&&!nativeStartup)styleWindowChanges(records);
      if (!game?.isConnected || !gameCanvas?.isConnected) {
        const found=findGame();if(found!==game) bindGame(found);else if(found){if(mapState)rollbackMap('Odtwarzanie pełnej mapy…',false);gameCanvas=found.querySelector('#GAME_CANVAS');stopEdgeCamera();prepareNativeStartup();if(active){if(nativeStartup)checkNativeStartup();else activateNativeGameFeatures(true);}}
      } else if (!nativeStartup&&records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&n.matches?.(GAME)))) {
        const found=findGame();if(found!==game)bindGame(found);
      }
    });
    tree.observe(document.documentElement,{childList:true,subtree:true});
    let galaxyWas=document.documentElement.classList.contains('tg-v2');
    const conflict=new MutationObserver(()=>{
      const now=document.documentElement.classList.contains('tg-v2');
      if(now!==galaxyWas){galaxyWas=now;applyState();}
    });
    conflict.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
    window.addEventListener('resize',onResize,{passive:true});
    document.addEventListener('pointerdown',e=>{if(active&&game?.contains(e.target))edgeCameraPointerHeld=true;},true);
    for(const ev of ['pointerup','pointercancel','mouseup','dragend'])document.addEventListener(ev,()=>{edgeCameraPointerHeld=false;},true);
    window.addEventListener('blur',()=>{edgeCameraPointerHeld=false;});
    document.addEventListener('pointerdown',beginNativeItemPointer,true);
    document.addEventListener('pointerup',endNativeItemPointer,true);
    document.addEventListener('mouseup',endNativeItemPointer,true);
    document.addEventListener('dragend',endNativeItemPointer,true);
    document.addEventListener('pointercancel',endNativeItemPointer,true);
    window.addEventListener('blur',endNativeItemPointer);
    window.addEventListener('pageshow',()=>{if(game&&!nativeStartup){queueLayout();if(!mapState&&!mapBusy&&!mapStartTimer)scheduleFullMap();}});
    try {
      GM_registerMenuCommand('Obsidian – ustawienia',()=>{if(game){menuOpen=true;renderMenu();}});
      GM_registerMenuCommand('Obsidian – włącz / wyłącz',()=>{cfg.enabled=!cfg.enabled;save();applyState();});
      GM_registerMenuCommand('Obsidian – przywróć układ',resetLayout);
    } catch (_) {}
    bindGame(findGame());
    // Existing windows are scanned once when native startup completes.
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
  const RIDDLE_TITLE=/^(?:Rozwiąż zagadkę|Zagadka)(?:\s|$)/i;
  const RIDDLE_WIDGET_LABEL=/^(?:Rozwiąż zagadkę(?:[!.:]|$)|Zagadka pojawi się za:)/i;
  const riddleWindows=new Set(),riddleFronts=new Set();
  function markRiddleWindow(n){
    if(!n?.isConnected||!game?.contains(n)||n.matches('.positioner,.interface-layer,.layer,.hud-container,.bottom-panel-of-bottom-positioner'))return;
    if(riddleWindows.has(n))return;
    n.setAttribute('data-to-riddle-window','');riddleWindows.add(n);
    refreshRiddleFront();
    if([...dockStates.values()].some(d=>d.nodes.some(button=>n.contains(button))))queueLayout();
  }
  function clearRiddleFront(){
    for(const n of riddleFronts)n.removeAttribute('data-to-riddle-front');
    riddleFronts.clear();
  }
  function clearRiddleWindows(){
    clearRiddleFront();
    for(const n of riddleWindows)n.removeAttribute('data-to-riddle-window');
    riddleWindows.clear();
  }
  function isStackingContext(n){
    const c=getComputedStyle(n);
    return c.zIndex!=='auto'&&c.zIndex!==''||c.position==='fixed'||c.position==='sticky'||
      +c.opacity<1||c.transform!=='none'||(c.translate&&c.translate!=='none')||
      (c.scale&&c.scale!=='none')||c.filter!=='none'||c.isolation==='isolate'||
      (c.contain&&/paint|layout|strict|content/.test(c.contain));
  }
  function refreshRiddleFront(){
    clearRiddleFront();
    if(!game)return;
    const raise=n=>{
      if(riddleFronts.has(n))return;
      n.setAttribute('data-to-riddle-front',getComputedStyle(n).position==='static'?'static':'positioned');
      riddleFronts.add(n);
    };
    for(const n of riddleWindows){
      if(!n.isConnected||!game.contains(n)){n.removeAttribute('data-to-riddle-window');riddleWindows.delete(n);continue;}
      raise(n);
      // A child z-index cannot cross a native ancestor stacking context.
      // Raise only existing contexts on the challenge's branch, not the
      // full interface, the map or any of the game's popup contents.
      for(let p=n.parentElement;p&&p!==game&&!p.matches('.interface-layer');p=p.parentElement){
        if(coreState?.roots.length&&coreState.roots.every(root=>p.contains(root)))break;
        if(isStackingContext(p))raise(p);
      }
    }
  }
  function discoverRiddle(root){
    if(!root?.isConnected||!game?.contains(root))return;
    if(root.closest('.new-chat-window,.chat-input-wrapper,.inventory_wrapper,.inventory-wrapper,.tip-layer,.sticky-tips-layer,.item'))return;
    const explicit=root.closest(RIDDLE_UI);
    if(explicit)markRiddleWindow(windowOwner(explicit)||explicit);
    for(const n of root.querySelectorAll(RIDDLE_UI))markRiddleWindow(windowOwner(n)||n);
    // Fallback for NI countdown widgets without a dedicated class. Only
    // examine short labels, not challenge contents or general chat text.
    const labels=root.matches('div,span,button,label')?[root]:[];
    for(const n of root.querySelectorAll('div,span,button,label')){
      if(!n.childElementCount)labels.push(n);
    }
    for(const label of labels){
      if(label.childElementCount||!RIDDLE_WIDGET_LABEL.test(label.textContent.trim().slice(0,100))||
        label.closest('.new-chat-window,.chat-input-wrapper,.tip-layer,.sticky-tips-layer,.item'))continue;
      const win=windowOwner(label);
      if(win){markRiddleWindow(win);continue;}
      let tight=null;
      for(let p=label.parentElement,depth=0;p&&p!==game&&depth<5;p=p.parentElement,depth++){
        if(p.matches('.positioner,.positioner > .content,.interface-layer,.layer,.hud-container,.bottom-panel-of-bottom-positioner,[data-to-core-root]'))break;
        const b=p.getBoundingClientRect();
        if(b.width>=100&&b.width<=430&&b.height>=30&&b.height<=300)tight=p;
        else if(b.width>430||b.height>300)break;
      }
      if(tight)markRiddleWindow(tight);
    }
  }
  const SEARCH_HOST='.search-component,.search-wrapper,.search-input-wrapper,.search-panel,.find-input,.search-bar,.search-bar-wrapper,.search-row,.search-container';
  const SEARCH_FIELDS='input[type="search"],input[placeholder*="szukaj" i],input[placeholder*="wyszuk" i],input[placeholder*="search" i],input[placeholder*="filtruj" i],input[aria-label*="szukaj" i],input[aria-label*="search" i],input[name*="search" i],'+
    SEARCH_HOST.split(',').map(v=>v+' input:not([type="checkbox"]):not([type="radio"]),'+v+' [contenteditable="true"]').join(',');
  const SHOP_FOOTER='.bottom-wrapper,.bottom-bar-wrapper,.bottom-bar,.shop-footer,.shop-bottom-panel,.bottom-row-panel';
  const SHOP_FOOTER_LABEL=/^(?:Brakuje Ci(?:\s|$)|Dokup(?:\s|$)|Doładuj(?:\s|$)|Odzyskaj przedmioty(?:\s|$)|Buy more(?:\s|$)|Not enough(?:\s|$))/iu;
  function styleSearchStrips(win){
    for(const field of win.querySelectorAll(SEARCH_FIELDS)){
      if(field.closest('.item,.new-chat-window,.chat-input-wrapper,.tip-wrapper'))continue;
      const r=field.getBoundingClientRect();
      if(r.width<=0||r.height<=0||r.height>60)continue;
      for(let a=field.parentElement,depth=0;a&&a!==win&&depth<4;a=a.parentElement,depth++){
        const b=a.getBoundingClientRect();
        // Keep the search surface confined to its own thin row; do not
        // recolour the whole table, enclosing window or its other inputs.
        if(b.height>Math.max(52,r.height+22)||b.width<r.width-2||b.width>r.width+180||b.height<r.height-3)break;
        if(a.matches('.border-window,.scroll-pane,.scroll-wrapper,.left-column,.right-column')||a.querySelectorAll('input,textarea,[contenteditable="true"]').length!==1)break;
        a.setAttribute('data-to-search-strip','');
        for(const pseudo of ['before','after']){
          const st=getComputedStyle(a,'::'+pseudo);
          const w=parseFloat(st.width),h=parseFloat(st.height);
          if(st.content!=='none'&&st.content!=='normal'&&w>=a.clientWidth*.65&&h>=a.clientHeight*.65)a.setAttribute('data-to-search-decor-'+pseudo,'');
        }
        for(const n of a.children){
          if(n===field||n.contains(field)||n.matches('button,a,input,textarea,img,svg,canvas,[role="button"],.icon,.search-icon,.loupe,.magnifier')||n.querySelector('input,textarea,button,a,img,svg,canvas,[role="button"]')||n.textContent.trim())continue;
          const q=n.getBoundingClientRect();
          if(q.width>=b.width*.7&&q.height>=b.height*.65)n.setAttribute('data-to-search-backplate','');
        }
      }
    }
  }
  function styleShopFooter(win){
    const pane=win.matches('.shop-wrapper')?win:win.querySelector('.shop-wrapper');
    if(!pane)return;
    const wr=win.getBoundingClientRect();
    if(wr.width<200||wr.height<200)return;
    const targets=new Set(),boxes=new Set();
    const inFooter=r=>r.width>0&&r.height>0&&r.top>wr.top+wr.height*.70&&r.top<wr.bottom+40&&r.height<wr.height*.30;
    for(const e of win.querySelectorAll(SHOP_FOOTER)){
      const r=e.getBoundingClientRect();
      if(r.width>wr.width*.35&&inFooter(r)){targets.add(e);boxes.add(e);}
    }
    for(const leaf of win.querySelectorAll('div,span,button,label,a')){
      if(leaf.childElementCount||leaf.closest('.item,.shop-item,.shop-items')||!SHOP_FOOTER_LABEL.test(leaf.textContent.trim().slice(0,100)))continue;
      const node=leaf.closest('.button,.widget-button,button,[role="button"]')||leaf;
      if(win.contains(node)&&inFooter(node.getBoundingClientRect()))targets.add(node);
    }
    if(!targets.size)return;
    const path=new Set(),marked=new Set();
    for(const e of targets)for(let a=e;a&&a!==win;a=a.parentElement)path.add(a);
    for(const e of path){
      const st=getComputedStyle(e),parent=getComputedStyle(e.parentElement);
      if(st.position!=='static'||/flex|grid/.test(parent.display)){
        marked.add(e);e.setAttribute('data-to-shop-footer-path','');
      }else if(targets.has(e)&&!e.childElementCount){marked.add(e);e.setAttribute('data-to-shop-footer-leaf','');}
    }
    for(const e of boxes)e.setAttribute('data-to-shop-footer-box','');
    // Lower only competing shop background/content branches whose actual
    // rectangles overlap a footer target, never the outer window or map.
    const rects=[...targets].map(n=>n.getBoundingClientRect()),behind=new Set();
    for(const e of win.querySelectorAll('.shop-content,.shop-background,.paper-1,.paper-2')){
      if(path.has(e)||[...targets].some(t=>t.contains(e)))continue;
      const r=e.getBoundingClientRect();
      if(rects.some(b=>r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top)){
        behind.add(e);e.setAttribute('data-to-shop-footer-behind','');
      }
    }
    for(const e of win.querySelectorAll('[data-to-shop-footer-path],[data-to-shop-footer-leaf],[data-to-shop-footer-box],[data-to-shop-footer-behind]')){
      if(!marked.has(e)){e.removeAttribute('data-to-shop-footer-path');e.removeAttribute('data-to-shop-footer-leaf');}
      if(!boxes.has(e))e.removeAttribute('data-to-shop-footer-box');
      if(!behind.has(e))e.removeAttribute('data-to-shop-footer-behind');
    }
  }
  function styleWindow(win){
    if(!win?.isConnected||win.closest('.tip-layer,.sticky-tips-layer'))return;
    if(!win.matches('.border-window')&&win.closest('.border-window'))return;
    const header=win.querySelector(WINDOW_TITLE),title=(header?.querySelector('.text')?.textContent||header?.textContent||'').trim().replace(/\s+/g,' ');
    if(RIDDLE_TITLE.test(title))markRiddleWindow(win);
    const dialog=DIALOG_TITLES.test(title)||win.matches('.mAlert');
    const large=win.matches(LARGE_WINDOWS)||!!win.querySelector(LARGE_WINDOWS);
    let compact=!dialog&&!large&&COMPACT_TITLES.test(title);
    if(!dialog&&!large&&!compact&&title){const r=win.getBoundingClientRect();compact=r.width>=130&&r.width<=440&&r.height>=65&&r.height<=440;}
    for(const [cls,on] of [['to-simple-dialog',dialog],['to-compact',compact],['to-console',/^Konsola(?:\s|$)/i.test(title)]])if(win.classList.contains(cls)!==on)win.classList.toggle(cls,on);
    styleSearchStrips(win);styleShopFooter(win);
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
      if(!target||target.closest('.new-chat-window,.chat-input-wrapper,.inventory-grid,.tip-layer,.sticky-tips-layer,.loot-item-wrapper,.item,.usable-slot,.skill-usable-slot,[data-to-core-card],#GAME_CANVAS'))continue;
      if(!target.closest('[data-to-riddle-window]')&&target.closest(RIDDLE_UI))discoverRiddle(target);
      else if(!target.childElementCount&&!target.closest('[data-to-riddle-window]')&&RIDDLE_WIDGET_LABEL.test(target.textContent.trim().slice(0,100)))discoverRiddle(target);
      if(![...r.addedNodes].some(n=>n.nodeType===1)&&!target.closest(WINDOW_TITLE))continue;
      if(target.closest(WINDOW_TITLE)){const win=windowOwner(target);if(win)windows.add(win);}
      // New clan treasury markup, never re-evaluate ordinary amount changes.
      if(target.closest('.clan-treasury-content')&&[...r.addedNodes].some(n=>n.nodeType===1))clans.add(target.closest('.clan-treasury-content'));
      if(target.closest('.new-chat-window,.inventory-grid,.tip-layer,.sticky-tips-layer,.loot-item-wrapper'))continue;
      for(const n of r.addedNodes){
        if(n.nodeType!==1||n.matches('.item,.usable-slot,.skill-usable-slot,[data-to-core-card],.tip-wrapper'))continue;
        if(game?.contains(n)&&!n.closest('[data-to-riddle-window]')&&(n.matches(RIDDLE_UI)||n.querySelector(RIDDLE_UI)||
           (n.childElementCount<=4&&RIDDLE_WIDGET_LABEL.test(n.textContent.trim().slice(0,100)))))discoverRiddle(n);
        if(n.matches(WINDOW_ROOT)){windows.add(n);}
        const decorWindow=windowOwner(n)||n.closest('.shop-wrapper');
        if(decorWindow&&!windows.has(decorWindow)&&(n.matches(SEARCH_FIELDS)||n.querySelector(SEARCH_FIELDS)||
          n.matches('.shop-wrapper,'+SHOP_FOOTER)||n.querySelector('.shop-wrapper,'+SHOP_FOOTER)||
          (target.closest('.shop-wrapper')&&target.closest(SHOP_FOOTER))))windows.add(decorWindow);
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
    cancelNativeStartup();initialViewportPass=initialCameraRefresh=false;stopEdgeCamera();
    rollbackMap('Natywny rozmiar mapy',false);
    cancelDrag();cancelChatResize(); observer?.disconnect();sizeObserver?.disconnect();
    clearTimeout(itemUnlockTimer);itemUnlockTimer=0;itemPointerDown=false;pendingItemLayout=false;pendingMapResize=false;clearGroups();host?.remove();bagHost?.remove();host=shadow=controls=handleLayer=resizeHandle=bagHost=bagToggle=dockLayer=null;game=next;gameCanvas=game?.querySelector('#GAME_CANVAS')||null;
    active=false;rootState();
    if (!game)return;
    prepareNativeStartup();makeControls();
    observer=new MutationObserver(records=>{
      if(!active||nativeStartup)return;
      // Respond only to structural HUD replacements, not live values,
      // chat messages, item markup, cooldown graphics, or popup tooltips.
      const chatStructure='.new-chat-window,.chat-input-wrapper,.scroll-wrapper,.chat-message-wrapper,.chat-messages,.chat-messages-wrapper,.messages-wrapper';
      const profileStructure='.map-name,.herogold,.herocredits';
      for(const r of records){
        const t=r.target.nodeType===1?r.target:r.target.parentElement;
        const elements=[...r.addedNodes,...r.removedNodes].filter(n=>n.nodeType===1);
        if(!elements.length||!t||t.closest('[data-to-core-card],.tip-layer,.sticky-tips-layer,'+NOT_HUD))continue;
        if(t.closest('.new-chat-window,.chat-input-wrapper')){
          if(elements.some(n=>n.matches(chatStructure))){chatRefresh=true;queueLayout();return;}
          continue;
        }
        if(t.closest('.hud-container')){
          if(elements.some(n=>n.matches(profileStructure)||Object.values(coreState?.fields||{}).includes(n))){queueLayout();return;}
          continue;
        }
        if(cfg.coreEnabled&&t.closest('.bottom-panel-of-bottom-positioner,.positioner.bottom')&&
           !t.closest('.item,.bottomItem')&&
           elements.some(n=>n.matches(SHORTCUT_ITEMS)||n.matches('.item')&&t.closest('.usable-item-container,.usable-slot,.skill-usable-slot')||n.childElementCount&&n.querySelector(SHORTCUT_ITEMS))){
          if(coreState&&t.closest('[data-to-core-slot-unit],[data-to-core-slot],[data-to-core-item-host]'))queueShortcutHits();
          else{queueLayout();return;}
        }
        if(t.closest('.usable-slot,.skill-usable-slot,.hp-indicator,.pointer-exp,.pointer-ttl,.item,.eq-slot,.widget-button,[data-to-dock]'))continue;
        if(t.closest('.bag-slot-wrapper')){
          // Only actual replacement of a native bag icon needs re-skinning;
          // text counters and image animation do not.
          if(elements.some(n=>n.matches('.item,.bag-icon,.item-icon,.icon'))){queueLayout();return;}
          continue;
        }
        for(const n of elements){
          if(n.matches('[data-to-core-card],.item,.tip-wrapper,.bag-icon,.item-icon,.icon'))continue;
          if(n.matches('.new-chat-window,.chat-input-wrapper')||n.childElementCount&&n.querySelector('.new-chat-window,.chat-input-wrapper')){chatRefresh=true;queueLayout();return;}
          if(t.closest('.bottom-panel-of-bottom-positioner,.positioner.bottom')&&
             (n.matches(CORE_DISCOVERY)||n.childElementCount&&n.querySelector(CORE_DISCOVERY))){queueLayout();return;}
          if(t.closest('[data-to-panel="equipment"]')&&(n.matches('button,[tip-id],[data-tip-type]')||SET_CONTROL.test(controlDescriptor(n))||FIGHT_CONTROL.test(controlDescriptor(n)))){queueLayout();return;}
          if(n.matches('.positioner,.main-column,.chat-layer')||n.matches(GROUP_SELECTOR)||
             (!t.closest(GROUP_SELECTOR)&&n.childElementCount&&n.querySelector(GROUP_SELECTOR))){queueLayout();return;}
        }
      }
    });
    if(!nativeStartup)observer.observe(game,{childList:true,subtree:true});
    if (typeof ResizeObserver==='function')sizeObserver=new ResizeObserver(entries=>{
      let changed=false;
      for(const {target:n,contentRect:r} of entries){
        const now= Math.round(r.width)+'/'+Math.round(r.height);
        if(layoutSizes.has(n)&&layoutSizes.get(n)!==now)changed=true;
        layoutSizes.set(n,now);
      }
      if(changed)queueLayout();
    });
    applyState();
  }
  function applyState() {
    const on=rootState();if(!game)return;
    if(active!==on) {
      active=on;
      if(!active){cancelNativeStartup();initialViewportPass=initialCameraRefresh=false;stopEdgeCamera();clearTimeout(itemUnlockTimer);itemUnlockTimer=0;itemPointerDown=false;pendingItemLayout=false;pendingMapResize=false;rootState();cancelDrag();cancelChatResize();editing=false;rollbackMap('Motyw wyłączony',true);clearGroups();}
      else {if(nativeStartup)checkNativeStartup();else activateNativeGameFeatures(false);}
    }
    if(host)host.hidden=!active&&!cfg.showLauncher&&!menuOpen;
    renderMenu();
  }
  // 0.2.4: intercept ONLY NI's registered map-drop callback. The actual
  // inventory/equipment/bag pointerDroppable handlers keep their priority,
  // event arguments and server-side behavior. No canvas hit-rule or geometry
  // changes, no synthetic events, no direct moveitem requests.
  const NATIVE_DROP_TARGETS='.inventory-grid,.equipment-wrapper,.bags-navigation';
  function nativeInventoryAt(x,y){
    if(!active||!game?.isConnected||cfg.hideInventory||!Number.isFinite(x)||!Number.isFinite(y))return false;
    for(const node of game.querySelectorAll(NATIVE_DROP_TARGETS)){
      if(!node.closest('.main-column,.positioner.right,.character_wrapper,.inventory_wrapper,.inventory-wrapper'))continue;
      if(cfg.collapseBags&&node.matches('.inventory-grid,.bags-navigation'))continue;
      const r=node.getBoundingClientRect(),style=getComputedStyle(node);
      if(r.width>0&&r.height>0&&style.visibility==='visible'&&style.display!=='none'&&
         x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom)return true;
    }
    return false;
  }
  function ensureNativeMapDropHook(){
    let engine,manager,pane;
    try{engine=page.Engine;manager=engine?.map?.groundItems;pane=engine?.map?.$worldPane;}catch(_){return false;}
    if(!active||!manager||!pane?.[0]||!game?.contains(pane[0])||
       typeof manager.initDrop!=='function'||typeof pane.pointerDroppable!=='function')return false;
    const existing=nativeDropHooks.get(manager);
    if(existing?.wrapper===manager.initDrop){
      if(existing.pane===pane[0])return existing.registered;
      // The manager can survive a replacement of the actual map pane.
      existing.registered=false;
      try{manager.initDrop();}catch(_){return false;}
      return existing.registered;
    }
    const originalInit=manager.initDrop;
    // Do not call a changed or unknown initializer. The identified NI method
    // has exactly one registration for map drops, not initialization of items.
    let src;try{src=Function.prototype.toString.call(originalInit);}catch(_){return false;}
    if(!src.includes('$worldPane')||!src.includes('pointerDroppable')||
       !src.includes('item_drop_question')||!src.includes('item_drop_throw'))return false;
    const state={wrapper:null,pane:null,registered:false};
    function initializeMapDrop(...args){
      const world=page.Engine?.map?.$worldPane,register=world?.pointerDroppable;
      if(!world?.[0]||typeof register!=='function')return originalInit.apply(this,args);
      const previous=Object.getOwnPropertyDescriptor(world,'pointerDroppable');
      if(previous&&!previous.configurable)return originalInit.apply(this,args);
      function registerMapDrop(options,...rest){
        if(this!==world||!options||typeof options.drop!=='function')return register.apply(this,arguments);
        const originalDrop=options.drop;
        // The native drop event is in viewport coordinates, the same coordinate
        // space as getBoundingClientRect; zoom does not need another conversion.
        const guarded={...options,drop:function(event,ui){
          if(nativeInventoryAt(event?.clientX,event?.clientY)||coreContainsPoint(event?.clientX,event?.clientY)||dockContainsPoint(event?.clientX,event?.clientY))return;
          return originalDrop.apply(this,arguments);
        }};
        const result=register.call(this,guarded,...rest);
        state.pane=world[0];state.registered=true;
        return result;
      }
      try{Object.defineProperty(world,'pointerDroppable',{value:registerMapDrop,writable:true,configurable:true});}
      catch(_){return originalInit.apply(this,args);}
      try{return originalInit.apply(this,args);}
      finally{
        if(world.pointerDroppable===registerMapDrop){
          if(previous)Object.defineProperty(world,'pointerDroppable',previous);
          else delete world.pointerDroppable;
        }
      }
    }
    state.wrapper=initializeMapDrop;
    try{
      manager.initDrop=initializeMapDrop;
      if(manager.initDrop!==initializeMapDrop)return false;
      // Register once now, using NI's own existing initializer. Future native
      // initializations go through the same scoped registration automatically.
      manager.initDrop();
      if(!state.registered){manager.initDrop=originalInit;return false;}
      nativeDropHooks.set(manager,state);
      return true;
    }catch(_){
      if(manager.initDrop===initializeMapDrop)manager.initDrop=originalInit;
      return false;
    }
  }
  function beginNativeItemPointer(e){
    if(!active||e.button!==0||!game?.contains(e.target))return;
    ensureChatMapClickGuard();
    if(e.target.closest?.('.item,.bottomItem,.usable-item-container,.usable-slot,.skill-usable-slot,.inventory-grid,.bag-slot-wrapper,.eq-slot,.interface-element-equipment,.interface-element-equipment-with-additional-bag,.inventory_wrapper,.inventory-wrapper,.depo .grid,.trade-window .hero-show-item')){
      // Revalidate the map manager before a drag if it changed after a gateway.
      ensureNativeMapDropHook();
      clearTimeout(itemUnlockTimer);itemUnlockTimer=0;
      protectShortcutPress(e.target);itemPointerDown=true;rootState();
    }
  }
  function endNativeItemPointer(){
    if(!itemPointerDown)return;
    clearTimeout(itemUnlockTimer);
    // Keep only the UI-layout freeze until native handlers finish. The map
    // retains its expanded rectangle and canvas size throughout the gesture.
    itemUnlockTimer=setTimeout(()=>{
      itemUnlockTimer=0;itemPointerDown=false;clearShortcutPress();rootState();
      if(pendingItemLayout){pendingItemLayout=false;queueLayout();}
      else if(coreState)queueShortcutHits();
      if(pendingMapResize){pendingMapResize=false;onResize();}
    },120);
  }
  const layoutSizes=new Map();
  function cancelQueuedLayout(){
    if(raf)cancelAnimationFrame(raf);raf=0;
    if(layoutTimer)clearTimeout(layoutTimer);layoutTimer=0;
  }
  function queueLayout() {
    if(!active||nativeStartup)return;
    if(itemPointerDown){pendingItemLayout=true;return;}
    if(raf||layoutTimer)return;
    const run=()=>{
      layoutTimer=0;
      if(!active||nativeStartup)return;
      raf=requestAnimationFrame(()=>{
        raf=0;if(!active||nativeStartup)return;
        if(itemPointerDown){pendingItemLayout=true;return;}
        if(drag||chatResize)return;
        lastLayoutAt=performance.now();
        syncLayout();
      });
    };
    // Coalesce bursts, including native resize events and late-loaded UI.
    const wait=Math.max(0,250-(performance.now()-lastLayoutAt));
    if(wait>4)layoutTimer=setTimeout(run,wait);else run();
  }
  function clearNode(n) {
    n.removeAttribute('data-to-panel');clearMove(n);
  }
  function clearGroups() {
    cancelQueuedLayout();clearDocks();clearCore();clearRiddleWindows();
    chatStyleObserver?.disconnect();chatStyleObserver=null;chatInline.clear();
    rightStyleObserver?.disconnect();rightStyleObserver=null;rightInline.clear();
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
    sizeObserver?.disconnect();layoutSizes.clear();syncLayout.observed=false;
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
  const RIGHT_PANELS=['equipment','stats','inventory'];
  const MOVE_KEYS=['--to-x','--to-y','--to-base-x','--to-base-y','--to-base-z'];
  function clearMove(n){
    n.removeAttribute('data-to-moved');
    for(const key of MOVE_KEYS)n.style.removeProperty(key);
  }
  function nativeTranslateParts(value){
    if(!value||value==='none')return ['0px','0px','0px'];
    // Computed individual translate may contain a percentage or calc().
    const parts=[];let depth=0,token='';
    for(const c of value){
      if(c==='(')depth++;
      if(c===')')depth--;
      if(!depth&&/\s/.test(c)){if(token){parts.push(token);token='';}}
      else token+=c;
    }
    if(token)parts.push(token);
    return [parts[0]||'0px',parts[1]||'0px',parts[2]||'0px'];
  }
  function moveScale(n){
    const sc=scaleOf(n);
    if(!sc)return null;
    const z=parseFloat(getComputedStyle(n).zoom);
    if(Number.isFinite(z)&&z>0)return {x:sc.x*z,y:sc.y*z};
    return sc;
  }
  function prepareMove(n){
    if(n.hasAttribute('data-to-moved'))return;
    // Chat size rules already supply an anchor; do not capture it twice.
    const parts=n.hasAttribute('data-to-chat-size')?['0px','0px','0px']:nativeTranslateParts(getComputedStyle(n).translate);
    for(let i=0;i<3;i++)n.style.setProperty('--to-base-'+['x','y','z'][i],parts[i]);
  }
  function setMove(n,x,y){
    prepareMove(n);
    n.style.setProperty('--to-x',x+'px');n.style.setProperty('--to-y',y+'px');
    n.setAttribute('data-to-moved','');
    if(RIGHT_PANELS.includes(n.getAttribute('data-to-panel')))rightInline.set(n,MOVE_KEYS.map(k=>[k,n.style.getPropertyValue(k)]));
    // Keep visual overflow open only on the owning HUD containers, never
    // resize or reposition the world pane while moving an inventory panel.
    for(let p=n.parentElement;p&&p!==game;p=p.parentElement){
      if(p.matches('.positioner,.positioner > .content,.main-column,.main-column > .content,.interface-layer,.chat-layer,.inventory_wrapper,.inventory-wrapper,.character_wrapper,.equipment-wrapper'))p.setAttribute('data-to-unclip','');
    }
  }
  function watchRightMoves(){
    if(typeof MutationObserver!=='function')return;
    rightStyleObserver?.disconnect();
    // NI can replace an inline style when it refreshes a native panel.
    // Restore only the theme variables, never overwrite the native styles.
    rightStyleObserver=new MutationObserver(records=>{
      if(!active)return;
      for(const {target:n} of records){
        const values=rightInline.get(n);
        if(!values||!n.isConnected||!n.hasAttribute('data-to-moved'))continue;
        for(const [key,value] of values)if(n.style.getPropertyValue(key)!==value)n.style.setProperty(key,value);
      }
    });
    for(const id of RIGHT_PANELS)for(const n of groups.get(id)||[])rightStyleObserver.observe(n,{attributes:true,attributeFilter:['style']});
  }
  function moveGroup(nodes,offset){
    for(const n of nodes){
      const scale=moveScale(n);
      if(!scale)continue;
      if(Math.abs(offset.x)<.01&&Math.abs(offset.y)<.01)continue;
      setMove(n,offset.x/scale.x,offset.y/scale.y);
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

  // Obsidian Dock: layout all eligible native corner buttons, not a
  // hard-coded list of specific commands. Never clone or trigger a game action.
  let dockStyleObserver=null,dockVisibilityObserver=null;
  function dockScaleSetting(value){
    const n=Number(value);return Number.isFinite(n)?Math.max(75,Math.min(140,Math.round(n))):100;
  }
  function dockRectUnion(rects){return coreUnion(rects);}
  function dockLayoutPlan(g,b,def,count,requested,saved){
    if(!count||!b)return null;
    const left=def.corner.endsWith('l'),top=def.corner.startsWith('t');
    const cell=Math.max(16,Math.min(32*dockScaleSetting(requested)/100,(g.right-g.left-16)/2,(g.bottom-g.top-16)/2));
    // Keep a compact strip. Wrap additional native buttons instead of
    // discarding them or making them too tiny to click.
    const maxCols=Math.max(2,Math.floor(Math.max(cell*2,(g.right-g.left)*.35-12)/cell));
    const total=count+1,cols=Math.min(maxCols,total),rows=Math.ceil(total/cols),width=cols*cell,height=rows*cell;
    const natural=rectAt(left?b.left:b.right-width,top?b.top:b.bottom-height,width,height);
    const requestedOffset=saved||{x:def.dx||0,y:def.dy||0};
    const clamp=(v,lo,hi)=>lo>hi?lo:Math.max(lo,Math.min(hi,v));
    const offset={x:clamp(requestedOffset.x,g.left+5-natural.left,g.right-5-natural.right),y:clamp(requestedOffset.y,g.top+5-natural.top,g.bottom-5-natural.bottom)};
    const bounds=rectAt(natural.left+offset.x,natural.top+offset.y,width,height);
    const entries=[];
    for(let i=0;i<total;i++){
      const row=Math.floor(i/cols),col=i%cols,members=Math.min(cols,total-row*cols);
      const x=bounds.left+(left?0:(cols-members)*cell)+col*cell;
      const r=rectAt(x,bounds.top+row*cell,cell,cell);
      entries.push({r,edge:members===1?'both':col===0?'left':col===members-1?'right':''});
    }
    const toggle=left?entries.pop():entries.shift();
    const folded=rectAt(left?bounds.left:bounds.right-cell,top?bounds.top:bounds.bottom-cell,cell,cell);
    return {bounds,entries,toggle,folded,offset,left,top};
  }
  function dockGlyph(n){
    // Use only clearly named static commands. Unknown or dynamic icons
    // remain the existing native glyphs, styled monochrome when neutral.
    const icon=n.querySelector('.icon:not(.empty)');if(!icon)return;
    const d=controlDescriptor(n)+' '+controlDescriptor(icon);
    const kinds=[
      ['logout',/(?:^|[\s_-])(?:logout|log-out|logoff)(?:[\s_-]|$)|wyloguj|wylogowywanie/i],
      ['settings',/(?:^|[\s_-])(?:settings|configuration|config)(?:[\s_-]|$)|ustawienia|konfiguracja/i],
      ['calendar',/calendar|kalendarz/i],['clock',/timer|clock|minutnik|zegar/i],
      ['world',/(?:^|[\s_-])world(?:[\s_-]|$)|(?:^|\s)świat(?:\s|$)/i],
      ['mail',/mailbox|(?:^|[\s_-])mail(?:[\s_-]|$)|poczta/i],
      ['quests',/quest|dziennik\s+zadań/i],['search',/(?:^|[\s_-])search(?:[\s_-]|$)|wyszukiwarka/i],
      ['map',/mini[-_ ]?map|minimapa|podręczna\s+mapa/i],
      ['clan',/(?:^|[\s_-])clan(?:[\s_-]|$)|(?:^|\s)klan(?:\s|$)/i],
      ['crown',/ranking|leaderboard/i]
    ];
    const hit=kinds.find(([,re])=>re.test(d));
    if(hit)coreMark(icon,'data-to-dock-glyph',hit[0]);
  }
  function clearDocks(){
    dockStyleObserver?.disconnect();dockStyleObserver=null;
    dockVisibilityObserver?.disconnect();dockVisibilityObserver=null;
    dockStates.clear();dockLayer?.replaceChildren();
  }
  function dockBounds(id,expanded=false){
    const d=dockStates.get(id);if(!d)return null;
    return !expanded&&cfg.dockFolded[id]?d.folded:d.bounds;
  }
  function dockContainsPoint(x,y){
    if(!active||!cfg.dockEnabled||!Number.isFinite(x)||!Number.isFinite(y))return false;
    for(const [id,d] of dockStates){
      const inRect=r=>x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom;
      if(cfg.dockFolded[id]?inRect(d.folded):inRect(d.toggle.r)||d.entries.some(e=>inRect(e.r)))return true;
    }
    return false;
  }
  function updateDockToggle(d){
    const folded=!!cfg.dockFolded[d.id],button=d.button,r=folded?d.folded:d.toggle.r;
    for(const n of d.nodes)n.toggleAttribute('data-to-dock-folded',folded);
    const local=bagHostPosition(r.left,r.top,bagHost);
    button.style.left=local.x+'px';button.style.top=local.y+'px';button.style.width=r.width+'px';button.style.height=r.height+'px';
    button.style.transform='scale('+local.inverseX+','+local.inverseY+')';
    button.style.borderRadius=folded||d.toggle.edge==='both'?'8px':d.toggle.edge==='left'?'8px 0 0 8px':d.toggle.edge==='right'?'0 8px 8px 0':'0';
    button.textContent=folded?(d.left?'›':'‹'):(d.left?'‹':'›');
    button.title=(folded?'Rozwiń ':'Zwiń ')+d.label.toLowerCase();
    button.setAttribute('aria-label',button.title);button.setAttribute('aria-expanded',String(!folded));
  }
  function installDock(def,nodes){
    if(!dockLayer||!bagHost?.isConnected||!nodes.length)return false;
    const measured=nodes.map(n=>({n,r:n.getBoundingClientRect()}));
    // Original reading order, kept stable if the game rebuilds buttons.
    measured.sort((a,b)=>Math.abs(a.r.top-b.r.top)>Math.min(a.r.height,b.r.height)*.6?a.r.top-b.r.top:a.r.left-b.r.left);
    const b=dockRectUnion(measured.map(v=>v.r)),plan=dockLayoutPlan(screenBox(),b,def,measured.length,cfg.dockScale,cfg.offsets[def.id]);
    if(!plan)return false;
    const touched=[];
    try{
      for(let i=0;i<measured.length;i++){
        const n=measured[i].n,entry=plan.entries[i];touched.push(n);
        corePlace(n,entry.r);
        coreMark(n,'data-to-dock',def.id);
        coreMark(n,'data-to-dock-folded');
        if(entry.edge)coreMark(n,'data-to-dock-edge',entry.edge);
        if(n.querySelector('.icon:not(.empty),img,svg'))coreMark(n,'data-to-dock-surface');
        dockGlyph(n);
      }
      const button=document.createElement('button');button.type='button';button.className='dock-toggle';
      const d={...plan,id:def.id,label:def.label,nodes:measured.map(v=>v.n),button};
      dockStates.set(def.id,d);
      const stop=e=>e.stopPropagation();
      for(const ev of ['pointerdown','pointerup','mousedown','mouseup','dblclick','keydown','keyup','wheel','contextmenu'])button.addEventListener(ev,stop);
      button.addEventListener('click',e=>{
        e.stopPropagation();if(!active||itemPointerDown||drag||editing)return;
        cfg.dockFolded[def.id]=!cfg.dockFolded[def.id];save();updateDockToggle(d);positionLauncher();showHandles();cameraInvalidate();
      });
      dockLayer.append(button);updateDockToggle(d);
      return true;
    }catch(_){
      // Unknown transforms: preserve all original game's buttons and
      // revert the entire dock, rather than losing part of its controls.
      for(const n of touched){
        for(const x of [n,...n.querySelectorAll('[data-to-dock-glyph]')]){
          for(const k of coreMarks.get(x)||[])x.removeAttribute(k);
          coreMarks.delete(x);
        }
        for(const k of CORE_KEYS)n.style.removeProperty(k);corePositions.delete(n);
      }
      dockStates.delete(def.id);
      return false;
    }
  }
  function watchDockStyles(){
    dockStyleObserver?.disconnect();
    if(!dockStates.size||typeof MutationObserver!=='function')return;
    dockStyleObserver=new MutationObserver(records=>{
      if(!active)return;
      for(const n of new Set(records.map(r=>r.target))){
        const state=corePositions.get(n);if(!state||!n.isConnected)continue;
        for(const [k,v] of state.vars)if(n.style.getPropertyValue(k)!==v)n.style.setProperty(k,v);
      }
    });
    for(const d of dockStates.values())for(const n of d.nodes)dockStyleObserver.observe(n,{attributes:true,attributeFilter:['style']});
  }
  function watchDockVisibility(candidates){
    dockVisibilityObserver?.disconnect();dockVisibilityObserver=null;
    if(!cfg.dockEnabled||typeof ResizeObserver!=='function')return;
    const known=new Map();
    dockVisibilityObserver=new ResizeObserver(entries=>{
      if(!active)return;
      let changed=false;
      for(const {target:n,contentRect:r} of entries){
        // Visibility via display:none can change without DOM replacement.
        // Ignore all ordinary size/counter changes.
        const hasBox=r.width>0&&r.height>0;
        if(known.has(n)&&known.get(n)!==hasBox)changed=true;
        known.set(n,hasBox);
      }
      if(changed)queueLayout();
    });
    for(const n of candidates)if(!n.closest('.hud-container,.mini-map,.chat-layer,.new-chat-window,.chat-input-wrapper,.bottom-panel-of-bottom-positioner,.main-column,.inventory_wrapper,.character_wrapper,.stats-wrapper')&&(!n.closest('.widget-button')||n.closest('.widget-button')===n))dockVisibilityObserver.observe(n);
  }
  function dockMoveComposite(id,offset){
    const d=dockStates.get(id);if(!d)return;
    const dx=offset.x-d.offset.x,dy=offset.y-d.offset.y;
    for(const n of d.nodes)coreShift(n,dx,dy);
    const shifted=r=>rectAt(r.left+dx,r.top+dy,r.width,r.height);
    d.bounds=shifted(d.bounds);d.folded=shifted(d.folded);
    d.entries=d.entries.map(e=>({...e,r:shifted(e.r)}));d.toggle={...d.toggle,r:shifted(d.toggle.r)};d.offset={...offset};updateDockToggle(d);
  }

  // The parent of the bag navigation is sometimes shared with equipment.
  // In that case move the individual native bag and grid branches together,
  // including their backgrounds, without claiming the entire sidebar.
  function equipmentNodes(candidates){
    const foreign='.stats-wrapper,.inventory_wrapper,.inventory-wrapper,.inventory-grid,.bags-navigation,.new-chat-window,.border-window';
    const safe=n=>!n.matches(foreign)&&!n.querySelector(foreign)&&getComputedStyle(n).display!=='contents'&&!!n.closest('.character_wrapper,.main-column,.positioner.right');
    // Move the real native droppable and its graphics. Do not select the
    // shared character wrapper if it also owns the independent stats.
    return candidates.filter(safe).filter(n=>!candidates.some(m=>m!==n&&safe(m)&&m.contains(n)));
  }
  function inventoryNodes(candidates) {
    const foreign=EQUIPMENT+',.stats-wrapper,.new-chat-window,.chat-input-wrapper,.mini-map,.border-window,[data-to-eq-control]';
    const safe=n=>!n.matches(foreign)&&!n.querySelector(foreign)&&getComputedStyle(n).display!=='contents';
    const valid=candidates.filter(n=>safe(n)&&!!n.closest('.main-column,.positioner.right,.inventory_wrapper,.inventory-wrapper')&&(!n.matches('.scroll-pane')||!!n.closest('.inventory_wrapper,.inventory-wrapper')));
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
      n.removeAttribute('data-to-inventory-decor-hit');n.removeAttribute('data-to-inventory-items');n.removeAttribute('data-to-bag-grid');n.removeAttribute('data-to-bag-row');n.removeAttribute('data-to-eq-control');n.removeAttribute('data-to-native-grid-texture');n.removeAttribute('data-to-grid-skin');n.removeAttribute('data-to-grid-clear');n.removeAttribute('data-to-bag-slot-skin');n.removeAttribute('data-to-bag-art');n.removeAttribute('data-to-bag-art-images');n.removeAttribute('data-to-bag-before-clear');n.removeAttribute('data-to-bag-after-clear');n.style.removeProperty('--to-bag-art-images');
      for(const key of ['--to-grid-cols','--to-grid-rows','--to-grid-cell-w','--to-grid-cell-h','--to-grid-offset-x','--to-grid-offset-y'])n.style.removeProperty(key);
    }
    alignedModuleNodes.clear();
  }
  function markModule(n,attr){
    alignedModuleNodes.add(n);n.setAttribute(attr,'');
  }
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
  const INVENTORY_BACKING_HIT='.inventory-grid-bg,.bags-navigation-bg,.interface-element-item-slot-grid-stretch,.interface-element-one-item-slot-background-to-repeat,.interface-element-one-black-tile,.interface-element-one-gray-tile,.background,.bg,.border,.grid-bg,.grid-background,.slots-bg,.slots-background';
  const INVENTORY_LIVE_HIT='.inventory-grid,.inventory_wrapper,.inventory-wrapper,.scroll-pane,.scroll-wrapper,.bags-navigation,.bag-slot-wrapper,.item,.eq-slot,.equipment-wrapper,button,input,textarea,a,[role="button"],[tip-id],[data-tip-type]';
  function markInventoryBacking(n){
    if(!n.matches(INVENTORY_BACKING_HIT)||n.matches(INVENTORY_LIVE_HIT)||
       n.querySelector(INVENTORY_LIVE_HIT)||(!n.matches('.inventory-grid-bg,.bags-navigation-bg,.interface-element-item-slot-grid-stretch')&&n.querySelector('.slot,.item-slot')))return;
    markModule(n,'data-to-inventory-decor-hit');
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
        markModule(n,'data-to-grid-clear');markInventoryBacking(n);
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
      if(n.matches('.bags-navigation-bg,.bags-navigation')||tight){markModule(n,'data-to-grid-clear');markInventoryBacking(n);}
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
    // Skin the native grid without shifting its internal drop targets.
    applyBagGridSkin(grid,backgrounds,nodes);
    for(const n of backgrounds)markInventoryBacking(n);
    for(const n of partsOf(nodes,'.inventory_wrapper .scroll-pane,.inventory-wrapper .scroll-pane')){
      // Raise only the existing positioned item plane above its decorative
      // sibling; never resize it or unclip rows from a different bag.
      if(getComputedStyle(n).position!=='static'&&!n.contains(grid))markModule(n,'data-to-inventory-items');
      const clip=n.closest('.scroll-wrapper');
      if(clip&&!clip.contains(grid)&&clip.closest('.inventory_wrapper,.inventory-wrapper')&&getComputedStyle(clip).position!=='static')markModule(clip,'data-to-inventory-items');
    }
    const rows=partsOf(nodes,'.bags-navigation').filter(n=>!n.contains(grid));
    const slots=partsOf(nodes,'.bag-slot-wrapper').filter(n=>!grid.contains(n));
    for(const slot of slots)skinBagSlot(slot);
    clearBagRowBackings(rows,slots,nodes);
    const row=rows[0],slotBounds=bounds(slots,true),rb=row?.getBoundingClientRect();
    const bar=slotBounds||rb;
    if(row&&rb&&bar&&rb.width<=bar.right-bar.left+24&&(!slots.length||slots.every(n=>row.contains(n))))markModule(row,'data-to-bag-row');
    else for(const n of slots)markModule(n,'data-to-bag-row');
  }
  function moduleBounds(id,nodes){
    // Use painted parts rather than full-size transparent wrappers for
    // alignment, clamping, handles and the fold switch.
    if(id==='inventory'){
      const parts=partsOf(nodes,'.inventory-grid,.inventory-grid-bg,.bags-navigation,.bag-slot-wrapper').filter(n=>!n.hasAttribute('data-to-grid-clear')&&(!n.matches('.bags-navigation')||!n.querySelector('.bag-slot-wrapper')));
      return bounds(parts.length?parts:nodes,true);
    }
    if(id==='equipment'){
      // Some builds use a zero-area equipment container with absolute
      // slots. Include the real painted slots so the handle still exists.
      const parts=partsOf(nodes,'.equipment-wrapper,.equipment-wrapper-outline,.eq-slot,[data-to-eq-control]');
      return bounds([...new Set([...nodes,...parts])],true);
    }
    return bounds(nodes,true);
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
  function bagTogglePosition(bar,g,gridLeft=bar.left,w=58,h=25){
    const x=gridLeft,y=(bar.top+bar.bottom-h)/2;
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
    // A held item is not a request to hide the fold control. It remains at
    // the same position while native drag handlers run, including during edit.
    bagToggle.hidden=!active||cfg.hideInventory||!bar;
    if(bagToggle.hidden)return;
    const grid=partsOf(nodes,'.inventory-grid').find(n=>n.getBoundingClientRect().width>100);
    const left=grid?.getBoundingClientRect().left??moduleBounds('inventory',nodes)?.left??bar.left;
    const {x,y}=bagTogglePosition(bar,screenBox(),left);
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
    for(const n of nodes){if(!rendered(n))continue;clearMove(n);}
  }
  function unclipChat(nodes){
    for(const n of nodes)for(let p=n.parentElement;p&&p!==game;p=p.parentElement){
      if(p.matches('.positioner,.positioner > .content,.chat-layer,.interface-layer'))p.setAttribute('data-to-unclip','');
    }
  }
  function sameChatRect(a,b){return !!a&&!!b&&['left','top','width','height'].every(k=>Math.abs(a[k]-b[k])<1.5);}
  const CHAT_SURFACE_SELECTOR='.new-chat-window,.chat-input-wrapper,.chat-layer .magic-input-wrapper';
  const CHAT_INTERACTIVE='input,textarea,button,select,a,[contenteditable],[role="textbox"],[role="button"],[tabindex],.magic-input-wrapper,.control-wrapper,.scrollbar-wrapper,.widget-button,.button,.menu-card,.input-channel-item,.chat-config-wrapper,.new-chat-message,[tip-id],[data-tip-type]';
  function chatContainsPoint(x,y){
    if(!active||cfg.hideChat||!game?.isConnected||!Number.isFinite(x)||!Number.isFinite(y))return false;
    return [...game.querySelectorAll(CHAT_SURFACE_SELECTOR)].some(node=>{
      if(!visible(node)||getComputedStyle(node).visibility!=='visible')return false;
      const r=node.getBoundingClientRect();
      return x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom;
    });
  }
  function ensureChatMapClickGuard(){
    let map;try{map=page.Engine?.map;}catch(_){return false;}
    if(!active||!map||typeof map.onclick!=='function')return false;
    if(chatMapClickHooks.get(map)===map.onclick)return true;
    const nativeClick=map.onclick;
    // Only map walking under the visible chat and Core is filtered. Do not stop input events at
    // document level or interfere with the native chat's keyboard shortcuts.
    function guardedMapClick(event){
      if(chatContainsPoint(event?.clientX,event?.clientY)||coreContainsPoint(event?.clientX,event?.clientY)||dockContainsPoint(event?.clientX,event?.clientY))return;
      return nativeClick.apply(this,arguments);
    }
    try{
      map.onclick=guardedMapClick;
      if(map.onclick!==guardedMapClick)return false;
      chatMapClickHooks.set(map,guardedMapClick);return true;
    }catch(_){return false;}
  }
  function bindChatHitSurfaces(nodes){
    for(const node of nodes){
      if(chatHitSurfaces.has(node))continue;
      chatHitSurfaces.add(node);
      // Blank panel space must never bubble a walking click to an ancestor.
      // Let actual links, input, channels, chat messages and scrolling retain
      // their existing native handlers (including delegated handlers).
      const stopBlank=e=>{
        if(!active||cfg.hideChat||!visible(node))return;
        if(e.target?.closest?.(CHAT_INTERACTIVE))return;
        e.stopPropagation();
      };
      for(const type of ['pointerdown','mousedown','mouseup','click','dblclick'])node.addEventListener(type,stopBlank);
      if(node.matches(CHAT_INPUT))node.addEventListener('click',e=>{
        if(!active||cfg.hideChat)return;
        const field=e.target?.closest?.('.magic-input-wrapper');
        if(!field||!node.contains(field)||e.target.closest('button,a,select,[role="button"]'))return;
        // A click on padding of the native composer should focus its existing
        // visible editable element; no fabricated key or click events.
        const editable=field.matches('input:not([type="hidden"]),textarea,[contenteditable="true"]')?field:
          [...field.querySelectorAll('input:not([type="hidden"]),textarea,[contenteditable="true"]')].find(n=>visible(n)&&!n.disabled&&!n.readOnly);
        if(editable&&visible(editable)&&!editable.disabled&&!editable.readOnly&&!field.contains(document.activeElement)){
          try{editable.focus({preventScroll:true});}catch(_){}
        }
      });
    }
  }
  function syncChatGeometry(nodes,force=false){
    const pane=nodes.find(n=>n.matches('.new-chat-window')&&rendered(n));
    // Native C often switches display:none. Keep the existing size and translation
    // untouched while hidden, rather than resetting to the original game layout.
    if(!pane){unclipChat(nodes);return;}
    const inputs=chatInputs(pane,nodes).filter(rendered),all=[pane,...inputs];
    bindChatHitSurfaces(all);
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
  const CHAT_VARS=['--to-chat-w','--to-chat-h','--to-chat-anchor-x','--to-chat-anchor-y',...MOVE_KEYS];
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
  // Core positions only native objects, never reparents or clones shortcuts.
  // The only new DOM is a pointer-transparent card mirroring native values.
  const CORE_PROFILE='.interface-layer .positioner.top .hud-container';
  const CORE_ACTION='.bottom-panel-of-bottom-positioner';
  const CORE_DISCOVERY='.usable-item-container,.hp-indicator-wrapper,.hp-indicator,.hpp,.exp-bar-wrapper,.pointer-exp,.pointer-ttl,.slots,.usable-slot,.skill-usable-slots,.skill-usable-slot,.battle-bars-wrapper,.lagmeter';
  const CORE_KEYS=['--to-core-bx','--to-core-by','--to-core-bz','--to-core-x','--to-core-y','--to-core-sx','--to-core-sy'];
  const corePositions=new Map(),coreMarks=new Map(),coreUnclip=new Set();
  let coreState=null,coreCard=null,coreValueObserver=null,coreStyleObserver=null,coreSizeObserver=null,profileAlignTimer=0;
  let coreStatus='Core: oczekiwanie na interfejs gry';

  function coreScaleSetting(value){
    const n=Number(value);
    return Number.isFinite(n)?Math.max(65,Math.min(135,Math.round(n))):100;
  }
  function percentFromText(value){
    const match=String(value??'').match(/(?:^|[^\d.,-])(\d+(?:[.,]\d+)?)\s*%/);
    if(!match)return null;
    const n=Number(match[1].replace(',','.'));
    return Number.isFinite(n)&&n>=0&&n<=100?{value:n,label:match[1].replace('.',',')+'%'}:null;
  }
  function rectAt(left,top,width,height){return {left,top,width,height,right:left+width,bottom:top+height};}
  function coreLayoutPlan(g,profile,requested,count){
    // Logical screen dimensions, independent of the client's UI zoom.
    // The existing profile is uniformly fitted, so currency buttons remain
    // intact. Scale down automatically only if the viewport is too narrow.
    const width=Math.min(368,Math.max(245,profile.width));
    const fit=Math.min(width/profile.width,61/profile.height);
    const cw=profile.width*fit,ch=profile.height*fit;
    const cell=40,gap=3,wingGap=8,wingW=4*cell+3*gap;
    const total=cw+2*(wingW+wingGap);
    const meterH=38,baseH=ch+meterH;
    const scale=Math.min(coreScaleSetting(requested)/100,Math.max(.15,(g.right-g.left-12)/total),Math.max(.15,(g.bottom-g.top-12)/baseH));
    const fullW=total*scale,left=(g.left+g.right-fullW)/2,top=g.top+7;
    const center=left+(wingW+wingGap)*scale;
    const profileRect=rectAt(center,top,cw*scale,ch*scale);
    const meter=rectAt(center,profileRect.bottom-1,cw*scale,meterH*scale);
    const wingY=top+(baseH-cell)*scale/2;
    const slots=[];
    for(let i=0;i<count;i++){
      const side=i<4?left:center+(cw+wingGap)*scale;
      const col=i<4?i:i-4;
      if(i<8)slots.push(rectAt(side+col*(cell+gap)*scale,wingY,cell*scale,cell*scale));
      else slots.push(rectAt(center+((i-8)%8)*(cell+gap)*scale,meter.bottom+(3+Math.floor((i-8)/8)*(cell+gap))*scale,cell*scale,cell*scale));
    }
    const mx=meter.width/360,my=meter.height/38;
    const hp=rectAt(meter.left+6*mx,meter.top+4*my,320*mx,16*my);
    const xp=rectAt(meter.left+6*mx,meter.top+24*my,255*mx,10*my);
    const ttl=rectAt(meter.left+266*mx,xp.top,60*mx,10*my);
    const ping=rectAt(meter.left+330*mx,meter.top+6*my,26*mx,26*my);
    return {scale,profile:profileRect,meter,slots,hp,xp,ttl,ping,left,top,width:fullW};
  }
  function coreMark(n,key,value=''){
    if(!n)return;
    if(!coreMarks.has(n))coreMarks.set(n,new Set());
    coreMarks.get(n).add(key);n.setAttribute(key,value);
  }
  function clearCore(removeCard=true){
    clearCoreTips();clearShortcutHits();if(profileAlignTimer)clearTimeout(profileAlignTimer);profileAlignTimer=0;
    coreValueObserver?.disconnect();coreValueObserver=null;
    coreStyleObserver?.disconnect();coreStyleObserver=null;
    coreSizeObserver?.disconnect();coreSizeObserver=null;
    for(const [n,keys] of coreMarks)for(const k of keys)n.removeAttribute(k);
    coreMarks.clear();
    for(const n of coreUnclip)n.removeAttribute('data-to-unclip');coreUnclip.clear();
    for(const n of corePositions.keys())for(const k of CORE_KEYS)n.style.removeProperty(k);
    corePositions.clear();coreState=null;
    if(coreCard){if(removeCard){coreCard.remove();coreCard=null;}else coreCard.hidden=true;}
  }
  function coreWrite(n,state,key,value){
    const v=String(value);state.vars.set(key,v);
    if(n.style.getPropertyValue(key)!==v)n.style.setProperty(key,v);
  }
  function corePosition(n){
    if(corePositions.has(n))return corePositions.get(n);
    const st=getComputedStyle(n),base=nativeTranslateParts(st.translate);
    const ns=(!st.scale||st.scale==='none')?[1,1]:st.scale.split(/\s+/).map(Number);
    const sc=moveScale(n);
    if(!sc||ns.some(v=>!Number.isFinite(v)||v<=0))throw Error('Skala elementu NI');
    const state={x:0,y:0,sx:ns[0],sy:ns[1]??ns[0],nativeSx:ns[0],nativeSy:ns[1]??ns[0],vars:new Map()};
    corePositions.set(n,state);
    for(let i=0;i<3;i++)coreWrite(n,state,'--to-core-b'+['x','y','z'][i],base[i]);
    coreWrite(n,state,'--to-core-x','0px');coreWrite(n,state,'--to-core-y','0px');
    coreWrite(n,state,'--to-core-sx',state.sx);coreWrite(n,state,'--to-core-sy',state.sy);
    coreMark(n,'data-to-core-pos');
    for(let p=n.parentElement;p&&p!==game;p=p.parentElement){
      const st=getComputedStyle(p),clipped=/hidden|clip/.test(st.overflowX||'')||/hidden|clip/.test(st.overflowY||'');
      if(p.matches('.positioner,.positioner > .content,.interface-layer,.bottom-panel-of-bottom-positioner,.slots,.skill-usable-slots,.bottom-panel-pointer-bg,.hp-indicator-wrapper,.exp-bar-wrapper')||
         (clipped&&!p.matches('.scroll-wrapper,.scroll-pane,.inventory_wrapper,.inventory-wrapper'))){
        if(!p.hasAttribute('data-to-unclip')){p.setAttribute('data-to-unclip','');coreUnclip.add(p);}
      }
    }
    return state;
  }
  function coreShift(n,dx,dy){
    const s=corePosition(n),sc=moveScale(n);
    if(!sc)throw Error('Przesunięcie Core');
    s.x+=dx/sc.x;s.y+=dy/sc.y;
    coreWrite(n,s,'--to-core-x',s.x+'px');coreWrite(n,s,'--to-core-y',s.y+'px');
  }
  function corePlace(n,target,mode='stretch'){
    const s=corePosition(n);
    let r=n.getBoundingClientRect();
    if(mode!=='move'){
      if(r.width<=0||r.height<=0)throw Error('Brak wymiarów elementu NI');
      let fx=target.width/r.width,fy=target.height/r.height;
      if(mode==='uniform')fx=fy=Math.min(fx,fy);
      if(!Number.isFinite(fx)||!Number.isFinite(fy)||fx<=0||fy<=0)throw Error('Nieprawidłowy wymiar Core');
      s.sx*=fx;s.sy*=fy;
      coreWrite(n,s,'--to-core-sx',s.sx);coreWrite(n,s,'--to-core-sy',s.sy);
      r=n.getBoundingClientRect();
    }
    const x=target.left+(mode==='uniform'?(target.width-r.width)/2:0);
    const y=target.top+(mode==='uniform'?(target.height-r.height)/2:0);
    coreShift(n,x-r.left,y-r.top);
    r=n.getBoundingClientRect();
    if(Math.abs(r.left-x)>3||Math.abs(r.top-y)>3)throw Error('NI nie przyjęło położenia');
    if(mode==='stretch'&&(Math.abs(r.width-target.width)>3||Math.abs(r.height-target.height)>3))throw Error('NI nie przyjęło skali');
    return r;
  }
  function coreUnion(rects){
    const r=rects.filter(a=>a&&a.width>0&&a.height>0);
    if(!r.length)return null;
    const left=Math.min(...r.map(a=>a.left)),top=Math.min(...r.map(a=>a.top));
    return rectAt(left,top,Math.max(...r.map(a=>a.right))-left,Math.max(...r.map(a=>a.bottom))-top);
  }
  function coreTargets(s=coreState){
    return s?[s.profile,s.card,...s.slots,...s.extra].filter(n=>n?.isConnected&&visible(n)):[];
  }
  function coreBounds(){return coreUnion(coreTargets().map(n=>n.getBoundingClientRect()));}
  function coreContainsPoint(x,y){
    if(!active||!coreState||!Number.isFinite(x)||!Number.isFinite(y))return false;
    return coreTargets().some(n=>{const r=n.getBoundingClientRect();return x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom;});
  }

  // Identify the real HUD controls before any transformations. Retain the
  // native elements (including purchase buttons and map type), never copy
  // dynamic player data into new controls.
  function coreProfileFields(profile){
    const b=profile.getBoundingClientRect();
    const text=n=>nativeValueText(n);
    const measurements=new Map();
    const norm=n=>{if(measurements.has(n))return measurements.get(n);const r=n.getBoundingClientRect(),v={x:(r.left+r.width/2-b.left)/b.width,y:(r.top+r.height/2-b.top)/b.height,w:r.width,h:r.height};measurements.set(n,v);return v;};
    const nodes=[...profile.querySelectorAll('*')].filter(n=>{
      const r=norm(n),cs=getComputedStyle(n);
      return r.w>2&&r.h>2&&r.w<b.width*.96&&r.h<b.height*.85&&cs.display!=='none'&&cs.visibility!=='hidden';
    });
    const leaves=nodes.filter(n=>text(n)&&![...n.children].some(c=>text(c)));
    const numeric=n=>/^[+-]?\s*\d(?:[\d\s.,’']*\d)?\s*(?:g|k|m|b|t|kk|mln|mld|zł|sł|sl)?$/iu.test(text(n));
    const used=new Set();
    const independent=n=>!used.has(n)&&![...used].some(u=>u.contains(n)||n.contains(u));
    const choose=(list,x,y)=>list.filter(independent).sort((a,b)=>{
      const d=n=>{const p=norm(n);return Math.abs(p.x-x)+1.4*Math.abs(p.y-y);};return d(a)-d(b);
    })[0];
    const fields={};
    const put=(name,n)=>{
      if(!n||!independent(n))return;
      // Lift only to a tight native tooltip owner containing the very
      // same information; never use a shared row as a hover rectangle.
      let root=n;
      for(let p=n.parentElement;p&&p!==profile;p=p.parentElement){
        if(!independent(p)||text(p)!==text(n))break;
        const a=norm(n),q=norm(p);
        if(q.w>Math.max(a.w*1.6,a.w+12)||q.h>Math.max(a.h*1.6,a.h+8))break;
        if(p.matches('[tip-id],[data-tip-type],[title],.map-name,.herogold,.herocredits'))root=p;
      }
      fields[name]=root;used.add(root);
    };
    put('coords',choose(leaves.filter(n=>/^\(\s*\d+\s*,\s*\d+\s*\)$/.test(text(n))),.65,.5));
    put('nick',choose(leaves.filter(n=>/\(\s*\d+\s*[a-ząćęłńóśźż]+\s*\)$/i.test(text(n))),.5,.15)
      ||choose(leaves.filter(n=>norm(n).y<.38&&!numeric(n)&&text(n).length>2),.5,.15));
    const middle=leaves.filter(n=>norm(n).y>.25&&norm(n).y<.78&&!numeric(n)&&text(n).length>1);
    put('map',choose(leaves.filter(n=>n.closest('.map-name')&&!numeric(n)),.28,.5)
      ||choose(middle.filter(n=>norm(n).x<.58),.28,.5));
    put('world',choose(middle.filter(n=>norm(n).x>.60),.85,.5));
    put('gold',choose(leaves.filter(n=>n.closest('.herogold')&&numeric(n)),.33,.84)
      ||choose(leaves.filter(n=>numeric(n)&&norm(n).y>.55&&norm(n).x<.57),.33,.84));
    put('credits',choose(leaves.filter(n=>n.closest('.herocredits')&&numeric(n)),.78,.84)
      ||choose(leaves.filter(n=>numeric(n)&&norm(n).y>.55&&norm(n).x>=.57),.78,.84));
    // Do not partially rearrange an unrecognized profile.
    if(!['nick','map','coords','world','gold','credits'].every(k=>fields[k]))return {};
    const controls=nodes.filter(n=>{
      const r=norm(n),cl=typeof n.className==='string'?n.className:'';
      return r.w>=8&&r.w<=36&&r.h>=8&&r.h<=36&&r.y>.52&&
        (/plus|button|btn|add/i.test(cl)||n.matches('button,[role="button"]')||text(n)==='+');
    });
    put('plusGold',choose(controls.filter(n=>norm(n).x<.55),.23,.84));
    put('plusCredits',choose(controls.filter(n=>norm(n).x>=.55),.59,.84));
    const dot=choose(nodes.filter(n=>{const r=norm(n);return !text(n)&&r.x<.22&&r.y>.28&&r.y<.76&&r.w>=7&&r.w<=25&&r.h>=7&&r.h<=25;}),.1,.5);
    put('dot',dot);
    return fields;
  }
  function coreArrangeProfile(fields,b){
    if(!fields.nick)return;
    for(const n of [fields.gold,fields.credits]){
      const shell=n.closest('.herogold,.herocredits');
      if(shell&&shell!==n&&!Object.values(fields).includes(shell))coreMark(shell,'data-to-core-currency-shell');
    }
    // Disjoint, three-row cells. Numeric values and controls retain their
    // proportions at the selected Core size; long labels shrink to fit.
    const cells={
      nick:[.03,.02,.94,.28],dot:[.02,.36,.065,.28],
      map:[fields.dot ? .10:.03,.36,fields.dot ? .45:.52,.28],
      coords:[.56,.36,.20,.28],world:[.77,.36,.21,.28],
      plusGold:[.04,.69,.08,.28],gold:[fields.plusGold ? .13:.04,.69,fields.plusGold ? .35:.44,.28],
      plusCredits:[.52,.69,.08,.28],credits:[fields.plusCredits ? .61:.52,.69,fields.plusCredits ? .35:.44,.28]
    };
    for(const [role,n] of Object.entries(fields)){
      const [x,y,w,h]=cells[role],target=rectAt(b.left+b.width*x,b.top+b.height*y,b.width*w,b.height*h);
      const state=corePositions.get(n);
      if(state){state.sx=state.nativeSx;state.sy=state.nativeSy;coreWrite(n,state,'--to-core-sx',state.sx);coreWrite(n,state,'--to-core-sy',state.sy);}
      const r=n.getBoundingClientRect(),fit=Math.min(1,target.width/r.width,target.height/r.height);
      if(!Number.isFinite(fit)||fit<=0)continue;
      try{
        coreMark(n,'data-to-core-field',role);
        const labelW=r.width*fit,labelH=r.height*fit;
        corePlace(n,rectAt(target.left+((role==='map')?0:(target.width-labelW)/2),target.top+(target.height-labelH)/2,labelW,labelH),'uniform');
      }catch(_){ // A single unknown field must not disable the entire Core.
        if(corePositions.has(n)){for(const k of CORE_KEYS)n.style.removeProperty(k);corePositions.delete(n);}
        n.removeAttribute('data-to-core-pos');n.removeAttribute('data-to-core-field');
      }
    }
  }
  function coreNativePings(){
    if(!game)return [];
    return [...game.querySelectorAll('.interface-layer .positioner.bottom .lagmeter,.interface-layer .bottom-panel-of-bottom-positioner .lagmeter')].filter(n=>!n.closest(NOT_HUD));
  }

  // Native tooltip ownership remains in the game. Limit only the exact
  // HUD experience tooltip to the visible EXP strip, and anchor a normal
  // tooltip from an actual Core field to that field.
  const CORE_TIP_SELECTOR='.tip-wrapper.normal-tip';
  const CORE_HOVER_SELECTOR='[data-to-core-hit],[data-to-core-field],[data-to-core-ping]';
  let coreTipObserver=null,coreTipFrame=0,coreTipPointer=null,coreTipOwner=null,coreTipTimers=[];
  const coreTipMoved=new Set();
  function coreClearTip(n){
    n.removeAttribute('data-to-core-tip-hidden');n.removeAttribute('data-to-core-tip-offset');
    for(const k of ['bx','by','bz','x','y'])n.style.removeProperty('--to-tip-'+k);
    coreTipMoved.delete(n);
  }
  function stopCoreTipSession(){
    coreTipObserver?.disconnect();coreTipObserver=null;
    for(const timer of coreTipTimers)clearTimeout(timer);coreTipTimers=[];
    if(coreTipFrame)cancelAnimationFrame(coreTipFrame);coreTipFrame=0;
    coreTipPointer=null;coreTipOwner=null;
    for(const n of [...coreTipMoved])coreClearTip(n);
  }
  function clearCoreTips(){
    if(game){
      game.removeEventListener('pointerover',coreTipMove,true);
      game.removeEventListener('pointerout',coreTipOut,true);
    }
    window.removeEventListener('blur',stopCoreTipSession);
    stopCoreTipSession();
  }
  function coreTipQueue(){
    if(coreTipOwner&&!coreTipFrame)coreTipFrame=requestAnimationFrame(()=>{coreTipFrame=0;updateCoreTips();});
  }
  function coreTipMove(e){
    const owner=e.target?.closest?.(CORE_HOVER_SELECTOR);
    if(owner===coreTipOwner)return; // ordinary mouse movement costs nothing
    stopCoreTipSession();
    if(!owner||!coreState||!active||itemPointerDown)return;
    coreTipOwner=owner;coreTipPointer={x:e.clientX,y:e.clientY,target:e.target};
    if(!coreTipAnchor()){stopCoreTipSession();return;}
    // Observe only actual native tooltip layers WHILE hovering a Core field.
    // No style observer: writing our own translate cannot trigger a loop.
    const layers=[...document.querySelectorAll('.tip-layer')].filter(n=>!n.closest('.sticky-tips-layer'));
    if(layers.length&&typeof MutationObserver==='function'){
      coreTipObserver=new MutationObserver(records=>{
        if(records.some(r=>r.target.closest?.(CORE_TIP_SELECTOR)||[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches(CORE_TIP_SELECTOR)||n.childElementCount&&n.querySelector(CORE_TIP_SELECTOR)))))coreTipQueue();
      });
      for(const layer of layers)coreTipObserver.observe(layer,{childList:true,subtree:true,characterData:true});
    }
    // Some NI builds change just CSS visibility. Three bounded checks
    // cover native hover delays, even when the tooltip lives outside a layer.
    coreTipQueue();
    for(const wait of [80,250,450])coreTipTimers.push(setTimeout(coreTipQueue,wait));
  }
  function coreTipOut(e){
    if(!coreTipOwner)return;
    if(e.relatedTarget?.closest?.(CORE_HOVER_SELECTOR)===coreTipOwner)return;
    stopCoreTipSession();
  }
  function coreTipAnchor(){
    const s=coreState,p=coreTipPointer;
    if(!s||!p)return null;
    const contains=n=>{const r=n?.getBoundingClientRect();return r&&p.x>=r.left&&p.x<r.right&&p.y>=r.top&&p.y<r.bottom;};
    const role=p.target?.closest?.(CORE_HOVER_SELECTOR);
    if(!role||!game.contains(role))return null;
    const type=role.getAttribute('data-to-core-hit');
    const n=type==='hp'?s.card.querySelector('.to-core-health'):type==='xp'?s.card.querySelector('.to-core-xp'):type==='ttl'?s.card.querySelector('.to-core-ttl'):role;
    return contains(n)?{role:type||role.getAttribute('data-to-core-field')||'ping',node:n}:null;
  }
  function coreAnchorTip(tip,anchor){
    const r=tip.getBoundingClientRect(),a=anchor.getBoundingClientRect(),g=screenBox();
    if(r.width<=0||r.height<=0)return;
    const x=Math.max(g.left+4,Math.min((a.left+a.right-r.width)/2,g.right-r.width-4));
    const y=a.bottom+r.height+8<=g.bottom?a.bottom+5:Math.max(g.top+4,a.top-r.height-5);
    if(Math.abs(r.left-x)<1&&Math.abs(r.top-y)<1)return;
    if(!tip.hasAttribute('data-to-core-tip-offset')){
      const base=nativeTranslateParts(getComputedStyle(tip).translate);
      for(let i=0;i<3;i++)tip.style.setProperty('--to-tip-b'+['x','y','z'][i],base[i]);
      tip.setAttribute('data-to-core-tip-offset','');coreTipMoved.add(tip);
    }
    const now=tip.getBoundingClientRect(),sc=moveScale(tip);
    if(!sc)return;
    tip.style.setProperty('--to-tip-x',((parseFloat(tip.style.getPropertyValue('--to-tip-x'))||0)+(x-now.left)/sc.x)+'px');
    tip.style.setProperty('--to-tip-y',((parseFloat(tip.style.getPropertyValue('--to-tip-y'))||0)+(y-now.top)/sc.y)+'px');
  }
  function updateCoreTips(){
    if(!active||!coreState||!coreTipOwner)return;
    const anchor=coreTipAnchor();if(!anchor)return;
    for(const tip of [...coreTipMoved])if(!tip.isConnected||!rendered(tip))coreClearTip(tip);
    for(const tip of document.querySelectorAll(CORE_TIP_SELECTOR)){
      if(!rendered(tip)||tip.closest('.sticky-tips-layer')||tip.matches('.t_item,[data-type="t_item"]')||tip.querySelector('.item-head,.t_item'))continue;
      const t=nativeValueText(tip),exp=/\b(?:Doświadczenie|Experience)\s*:/iu.test(t)&&/(?:poziomu|next level|to level)/iu.test(t);
      if(exp&&anchor.role!=='xp'){
        if(!tip.hasAttribute('data-to-core-tip-hidden')){tip.setAttribute('data-to-core-tip-hidden','');coreTipMoved.add(tip);}
        continue;
      }
      if(tip.hasAttribute('data-to-core-tip-hidden'))tip.removeAttribute('data-to-core-tip-hidden');
      if(visible(tip)&&(exp||anchor.role!=='xp'))coreAnchorTip(tip,anchor.node);
      else if(coreTipMoved.has(tip))coreClearTip(tip);
    }
  }
  function watchCoreTips(){
    if(!game)return;
    game.addEventListener('pointerover',coreTipMove,true);
    game.addEventListener('pointerout',coreTipOut,true);
    window.addEventListener('blur',stopCoreTipSession);
  }

  function coreMeasurable(n){
    if(!n?.isConnected||!n.getClientRects().length)return false;
    const r=n.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(n).display!=='none';
  }
  function coreSource(action){
    const wrapper=action.querySelector('.hp-indicator-wrapper'),indicator=action.querySelector('.hp-indicator');
    return {hpNode:action.querySelector('.hp-indicator .hpp,.hp-indicator-wrapper .hpp'),
      hpHit:wrapper&&rendered(wrapper)?wrapper:indicator||wrapper,
      xpNode:action.querySelector('.bottom-panel-pointer-bg .pointer-exp,.pointer-exp'),
      xpHit:action.querySelector('.exp-bar-wrapper'),
      ttlNode:action.querySelector('.bottom-panel-pointer-bg .pointer-ttl,.pointer-ttl')};
  }
  function coreExperienceHits(source){
    const shell=source.xpHit;
    if(!shell)return [];
    const descendants=[...shell.querySelectorAll('.exp-progress,[tip-id],[data-tip-type]')].filter(n=>
      n!==source.xpNode&&!n.closest('.pointer-exp,.pointer-ttl,.noexp')&&coreMeasurable(n));
    const progress=descendants.filter(n=>n.matches('.exp-progress'));
    // Prefer the actual native exp-progress blocks (left/right in NI).
    // If a real tip is bound to an inner progress element, retain its
    // native parent and geometry with the same scaling.
    return (progress.length?progress:descendants).filter((n,_,all)=>!all.some(m=>m!==n&&m.contains(n)));
  }
  const coreIssues=[];
  let coreInstallStage='oczekiwanie';
  function noteCoreIssue(issue){if(!coreIssues.includes(issue))coreIssues.push(issue);}
  function tryCorePart(label,work){
    const positions=new Set(corePositions.keys());
    const marks=new Map([...coreMarks].map(([n,keys])=>[n,new Set(keys)]));
    const unclip=new Set(coreUnclip);
    try{work();return true;}
    catch(_){
      // These optional parts only move their own new native nodes. Remove
      // any partially applied transforms/markers, leaving required HUD
      // elements, settings and the native game's state untouched.
      for(const n of [...corePositions.keys()])if(!positions.has(n)){
        for(const k of CORE_KEYS)n.style.removeProperty(k);
        corePositions.delete(n);
      }
      for(const [n,keys] of [...coreMarks]){
        const before=marks.get(n);
        for(const key of [...keys])if(!before?.has(key)){n.removeAttribute(key);keys.delete(key);}
        if(!keys.size)coreMarks.delete(n);
      }
      for(const n of [...coreUnclip])if(!unclip.has(n)){n.removeAttribute('data-to-unclip');coreUnclip.delete(n);}
      noteCoreIssue(label);return false;
    }
  }
  function coreZeroExperienceOwners(shell){
    // Use real native tooltip owners, not the percentage-only label.
    // A native absolutely positioned overlay is evidence of a live bar
    // even when the owner and its structural wrapper have a 0px height.
    if(!shell||!shell.isConnected||!shell.getClientRects().length)return [];
    const cs=getComputedStyle(shell);
    if(cs.visibility==='hidden'||cs.display==='none')return [];
    return [...shell.querySelectorAll('.exp-progress[tip-id],.exp-progress[data-tip-type]')].map(n=>{
      const st=getComputedStyle(n);
      if(!n.isConnected||st.display==='none'||st.visibility==='hidden'||!['absolute','fixed'].includes(st.position))return null;
      const art=[...n.querySelectorAll('.overlay,.progress')].find(m=>coreMeasurable(m)&&getComputedStyle(m).visibility!=='hidden');
      return art?{n,r:art.getBoundingClientRect()}:null;
    }).filter(Boolean).sort((a,b)=>a.r.left-b.r.left);
  }
  function placeZeroCoreExperience(shell,owners,target){
    coreMark(shell,'data-to-core-xp-shell');
    const total=owners.reduce((v,o)=>v+o.r.width,0);
    if(!total)throw Error('Brak geometrii natywnego EXP');
    let offset=0,placed=0;
    for(const {n,r} of owners){
      const w=target.width*r.width/total,part=rectAt(target.left+offset,target.top,w,target.height);
      offset+=w;
      const ok=tryCorePart('EXP: nie udało się dopasować natywnego hitboxa',()=>{
        coreMark(n,'data-to-core-xp-surface');
        corePlace(n,part);
        coreMark(n,'data-to-core-hit','xp');
      });
      if(ok)placed++;
      else coreMark(n,'data-to-core-xp-unavailable');
    }
    if(!placed)coreMark(shell,'data-to-core-xp-unavailable');
  }
  function placeCoreExperience(source,hits,target){
    const shell=source.xpHit;
    if(source.xpNode&&source.xpNode!==shell&&(!shell||!source.xpNode.contains(shell)))coreMark(source.xpNode,'data-to-core-xp-label');
    // A zero-size structural wrapper is normal in NI: the two actual
    // native tip owners may also be zero-size, with measurable children.
    // Keep the wrapper in place, and move only those actual native owners.
    const zeroOwners=coreZeroExperienceOwners(shell);
    if(zeroOwners.length&&(!coreMeasurable(shell)||zeroOwners.some(o=>!coreMeasurable(o.n)))){
      placeZeroCoreExperience(shell,zeroOwners,target);return;
    }
    // A genuinely absent/hidden bar remains optional, including on load.
    if(!shell||!coreMeasurable(shell)||getComputedStyle(shell).visibility==='hidden'){
      if(shell)coreMark(shell,'data-to-core-xp-unavailable');
      noteCoreIssue('EXP: brak widocznego natywnego paska');
      return;
    }
    const ok=tryCorePart('EXP: niezgodna geometria natywnego paska',()=>{
      corePlace(shell,target);
      coreMark(shell,'data-to-core-xp-native');coreMark(shell,'data-to-core-hit','xp');
    });
    if(!ok){coreMark(shell,'data-to-core-xp-unavailable');return;}
    const ordered=hits.filter(coreMeasurable).map(n=>({n,r:n.getBoundingClientRect()})).sort((a,b)=>a.r.left-b.r.left);
    const total=ordered.reduce((v,a)=>v+Math.max(1,a.r.width),0);
    let offset=0;
    for(const {n,r} of ordered){
      const w=target.width*Math.max(1,r.width)/total,part=rectAt(target.left+offset,target.top,w,target.height);
      offset+=w;
      const moved=tryCorePart('EXP: zachowano natywną część paska',()=>{
        corePlace(n,part);coreMark(n,'data-to-core-hit','xp');
      });
      if(!moved)continue;
      tryCorePart('EXP: zachowano natywny właściciel tooltipa',()=>{
        const nativeTip='[tip-id],[data-tip-type]';
        if(n.matches(nativeTip)){coreMark(n,'data-to-core-xp-owner');return;}
        const owners=[...n.querySelectorAll(nativeTip)].filter(m=>coreMeasurable(m)&&visible(m)&&!m.closest('.pointer-exp,.pointer-ttl,.tip-wrapper'));
        const actual=owners.filter(m=>!owners.some(other=>other!==m&&other.contains(m)));
        if(actual.length===1){
          const owner=actual[0],o=owner.getBoundingClientRect();
          if(o.width<part.width*.9||o.height<part.height*.9||Math.abs(o.left-part.left)>2||Math.abs(o.top-part.top)>2)corePlace(owner,part);
          coreMark(owner,'data-to-core-xp-owner');
        }else for(const owner of actual)coreMark(owner,'data-to-core-xp-owner');
      });
    }
  }
  function makeCoreCard(action){
    if(coreCard?.parentElement!==action){coreCard?.remove();coreCard=null;}
    if(!coreCard){
      coreCard=document.createElement('div');coreCard.setAttribute('data-to-core-card','');coreCard.setAttribute('aria-hidden','true');
      coreCard.innerHTML='<div class="to-core-health"><span class="to-core-hpfill"></span><span class="to-core-hplabel"></span></div><div class="to-core-meta"><div class="to-core-xp"><span class="to-core-xpfill"></span><span class="to-core-xplabel"></span></div><span class="to-core-ttl"></span></div>';
      action.append(coreCard);
    }
    coreCard.hidden=false;
    return coreCard;
  }
  function nativeValueText(n){return (n?.textContent||'').replace(/\s+/g,' ').trim();}
  function refreshCoreValues(){
    const s=coreState;if(!s)return;
    const source=s.source&&[s.source.hpNode,s.source.xpNode,s.source.ttlNode].filter(Boolean).every(n=>n.isConnected)?s.source:(s.source=coreSource(s.action)),hp=percentFromText(nativeValueText(source.hpNode)),xp=percentFromText(nativeValueText(source.xpNode));
    const ttl=nativeValueText(source.ttlNode).slice(0,30);
    const card=s.card;
    const put=(sel,value)=>{const n=card.querySelector(sel);if(n&&n.textContent!==value)n.textContent=value;};
    const set=(key,value)=>{if(card.style.getPropertyValue(key)!==value)card.style.setProperty(key,value);};
    set('--to-core-health-pct',(hp?.value??0)+'%');set('--to-core-exp-pct',(xp?.value??0)+'%');
    put('.to-core-hplabel',hp?'Życie  '+hp.label:'Życie —');
    put('.to-core-xplabel',xp?'EXP '+xp.label:'EXP —');
    put('.to-core-ttl',ttl||'—');
    card.toggleAttribute('data-to-core-low',!!hp&&hp.value<=25);
  }
  function watchCoreValues(action,retryOnReady=false){
    if(typeof MutationObserver!=='function')return;
    coreValueObserver?.disconnect();
    const source=coreSource(action);
    coreValueObserver=new MutationObserver(()=>{
      if(!active)return;
      if(coreState)refreshCoreValues();
      else if(retryOnReady&&cfg.coreEnabled){
        const v=coreSource(action);
        if(percentFromText(nativeValueText(v.hpNode)))queueLayout();
      }
    });
    for(const n of new Set([source.hpNode,source.xpNode,source.ttlNode].filter(Boolean)))coreValueObserver.observe(n,{characterData:true,childList:true,subtree:true});
  }
  function watchCoreGeometry(action,profile){
    if(typeof ResizeObserver==='function'){
      const nodes=[profile,action,...coreNativePings(),...action.querySelectorAll('.hp-indicator-wrapper,.exp-bar-wrapper,.slots,.skill-usable-slots,.battle-bars-wrapper')];
      const known=new Map(),fields=new Set(Object.values(coreState?.fields||{}));
      coreSizeObserver=new ResizeObserver(entries=>{
        if(!active)return;
        let change=false,fieldChange=false;
        for(const {target:n,contentRect:r} of entries){
          const now=Math.round(r.width)+'/'+Math.round(r.height);
          if(known.has(n)&&known.get(n)!==now){if(fields.has(n))fieldChange=true;else change=true;}
          known.set(n,now);
        }
        if(change)queueLayout();
        else if(fieldChange&&!profileAlignTimer)profileAlignTimer=setTimeout(()=>{
          profileAlignTimer=0;
          if(active&&coreState&&!drag&&!itemPointerDown)coreArrangeProfile(coreState.fields,coreState.profile.getBoundingClientRect());
        },350);
      });
      for(const n of new Set([...nodes,...fields]))coreSizeObserver.observe(n);
    }
    if(typeof MutationObserver==='function'){
      const aux=[...new Set([...action.querySelectorAll('.slots,.skill-usable-slots,.battle-bars-wrapper'),...coreNativePings()])];
      const isShown=n=>n.isConnected&&!n.hidden&&getComputedStyle(n).display!=='none'&&getComputedStyle(n).visibility!=='hidden';
      const shown=new Map(aux.map(n=>[n,isShown(n)]));
      coreStyleObserver=new MutationObserver(records=>{
        if(!active)return;
        for(const n of new Set(records.map(r=>r.target))){
          if(!n.isConnected)continue;
          const state=corePositions.get(n);
          if(state)for(const [k,v] of state.vars)if(n.style.getPropertyValue(k)!==v)n.style.setProperty(k,v);
          if(shown.has(n)){const v=isShown(n);if(shown.get(n)!==v){shown.set(n,v);queueLayout();}}
        }
      });
      for(const n of new Set([action,...aux,...corePositions.keys()]))
        coreStyleObserver.observe(n,{attributes:true,attributeFilter:shown.has(n)?['style','class','hidden']:['style']});
    }
  }
  function coreSlotNodes(action){
    let eligible=[...action.querySelectorAll('.slots .usable-slot')].filter(n=>visible(n)&&!n.closest('.skill-usable-slots')&&!n.closest(NOT_HUD));
    if(!eligible.length)eligible=[...action.querySelectorAll('.skill-usable-slots .skill-usable-slot')].filter(n=>visible(n)&&!n.closest(NOT_HUD));
    return eligible.filter(n=>!eligible.some(m=>m!==n&&m.contains(n))).sort((a,b)=>{
      const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();
      return x.left-y.left||x.top-y.top;
    });
  }
  function coreShortcutPlan(action,slots){
    const original=slots.map(n=>({n,r:n.getBoundingClientRect(),unit:n,hosts:[]}));
    // A one-slot wrapper carries its real content automatically.
    for(const entry of original){
      for(let p=entry.n.parentElement;p&&p!==action&&!p.matches('.slots,.skill-usable-slots,.positioner,.interface-layer');p=p.parentElement){
        const r=p.getBoundingClientRect(),s=entry.r;
        if(original.some(other=>other!==entry&&p.contains(other.n))||r.width<s.width*.8||r.height<s.height*.8||
           r.width>s.width*1.35||r.height>s.height*1.35||Math.abs(r.left-s.left)>s.width*.2||Math.abs(r.top-s.top)>s.height*.2)break;
        if(p.querySelector('.hp-indicator,.exp-bar-wrapper,.lagmeter,.battle-bars-wrapper,button'))break;
        entry.unit=p;
      }
    }
    const candidates=[...new Set([...action.querySelectorAll(SHORTCUT_ITEMS),...game.querySelectorAll('.positioner.bottom :is('+SHORTCUT_ITEMS+')')])].filter(n=>
      !n.closest(NOT_HUD)&&!n.closest(DRAG_HELPER)&&coreMeasurable(n));
    for(const n of candidates){
      if(original.some(e=>e.unit.contains(n)))continue;
      const r=n.getBoundingClientRect();
      let best=null,score=0;
      for(const e of original){
        const s=e.r;
        if(r.width>s.width*1.5||r.height>s.height*1.5||n.contains(e.unit))continue;
        const overlap=Math.max(0,Math.min(r.right,s.right)-Math.max(r.left,s.left))*Math.max(0,Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top));
        const v=overlap/Math.max(1,Math.min(r.width*r.height,s.width*s.height));
        if(v>score){best=e;score=v;}
      }
      if(best&&score>=.55)best.hosts.push({n,r});
    }
    // A full-width content layer is not a single shortcut. Its real item
    // children are matched individually; nested hosts are moved once.
    for(const e of original)e.hosts=e.hosts.filter(h=>!e.hosts.some(other=>other!==h&&other.n.contains(h.n)));
    const unresolved=candidates.filter(n=>n.matches('.bottomItem,.item')&&visible(n)&&
      !original.some(e=>e.unit.contains(n)||e.hosts.some(h=>h.n.contains(n))));
    return {entries:original,unresolved};
  }
  function placeCoreShortcuts(entries,plan,action,profile){
    const extra=[],roots=[];
    for(const [i,e] of entries.entries()){
      const dest=plan.slots[i],s=e.r;
      const relative=r=>rectAt(dest.left+(r.left-s.left)*dest.width/s.width,dest.top+(r.top-s.top)*dest.height/s.height,r.width*dest.width/s.width,r.height*dest.height/s.height);
      if(e.unit!==e.n){
        const initial=e.unit.getBoundingClientRect();
        // Preserve the actual slot contents by placing the unit first.
        const slotNow=e.n.getBoundingClientRect();
        const scaleX=dest.width/slotNow.width,scaleY=dest.height/slotNow.height;
        corePlace(e.unit,rectAt(dest.left+(initial.left-slotNow.left)*scaleX,dest.top+(initial.top-slotNow.top)*scaleY,initial.width*scaleX,initial.height*scaleY));
        coreMark(e.unit,'data-to-core-slot-unit');
      }else corePlace(e.n,dest);
      coreMark(e.n,'data-to-core-slot');
      for(const {n,r} of e.hosts){
        corePlace(n,relative(r));
        coreMark(n,'data-to-core-item-host');
        const plane=n.parentElement?.closest('.usable-item-container');
        if(plane&&!entries.some(e=>e.unit.contains(plane)||plane.contains(e.unit)))coreMark(plane,'data-to-core-item-plane');
        extra.push(n);
        if(!action.contains(n)&&!profile.contains(n))roots.push(n);
      }
    }
    return {extra,roots};
  }
  const shortcutHitMarks=new Map();
  const shortcutOwners=new Map();
  let shortcutHitFrame=0,shortcutHitsPending=false,shortcutPressSlot=null,shortcutPressFrame=0;
  function clearShortcutPress(){
    if(shortcutPressFrame)cancelAnimationFrame(shortcutPressFrame);
    shortcutPressFrame=0;
    shortcutPressSlot?.removeAttribute('data-to-core-shortcut-origin');shortcutPressSlot=null;
  }
  function protectShortcutPress(target){
    clearShortcutPress();
    const item=target?.closest?.('[data-to-core-shortcut-live]'),slot=shortcutOwners.get(item);
    if(!slot||slot===item||!slot.hasAttribute('data-to-core-slot-occupied'))return;
    shortcutPressSlot=slot;slot.setAttribute('data-to-core-shortcut-origin','');
    // Chromium dispatches compatibility mousedown after pointerdown.
    // Keep that initial hit on the true item; after this frame the
    // original drop receiver is available for all drag destinations.
    shortcutPressFrame=requestAnimationFrame(()=>{shortcutPressFrame=0;clearShortcutPress();});
  }
  function clearShortcutHits(){
    if(shortcutHitFrame)cancelAnimationFrame(shortcutHitFrame);
    shortcutHitFrame=0;shortcutHitsPending=false;
    for(const [n,keys] of shortcutHitMarks)for(const key of keys)n.removeAttribute(key);
    shortcutHitMarks.clear();shortcutOwners.clear();clearShortcutPress();
  }
  function markShortcutHit(n,key){
    if(!shortcutHitMarks.has(n))shortcutHitMarks.set(n,new Set());
    shortcutHitMarks.get(n).add(key);n.setAttribute(key,'');
  }
  function nativeShortcutBinding(n){
    // Some NI releases use the container itself as the item view. Only
    // check the existing native jQuery item association; never call an
    // item action, read its stats, or construct a replacement view.
    if(n.matches(SHORTCUT_LIVE))return true;
    if(!n.matches('.usable-item-container,.usable-slot,.skill-usable-slot'))return false;
    try{
      const jq=page.jQuery||page.$;
      const item=typeof jq==='function'?jq(n).data?.('item'):null;
      return !!item&&typeof item==='object'&&item.id!=null;
    }catch(_){return false;}
  }
  function liveShortcutItems(s){
    if(!s)return [];
    const scope=[s.action,...s.extra.filter(n=>!s.action.contains(n))];
    const selector=SHORTCUT_LIVE+',.usable-item-container,.usable-slot,.skill-usable-slot';
    const nodes=[...new Set(scope.flatMap(n=>[...(n.matches(selector)?[n]:[]),...n.querySelectorAll(selector)]))].filter(n=>
      n.isConnected&&visible(n)&&!n.closest(DRAG_HELPER)&&nativeShortcutBinding(n));
    // A native slot can have an item association as well as a separate
    // draggable view inside. The concrete view wins over its container.
    const real=nodes.filter(n=>n.matches(SHORTCUT_LIVE)||!nodes.some(m=>m!==n&&n.contains(m)));
    return real.filter(n=>!real.some(m=>m!==n&&m.contains(n)));
  }
  function shortcutOverlap(a,b){
    return Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
  }
  function refreshCoreShortcutHits(){
    if(!active||!coreState)return;
    if(itemPointerDown){shortcutHitsPending=true;return;}
    clearShortcutHits();
    const s=coreState;
    const slots=s.slots.filter(visible).map(n=>({n,r:n.getBoundingClientRect()}));
    for(const item of liveShortcutItems(s)){
      const r=item.getBoundingClientRect();
      let best=null,score=0;
      for(const slot of slots){
        const q=shortcutOverlap(r,slot.r)/Math.max(1,Math.min(r.width*r.height,slot.r.width*slot.r.height));
        // Prefer original ownership when the live item sits inside its slot.
        const v=slot.n.contains(item)?q+1:q;
        if(q>=.4&&v>score){best=slot;score=v;}
      }
      if(!best)continue;
      shortcutOwners.set(item,best.n);markShortcutHit(item,'data-to-core-shortcut-live');
      if(!item.contains(best.n))markShortcutHit(best.n,'data-to-core-slot-occupied');
      // Raise only the item's own branch until the common shortcut
      // container. A separate native item plane can otherwise stay behind
      // a transformed slot even when the item itself has a higher z-index.
      for(let p=item.parentElement;p&&p!==s.action&&p!==game&&!p.contains(best.n);p=p.parentElement){
        if(p.matches('.positioner,.interface-layer,.layer,.content,.hud-container'))break;
        if(p.matches('.usable-item-container,[data-to-core-item-host]')||isStackingContext(p))markShortcutHit(p,'data-to-core-shortcut-front');
      }
    }
  }
  function queueShortcutHits(){
    if(!active||!coreState)return;
    if(itemPointerDown){shortcutHitsPending=true;return;}
    if(!shortcutHitFrame)shortcutHitFrame=requestAnimationFrame(()=>{shortcutHitFrame=0;safeRefreshCoreShortcutHits();});
  }
  function safeRefreshCoreShortcutHits(){
    try{refreshCoreShortcutHits();}
    catch(_){clearShortcutHits();noteCoreIssue('skróty: nie udało się wyrównać hitboxów');}
  }
  function coreMoveComposite(offset){
    if(!coreState)return;
    const old=coreState.offset,dx=offset.x-old.x,dy=offset.y-old.y;
    for(const n of coreState.roots)coreShift(n,dx,dy);
    coreState.offset={...offset};
  }
  function installCore(){
    coreIssues.length=0;coreInstallStage='start';
    if(!cfg.coreEnabled){clearCore();coreStatus='Core wyłączony — oddzielne panele';return null;}
    const profile=[...game.querySelectorAll(CORE_PROFILE)].find(visible);
    const action=[...game.querySelectorAll(CORE_ACTION)].find(n=>n.isConnected&&n.querySelector('.hp-indicator-wrapper,.hp-indicator'));
    if(!profile||!action){clearCore();coreStatus='Core: oczekiwanie na natywny HUD';return null;}
    const source=coreSource(action),slots=coreSlotNodes(action);
    // Keep the original bottom bar whenever the expected native data or
    // controls are missing (including loading or an unknown client build).
    if(!source.hpHit||!rendered(source.hpHit)||!percentFromText(nativeValueText(source.hpNode))||!slots.length){
      clearCore();watchCoreValues(action,true);watchCoreGeometry(action,profile);
      coreStatus='Core: oczekiwanie na HP i skróty';return null;
    }
    // Never hide a native container which also encloses distinct live
    // controls: unknown nested-client layouts retain the original HUD.
    if([source.hpHit,source.xpHit].some(n=>n&&(slots.some(slot=>n.contains(slot))||n.querySelector('.battle-bars-wrapper,.skill-usable-slots,.lagmeter')))){
      clearCore();watchCoreGeometry(action,profile);coreStatus='Core: zachowano oryginalny HUD (wspólne kontrolki NI)';return null;
    }
    const fields=coreProfileFields(profile),shortcutPlan=coreShortcutPlan(action,slots);
    let xpHits=[];try{xpHits=coreExperienceHits(source);}catch(_){noteCoreIssue('EXP: nie rozpoznano natywnego paska');}
    if(shortcutPlan.unresolved.length){
      clearCore();watchCoreValues(action);watchCoreGeometry(action,profile);
      coreStatus='Core: zachowano oryginalny HUD (nierozpoznana warstwa skrótów NI)';return null;
    }
    const pings=coreNativePings().filter(visible);
    const plan=coreLayoutPlan(screenBox(),profile.getBoundingClientRect(),cfg.coreScale,slots.length);
    try{
      coreInstallStage='profil';coreMark(profile,'data-to-core-root','profile');
      coreMark(action,'data-to-core-root','action');
      corePlace(profile,plan.profile,'uniform');
      coreArrangeProfile(fields,plan.profile);
      corePlace(action,rectAt(plan.left,plan.top,0,0),'move');
      const card=makeCoreCard(action);
      corePlace(card,plan.meter);
      // First position tight native shortcut containers, then correct each
      // real slot to its exact destination. Even a single wide native tray
      // remains a native parent and retains its delegated handlers.
      coreInstallStage='skróty';
      const trays=[...new Set(slots.map(n=>n.closest('.slots,.skill-usable-slots')).filter(Boolean))].filter(n=>!slots.includes(n));
      for(const tray of trays){
        const members=slots.map((n,i)=>({n,i})).filter(({n})=>tray.contains(n));
        const target=coreUnion(members.map(({i})=>plan.slots[i]));
        const side=members.every(({i})=>i<4)?'left':members.every(({i})=>i>=4&&i<8)?'right':'span';
        coreMark(tray,'data-to-core-tray',side);
        if(rendered(tray)&&target)corePlace(tray,target);
      }
      const shortcuts=placeCoreShortcuts(shortcutPlan.entries,plan,action,profile);
      // Original HP / EXP / TTL surfaces continue to receive native hover
      // and click events. Only their old pictures are made transparent.
      // No assumptions about the hero's server-side data or item requests.
      coreInstallStage='HP';
      for(const shell of action.querySelectorAll('.bottom-panel-pointer-bg'))if(!source.xpHit||!shell.contains(source.xpHit))coreMark(shell,'data-to-core-pointer-shell');
      if(coreMeasurable(source.hpHit))corePlace(source.hpHit,plan.hp);
      coreMark(source.hpHit,'data-to-core-hit','hp');
      if(source.ttlNode){
        tryCorePart('TTL: niezgodna geometria',()=>{
          if(coreMeasurable(source.ttlNode))corePlace(source.ttlNode,plan.ttl);
          coreMark(source.ttlNode,'data-to-core-hit','ttl');
        });
        if(!source.ttlNode.hasAttribute('data-to-core-hit'))coreMark(source.ttlNode,'data-to-core-hit','ttl');
      }
      coreInstallStage='EXP (opcjonalny)';
      // Even an unexpected exception from XP must not reach the outer
      // installCore catch and restore the old health orb.
      const xpOK=tryCorePart('EXP: zachowano wizualny pasek Core',()=>placeCoreExperience(source,xpHits,card.querySelector('.to-core-xp').getBoundingClientRect()));
      if(!xpOK){
        if(source.xpHit)coreMark(source.xpHit,'data-to-core-xp-unavailable');
        if(source.xpNode&&source.xpNode!==source.xpHit&&(!source.xpHit||!source.xpNode.contains(source.xpHit)))coreMark(source.xpNode,'data-to-core-xp-label');
      }
      const extra=[...shortcuts.extra],roots=[profile,action,...shortcuts.roots];
      // The lagmeter is often a sibling of the bottom action root in NI.
      // Move the real ping indicator to its own reserved area in the meter.
      const ping=pings.find(n=>action.contains(n))||pings[0];
      if(ping){
        try{
          const icon=ping.querySelector('.lag');
          corePlace(ping,plan.ping,'uniform');
          if(coreMeasurable(icon)){
            // Some NI builds place the sprite outside the lagmeter box;
            // align the actual sprite too, not only its enclosing element.
            try{corePlace(icon,ping.getBoundingClientRect(),'uniform');}
            catch(_){if(corePositions.has(icon)){for(const k of CORE_KEYS)icon.style.removeProperty(k);corePositions.delete(icon);}icon.removeAttribute('data-to-core-pos');}
          }
          coreMark(ping,'data-to-core-ping');
          extra.push(ping);if(!action.contains(ping)&&!profile.contains(ping))roots.push(ping);
        }catch(_){
          if(corePositions.has(ping)){for(const k of CORE_KEYS)ping.style.removeProperty(k);corePositions.delete(ping);}
          ping.removeAttribute('data-to-core-pos');
        }
      }
      coreInstallStage='dodatkowe kontrolki';
      const aux=[...action.querySelectorAll('.skill-usable-slots,.battle-bars-wrapper')].filter(n=>visible(n)&&!n.contains(source.hpHit)&&!slots.some(s=>n.contains(s)||s.contains(n)));
      let nextY=Math.max(plan.meter.bottom,...plan.slots.map(r=>r.bottom))+4*plan.scale;
      // Preserve battle energy/mana, alternate actions and the real lagmeter.
      for(const n of aux.filter(n=>!aux.some(m=>m!==n&&m.contains(n)))){
        const native=n.getBoundingClientRect();
        const scale=Math.min(plan.scale,(plan.width-8)/native.width);
        const w=native.width*scale,h=native.height*scale;
        if(tryCorePart('Dodatkowa kontrolka: zachowano pozycję natywną',()=>corePlace(n,rectAt((plan.profile.left+plan.profile.right-w)/2,nextY,w,h),'uniform'))){
          nextY+=h+3*plan.scale;extra.push(n);
        }
      }
      coreInstallStage='zapis układu';coreState={profile,action,card,slots,extra,roots,fields,source,scale:plan.scale,offset:{x:0,y:0}};
      const b=coreBounds(),saved=cfg.offsets.core;
      if(!b)throw Error('Niewidoczny Core');
      if(saved)coreMoveComposite(clampDelta(b,saved.x,saved.y));
      coreStatus='Core aktywny · '+Math.round(plan.scale*100)+'%';coreInstallStage='aktywny';
      try{refreshCoreValues();}catch(_){noteCoreIssue('odświeżanie wartości');}
      safeRefreshCoreShortcutHits();
      // Observers and tooltip corrections are optional, not part of the
      // geometry contract. An observer fault must not discard the HUD.
      try{watchCoreValues(action);}catch(_){noteCoreIssue('odświeżanie wartości');}
      try{watchCoreGeometry(action,profile);}catch(_){noteCoreIssue('obserwacja rozmiaru');}
      try{watchCoreTips();}catch(_){noteCoreIssue('obserwacja tooltipów');}
      return roots;
    }catch(_){
      clearCore();watchCoreValues(action);watchCoreGeometry(action,profile);
      noteCoreIssue('przerwano etap: '+coreInstallStage);
      coreStatus='Core: zachowano oryginalny HUD ('+coreInstallStage+')';
      return null;
    }
  }

  function syncLayout() {
    if(!game||!active)return;
    if(itemPointerDown){pendingItemLayout=true;return;}
    ensureNativeMapDropHook();ensureChatMapClickGuard();
    rightStyleObserver?.disconnect();rightInline.clear();
    const oldNodes=[...groups.values()].flat(),oldChat=groups.get('chat')||[];
    clearDocks();clearCore(false);
    for(const n of oldNodes)if(!oldChat.includes(n))clearMove(n);
    clearModuleAlignment();
    game.querySelectorAll('[data-to-unclip]').forEach(n=>n.removeAttribute('data-to-unclip'));
    const next=new Map(),claimed=[],cache=new Map();
    const core=installCore();
    if(core){
      next.set('core',core);claimed.push(...core);
      for(const n of core)n.setAttribute('data-to-panel','core');
    }
    for(const def of GROUPS) {
      if(def.id==='core'||(core&&(def.id==='profile'||def.id==='action')))continue;
      if(!cache.has(def.selector))cache.set(def.selector,[...game.querySelectorAll(def.selector)].filter(owns));
      let candidates=cache.get(def.selector),controls=[];
      if(def.id==='equipment'){
        candidates=equipmentNodes(candidates);
        const eq=candidates.find(n=>n.matches('.equipment-wrapper')&&rendered(n))||candidates.find(rendered);
        controls=equipmentControls(eq).filter(c=>owns(c.n)&&!candidates.some(n=>n.contains(c.n)||c.n.contains(n)));
        for(const c of controls)markModule(c.n,'data-to-eq-control');
        candidates=[...new Set([...candidates,...controls.map(c=>c.n)])];
      }
      if(def.id==='inventory')candidates=inventoryNodes(candidates);
      if(def.corner){
        const g=screenBox();
        candidates=candidates.filter(n=>!n.closest(RIDDLE_UI)&&!n.closest('.hud-container,.mini-map,.chat-layer,.new-chat-window,.chat-input-wrapper,.bottom-panel-of-bottom-positioner,.main-column,.inventory_wrapper,.character_wrapper,.stats-wrapper')&&visible(n)&&widgetCorner(n.getBoundingClientRect(),g)===def.corner);
      }
      // Top-level group only. Never move a child and its parent separately.
      candidates=candidates.filter(n=>!candidates.some(m=>m!==n&&m.contains(n)));
      candidates=candidates.filter(n=>!claimed.some(m=>m.contains(n)||n.contains(m)));
      if(!def.multiple)candidates=candidates.length?[candidates.find(visible)||candidates[0]]:[];
      if(!candidates.length)continue;
      next.set(def.id,candidates);claimed.push(...candidates);
      for(const n of candidates)if(n.getAttribute('data-to-panel')!==def.id)n.setAttribute('data-to-panel',def.id);
      if(def.id==='chat'){syncChatGeometry(candidates);continue;}
      if(def.corner&&cfg.dockEnabled&&installDock(def,candidates))continue;
      if(RIGHT_PANELS.includes(def.id)){
        if(def.id==='inventory')alignInventory(candidates);
        const b=moduleBounds(def.id,candidates);if(!b)continue;
        const saved=cfg.offsets[def.id];
        if(saved)moveGroup(candidates,clampDelta(b,saved.x,saved.y));
        continue;
      }
      const b=bounds(candidates);
      if(b)moveGroup(candidates,clampDelta(b,cfg.offsets[def.id]?.x??def.dx??0,cfg.offsets[def.id]?.y??def.dy??0));
    }
    for(const n of oldNodes)if(!claimed.includes(n))clearNode(n);
    const changed=oldNodes.length!==claimed.length||oldNodes.some(n=>!claimed.includes(n));
    groups=next;watchRightMoves();watchDockStyles();watchDockVisibility(cache.get(WIDGETS)||[]);
    if(changed||!syncLayout.observed){
      sizeObserver?.disconnect();layoutSizes.clear();sizeObserver?.observe(game);
      for(const [id,nodes] of groups)if(id!=='core'&&!id.startsWith('widgets-'))for(const n of nodes)sizeObserver?.observe(n);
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
    // Discover already present native verification widgets before normal
    // gameplay, then keep the stacking contexts in front of Core.
    for(const n of game.querySelectorAll(RIDDLE_UI))markRiddleWindow(windowOwner(n)||n);
    refreshRiddleFront();markPassThrough();positionLauncher();
    showHandles();positionChatResize();positionBagToggle();cameraInvalidate();refreshInitialCameraAfterLayout();
    const status=shadow?.getElementById('corestatus');if(status)status.textContent=coreStatus;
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
      if(n.matches(protectedUi)||n.querySelector('#GAME_CANVAS,[data-to-riddle-window]'))continue;
      const a=n.getBoundingClientRect();
      if(a.width>(g.right-g.left)*.64||a.height>(g.bottom-g.top)*.69)n.setAttribute('data-to-pass','');
    }
  }

  function positionLauncher() {
    if(!shadow||!game)return;
    const g=screenBox(), b=dockBounds('widgets-top-left')||bounds(groups.get('widgets-top-left')||[]);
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
.dock-toggle{position:absolute;transform-origin:top left;pointer-events:auto;padding:0;display:grid;place-items:center;line-height:1;text-align:center;background:rgba(22,25,30,var(--to-dock-alpha,.88));color:#d7dce5;border:0;border-radius:8px;box-shadow:inset 0 1px #60656e75,inset 0 -1px #60656e75;font:22px/1 Arial,sans-serif;cursor:pointer;user-select:none;touch-action:manipulation}
.dock-toggle:hover,.dock-toggle:focus-visible{background:#353b45ed;color:white;outline:1px solid #939ba8}
</style>
<div id="docks"></div>
<button id="bag-toggle" type="button" hidden aria-expanded="true" aria-label="Zwiń torby i przedmioty">Torby ▾</button>`;
    bagToggle=bagShadow.getElementById('bag-toggle');dockLayer=bagShadow.getElementById('docks');
    for(const d of dockStates.values()){dockLayer.append(d.button);updateDockToggle(d);}
    const stopUi=e=>e.stopPropagation();
    bagToggle.addEventListener('click',e=>{e.stopPropagation();if(!itemPointerDown)setBagsCollapsed(!cfg.collapseBags);});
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
<label class="sep">Połączony HUD Core <input id="core-enabled" type="checkbox"></label>
<label>Rozmiar Core <span id="core-value"></span><input id="core-scale" type="range" min="65" max="135" step="5"></label>
<small id="corestatus"></small>
<label class="sep">Obsidian Dock <input id="dock-enabled" type="checkbox"></label>
<label>Rozmiar Dock <span id="dock-value"></span><input id="dock-scale" type="range" min="75" max="140" step="5"></label>
<label>Tło Dock <span id="dock-opacity-value"></span><input id="dock-opacity" type="range" min="40" max="96"></label>
<small>Każdy narożny pasek można zwinąć i przesunąć osobno.</small>
<button id="edit">Przesuwaj panele</button>
<button id="reset">Przywróć położenie</button>
<label class="sep">Ukryj ekwipunek <input id="inv" type="checkbox"></label>
<label>Zwiń torby i przedmioty <input id="fold-bags" type="checkbox"></label>
<label>Ukryj czat <input id="chat" type="checkbox"></label>
<label class="sep" title="Rozszerza natywne ograniczenia kamery przy krawędziach (zoom mapy 1×).">Margines kamery (test) <input id="edge-camera" type="checkbox"></label>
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
    el('core-enabled').addEventListener('change',e=>{cfg.coreEnabled=e.target.checked;save();queueLayout();renderMenu();});
    el('core-scale').addEventListener('input',e=>{cfg.coreScale=coreScaleSetting(e.target.value);el('core-value').textContent=cfg.coreScale+'%';queueLayout();});
    el('core-scale').addEventListener('change',save);
    el('dock-enabled').addEventListener('change',e=>{cfg.dockEnabled=e.target.checked;save();queueLayout();renderMenu();});
    el('dock-scale').addEventListener('input',e=>{cfg.dockScale=dockScaleSetting(e.target.value);el('dock-value').textContent=cfg.dockScale+'%';queueLayout();});
    el('dock-scale').addEventListener('change',save);
    el('dock-opacity').addEventListener('input',e=>{cfg.dockOpacity=Number(e.target.value);el('dock-opacity-value').textContent=cfg.dockOpacity+'%';rootState();});
    el('dock-opacity').addEventListener('change',save);
    el('edit').addEventListener('click',()=>{editing=!editing;cancelDrag();if(editing)menuOpen=false;renderMenu();showHandles();});
    el('reset').addEventListener('click',resetLayout);
    el('inv').addEventListener('change',e=>{cfg.hideInventory=e.target.checked;save();applyState();queueLayout();});
    el('fold-bags').addEventListener('change',e=>setBagsCollapsed(e.target.checked));
    el('chat').addEventListener('change',e=>{cancelChatResize();cfg.hideChat=e.target.checked;save();applyState();queueLayout();});
    el('edge-camera').addEventListener('change',e=>{cfg.edgeCamera=e.target.checked;save();stopEdgeCamera();if(cfg.edgeCamera)startEdgeCamera();});
    el('launcher').addEventListener('change',e=>{cfg.showLauncher=e.target.checked;save();renderMenu();});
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
    el('core-enabled').checked=cfg.coreEnabled;el('core-scale').value=cfg.coreScale;
    el('core-scale').disabled=!active||!cfg.coreEnabled;el('core-enabled').disabled=!active;
    el('core-value').textContent=cfg.coreScale+'%';el('corestatus').textContent=coreStatus;
    el('dock-enabled').checked=cfg.dockEnabled;el('dock-enabled').disabled=!active;
    el('dock-scale').value=cfg.dockScale;el('dock-value').textContent=cfg.dockScale+'%';
    el('dock-opacity').value=cfg.dockOpacity;el('dock-opacity-value').textContent=cfg.dockOpacity+'%';
    for(const id of ['dock-scale','dock-opacity'])el(id).disabled=!active||!cfg.dockEnabled;
    el('edge-camera').checked=cfg.edgeCamera;el('edge-camera').disabled=!active;
    el('inv').checked=cfg.hideInventory;el('fold-bags').checked=cfg.collapseBags;el('chat').checked=cfg.hideChat;el('launcher').checked=cfg.showLauncher;
    for(const id of ['opacity','edit','reset','inv','fold-bags','chat','reset-chat'])el(id).disabled=!active;
    el('edit').textContent=editing?'Zakończ przesuwanie':'Przesuwaj panele';
    positionBagToggle();
    el('status').textContent=document.documentElement.classList.contains('tg-v2')?'Wyłącz Galaxy, aby uruchomić Obsidian.':!active?'Motyw wyłączony.':editing?'Przeciągnij uchwyty nad panelami.':'Torby, wyposażenie i statystyki mają osobne uchwyty. Układ zapisywany lokalnie.';
  }
  function showHandles() {
    if(!handleLayer||drag||chatResize)return;
    handleLayer.replaceChildren();
    if(!editing||!active)return;
    for(const def of GROUPS){
      const nodes=groups.get(def.id),b=nodes&&(def.id==='core'?coreBounds():dockStates.has(def.id)?dockBounds(def.id):RIGHT_PANELS.includes(def.id)?(!cfg.hideInventory&&!(def.id==='inventory'&&cfg.collapseBags)?moduleBounds(def.id,nodes):null):bounds(nodes));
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
    const nodes=groups.get(def.id),b=nodes&&(def.id==='core'?coreBounds():dockStates.has(def.id)?dockBounds(def.id,true):RIGHT_PANELS.includes(def.id)?moduleBounds(def.id,nodes):bounds(nodes));
    if(!b)return;
    e.preventDefault();e.stopPropagation();
    const isCore=def.id==='core',isDock=dockStates.has(def.id);
    if(isCore&&!coreState)return;
    const current=isCore||isDock?[]:nodes.map(n=>({n,x:parseFloat(n.style.getPropertyValue('--to-x'))||0,y:parseFloat(n.style.getPropertyValue('--to-y'))||0,scale:moveScale(n)}));
    if(!isCore&&!isDock&&(!current.length||current.some(v=>!v.scale)))return;
    // Keep all native branches, including zero-sized wrappers that own
    // absolutely positioned children. Do not require offsetLeft to change.
    if(def.id==='chat')chatStyleObserver?.disconnect();
    drag={id:def.id,btn,b,startX:e.clientX,startY:e.clientY,current,coreStart:isCore?{...coreState.offset}:null,dockStart:isDock?{...dockStates.get(def.id).offset}:null,dx:0,dy:0,pointerId:e.pointerId};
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
    if(d.id==='core'&&coreState){
      try{coreMoveComposite({x:d.coreStart.x+delta.x,y:d.coreStart.y+delta.y});}
      catch(_){cancelDrag();queueLayout();return;}
    }
    else if(d.dockStart&&dockStates.has(d.id)){
      try{dockMoveComposite(d.id,{x:d.dockStart.x+delta.x,y:d.dockStart.y+delta.y});}
      catch(_){cancelDrag();queueLayout();return;}
    }
    else for(const {n,x,y,scale} of d.current){
      setMove(n,x+delta.x/scale.x,y+delta.y/scale.y);
    }
    d.btn.style.transform=`translate(calc(-50% + ${d.dx}px),${d.dy}px)`;
    if(d.id==='inventory')positionBagToggle();
  }
  function dragEnd(e) {
    if(!drag||e.pointerId!==drag.pointerId)return;
    e.stopPropagation();
    const d=drag;
    if(d.id==='core'){
      if(coreState){cfg.offsets.core={...coreState.offset};save();}
      cancelDrag();queueLayout();return;
    }
    if(d.dockStart&&dockStates.has(d.id)){
      cfg.offsets[d.id]={...dockStates.get(d.id).offset};save();cancelDrag();queueLayout();return;
    }
    // Store actual translated screen pixels (not unclamped persisted offsets).
    const v=d.current[0];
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
    cancelDrag();cancelChatResize();cfg.chatSize=null;cfg.coreScale=100;cfg.dockScale=100;cfg.dockFolded={};cfg.offsets={};cfg.hideInventory=false;cfg.collapseBags=false;cfg.hideChat=false;save();
    if(game){applyState();queueLayout();}
  }

  // v0.2.17 – extend NI's native camera, without moving or scaling its canvas.
  // NI recalculates offset, viewport bounds and the source rectangle every
  // update. Run that original method first and only extend the visible view
  // at a genuine map boundary. All modifications are local and reversible.
  let edgeCameraTimer=0,edgeCameraHook=null,edgeCameraGeometry=null,edgeCameraDirty=true,edgeCameraPointerHeld=false;
  let edgeCameraStatus='';
  let cameraProfileLoaded=false,cameraProfile=null;
  function cameraSettingsFingerprint(){
    // Only UI geometry, never map ID, player position, character or account data.
    return JSON.stringify([cfg.offsets,cfg.chatSize,cfg.hideInventory,cfg.collapseBags,cfg.hideChat,
      cfg.coreEnabled,cfg.coreScale,cfg.dockEnabled,cfg.dockScale,cfg.dockFolded]);
  }
  function cameraFullViewport(g){
    const b=screenBox(),r=g.r;
    return ['left','right','top','bottom'].every(k=>Math.abs(b[k]-r[k])<=4);
  }
  function cameraProfileKey(g){
    return JSON.stringify([cameraSettingsFingerprint(),Math.round(innerWidth),Math.round(innerHeight),
      g.w,g.h,Math.round(g.r.left),Math.round(g.r.top),Math.round(g.r.width),Math.round(g.r.height),
      Math.round(g.sx*1000),Math.round(g.sy*1000)]);
  }
  function loadCameraProfile(){
    if(!cameraProfileLoaded){
      cameraProfileLoaded=true;try{cameraProfile=GM_getValue(CAMERA_PROFILE_KEY,null);}catch(_){}
    }
    return cameraProfile;
  }
  function cachedCameraMargins(g){
    if(!cameraFullViewport(g))return null;
    const c=loadCameraProfile();
    if(!c||c.key!==cameraProfileKey(g)||!c.m)return null;
    const {left,right,top,bottom}=c.m;
    if(![left,right,top,bottom].every(v=>Number.isFinite(v)&&v>=0)||
       left>g.w*.46||right>g.w*.46||top>g.h*.29||bottom>g.h*.29)return null;
    return {left,right,top,bottom};
  }
  function saveCameraProfile(g){
    if(nativeStartup||initialCameraRefresh||!groups.size||!cameraFullViewport(g))return;
    const m={};for(const k of ['left','right','top','bottom'])m[k]=Math.round(g.m[k]*10)/10;
    const next={key:cameraProfileKey(g),m};
    if(JSON.stringify(loadCameraProfile())===JSON.stringify(next))return;
    cameraProfile=next;try{GM_setValue(CAMERA_PROFILE_KEY,next);}catch(_){}
  }
  // Arm the already verified native update hook before the main HUD or
  // image load completes. The native method itself still owns focus and
  // offset initialization. No extra rendering or canvas hiding.
  function primeEarlyCamera(s,force=false,fromNativeUpdate=false){
    if(!s||nativeStartup!==s||!active||!cfg.edgeCamera||gameCanvas!==s.canvas||!gameCanvas?.isConnected)return;
    try{
      const e=page.Engine,map=e?.map;
      if(!map||typeof e.getCanvasViewSize!=='function'||typeof map.updateCanvasSizeMinMaxWHClipOffset!=='function')return;
      if(Number(e.zoomManager?.getActualZoom?.())!==1)return;
      if(edgeCameraHook?.map!==map||map.updateCanvasSizeMinMaxWHClipOffset!==edgeCameraHook.wrapper){
        const method=map.updateCanvasSizeMinMaxWHClipOffset;
        if(s.attemptedMethod===method&&s.attemptedMap===map)return;
        s.attemptedMethod=method;s.attemptedMap=map;
        if(!ensureEdgeCameraHook(map))return;
      }
      if(edgeCameraHook?.rejected)return;
      // Try the existing native resize once as soon as the engine is ready,
      // not after its image and the complete theme layout have loaded.
      if(!fromNativeUpdate&&e.allInit&&!s.viewportAttempted&&!mapBusy&&!mapStartTimer&&!mapState&&!itemPointerDown){
        s.viewportAttempted=true;initialViewportPass=true;tryExpandMap(true);
      }
      if(mapBusy||mapStartTimer||mapState&&!mapState.ready)return;
      const v=e.getCanvasViewSize(),old=edgeCameraGeometry;
      if(old?.map===map&&old.data===map.d&&old.w===v?.width&&old.h===v?.height&&!edgeCameraDirty)return;
      if(!e.allInit){
        // No cache means there is nothing to measure before the native
        // engine is ready. With a cache, probe only a changed view size.
        if(!loadCameraProfile())return;
        const key=[v?.width,v?.height].join('/');
        if(!force&&s.preinitProbeMap===map&&s.preinitProbeKey===key)return;
        s.preinitProbeMap=map;s.preinitProbeKey=key;
      }
      const now=performance.now();
      if(!force&&now-s.lastGeometryProbe<80)return;
      s.lastGeometryProbe=now;
      const g=cameraNativeGeometry(e,gameCanvas);
      if(!g||!cameraFullViewport(g))return;
      const saved=cachedCameraMargins(g);
      // Without a verified profile, measure only once native allInit is
      // true. Never scan an incomplete HUD on every animation frame.
      if(!saved&&!e.allInit)return;
      g.map=map;g.data=map.d;g.m=saved||cameraReadMargins(g);g.bootstrap=true;
      edgeCameraGeometry=g;edgeCameraDirty=false;
      cameraStatus(saved?'startup-cached':'startup-measured');
    }catch(_){}
  }
  function watchEarlyCamera(s){
    if(!s||nativeStartup!==s||s.frame||!cfg.edgeCamera)return;
    if(performance.now()-s.started>=4000)return;
    s.frame=requestAnimationFrame(()=>{
      s.frame=0;if(nativeStartup!==s)return;
      primeEarlyCamera(s);
      // Stop frame checks once native viewport and early geometry are
      // prepared. The existing slow readiness check handles later startup.
      if(!(s.viewportHandled&&edgeCameraGeometry?.bootstrap))watchEarlyCamera(s);
    });
  }
  // Light startup: one primitive readiness check, no map hiding, and
  // no resize, item registration, or HUD reconstruction before NI is ready.
  function cancelNativeStartup(){
    const s=nativeStartup;nativeStartup=null;if(s){clearTimeout(s.timer);if(s.frame)cancelAnimationFrame(s.frame);}
  }
  function prepareNativeStartup(){
    cancelNativeStartup();initialViewportPass=initialCameraRefresh=false;
    if(!game?.isConnected||!gameCanvas?.isConnected||!cfg.enabled||document.documentElement.classList.contains('tg-v2'))return;
    nativeStartup={game,canvas:gameCanvas,started:performance.now(),engineReadyAt:null,timer:0,frame:0,viewportAttempted:false,viewportHandled:false,lastGeometryProbe:-Infinity,attemptedMap:null,attemptedMethod:null,nativeProbeKey:'',nativeProbeMap:null,nativeProbeData:null,preinitProbeMap:null,preinitProbeKey:''};
    observer?.disconnect();cancelQueuedLayout();
  }
  function activateNativeGameFeatures(initial=false,viewportHandled=false){
    if(!active||!game?.isConnected)return;
    observer?.observe(game,{childList:true,subtree:true});
    if(initial){if(!viewportHandled&&!mapState)initialViewportPass=true;initialCameraRefresh=cfg.edgeCamera;}
    if(!viewportHandled&&!mapBusy&&!mapState)scheduleFullMap(initial?0:350);
    queueLayout();startEdgeCamera();
    styleExistingWindows();const layer=game.querySelector('.interface-layer');if(layer)discoverRiddle(layer);
  }
  function checkNativeStartup(){
    const s=nativeStartup;if(!s)return;
    if(!active||game!==s.game||gameCanvas!==s.canvas||!gameCanvas?.isConnected){cancelNativeStartup();return;}
    clearTimeout(s.timer);s.timer=0;
    primeEarlyCamera(s);watchEarlyCamera(s);
    const now=performance.now();let ready=false;
    try{
      const e=page.Engine;
      if(e?.allInit&&e.map){
        if(s.engineReadyAt===null)s.engineReadyAt=now;
        // A map add-on may maintain its own image cache. Never depend on
        // imgLoaded indefinitely, and never delay native paint.
        ready=e.map.imgLoaded!==false||now-s.engineReadyAt>=1000;
      }
    }catch(_){}
    if(ready||now-s.started>=12000){const handled=s.viewportHandled||!!mapState;cancelNativeStartup();activateNativeGameFeatures(true,handled);return;}
    s.timer=setTimeout(checkNativeStartup,120);
  }
  function refreshInitialCameraAfterLayout(){
    if(!initialCameraRefresh||nativeStartup||mapBusy||mapStartTimer||mapState&&!mapState.ready)return;
    initialCameraRefresh=false;
    if(active&&cfg.edgeCamera)edgeCameraTick();
  }
  function completeInitialViewport(){
    const initial=initialViewportPass;initialViewportPass=false;
    if(nativeStartup){nativeStartup.viewportHandled=true;primeEarlyCamera(nativeStartup,true);return;}
    if(initial){queueLayout();if(active&&cfg.edgeCamera)edgeCameraTick();}
  }

  function cameraClamp(v,lo,hi){return Math.max(lo,Math.min(hi,v));}
  function cameraStatus(status){
    if(edgeCameraStatus===status)return;
    edgeCameraStatus=status;
    if(game)game.setAttribute('data-to-camera-state',status);
  }
  function cameraInvalidate(){edgeCameraDirty=true;}
  function restoreNativeCamera(s){
    const a=s?.applied;if(!a)return;
    s.applied=null;
    // Do not write old geometry into a different map or a newly created clip.
    try{if(s.map.d!==a.data||s.map.offset!==a.offset||s.map.getClip?.()!==a.clip)return;}catch(_){return;}
    // No original NI method is called here; put back only our own values.
    for(const entry of a.changes.reverse()){
      try{if(entry.obj[entry.key]===entry.after)entry.obj[entry.key]=entry.before;}catch(_){}
    }
  }
  function removeEdgeCameraShift(){
    restoreNativeCamera(edgeCameraHook);
    if(edgeCameraHook){edgeCameraHook.lastX=0;edgeCameraHook.lastY=0;}
    edgeCameraGeometry=null;cameraInvalidate();
  }
  function unhookEdgeCamera(){
    const s=edgeCameraHook;edgeCameraHook=null;
    if(!s)return;
    restoreNativeCamera(s);
    try{if(s.map.updateCanvasSizeMinMaxWHClipOffset===s.wrapper)s.map.updateCanvasSizeMinMaxWHClipOffset=s.original;}catch(_){}
  }
  function stopEdgeCamera(){
    if(edgeCameraTimer)clearInterval(edgeCameraTimer);
    edgeCameraTimer=0;unhookEdgeCamera();edgeCameraGeometry=null;
    if(game)game.removeAttribute('data-to-camera-state');
    edgeCameraStatus='';edgeCameraPointerHeld=false;cameraInvalidate();
  }
  function startEdgeCamera(){
    if(!active||!cfg.edgeCamera){stopEdgeCamera();return;}
    if(nativeStartup)return;
    if(!edgeCameraGeometry?.bootstrap)cameraInvalidate();
    if(!edgeCameraTimer)edgeCameraTimer=setInterval(edgeCameraTick,250);
    edgeCameraTick();
  }
  // Work in viewport CSS pixels only during layout measurement. Native map
  // updates below use cached logical margins, with no DOM query per frame.
  function cameraMarginsFromBoxes(g,boxes){
    const w=g.right-g.left,h=g.bottom-g.top,m={left:0,right:0,top:0,bottom:0};
    for(const {b,side} of boxes){
      if(!b)continue;
      const l=Math.max(g.left,b.left),r=Math.min(g.right,b.right),t=Math.max(g.top,b.top),d=Math.min(g.bottom,b.bottom);
      if(r<=l||d<=t)continue;
      if(side){
        const dl=l-g.left,dr=g.right-r,limit=Math.min(120,w*.16);
        if(r-l<=w*.52&&Math.min(dl,dr)<=limit){
          if(dl<=dr)m.left=Math.max(m.left,Math.min(w*.45,r-g.left+12));
          else m.right=Math.max(m.right,Math.min(w*.45,g.right-l+12));
          continue;
        }
      }
      const dt=t-g.top,db=g.bottom-d,limit=Math.min(70,h*.12);
      if(d-t<=h*.34&&Math.min(dt,db)<=limit){
        if(dt<=db)m.top=Math.max(m.top,Math.min(h*.28,d-g.top+12));
        else m.bottom=Math.max(m.bottom,Math.min(h*.28,g.bottom-t+12));
      }
    }
    return m;
  }
  function measureCameraMargins(g){
    const boxes=[];
    for(const [id,nodes] of groups){
      if(RIGHT_PANELS.includes(id)){
        if(cfg.hideInventory||id==='inventory'&&cfg.collapseBags)continue;
        boxes.push({b:moduleBounds(id,nodes),side:true});
      }else if(id==='chat'){
        if(!cfg.hideChat)boxes.push({b:bounds(nodes),side:true});
      }else if(id==='minimap')boxes.push({b:bounds(nodes),side:true});
      else if(id==='core')boxes.push({b:coreBounds(),side:false});
      else if(id==='profile'||id==='action'||id.startsWith('widgets-'))boxes.push({b:dockStates.has(id)?dockBounds(id):bounds(nodes),side:false});
    }
    return cameraMarginsFromBoxes(g,boxes);
  }
  function cameraAxisExtension(native,focus,world,view,padLo,padHi){
    // Native small maps are centered. Leave them centered on that axis:
    // extending their smaller source rectangle would discard visible pixels.
    if(world<view-1)return 0;
    const max=Math.max(0,world-view),center=focus-view/2;
    if(native<=1&&center<0&&padLo>0)return Math.round(Math.max(center,-padLo))-native;
    if(native>=max-1&&center>max&&padHi>0)return Math.round(Math.min(center,max+padHi))-native;
    return 0;
  }
  function cameraNativeGeometry(engine,canvas){
    // The user's native method mixes scaled clip dimensions and unscaled
    // offsets at other map zooms. Do not guess those units in this version.
    if(Number(engine.zoomManager?.getActualZoom?.())!==1)return null;
    const v=engine.getCanvasViewSize(),r=canvas.getBoundingClientRect();
    const w=Number(v?.width),h=Number(v?.height);
    if(![w,h,r.width,r.height].every(Number.isFinite)||Math.min(w,h,r.width,r.height)<100)return null;
    const sx=r.width/w,sy=r.height/h;
    if(Math.abs(sx/sy-1)>.035)return null;
    return {w,h,sx,sy,r};
  }
  function cameraReadMargins(g){
    const r=g.r;
    const b={left:r.left,top:r.top,right:r.right,bottom:r.bottom};
    const m=measureCameraMargins(b);
    // Exact painted game surfaces provide a fallback if a transparent
    // parent is larger than its items or the group has not been built yet.
    const extra=[];
    if(!cfg.hideInventory){
      const sels=cfg.collapseBags?'.equipment-wrapper,.character_wrapper .stats-wrapper':
        '.inventory-grid,.bags-navigation,.equipment-wrapper,.character_wrapper .stats-wrapper';
      for(const n of game.querySelectorAll(sels))if(owns(n)&&visible(n))extra.push({b:n.getBoundingClientRect(),side:true});
    }
    const add=cameraMarginsFromBoxes(b,extra);
    return {left:Math.max(m.left,add.left)/g.sx,right:Math.max(m.right,add.right)/g.sx,
      top:Math.max(m.top,add.top)/g.sy,bottom:Math.max(m.bottom,add.bottom)/g.sy};
  }
  function cameraSet(a,obj,key,value){
    const before=obj[key];if(before===value)return;
    const entry={obj,key,before,after:value};a.changes.push(entry);
    obj[key]=value;
    if(obj[key]!==value)throw new Error('native camera value is read-only');
  }
  function cameraNarrowWorldClip(a,clip,lo,hi,native,shift,view,world){
    // Native clipObject uses a private bounds object. If its numbers clearly
    // describe a WORLD viewport, narrow that interval to its new visible
    // part. Other layouts use screen or padded clip bounds; leave the
    // original (conservative superset) alone rather than guessing the units.
    if(!shift||native<=2||!clip||![clip[lo],clip[hi]].every(Number.isFinite))return;
    if(Math.abs(clip[lo]-native)>2||Math.abs(clip[hi]-(native+view))>2)return;
    cameraSet(a,clip,lo,Math.max(0,native+shift));
    cameraSet(a,clip,hi,Math.min(world,native+shift+view));
  }
  function cameraConvertAt(engine,g){
    const convert=page.getXYFromRealLeftTop;
    if(typeof convert!=='function')return null;
    const p=convert.call(page,g.r.left+(Number(page.scrollX)||0)+8,g.r.top+(Number(page.scrollY)||0)+8);
    return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?{x:p.x,y:p.y}:null;
  }
  function cameraExtendNative(s){
    const g=edgeCameraGeometry,engine=page.Engine,map=s.map;
    if(!active||!cfg.edgeCamera||!g||g.map!==map||g.data!==map.d||engine?.map!==map||!engine.allInit||mapBusy||mapStartTimer||editing||drag||chatResize)return;
    if(Number(engine.zoomManager?.getActualZoom?.())!==1)return;
    const v=engine.getCanvasViewSize();
    if(v?.width!==g.w||v?.height!==g.h){cameraInvalidate();return;}
    const focus=map.focusNow,offset=map.offset,clip=map.getClip?.(),size=map.size||map.d;
    const tile=Number(page.CFG?.tileSize)||32,half=Number(page.CFG?.halfTileSize)||tile/2;
    const mw=Number(size?.x)*tile,mh=Number(size?.y)*tile;
    if(!Array.isArray(offset)||!Array.isArray(clip)||offset!==map.getOffset?.()||clip!==map.getClip?.()||
       ![focus?.[0],focus?.[1],offset[0],offset[1],clip[0],clip[1],clip[2],clip[3],mw,mh,tile,half,map.minX,map.maxX,map.minY,map.maxY].every(Number.isFinite)||
       mw<tile||mh<tile||tile<=0){cameraStatus('native-geometry-unavailable');return;}
    const ox=offset[0],oy=offset[1],m=g.m;
    // Check exactly the offset/clip relationship from the reported NI
    // method before touching its private array returned by getClip().
    if(Math.abs(clip[2]-Math.min(g.w,mw))>2||Math.abs(clip[3]-Math.min(g.h,mh))>2||
       Math.abs(ox-(clip[0]-(g.w-clip[2])/2))>1||Math.abs(oy-(clip[1]-(g.h-clip[3])/2))>1||
       Math.abs(map.minX-ox/tile)>.1||Math.abs(map.maxX-(ox+g.w)/tile)>.1||
       Math.abs(map.minY-oy/tile)>.1||Math.abs(map.maxY-(oy+g.h)/tile)>.1){
      cameraStatus('native-geometry-incompatible');return;
    }
    let dx=cameraAxisExtension(ox,focus[0]*tile+half,mw,g.w,m.left,m.right);
    let dy=cameraAxisExtension(oy,focus[1]*tile+half,mh,g.h,m.top,m.bottom);
    // During an item gesture keep the last extra displacement, but do not
    // carry it into the interior of a map. Native movement still works.
    if(itemPointerDown||edgeCameraPointerHeld){
      dx=Math.sign(dx)===Math.sign(s.lastX)?cameraClamp(s.lastX,Math.min(0,dx),Math.max(0,dx)):0;
      dy=Math.sign(dy)===Math.sign(s.lastY)?cameraClamp(s.lastY,Math.min(0,dy),Math.max(0,dy)):0;
    }
    if(!dx&&!dy){s.lastX=s.lastY=0;cameraStatus('ready');return;}
    const a={data:map.d,offset,clip,changes:[]};
    // Verify native mouse-space conversion only once per geometry. The
    // offset is the only camera value used by the reported click conversion.
    const check=s.checkedGeometry!==g;
    const before=check?cameraConvertAt(engine,g):null;
    if(check&&!before){cameraStatus('native-conversion-unavailable');return;}
    s.applied=a;
    try{
      cameraSet(a,offset,0,ox+dx);cameraSet(a,offset,1,oy+dy);
      // Keep native source width/height. Canvas clips source pixels outside
      // the actual map image; leaving the requested size fixed preserves
      // its destination origin and the native offset relation.
      cameraSet(a,clip,0,clip[0]+dx);cameraSet(a,clip,1,clip[1]+dy);
      cameraSet(a,map,'minX',(ox+dx)/tile);cameraSet(a,map,'maxX',(ox+dx+g.w)/tile);
      cameraSet(a,map,'minY',(oy+dy)/tile);cameraSet(a,map,'maxY',(oy+dy+g.h)/tile);
      const bounds=map.getMinLeftMaxLeftAndMinTopMaxTop?.();
      if(bounds&&bounds===map.getMinLeftMaxLeftAndMinTopMaxTop()){
        cameraNarrowWorldClip(a,bounds,'minLeft','maxLeft',ox,dx,g.w,mw);
        cameraNarrowWorldClip(a,bounds,'minTop','maxTop',oy,dy,g.h,mh);
      }
      if(check){
        const after=cameraConvertAt(engine,g);
        if(!after||Math.abs(after.x-before.x-dx)>1||Math.abs(after.y-before.y-dy)>1)
          throw new Error('native mouse coordinates did not follow offset');
        s.checkedGeometry=g;
      }
      s.lastX=dx;s.lastY=dy;cameraStatus('active');
    }catch(error){
      restoreNativeCamera(s);s.rejected=true;s.lastX=s.lastY=0;
      cameraStatus('native-validation-failed');
      console.warn('[Obsidian] Margines kamery przywrócono do natywnego widoku:',error.message);
    }
  }
  function ensureEdgeCameraHook(map){
    if(edgeCameraHook?.map===map&&map.updateCanvasSizeMinMaxWHClipOffset===edgeCameraHook.wrapper)return edgeCameraHook;
    unhookEdgeCamera();
    const original=map?.updateCanvasSizeMinMaxWHClipOffset;
    if(typeof original!=='function'||typeof map.getClip!=='function'||typeof map.getOffset!=='function')return null;
    const src=Function.prototype.toString.call(original);
    if(!['getCanvasViewSize','focusNow','getActualZoom','offset','minX','maxX','minY','maxY'].every(k=>src.includes(k)))return null;
    const s={map,original,wrapper:null,applied:null,lastX:0,lastY:0,rejected:false,checkedGeometry:null,data:map.d};
    function nativeCameraUpdate(...args){
      // Restore previous local changes before the original NI calculation.
      // Let the engine manage focus interpolation, map transitions and clip
      // initialization exactly as normal.
      restoreNativeCamera(s);
      const result=original.apply(this,args);
      if(s.data!==map.d){s.data=map.d;s.rejected=false;s.checkedGeometry=null;s.lastX=s.lastY=0;cameraInvalidate();}
      if(!s.rejected){
        try{
          // On the very first NI camera update, prepare geometry before
          // this same update is drawn. Never dispatch resize recursively.
          const boot=nativeStartup;
          if(boot&&page.Engine?.allInit&&!mapBusy&&!mapStartTimer){
            const v=page.Engine.getCanvasViewSize(),key=[v?.width,v?.height].join('/'),g=edgeCameraGeometry;
            if((!g||g.map!==map||g.data!==map.d||g.w!==v?.width||g.h!==v?.height)&&
               (boot.nativeProbeMap!==map||boot.nativeProbeData!==map.d||boot.nativeProbeKey!==key)){
              boot.nativeProbeMap=map;boot.nativeProbeData=map.d;boot.nativeProbeKey=key;primeEarlyCamera(boot,true,true);
            }
          }
          cameraExtendNative(s);
        }catch(error){
          restoreNativeCamera(s);s.rejected=true;cameraStatus('native-validation-failed');
          console.warn('[Obsidian] Margines kamery: przywrócono natywny widok.',error.message);
        }
      }
      return result;
    }
    s.wrapper=nativeCameraUpdate;
    try{map.updateCanvasSizeMinMaxWHClipOffset=nativeCameraUpdate;}catch(_){return null;}
    if(map.updateCanvasSizeMinMaxWHClipOffset!==nativeCameraUpdate)return null;
    edgeCameraHook=s;return s;
  }
  function edgeCameraTick(){
    if(!active||!cfg.edgeCamera||!game?.isConnected){stopEdgeCamera();return;}
    if(nativeStartup){primeEarlyCamera(nativeStartup);return;}
    if(mapBusy||mapStartTimer||mapState&&!mapState.ready){cameraStatus('waiting-native-map');return;}
    try{
      const engine=page.Engine,map=engine?.map,canvas=gameCanvas;
      if(!engine?.allInit||!map||!canvas?.isConnected){cameraStatus('waiting-map');return;}
      if(edgeCameraHook?.map!==map){unhookEdgeCamera();edgeCameraGeometry=null;cameraInvalidate();}
      if(Number(engine.zoomManager?.getActualZoom?.())!==1){
        removeEdgeCameraShift();cameraStatus('map-zoom-not-1');return;
      }
      const s=ensureEdgeCameraHook(map);
      if(!s){cameraStatus('native-method-unavailable');return;}
      if(s.rejected){return;}
      const view=engine.getCanvasViewSize(),old=edgeCameraGeometry;
      if(initialCameraRefresh&&old?.bootstrap&&old.map===map&&old.data===map.d&&old.w===view?.width&&old.h===view?.height)return;
      if(!edgeCameraDirty&&old?.map===map&&old.data===map.d&&old.w===view?.width&&old.h===view?.height)return;
      const g=cameraNativeGeometry(engine,canvas);
      if(!g){removeEdgeCameraShift();cameraStatus('native-view-unavailable');return;}
      g.map=map;g.data=map.d;g.m=cameraReadMargins(g);
      // Avoid replacing geometry identities during repeated HUD layouts if
      // actual margins did not change; that avoids extra conversion probes.
      if(old?.map!==map||old.data!==map.d||old.w!==g.w||old.h!==g.h||
         old.sx!==g.sx||old.sy!==g.sy||old.r.left!==g.r.left||old.r.top!==g.r.top||
         ['left','right','top','bottom'].some(k=>Math.abs(old.m[k]-g.m[k])>1))edgeCameraGeometry=g;
      if(edgeCameraGeometry)edgeCameraGeometry.bootstrap=false;
      saveCameraProfile(g);edgeCameraDirty=false;
      if(edgeCameraStatus!=='active')cameraStatus('ready');
    }catch(_){removeEdgeCameraShift();cameraStatus('native-view-unavailable');}
  }

  // Automatic native viewport expansion. CSS only changes the containing geometry.
  // The native resize handler must actually allocate a larger canvas and maintain
  // its coordinate scale. Otherwise the entire attempt is reverted.
  function rollbackMap(message,notifyNative) {
    removeEdgeCameraShift();cameraInvalidate();
    clearTimeout(mapTimer);clearTimeout(mapStartTimer);clearTimeout(mapProbeTimer);mapTimer=mapStartTimer=mapProbeTimer=0;
    const state=mapState;mapState=null;mapBusy=false;mapStatus=message;
    if(state){
      state.layer.removeAttribute('data-to-map-expand');
      for(const key of ['--to-map-x','--to-map-y','--to-map-w','--to-map-h'])state.layer.style.removeProperty(key);
      if(notifyNative){mapBusy=true;window.dispatchEvent(new Event('resize'));mapBusy=false;}
    }
    renderMenu();
  }
  function scheduleFullMap(delay=350,reset=true){
    if(!active||nativeStartup)return;
    if(itemPointerDown){pendingMapResize=true;return;}
    if(reset)mapRetries=0;
    clearTimeout(mapStartTimer);
    mapStartTimer=setTimeout(()=>{mapStartTimer=0;tryExpandMap();},delay);
  }
  function retryFullMap(message){
    mapStatus=message;renderMenu();
    // The engine can initialize after DOM ready; limit retries, never poll forever.
    if(active&&mapRetries<5){mapRetries++;scheduleFullMap(250*mapRetries,false);}
    else completeInitialViewport();
  }
  function onResize() {
    if(nativeStartup){cameraInvalidate();return;}
    if(itemPointerDown){pendingMapResize=true;return;}
    removeEdgeCameraShift();cameraInvalidate();
    if(mapBusy){queueLayout();return;}
    if(mapState){
      const r=mapState.layer.getBoundingClientRect(),g=screenBox();
      if(Math.abs(r.left-g.left)<3&&Math.abs(r.top-g.top)<3&&Math.abs(r.right-g.right)<3&&Math.abs(r.bottom-g.bottom)<3){queueLayout();return;}
      rollbackMap('Dostosowywanie mapy do okna…',true);
    }
    if(active)scheduleFullMap(200);
    queueLayout();
  }
  function tryExpandMap(duringStartup=false) {
    if(!active||nativeStartup&&!duringStartup||mapBusy||mapState)return;
    if(itemPointerDown){pendingMapResize=true;return;}
    const canvas=game.querySelector('#GAME_CANVAS'),layer=canvas?.closest('.game-layer'),parent=layer?.offsetParent;
    const fail=msg=>{if(duringStartup){initialViewportPass=false;return;}retryFullMap(msg);};
    let engine;try{engine=page.Engine;}catch(_){return fail('Brak dostępu do silnika NI.');}
    if(!canvas||!layer||!parent||!engine||typeof engine.getCanvasViewSize!=='function')return fail('Brak zgodnego mechanizmu NI – pozostawiono natywną mapę.');
    if(!nativeStartup){ensureNativeMapDropHook();ensureChatMapClickGuard();}
    const pos=getComputedStyle(layer).position;
    const r=canvas.getBoundingClientRect(),l=layer.getBoundingClientRect(),p=parent.getBoundingClientRect(),g=screenBox();
    if(!['absolute','fixed'].includes(pos)||pos==='fixed'||r.width<100||r.height<100||
       Math.abs(r.width-l.width)>3||Math.abs(r.height-l.height)>3||Math.abs(r.left-l.left)>3||Math.abs(r.top-l.top)>3)return fail('Układ mapy ma inną geometrię. Nie zmieniono rozdzielczości.');
    const sx=p.width/(parent.offsetWidth||p.width),sy=p.height/(parent.offsetHeight||p.height);
    if(!sx||!sy||g.right-g.left<r.width-2||g.bottom-g.top<r.height-2)return fail('Brak bezpiecznej przestrzeni na większą mapę.');
    if((g.right-g.left)*(g.bottom-g.top)<r.width*r.height*1.03){mapStatus='Pełna mapa aktywna';renderMenu();completeInitialViewport();return;}
    removeEdgeCameraShift();cameraInvalidate();
    const before={w:canvas.width,h:canvas.height,ratioX:canvas.width/r.width,ratioY:canvas.height/r.height};
    let beforeView=null;
    if(initialViewportPass){try{
      const v=engine.getCanvasViewSize();if(v)beforeView={width:Number(v.width),height:Number(v.height)};
    }catch(_){}}
    const early=initialViewportPass&&beforeView&&[beforeView.width,beforeView.height,before.w,before.h].every(v=>Number.isFinite(v)&&v>0);
    mapState={canvas,layer,before,ready:false};mapBusy=true;mapStatus='Sprawdzanie natywnej rozdzielczości…';renderMenu();
    layer.style.setProperty('--to-map-x',(g.left-p.left)/sx-parent.clientLeft+'px');
    layer.style.setProperty('--to-map-y',(g.top-p.top)/sy-parent.clientTop+'px');
    layer.style.setProperty('--to-map-w',(g.right-g.left)/sx+'px');
    layer.style.setProperty('--to-map-h',(g.bottom-g.top)/sy+'px');
    layer.setAttribute('data-to-map-expand','');
    window.dispatchEvent(new Event('resize'));
    const expansion=mapState;let stableSignature='';
    function validateExpansion(final){
      if(!expansion||mapState!==expansion||mapState.ready)return false;
      const a=canvas.getBoundingClientRect(),ll=layer.getBoundingClientRect();
      let view=null;try{view=engine.getCanvasViewSize();}catch(_){}
      const grew=a.width*a.height>r.width*r.height*1.03&&canvas.width*canvas.height>before.w*before.h*1.03;
      const scaleOk=Math.abs(canvas.width/a.width/before.ratioX-1)<.025&&Math.abs(canvas.height/a.height/before.ratioY-1)<.025;
      const screen=screenBox();
      const stillSameScreen=Math.abs(g.right-screen.right)<3&&Math.abs(g.bottom-screen.bottom)<3&&Math.abs(g.left-screen.left)<3&&Math.abs(g.top-screen.top)<3;
      const fit=Math.abs(a.width-ll.width)<3&&Math.abs(a.height-ll.height)<3&&Math.abs(a.left-ll.left)<3&&Math.abs(a.top-ll.top)<3;
      if(!stillSameScreen){
        stableSignature='';
        if(final){rollbackMap('Dostosowywanie mapy do okna…',true);scheduleFullMap(200);queueLayout();}
        return false;
      }
      if(!canvas.isConnected||!view||!grew||!scaleOk||!fit){
        stableSignature='';
        if(final){rollbackMap('Silnik nie powiększył mapy poprawnie. Przywrócono oryginał.',true);queueLayout();completeInitialViewport();}
        return false;
      }
      if(!final){
        // Only acknowledge the resize early if NI's actual logical view
        // grew with its bitmap, at the same scale as before. Two identical
        // measurements avoid accepting the intermediate CSS-only resize.
        const vw=Number(view.width),vh=Number(view.height);
        const logicalOk=early&&vw>0&&vh>0&&vw*vh>beforeView.width*beforeView.height*1.03&&
          Math.abs(vw/canvas.width/(beforeView.width/before.w)-1)<.025&&
          Math.abs(vh/canvas.height/(beforeView.height/before.h)-1)<.025;
        if(!logicalOk){stableSignature='';return false;}
        const sig=[canvas.width,canvas.height,a.width,a.height,vw,vh].join('/');
        if(sig!==stableSignature){stableSignature=sig;return false;}
      }
      clearTimeout(mapTimer);clearTimeout(mapProbeTimer);mapTimer=mapProbeTimer=0;
      mapState.ready=true;mapBusy=false;if(!nativeStartup)ensureNativeMapDropHook();mapStatus='Pełna mapa aktywna';renderMenu();queueLayout();completeInitialViewport();
      return true;
    }
    // Preserve the established 900 ms rollback deadline. During startup
    // probe only a few times, and finish early on actual native readiness.
    mapTimer=setTimeout(()=>validateExpansion(true),900);
    if(early){
      const delays=[16,35,65,125];let attempt=0;
      validateExpansion(false);
      const probe=()=>{
        mapProbeTimer=0;
        if(mapState!==expansion||!mapBusy||validateExpansion(false))return;
        if(attempt<delays.length)mapProbeTimer=setTimeout(probe,delays[attempt++]);
      };
      mapProbeTimer=setTimeout(probe,delays[attempt++]);
    }
  }
  if(document.documentElement)boot();else {const early=new MutationObserver(()=>{if(document.documentElement){early.disconnect();boot();}});early.observe(document,{childList:true});}
})();

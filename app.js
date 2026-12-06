/* BL Tracker - app logic.
   Same architecture as BLjang Index: language packs, theme picker, overlay sidebar,
   desktop modal / mobile full-screen layer, status + sort pills, card grid. */
(() => {
"use strict";

// ==========================================
// CONSTANTS
// ==========================================
const PREFIX = "bltracker";
const STATUS_ORDER = ["reading", "planned", "onhold", "completed", "dropped"];
const UNITS = ["chapter", "episode"];
const COVER_W = 360;
const COVER_H = 480;
const BACKUP_VERSION = 1;

const SORT_OPTIONS = [
  { value: "updated",  labelKey: "sortUpdated",  shortKey: "sortUpdatedShort" },
  { value: "added",    labelKey: "sortAdded",    shortKey: "sortAddedShort" },
  { value: "az",       labelKey: "sortAZ",       shortKey: "sortAZShort" },
  { value: "za",       labelKey: "sortZA",       shortKey: "sortZAShort" },
  { value: "status",   labelKey: "sortStatus",   shortKey: "sortStatusShort" },
  { value: "progress", labelKey: "sortProgress", shortKey: "sortProgressShort" }
];

// ==========================================
// SMALL HELPERS
// ==========================================
const $ = id => document.getElementById(id);

function escapeHTML(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeText(str) {
  return String(str)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
}

function lsGet(key) { try { return localStorage.getItem(`${PREFIX}-${key}`); } catch { return null; } }
function lsSet(key, value) { try { localStorage.setItem(`${PREFIX}-${key}`, value); } catch {} }

function newId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function fmtNum(n) {
  return Number.isInteger(n) ? String(n) : String(+Number(n).toFixed(2));
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isMobileViewport() {
  return window.matchMedia("(max-width: 768px)").matches;
}

// ==========================================
// LANGUAGES & TRANSLATIONS
// ==========================================
const LANGUAGE_META = {
  en: { name: "English", label: "EN" },
  fr: { name: "Français", label: "FR" }
};
const LANGUAGES = window.BLT_LANGS || (window.BLT_LANGS = {});

function detectInitialLang() {
  const saved = lsGet("lang");
  if (saved && LANGUAGE_META[saved]) return saved;
  const code = String(navigator.language || "en").toLowerCase().split("-")[0];
  return LANGUAGE_META[code] ? code : "en";
}

let currentLang = detectInitialLang();
if (!LANGUAGES[currentLang]) currentLang = "en";

function getLangConfig(lang = currentLang) { return LANGUAGES[lang] || LANGUAGES.en; }

function t(key, vars) {
  let str = getLangConfig().ui?.[key] ?? LANGUAGES.en.ui[key] ?? key;
  if (vars) for (const k of Object.keys(vars)) str = str.split(`{${k}}`).join(vars[k]);
  return str;
}

function statusLabel(status) {
  return getLangConfig().statuses?.[status] ?? LANGUAGES.en.statuses[status] ?? status;
}

function formatResultsCount(shown, total) {
  return (getLangConfig().resultsCount || LANGUAGES.en.resultsCount)(shown, total);
}

// ==========================================
// ICONS
// ==========================================
const svg = (inner, extra = "") =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${inner}</svg>`;

const AUTO_SVG = svg('<rect x="2" y="3" width="20" height="14" rx="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line>');
const SUN_SVG = svg('<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path>');
const MOON_SVG = svg('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>');
const STAR_POINTS = "12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2";
const STAR_OUTLINE_SVG = svg(`<polygon points="${STAR_POINTS}"></polygon>`);
const STAR_FILLED_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="${STAR_POINTS}"></polygon></svg>`;
const IMAGE_SVG = svg('<rect x="3" y="3" width="18" height="18" rx="2"></rect><circle cx="9" cy="9" r="2"></circle><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"></path>');
const PLUS_SVG = svg('<line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>');
const EDIT_SVG = svg('<path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path>');
const HELP_SVG = svg('<circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line>');
const STATS_SVG = svg('<line x1="6" y1="20" x2="6" y2="11"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="18" y1="20" x2="18" y2="14"></line>');
const DB_SVG = svg('<ellipse cx="12" cy="5" rx="8" ry="3"></ellipse><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"></path><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"></path>');
const DOWNLOAD_SVG = svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line>');
const UPLOAD_SVG = svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line>');

// ==========================================
// STORAGE (IndexedDB: one record per title, cover kept as a Blob)
// ==========================================
let db = null;
let items = [];
const coverUrls = new Map(); // id -> { blob, url }

function openDB() {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(null), 4000);
    const done = v => { clearTimeout(timer); resolve(v); };
    try {
      const req = indexedDB.open(PREFIX, 1);
      req.onupgradeneeded = () => req.result.createObjectStore("items", { keyPath: "id" });
      req.onsuccess = () => done(req.result);
      req.onerror = () => done(null);
      req.onblocked = () => done(null);
    } catch { done(null); }
  });
}

function dbRun(mode, fn) {
  return new Promise(resolve => {
    if (!db) { resolve(false); return; }
    try {
      const tx = db.transaction("items", mode);
      const out = fn(tx.objectStore("items"));
      tx.oncomplete = () => resolve(out && "result" in out ? out.result : true);
      tx.onerror = tx.onabort = () => resolve(false);
    } catch { resolve(false); }
  });
}

async function persistItem(item) {
  const ok = db ? await dbRun("readwrite", s => s.put(item)) : true;
  if (ok === false) showToast(t("saveError"));
  return ok !== false;
}

async function removeItemFromDB(id) {
  if (db) await dbRun("readwrite", s => s.delete(id));
}

async function clearDB() {
  if (db) await dbRun("readwrite", s => s.clear());
}

function loadAll() {
  return new Promise(resolve => {
    if (!db) { resolve([]); return; }
    try {
      const req = db.transaction("items", "readonly").objectStore("items").getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    } catch { resolve([]); }
  });
}

function coverUrlFor(item) {
  if (!item.cover) return null;
  const cached = coverUrls.get(item.id);
  if (cached && cached.blob === item.cover) return cached.url;
  if (cached) URL.revokeObjectURL(cached.url);
  const url = URL.createObjectURL(item.cover);
  coverUrls.set(item.id, { blob: item.cover, url });
  return url;
}

function releaseCoverUrl(id) {
  const cached = coverUrls.get(id);
  if (cached) { URL.revokeObjectURL(cached.url); coverUrls.delete(id); }
}

// ==========================================
// DATA MODEL
// ==========================================
function unitShort(unit) { return unit === "episode" ? t("unitEpisodeShort") : t("unitChapterShort"); }

function progressLabel(item) {
  return `${unitShort(item.unit)} ${fmtNum(item.current)}${item.total ? `/${fmtNum(item.total)}` : ""}`;
}

function progressRatio(item) {
  if (item.status === "completed") return 1;
  if (!item.total) return -1;
  return Math.min(1, item.current / item.total);
}

function sanitizeItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const title = String(raw.title ?? "").trim().slice(0, 200);
  if (!title) return null;
  const num = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.min(n, 99999) : 0; };
  const total = raw.total === null || raw.total === undefined || raw.total === "" ? null : num(raw.total);
  const now = Date.now();
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id.slice(0, 80) : newId(),
    title,
    platform: String(raw.platform ?? "").trim().slice(0, 80),
    unit: UNITS.includes(raw.unit) ? raw.unit : "chapter",
    status: STATUS_ORDER.includes(raw.status) ? raw.status : "reading",
    current: num(raw.current),
    total: total && total > 0 ? total : null,
    fav: Boolean(raw.fav),
    cover: raw.cover instanceof Blob ? raw.cover : null,
    added: Number.isFinite(raw.added) ? raw.added : now,
    updated: Number.isFinite(raw.updated) ? raw.updated : now
  };
}

// ==========================================
// THEME MANAGEMENT
// ==========================================
const themePicker = $("themePicker");
const themeTrigger = $("themeTrigger");
const themeIconContainer = $("themeIconContainer");
const themeMenu = $("themeMenu");
const systemLightQuery = window.matchMedia("(prefers-color-scheme: light)");

const THEME_OPTIONS = [
  { mode: "auto", labelKey: "themeAuto", icon: AUTO_SVG },
  { mode: "dark", labelKey: "themeDark", icon: MOON_SVG },
  { mode: "light", labelKey: "themeLight", icon: SUN_SVG }
];

let themeChoice = lsGet("theme") || "auto";

function getTriggerThemeIcon() {
  return themeChoice === "light" ? SUN_SVG : themeChoice === "dark" ? MOON_SVG : AUTO_SVG;
}
function getTriggerThemeLabel() {
  return themeChoice === "light" ? t("themeLight") : themeChoice === "dark" ? t("themeDark") : t("themeAuto");
}

function renderThemeMenu() {
  themeMenu.setAttribute("aria-label", t("themeAria"));
  themeMenu.innerHTML = THEME_OPTIONS.map(opt => {
    const sel = opt.mode === themeChoice;
    return `<button type="button" role="option" aria-selected="${sel}" class="dropdown-option theme-option${sel ? " active" : ""}" data-theme-choice="${opt.mode}">${opt.icon}<span>${escapeHTML(t(opt.labelKey))}</span></button>`;
  }).join("");
}

function syncThemeUI() {
  if (themeChoice === "light" || themeChoice === "dark") document.documentElement.setAttribute("data-theme", themeChoice);
  else document.documentElement.removeAttribute("data-theme");
  const label = `${t("themeAria")}: ${getTriggerThemeLabel()}`;
  themeIconContainer.innerHTML = getTriggerThemeIcon();
  themeTrigger.setAttribute("aria-label", label);
  themeTrigger.title = label;
  renderThemeMenu();
}

function applyTheme(choice) {
  themeChoice = ["light", "dark", "auto"].includes(choice) ? choice : "auto";
  lsSet("theme", themeChoice);
  syncThemeUI();
}

function setThemeMenuOpen(open) {
  themePicker.classList.toggle("open", open);
  themeTrigger.setAttribute("aria-expanded", String(open));
}

themeTrigger.addEventListener("click", e => {
  e.stopPropagation();
  const willOpen = !themePicker.classList.contains("open");
  setLangMenuOpen(false);
  closeFilterDropdowns();
  setThemeMenuOpen(willOpen);
});
themeMenu.addEventListener("click", e => {
  const opt = e.target.closest(".theme-option");
  if (!opt) return;
  applyTheme(opt.dataset.themeChoice);
  setThemeMenuOpen(false);
  themeTrigger.focus();
});
systemLightQuery.addEventListener("change", () => { if (themeChoice === "auto") syncThemeUI(); });

// ==========================================
// DOM REFERENCES
// ==========================================
const navMorphTrigger = $("navMorphTrigger");
const helpTrigger = $("helpTrigger");
const navSidebar = $("navSidebar");
const langPicker = $("langPicker");
const langTrigger = $("langTrigger");
const langMenu = $("langMenu");
const langCurrentLabel = $("langCurrentLabel");
const desktopModalBackdrop = $("desktopModalBackdrop");
const desktopModalTitle = $("desktopModalTitle");
const desktopModalIcon = $("desktopModalIcon");
const desktopModalClose = $("desktopModalClose");
const desktopModalBody = $("desktopModalBody");
const desktopModalFooter = $("desktopModalFooter");
const mobileSubLayer = $("mobileSubLayer");
const mobileLayerTitle = $("mobileLayerTitle");
const mobileLayerBack = $("mobileLayerBack");
const mobileLayerCloseAll = $("mobileLayerCloseAll");
const mobileLayerBody = $("mobileLayerBody");
const mobileLayerFooter = $("mobileLayerFooter");
const headerDescription = $("headerDescription");
const search = $("search");
const clearSearch = $("clearSearch");
const statusPillWrap = $("statusPillWrap");
const statusPillTrigger = $("statusPillTrigger");
const statusPillLabel = $("statusPillLabel");
const statusPillMenu = $("statusPillMenu");
const sortPillWrap = $("sortPillWrap");
const sortPillTrigger = $("sortPillTrigger");
const sortPillLabel = $("sortPillLabel");
const sortPillMenu = $("sortPillMenu");
const favoritesFilterPill = $("favoritesFilterPill");
const favoritesPillCount = $("favoritesPillCount");
const resultsEl = $("results");
const gridEl = $("grid");
const footerCredit = $("footerCredit");
const backToTop = $("backToTop");
const toastEl = $("toast");
const importInput = $("importInput");
const coverInput = $("coverInput");

// ==========================================
// VIEW STATE (filters)
// ==========================================
let query = "";
let activeStatus = null;
let favoritesOnly = false;
let sortMode = SORT_OPTIONS.some(o => o.value === lsGet("sort")) ? lsGet("sort") : "updated";

// ==========================================
// NAV SIDEBAR + FEATURE VIEWS (modal on desktop, full-screen layer on mobile)
// ==========================================
let isNavOpen = false;
let activeView = null;      // "help" | "edit" | "stats" | "backup"
let deleteArmed = false;
let lastLayerCloseAt = 0; // a click that just closed a window must not also count as "outside the menu"
let viewOpener = null;
let viewContext = null;
const STANDALONE_VIEWS = new Set(["help", "edit"]);

function syncNavButtonUI() {
  const label = isNavOpen ? t("closeMenuAria") : t("openMenuAria");
  navMorphTrigger.setAttribute("aria-expanded", String(isNavOpen));
  navMorphTrigger.setAttribute("aria-label", label);
  navMorphTrigger.title = label;
  document.body.classList.toggle("nav-open", isNavOpen);
}

function syncHelpButtonUI() {
  const open = activeView === "help";
  const label = t("helpAria");
  helpTrigger.classList.toggle("active", open);
  helpTrigger.setAttribute("aria-expanded", String(open));
  helpTrigger.setAttribute("aria-label", label);
  helpTrigger.title = label;
}

function setNavOpen(open) {
  if (!open) { closeAllLayers(); return; }
  isNavOpen = true;
  syncNavButtonUI();
}

function closeAllLayers({ restoreFocus = false } = {}) {
  hideViewContainers();
  activeView = null;
  viewContext = null;
  isNavOpen = false;
  setLangMenuOpen(false);
  setThemeMenuOpen(false);
  syncNavButtonUI();
  syncHelpButtonUI();
  if (restoreFocus) navMorphTrigger.focus();
}

function hideViewContainers() {
  desktopModalBackdrop.classList.remove("open");
  mobileSubLayer.classList.remove("open");
  document.body.classList.remove("view-open");
  fitLayerToViewport();
}

function dismissView() {
  if (!activeView) return;
  lastLayerCloseAt = Date.now();
  const view = activeView;
  const opener = viewOpener;
  hideViewContainers();
  activeView = null;
  viewContext = null;
  isNavOpen = !STANDALONE_VIEWS.has(view) ? isNavOpen : false;
  syncNavButtonUI();
  syncHelpButtonUI();
  if (opener && document.contains(opener)) opener.focus();
}

function viewConfig(view) {
  switch (view) {
    case "help":   return { title: t("helpTitle"), icon: HELP_SVG, body: buildHelpHTML(), footer: "" };
    case "stats":  return { title: t("statsTitle"), icon: STATS_SVG, body: buildStatsHTML(), footer: "" };
    case "backup": return { title: t("storageTitle"), icon: DB_SVG, body: buildStorageHTML(), footer: "" };
    case "edit": {
      const editing = viewContext && viewContext.item;
      return {
        title: editing ? t("formEditTitle") : t("formAddTitle"),
        icon: editing ? EDIT_SVG : PLUS_SVG,
        body: buildFormHTML(),
        footer: buildFormFooterHTML()
      };
    }
  }
  return { title: "", icon: "", body: "", footer: "" };
}

function renderView() {
  if (!activeView) return;
  const cfg = viewConfig(activeView);
  const mobile = mobileSubLayer.classList.contains("open");
  if (mobile) {
    mobileLayerTitle.textContent = cfg.title;
    mobileLayerBody.innerHTML = cfg.body;
    mobileLayerFooter.innerHTML = cfg.footer;
  } else {
    desktopModalTitle.textContent = cfg.title;
    desktopModalIcon.innerHTML = cfg.icon;
    desktopModalBody.innerHTML = cfg.body;
    desktopModalFooter.innerHTML = cfg.footer;
  }
  if (activeView === "edit") afterFormRender();
}

function openView(view, context = null, opener = document.activeElement) {
  if (view === "edit") startForm(context && context.item);
  deleteArmed = false;
  if (STANDALONE_VIEWS.has(view)) { isNavOpen = false; syncNavButtonUI(); }
  viewOpener = opener;
  viewContext = context;
  activeView = view;
  setLangMenuOpen(false);
  setThemeMenuOpen(false);
  closeFilterDropdowns();
  syncHelpButtonUI();
  document.body.classList.add("view-open");
  if (isMobileViewport()) {
    desktopModalBackdrop.classList.remove("open");
    mobileSubLayer.classList.add("open");
    mobileLayerBody.scrollTop = 0;
  } else {
    mobileSubLayer.classList.remove("open");
    desktopModalBackdrop.classList.add("open");
    desktopModalBody.scrollTop = 0;
  }
  fitLayerToViewport();
  if (view === "backup") storageStats = null;
  renderView();
  if (view === "backup") refreshStorage();
  (isMobileViewport() ? mobileLayerBack : desktopModalClose).focus({ preventScroll: true });
}

navMorphTrigger.addEventListener("click", e => {
  e.stopPropagation();
  if (activeView) { dismissView(); return; }
  setNavOpen(!isNavOpen);
});

helpTrigger.addEventListener("click", e => {
  e.stopPropagation();
  if (activeView === "help") { dismissView(); return; }
  openView("help", null, helpTrigger);
});

desktopModalClose.addEventListener("click", dismissView);
mobileLayerBack.addEventListener("click", dismissView);
mobileLayerCloseAll.addEventListener("click", () => closeAllLayers({ restoreFocus: true }));
desktopModalBackdrop.addEventListener("click", e => { if (e.target === desktopModalBackdrop) dismissView(); });

$("openStatsBtn").addEventListener("click", e => openView("stats", null, e.currentTarget));
$("openBackupBtn").addEventListener("click", e => openView("backup", null, e.currentTarget));
$("addTitleBtn").addEventListener("click", e => openView("edit", { item: null }, e.currentTarget));

document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (dialogStack.length) { dialogStack[dialogStack.length - 1].cancel(); return; }
  if (langPicker.classList.contains("open") || themePicker.classList.contains("open") ||
      statusPillWrap.classList.contains("open") || sortPillWrap.classList.contains("open")) {
    setLangMenuOpen(false); setThemeMenuOpen(false); closeFilterDropdowns();
    return;
  }
  if (activeView) { dismissView(); return; }
  if (isNavOpen) closeAllLayers({ restoreFocus: true });
});

// ==========================================
// VIEW: HELP
// ==========================================
function buildHelpHTML() {
  const steps = [1, 2, 3, 4, 5].map(n => ({ step: t(`helpStep${n}Label`), title: t(`helpStep${n}Title`), desc: t(`helpStep${n}Desc`) }));
  return `
    <p class="guide-intro">${escapeHTML(t("helpIntro"))}</p>
    <div class="guide-list">
      ${steps.map(s => `
        <article class="guide-card">
          <span class="guide-card-step">${escapeHTML(s.step)}</span>
          <h3>${escapeHTML(s.title)}</h3>
          <p>${escapeHTML(s.desc)}</p>
        </article>`).join("")}
    </div>`;
}

// ==========================================
// VIEW: STATISTICS
// ==========================================
function buildStatsHTML() {
  const sum = (unit) => items.filter(i => i.unit === unit).reduce((a, i) => a + i.current, 0);
  const counts = Object.fromEntries(STATUS_ORDER.map(s => [s, items.filter(i => i.status === s).length]));
  const tile = (value, label, status = "") =>
    `<div class="stat-tile"${status ? ` data-status-type="${status}"` : ""}><div class="stat-value">${value}</div><div class="stat-label">${escapeHTML(label)}</div></div>`;
  return `
    <p class="guide-intro">${escapeHTML(t("statsHeading"))}</p>
    <div class="stat-grid">
      ${tile(items.length, t("statTitles"))}
      ${tile(items.filter(i => i.fav).length, t("statFavorites"))}
      ${tile(fmtNum(sum("chapter")), t("statChapters"))}
      ${tile(fmtNum(sum("episode")), t("statEpisodes"))}
    </div>
    <div class="sidebar-section-title section-sep">${escapeHTML(t("statsByStatus"))}</div>
    <div class="stat-grid">
      ${STATUS_ORDER.map(s => tile(counts[s], statusLabel(s), s)).join("")}
    </div>`;
}

// ==========================================
// DIALOGS (same pattern as BLjang's My Space dialogs)
// ==========================================
const dialogStack = [];
const CLOSE_SVG = svg('<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>');
const TRASH_SVG = svg('<polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>');
const SHIELD_SVG = svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>');

function syncInert() {
  const blocked = dialogStack.length > 0;
  desktopModalBackdrop.inert = blocked;
  mobileSubLayer.inert = blocked;
}

function openDialog({ title, body, footer, onOpen, onCancel }) {
  const backdrop = document.createElement("div");
  backdrop.className = "sp-dialog-backdrop";
  backdrop.innerHTML = `
    <div class="sp-dialog" role="dialog" aria-modal="true" aria-label="${escapeHTML(title)}">
      <div class="sp-dialog-head"><h3>${escapeHTML(title)}</h3><button type="button" class="sp-icon-btn sm" data-dlg="cancel" aria-label="${escapeHTML(t("stClose"))}">${CLOSE_SVG}</button></div>
      <div class="sp-dialog-body">${body}</div>
      ${footer ? `<div class="sp-dialog-foot">${footer}</div>` : ""}
    </div>`;
  const dlg = { el: backdrop, prevFocus: document.activeElement, onCancel, closed: false };
  dlg.close = () => {
    if (dlg.closed) return;
    dlg.closed = true;
    lastLayerCloseAt = Date.now();
    backdrop.remove();
    const i = dialogStack.indexOf(dlg);
    if (i > -1) dialogStack.splice(i, 1);
    syncInert();
    if (dlg.prevFocus && dlg.prevFocus.focus && document.contains(dlg.prevFocus)) dlg.prevFocus.focus({ preventScroll: true });
  };
  dlg.cancel = () => { if (dlg.onCancel) dlg.onCancel(); dlg.close(); };
  backdrop.addEventListener("click", e => {
    if (e.target.closest("[data-dlg='cancel']") || e.target === backdrop) dlg.cancel();
  });
  dialogStack.push(dlg);
  syncInert();
  document.body.appendChild(backdrop);
  if (onOpen) onOpen(dlg);
  const first = backdrop.querySelector("[autofocus], .sp-dialog-body input:not([type=hidden]):not([type=file]), .sp-dialog-foot .sp-btn");
  if (first) first.focus({ preventScroll: true });
  return dlg;
}

function confirmDialog({ title, body, confirmLabel, danger }) {
  return new Promise(resolve => {
    let answer = false;
    openDialog({
      title,
      body: `<p class="sp-text">${body}</p>`,
      footer: `<button type="button" class="sp-btn" data-dlg="cancel">${escapeHTML(t("btnCancel"))}</button>
               <button type="button" class="sp-btn ${danger ? "danger-solid" : "primary"}" data-yes>${escapeHTML(confirmLabel)}</button>`,
      onOpen: dlg => { dlg.el.querySelector("[data-yes]").addEventListener("click", () => { answer = true; dlg.close(); resolve(true); }); },
      onCancel: () => { if (!answer) resolve(false); }
    });
  });
}

// ==========================================
// VIEW: STORAGE & BACKUP (same sections as BLjang Index)
// ==========================================
const MAX_COVER_BYTES = 8 * 1024 * 1024;
const REMINDER_KEY = `${PREFIX}-backup-reminder`;
const enc = new TextEncoder();
let storageStats = null;

function fmtBytes(n) {
  n = Number(n) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function fmtDate(ts) {
  try { return new Date(ts).toLocaleDateString(getLangConfig().locale, { year: "numeric", month: "short", day: "numeric" }); }
  catch { return String(ts); }
}

function prefsBytes() {
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(`${PREFIX}-`) && k !== REMINDER_KEY) total += (k.length + (localStorage.getItem(k) || "").length) * 2;
    }
  } catch {}
  return total;
}

function dupKey(item) { return `${normalizeText(item.title)}|${normalizeText(item.platform || "")}`; }

function reminderState() {
  const base = { enabled: true, days: 30, lastBackupAt: 0, snoozeUntil: 0, firstDataAt: 0 };
  try {
    const raw = JSON.parse(localStorage.getItem(REMINDER_KEY) || "null");
    if (raw && typeof raw === "object") return { ...base, ...raw };
  } catch {}
  return base;
}
function saveReminder(patch) {
  const next = { ...reminderState(), ...patch };
  try { localStorage.setItem(REMINDER_KEY, JSON.stringify(next)); } catch {}
  return next;
}
function noteDataCreated() {
  if (!reminderState().firstDataAt) saveReminder({ firstDataAt: Date.now() });
}

async function computeStorageStats() {
  const withCover = items.filter(i => i.cover);
  const stats = {
    titles: { count: items.length, bytes: new Blob([JSON.stringify(items.map(i => ({ ...i, cover: null })))]).size },
    covers: { count: withCover.length, bytes: withCover.reduce((a, i) => a + i.cover.size, 0) },
    prefs: { bytes: prefsBytes() },
    estimate: null,
    persisted: false,
    canPersist: Boolean(navigator.storage && navigator.storage.persist),
    totalBytes: 0
  };
  try { if (navigator.storage && navigator.storage.estimate) stats.estimate = await navigator.storage.estimate(); } catch {}
  try { if (navigator.storage && navigator.storage.persisted) stats.persisted = await navigator.storage.persisted(); } catch {}
  stats.totalBytes = stats.titles.bytes + stats.covers.bytes + stats.prefs.bytes;
  return stats;
}

async function refreshStorage() {
  storageStats = await computeStorageStats();
  if (activeView === "backup") {
    const scroller = mobileSubLayer.classList.contains("open") ? mobileLayerBody : desktopModalBody;
    const top = scroller.scrollTop;
    renderView();
    scroller.scrollTop = top;
  }
}

function buildStorageHTML() {
  const st = storageStats;
  if (!st) return `<div class="sp-wrap sp-storage"><p class="sp-hint">${escapeHTML(t("stWorking"))}</p></div>`;
  const COLORS = ["var(--accent)", "#7fb5e0", "var(--status-completed)"];
  const rows = [
    [t("stRowCovers"), t("stPhotosCount", { n: st.covers.count }), st.covers.bytes],
    [t("stRowTitles"), t("stTitlesCount", { n: st.titles.count }), st.titles.bytes],
    [t("stRowPrefs"), "", st.prefs.bytes]
  ];
  const total = st.totalBytes || 1;
  const pct = b => (b / total) * 100;
  const segs = rows.map((r, i) => r[2] > 0 ? `<span class="sp-seg" style="width:${pct(r[2]).toFixed(2)}%;background:${COLORS[i]}" title="${escapeHTML(r[0] + ": " + fmtBytes(r[2]))}"></span>` : "").join("");
  const legend = rows.map((r, i) => `
    <li class="sp-legend-row">
      <span class="sp-dot" style="background:${COLORS[i]}" aria-hidden="true"></span>
      <span class="sp-row-label">${escapeHTML(r[0])}${r[1] ? `<small>${escapeHTML(r[1])}</small>` : ""}</span>
      <span class="sp-row-size"><strong>${escapeHTML(fmtBytes(r[2]))}</strong><small>${r[2] ? (pct(r[2]) < 1 ? "<1" : Math.round(pct(r[2]))) : 0}%</small></span>
    </li>`).join("");

  const hasEst = st.estimate && st.estimate.quota;
  const estPct = hasEst ? ((st.estimate.usage || 0) / st.estimate.quota) * 100 : 0;
  const protect = st.canPersist ? `
        <div class="sp-protect ${st.persisted ? "ok" : "warn"}">
          <p class="sp-protect-status">${escapeHTML(t(st.persisted ? "stPersistOn" : "stPersistOff"))}</p>
          ${st.persisted ? "" : `<button type="button" class="sp-btn small" data-st="persist">${SHIELD_SVG}<span>${escapeHTML(t("stPersistBtn"))}</span></button>`}
        </div>` : "";
  const browserPanel = hasEst || st.canPersist ? `<section class="sp-panel sp-browser">
        <h3>${escapeHTML(t("stBrowserTitle"))}</h3>
        ${hasEst ? `<p class="sp-big sp-browser-line">${escapeHTML(t("stBrowserOf", { used: fmtBytes(st.estimate.usage || 0), quota: fmtBytes(st.estimate.quota) }))}</p>
        <div class="sp-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(estPct)}"><span style="width:${Math.max(1.5, Math.min(100, estPct)).toFixed(1)}%"></span></div>
        <p class="sp-hint">${escapeHTML(estPct < 0.1 ? "<0.1%" : estPct.toFixed(estPct < 10 ? 1 : 0) + "%")} · ${escapeHTML(t("stBrowserHint"))}</p>` : ""}
        ${protect}
      </section>` : "";

  const rem = reminderState();
  const lastBackup = rem.lastBackupAt ? fmtDate(rem.lastBackupAt) : t("stNever");
  const chk = (id, label, checked, extra) => `<label class="sp-check"><input type="checkbox" id="${id}"${checked ? " checked" : ""}><span>${escapeHTML(label)}${extra ? `<small>${escapeHTML(extra)}</small>` : ""}</span></label>`;
  const dbNote = db ? "" : `<p class="sp-warn">${escapeHTML(t("stUnsupported"))}</p>`;

  return `<div class="sp-wrap sp-storage">
      <p class="sp-privacy">${escapeHTML(t("stPrivacy"))}</p>
      ${dbNote}
      ${browserPanel}
      <section class="sp-panel">
        <h3>${escapeHTML(t("stOverview"))}</h3>
        <p class="sp-big">${escapeHTML(fmtBytes(st.totalBytes))}<small>${escapeHTML(t("stUsedByApp"))}</small></p>
        <div class="sp-stack" role="img" aria-label="${escapeHTML(fmtBytes(st.totalBytes))}">${segs}</div>
        <ul class="sp-legend">${legend}</ul>
      </section>

      <section class="sp-panel">
        <h3>${escapeHTML(t("stBackupTitle"))}</h3>
        <p class="sp-hint">${escapeHTML(t("stBackupWhat"))}</p>
        <div class="sp-checks">
          ${chk("stExTitles", t("stBackupTitles"), true, t("stTitlesCount", { n: st.titles.count }))}
          ${chk("stExPrefs", t("stBackupPrefs"), false)}
          ${chk("stExPhotos", t("stBackupPhotos"), true, fmtBytes(st.covers.bytes))}
        </div>
        <button type="button" class="sp-btn primary" data-st="export">${DOWNLOAD_SVG}<span>${escapeHTML(t("stBackupBtn"))}</span></button>
        <p class="sp-hint" id="stExportMsg"></p>
      </section>

      <section class="sp-panel">
        <h3>${escapeHTML(t("stImportTitle"))}</h3>
        <p class="sp-hint">${escapeHTML(t("stImportHint"))}</p>
        <button type="button" class="sp-btn" data-st="import">${UPLOAD_SVG}<span>${escapeHTML(t("stImportBtn"))}</span></button>
      </section>

      <section class="sp-panel">
        <h3>${escapeHTML(t("stRemTitle"))}</h3>
        <label class="sp-check"><input type="checkbox" id="stRemOn"${rem.enabled ? " checked" : ""}><span>${escapeHTML(t("stRemEnable"))}</span></label>
        <label class="sp-inline">${escapeHTML(t("stRemEvery"))}
          <select id="stRemDays" class="sp-input sp-select-sm">${[14, 30, 60, 90].map(d => `<option value="${d}"${rem.days === d ? " selected" : ""}>${escapeHTML(t("stRemDays", { n: d }))}</option>`).join("")}</select>
        </label>
        <p class="sp-hint">${escapeHTML(t("stLastBackup"))}: ${escapeHTML(lastBackup)}</p>
      </section>

      <section class="sp-panel danger-zone">
        <h3>${escapeHTML(t("stClearTitle"))}</h3>
        <p class="sp-hint">${escapeHTML(t("stClearHint"))}</p>
        <div class="sp-checks">
          ${chk("stClTitles", t("stBackupTitles"), false, t("stTitlesCount", { n: st.titles.count }))}
          ${chk("stClPrefs", t("stBackupPrefs"), false)}
          ${chk("stClAll", t("stClearAll"), false)}
        </div>
        <button type="button" class="sp-btn danger" data-st="clear">${TRASH_SVG}<span>${escapeHTML(t("stClearBtn"))}</span></button>
      </section>
    </div>`;
}

// ----- export -----
function pad2(n) { return String(n).padStart(2, "0"); }

async function exportBackup(opts) {
  const entries = [];
  const addJson = (name, obj) => entries.push({ name, data: enc.encode(JSON.stringify(obj, null, 1)) });
  const imageMeta = {};
  if (opts.titles) {
    addJson("titles.json", { items: items.map(i => ({ ...i, cover: null })) });
    if (opts.photos) {
      for (const i of items) {
        if (!i.cover) continue;
        entries.push({ name: `images/${i.id}.jpg`, data: new Uint8Array(await i.cover.arrayBuffer()) });
        imageMeta[i.id] = { type: i.cover.type || "image/jpeg" };
      }
    }
  }
  if (opts.prefs) addJson("settings.json", { theme: themeChoice, lang: currentLang, sort: sortMode });
  entries.unshift({
    name: "manifest.json",
    data: enc.encode(JSON.stringify({
      app: "blchaek-list",
      schemaVersion: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      includes: { titles: !!opts.titles, settings: !!opts.prefs, photos: !!opts.photos },
      counts: { titles: opts.titles ? items.length : 0, photos: Object.keys(imageMeta).length },
      images: imageMeta
    }, null, 1))
  });
  const blob = BLTZip.buildZip(entries);
  const d = new Date();
  saveReminder({ lastBackupAt: Date.now(), snoozeUntil: 0 });
  return { blob, filename: `blchaek-list-backup-${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}.zip` };
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function doExport(btn) {
  const get = id => { const n = document.getElementById(id); return Boolean(n && n.checked); };
  const opts = { titles: get("stExTitles"), prefs: get("stExPrefs"), photos: get("stExPhotos") };
  const msg = document.getElementById("stExportMsg");
  if (!opts.titles && !opts.prefs) { msg.textContent = t("stBackupNothing"); return; }
  btn.disabled = true;
  msg.textContent = t("stWorking");
  try {
    const res = await exportBackup(opts);
    downloadBlob(res.blob, res.filename);
    showToast(t("stBackupDone"));
    await refreshStorage();
  } catch {
    btn.disabled = false;
    msg.textContent = t("stError");
  }
}

// ----- import -----
function cleanImported(raw) {
  const clean = sanitizeItem({ ...raw, cover: null });
  return clean;
}

async function parseBackup(file) {
  if (file.size > 300 * 1024 * 1024) throw new Error("too-big");
  const isJson = /\.json$/i.test(file.name) || file.type === "application/json";
  if (isJson) {
    // very first version of the site exported one .json file with the covers inside
    let data;
    try { data = JSON.parse(await file.text()); } catch { throw new Error("bad-backup"); }
    const list = Array.isArray(data) ? data : (data && data.app === "bl-tracker" && Array.isArray(data.items) ? data.items : null);
    if (!list) throw new Error("bad-backup");
    const covers = new Map();
    const parsedItems = list.map(raw => {
      const it = cleanImported(raw);
      if (it && typeof raw.cover === "string" && /^data:image\/(jpeg|png|webp|gif);base64,/i.test(raw.cover)) covers.set(it.id, raw.cover);
      return it;
    }).filter(Boolean);
    if (!parsedItems.length) throw new Error("bad-backup");
    return {
      manifest: { exportedAt: data && data.exported ? data.exported : null },
      items: parsedItems, settings: null, photoCount: covers.size,
      hasImage: id => covers.has(id),
      getImage: async id => (await fetch(covers.get(id))).blob()
    };
  }
  const zip = await BLTZip.readZip(file);
  const readJson = async name => {
    const bytes = await zip.read(name);
    if (!bytes) return null;
    try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error("bad-backup"); }
  };
  const manifest = await readJson("manifest.json");
  if (!manifest || manifest.app !== "blchaek-list") throw new Error("bad-backup");
  if (typeof manifest.schemaVersion !== "number" || manifest.schemaVersion > BACKUP_VERSION) throw new Error("newer-backup");
  const titlesRaw = await readJson("titles.json");
  const setRaw = await readJson("settings.json");
  const parsedItems = titlesRaw && Array.isArray(titlesRaw.items) ? titlesRaw.items.map(cleanImported).filter(Boolean) : null;
  const imageNames = new Map();
  zip.names.forEach(n => { const m = /^images\/([^/]+)\.(jpg|webp|png)$/.exec(n); if (m) imageNames.set(m[1], n); });
  const settings = setRaw && typeof setRaw === "object"
    ? {
      theme: ["light", "dark", "auto"].includes(setRaw.theme) ? setRaw.theme : null,
      lang: LANGUAGE_META[setRaw.lang] ? setRaw.lang : null,
      sort: SORT_OPTIONS.some(o => o.value === setRaw.sort) ? setRaw.sort : null
    }
    : null;
  return {
    manifest, items: parsedItems, settings, photoCount: imageNames.size,
    hasImage: id => imageNames.has(id),
    getImage: async id => {
      const name = imageNames.get(id);
      const bytes = name ? await zip.read(name) : null;
      if (!bytes || bytes.length > MAX_COVER_BYTES) return null;
      const type = name.endsWith(".png") ? "image/png" : name.endsWith(".webp") ? "image/webp" : "image/jpeg";
      return new Blob([bytes], { type });
    }
  };
}

function analyzeImport(parsed) {
  if (!parsed.items) return { total: 0, dupes: 0 };
  const ids = new Set(items.map(i => i.id));
  const keys = new Set(items.map(dupKey));
  return { total: parsed.items.length, dupes: parsed.items.filter(i => ids.has(i.id) || keys.has(dupKey(i))).length };
}

async function applyImport(parsed, { parts, mode, dup }) {
  const res = { added: 0, updated: 0, skipped: 0 };
  if (parts.titles && parsed.items) {
    if (mode === "replace") {
      for (const i of items) releaseCoverUrl(i.id);
      items = [];
      await clearDB();
    }
    const byId = new Map(items.map(i => [i.id, i]));
    const byKey = new Map(items.map(i => [dupKey(i), i]));
    for (const imp of parsed.items) {
      let cover = null;
      if (parsed.hasImage(imp.id)) { try { cover = await parsed.getImage(imp.id); } catch {} }
      const existing = byId.get(imp.id) || byKey.get(dupKey(imp));
      if (!existing) {
        const item = { ...imp, cover };
        items.push(item); byId.set(item.id, item); byKey.set(dupKey(item), item);
        await persistItem(item); res.added++;
        continue;
      }
      if (dup === "skip") { res.skipped++; continue; }
      if (dup === "both") {
        const item = { ...imp, id: newId(), cover };
        items.push(item); await persistItem(item); res.added++;
        continue;
      }
      if (dup === "overwrite" || (dup === "newest" && imp.updated > existing.updated)) {
        releaseCoverUrl(existing.id);
        Object.assign(existing, { ...imp, id: existing.id, added: existing.added, cover: cover || existing.cover });
        await persistItem(existing); res.updated++;
      } else res.skipped++;
    }
  }
  if (parts.settings && parsed.settings) {
    if (parsed.settings.theme) applyTheme(parsed.settings.theme);
    if (parsed.settings.sort) { sortMode = parsed.settings.sort; lsSet("sort", sortMode); }
    if (parsed.settings.lang) await setLanguage(parsed.settings.lang);
  }
  if (items.length) noteDataCreated();
  render();
  return res;
}

async function doImportFile(file) {
  let parsed;
  try { parsed = await parseBackup(file); }
  catch (ex) {
    showToast(t(ex && ex.message === "newer-backup" ? "stImportNewer" : ex && ex.message === "too-big" ? "stImportTooBig" : "stImportBad"));
    return;
  }
  const info = analyzeImport(parsed);
  const chk = (id, label, extra) => `<label class="sp-check"><input type="checkbox" id="${id}" checked><span>${escapeHTML(label)}${extra ? `<small>${escapeHTML(extra)}</small>` : ""}</span></label>`;
  const radio = (name, value, label, checked) => `<label class="sp-check"><input type="radio" name="${name}" value="${value}"${checked ? " checked" : ""}><span>${escapeHTML(label)}</span></label>`;
  const date = parsed.manifest && parsed.manifest.exportedAt ? fmtDate(parsed.manifest.exportedAt) : "?";
  openDialog({
    title: t("stImportTitle"),
    body: `<p class="sp-text">${escapeHTML(t("stImportPreview", { date }))}</p>
      <div class="sp-checks">
        ${parsed.items ? chk("stImTitles", t("stBackupTitles"), t("stTitlesCount", { n: info.total })) : ""}
        ${parsed.settings ? chk("stImSet", t("stBackupPrefs")) : ""}
      </div>
      <p class="sp-hint">${escapeHTML(t("stPhotosCount", { n: parsed.photoCount }))}</p>
      <h4 class="sp-subhead">${escapeHTML(t("stImportMode"))}</h4>
      <div class="sp-checks">
        ${radio("stMode", "merge", t("stModeMerge"), true)}
        ${radio("stMode", "replace", t("stModeReplace"), false)}
      </div>
      <h4 class="sp-subhead">${escapeHTML(t("stDupTitle"))} ${info.dupes ? `<span class="sp-chip">${escapeHTML(t("stDupFound", { n: info.dupes }))}</span>` : ""}</h4>
      <p class="sp-hint">${escapeHTML(t("stDupHint"))}</p>
      <div class="sp-checks">
        ${radio("stDup", "newest", t("stDupNewest"), true)}
        ${radio("stDup", "skip", t("stDupSkip"), false)}
        ${radio("stDup", "overwrite", t("stDupOverwrite"), false)}
        ${radio("stDup", "both", t("stDupBoth"), false)}
      </div>`,
    footer: `<button type="button" class="sp-btn" data-dlg="cancel">${escapeHTML(t("btnCancel"))}</button><button type="button" class="sp-btn primary" data-ok>${escapeHTML(t("stImportConfirm"))}</button>`,
    onOpen: dlg => {
      dlg.el.querySelector("[data-ok]").addEventListener("click", async e => {
        const val = id => { const n = dlg.el.querySelector("#" + id); return Boolean(n && n.checked); };
        const parts = { titles: val("stImTitles"), settings: val("stImSet") };
        if (!parts.titles && !parts.settings) return;
        const mode = dlg.el.querySelector("input[name='stMode']:checked").value;
        const dup = dlg.el.querySelector("input[name='stDup']:checked").value;
        if (mode === "replace") {
          const ok = await confirmDialog({ title: t("stModeReplace"), body: escapeHTML(t("stReplaceWarn")), confirmLabel: t("stImportConfirm"), danger: true });
          if (!ok) return;
        }
        e.target.disabled = true;
        try {
          const res = await applyImport(parsed, { parts, mode, dup });
          dlg.close();
          await refreshStorage();
          showToast(t("stImportDone", res), { duration: 6500 });
        } catch {
          e.target.disabled = false;
          showToast(t("stError"));
        }
      });
    }
  });
}

importInput.addEventListener("change", () => {
  const file = importInput.files && importInput.files[0];
  importInput.value = "";
  if (file) doImportFile(file);
});

// ----- clear data -----
async function doClear() {
  const val = id => Boolean(document.getElementById(id) && document.getElementById(id).checked);
  const which = { titles: val("stClTitles"), prefs: val("stClPrefs") };
  if (val("stClAll")) which.titles = which.prefs = true;
  if (!which.titles && !which.prefs) return;
  const lines = [];
  if (which.titles) lines.push(`${t("stBackupTitles")} (${t("stTitlesCount", { n: items.length })})`);
  if (which.prefs) lines.push(t("stBackupPrefs"));
  const ok = await confirmDialog({
    title: t("stClearConfirmTitle"),
    body: `${escapeHTML(t("stClearConfirmBody"))}<ul class="sp-list">${lines.map(l => `<li>${escapeHTML(l)}</li>`).join("")}</ul>${escapeHTML(t("stClearHint"))}`,
    confirmLabel: t("stClearConfirmBtn"), danger: true
  });
  if (!ok) return;
  if (which.titles) {
    for (const i of items) releaseCoverUrl(i.id);
    items = [];
    await clearDB();
    saveReminder({ firstDataAt: 0, lastBackupAt: 0, snoozeUntil: 0 });
  }
  if (which.prefs) {
    try { ["theme", "lang", "sort"].forEach(k => localStorage.removeItem(`${PREFIX}-${k}`)); } catch {}
    applyTheme("auto");
    sortMode = "updated";
    await setLanguage(detectInitialLang());
  }
  render();
  await refreshStorage();
  showToast(t("stClearDone"));
}

async function doPersist() {
  let granted = false;
  try { granted = navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; } catch {}
  await refreshStorage();
  if (granted) { showToast(t("stPersistOn")); return; }
  openDialog({
    title: t("stPersistDeniedTitle"),
    body: `<p class="sp-text">${escapeHTML(t("stPersistDenied"))}</p>`,
    footer: `<button type="button" class="sp-btn primary" data-dlg="cancel">${escapeHTML(t("stGotIt"))}</button>`
  });
}

// ----- backup reminder banner -----
function checkReminder() {
  const s = reminderState();
  if (!s.enabled || !items.length) return;
  const now = Date.now();
  if (!s.lastBackupAt && !s.firstDataAt) { saveReminder({ firstDataAt: now }); return; }
  const ref = s.lastBackupAt || s.firstDataAt;
  const daysSince = Math.floor((now - ref) / 86400000);
  if (daysSince < s.days || now < s.snoozeUntil) return;
  const banner = document.createElement("div");
  banner.className = "sp-reminder";
  banner.setAttribute("role", "status");
  banner.innerHTML = `<p>${escapeHTML(s.lastBackupAt ? t("stReminderBanner", { n: daysSince }) : t("stReminderNever"))}</p>
    <div class="sp-reminder-actions">
      <button type="button" class="sp-btn small primary" data-rem="export">${escapeHTML(t("stReminderExport"))}</button>
      <button type="button" class="sp-btn small" data-rem="later">${escapeHTML(t("stReminderLater"))}</button>
      <button type="button" class="sp-btn small ghost" data-rem="stop">${escapeHTML(t("stReminderStop"))}</button>
    </div>`;
  banner.addEventListener("click", async e => {
    const b = e.target.closest("[data-rem]");
    if (!b) return;
    if (b.dataset.rem === "export") {
      try {
        const res = await exportBackup({ titles: true, prefs: false, photos: true });
        downloadBlob(res.blob, res.filename);
        showToast(t("stBackupDone"));
      } catch { showToast(t("stError")); }
    } else if (b.dataset.rem === "later") saveReminder({ snoozeUntil: Date.now() + 3 * 86400000 });
    else saveReminder({ enabled: false });
    banner.remove();
  });
  document.body.appendChild(banner);
}

// ==========================================
// VIEW: ADD / EDIT FORM
// ==========================================
let form = null; // working copy while the form is open

function knownPlatforms() {
  const seen = new Map();
  for (const i of items) {
    const p = (i.platform || "").trim();
    if (p && !seen.has(p.toLowerCase())) seen.set(p.toLowerCase(), p);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, getLangConfig().locale, { sensitivity: "base" }));
}

function startForm(item) {
  form = item
    ? { id: item.id, title: item.title, platform: item.platform || "", unit: item.unit, status: item.status, current: item.current, total: item.total, fav: item.fav, cover: item.cover, coverChanged: false, error: "", fieldError: "" }
    : { id: null, title: "", platform: "", unit: "chapter", status: "reading", current: 0, total: null, fav: false, cover: null, coverChanged: false, error: "", fieldError: "" };
}

let formPreviewUrl = null;
function setFormPreview() {
  const el = document.getElementById("coverPreview");
  if (!el) return;
  if (formPreviewUrl) { URL.revokeObjectURL(formPreviewUrl); formPreviewUrl = null; }
  if (form.cover) {
    formPreviewUrl = URL.createObjectURL(form.cover);
    el.style.backgroundImage = `url("${formPreviewUrl}")`;
    el.classList.add("has-image");
  } else {
    el.style.backgroundImage = "";
    el.classList.remove("has-image");
  }
  const choose = document.getElementById("coverChooseBtn");
  if (choose) choose.lastChild.textContent = form.cover ? t("coverChange") : t("coverChoose");
  const remove = document.getElementById("coverRemoveBtn");
  if (remove) remove.hidden = !form.cover;
}

function buildFormHTML() {
  if (!form) startForm(viewContext && viewContext.item);
  const f = form;
  const currentLabel = f.unit === "episode" ? t("fieldCurrentEpisode") : t("fieldCurrentChapter");
  return `
    <form class="form" id="itemForm" novalidate>
      <div class="field">
        <label class="field-label" for="fTitle">${escapeHTML(t("fieldTitle"))}</label>
        <input class="input" id="fTitle" type="text" maxlength="200" autocomplete="off" required
          placeholder="${escapeHTML(t("fieldTitlePlaceholder"))}" value="${escapeHTML(f.title)}"
          ${f.fieldError ? 'aria-invalid="true" aria-describedby="fTitleErr"' : ""}>
        <p class="field-error" id="fTitleErr" ${f.fieldError ? "" : "hidden"}>${escapeHTML(f.fieldError)}</p>
      </div>

      <div class="field">
        <label class="field-label" for="fPlatform">${escapeHTML(t("fieldPlatform"))}</label>
        <input class="input" id="fPlatform" type="text" maxlength="80" autocomplete="off" list="platformList"
          placeholder="${escapeHTML(t("platformPlaceholder"))}" value="${escapeHTML(f.platform)}">
        <datalist id="platformList">${knownPlatforms().map(p => `<option value="${escapeHTML(p)}"></option>`).join("")}</datalist>
      </div>

      <div class="field">
        <span class="field-label">${escapeHTML(t("fieldCover"))}</span>
        <div class="cover-field">
          <div class="cover-preview" id="coverPreview">${IMAGE_SVG}</div>
          <div class="cover-actions">
            <button type="button" class="btn small" id="coverChooseBtn">${UPLOAD_SVG}<span>${escapeHTML(t("coverChoose"))}</span></button>
            <button type="button" class="btn small danger" id="coverRemoveBtn" hidden>${escapeHTML(t("coverRemove"))}</button>
            <p class="cover-hint">${escapeHTML(t("coverHint"))}</p>
          </div>
        </div>
      </div>

      <div class="form-row">
        <div class="field">
          <span class="field-label" id="fFormatLabel">${escapeHTML(t("fieldFormat"))}</span>
          <div class="seg" role="group" aria-labelledby="fFormatLabel">
            ${UNITS.map(u => `<button type="button" data-unit="${u}" aria-pressed="${f.unit === u}">${escapeHTML(t(u === "chapter" ? "unitChapter" : "unitEpisode"))}</button>`).join("")}
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="fStatus">${escapeHTML(t("fieldStatus"))}</label>
          <select class="input" id="fStatus">
            ${STATUS_ORDER.map(s => `<option value="${s}"${f.status === s ? " selected" : ""}>${escapeHTML(statusLabel(s))}</option>`).join("")}
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="field">
          <label class="field-label" for="fCurrent" id="fCurrentLabel">${escapeHTML(currentLabel)}</label>
          <div class="stepper">
            <button type="button" class="step-btn" data-step="-1" aria-label="${escapeHTML(t("decreaseAria"))}">&minus;</button>
            <input class="input" id="fCurrent" type="number" inputmode="decimal" min="0" step="any" value="${fmtNum(f.current)}">
            <button type="button" class="step-btn" data-step="1" aria-label="${escapeHTML(t("increaseAria"))}">+</button>
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="fTotal">${escapeHTML(t("fieldTotal"))}</label>
          <input class="input" id="fTotal" type="number" inputmode="numeric" min="0" step="any"
            placeholder="${escapeHTML(t("totalPlaceholder"))}" value="${f.total ? fmtNum(f.total) : ""}">
        </div>
      </div>
      <p class="field-error" id="formError" ${f.error ? "" : "hidden"}>${escapeHTML(f.error)}</p>

      <label class="switch-row">
        <span>${escapeHTML(t("fieldFavorite"))}</span>
        <input type="checkbox" id="fFav"${f.fav ? " checked" : ""}>
        <span class="switch" aria-hidden="true"></span>
      </label>
    </form>`;
}

function buildFormFooterHTML() {
  const editing = Boolean(form && form.id);
  return `
    <div class="modal-footer">
      ${editing ? `<button type="button" class="btn danger" id="formDeleteBtn">${escapeHTML(t("btnDelete"))}</button>` : ""}
      <span class="spacer"></span>
      <button type="button" class="btn" id="formCancelBtn">${escapeHTML(t("btnCancel"))}</button>
      <button type="button" class="btn primary" id="formSaveBtn">${escapeHTML(editing ? t("btnSave") : t("btnAdd"))}</button>
    </div>`;
}

function afterFormRender() {
  setFormPreview();
  const titleInput = document.getElementById("fTitle");
  const touch = window.matchMedia("(pointer: coarse)").matches;
  if (titleInput && !touch && !form.id && !form.title) titleInput.focus({ preventScroll: true });
}

function readFormFields() {
  const f = form;
  const get = id => document.getElementById(id);
  if (!get("fTitle")) return;
  f.title = get("fTitle").value;
  f.platform = get("fPlatform").value.trim();
  f.status = get("fStatus").value;
  f.fav = get("fFav").checked;
  const cur = parseFloat(get("fCurrent").value);
  f.current = Number.isFinite(cur) && cur >= 0 ? cur : 0;
  const tot = parseFloat(get("fTotal").value);
  f.total = Number.isFinite(tot) && tot > 0 ? tot : null;
}

function updateUnitUI() {
  document.querySelectorAll(".seg [data-unit]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.unit === form.unit)));
  const label = document.getElementById("fCurrentLabel");
  if (label) label.textContent = form.unit === "episode" ? t("fieldCurrentEpisode") : t("fieldCurrentChapter");
}

function showFormError(msg, field) {
  const err = document.getElementById("formError");
  if (err) { err.textContent = msg; err.hidden = !msg; }
  const tErr = document.getElementById("fTitleErr");
  const tIn = document.getElementById("fTitle");
  if (field === "title") {
    if (tErr) { tErr.textContent = msg; tErr.hidden = false; }
    if (err) err.hidden = true;
    if (tIn) { tIn.setAttribute("aria-invalid", "true"); tIn.focus(); }
  } else if (tErr && tIn) {
    tErr.hidden = true;
    tIn.removeAttribute("aria-invalid");
  }
}

async function saveForm() {
  readFormFields();
  const f = form;
  const title = f.title.trim();
  if (!title) { showFormError(t("errTitleRequired"), "title"); return; }
  if (f.total && f.current > f.total) {
    showFormError(t("errCurrentTotal"), "progress");
    document.getElementById("fCurrent")?.focus();
    return;
  }
  const now = Date.now();
  let status = f.status;
  if (f.total && f.current >= f.total && status === "reading") status = "completed";
  let item = f.id ? items.find(i => i.id === f.id) : null;
  const isNew = !item;
  if (isNew) {
    item = { id: newId(), added: now };
    items.push(item);
  }
  if (!isNew && f.coverChanged) releaseCoverUrl(item.id);
  Object.assign(item, { title, platform: f.platform, unit: f.unit, status, current: f.current, total: f.total, fav: f.fav, cover: f.cover || null, updated: now });
  const ok = await persistItem(item);
  render();
  dismissView();
  if (ok) showToast(t(isNew ? "toastAdded" : "toastSaved"));
  if (isNew) noteDataCreated();
  if (isNew && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

let deleteTimer = null;
async function deleteFromForm(btn) {
  if (!deleteArmed) {
    deleteArmed = true;
    btn.classList.add("armed");
    btn.textContent = t("btnDeleteConfirm");
    clearTimeout(deleteTimer);
    deleteTimer = setTimeout(() => {
      deleteArmed = false;
      if (document.contains(btn)) { btn.classList.remove("armed"); btn.textContent = t("btnDelete"); }
    }, 4000);
    return;
  }
  clearTimeout(deleteTimer);
  deleteArmed = false;
  const id = form.id;
  releaseCoverUrl(id);
  items = items.filter(i => i.id !== id);
  await removeItemFromDB(id);
  render();
  dismissView();
  showToast(t("toastDeleted"));
}

function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = COVER_W;
        canvas.height = COVER_H;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, COVER_W, COVER_H);
        const scale = Math.max(COVER_W / img.naturalWidth, COVER_H / img.naturalHeight);
        const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
        ctx.drawImage(img, (COVER_W - w) / 2, (COVER_H - h) / 2, w, h);
        URL.revokeObjectURL(url);
        canvas.toBlob(b => (b ? resolve(b) : reject(new Error("toBlob"))), "image/jpeg", 0.86);
      } catch (err) { URL.revokeObjectURL(url); reject(err); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("load")); };
    img.src = url;
  });
}

coverInput.addEventListener("change", async () => {
  const file = coverInput.files && coverInput.files[0];
  coverInput.value = "";
  if (!file || !form) return;
  try {
    form.cover = await resizeImage(file);
    form.coverChanged = true;
    showFormError("", "progress");
    setFormPreview();
  } catch {
    showFormError(t("errImage"), "progress");
  }
});

// ==========================================
// MODAL CONTENT EVENTS (delegated)
// ==========================================
function handleViewClick(e) {
  const target = e.target;
  const stBtn = target.closest("[data-st]");
  if (stBtn) {
    const act = stBtn.dataset.st;
    if (act === "export") doExport(stBtn);
    else if (act === "import") importInput.click();
    else if (act === "clear") doClear();
    else if (act === "persist") doPersist();
    return;
  }
  if (activeView !== "edit" || !form) return;
  if (target.closest("#coverChooseBtn")) { coverInput.click(); return; }
  if (target.closest("#coverRemoveBtn")) { form.cover = null; form.coverChanged = true; setFormPreview(); return; }
  const unitBtn = target.closest("[data-unit]");
  if (unitBtn) { form.unit = unitBtn.dataset.unit; updateUnitUI(); return; }
  const stepBtn = target.closest("[data-step]");
  if (stepBtn) {
    const input = document.getElementById("fCurrent");
    const cur = parseFloat(input.value);
    const next = Math.max(0, (Number.isFinite(cur) ? cur : 0) + Number(stepBtn.dataset.step));
    input.value = fmtNum(next);
    showFormError("", "progress");
    return;
  }
  if (target.closest("#formCancelBtn")) { dismissView(); return; }
  if (target.closest("#formSaveBtn")) { saveForm(); return; }
  const del = target.closest("#formDeleteBtn");
  if (del) deleteFromForm(del);
}

function handleViewSubmit(e) {
  if (e.target.id === "itemForm") { e.preventDefault(); saveForm(); }
}

function handleViewKeydown(e) {
  if (e.key === "Enter" && activeView === "edit" && e.target.matches && e.target.matches("#itemForm input:not([type=checkbox])")) {
    e.preventDefault();
    saveForm();
  }
}

function handleViewInput(e) {
  if (e.target.id === "fTitle" && e.target.hasAttribute("aria-invalid")) showFormError("", "progress");
  if (e.target.id === "fCurrent" || e.target.id === "fTotal") {
    const err = document.getElementById("formError");
    if (err && !err.hidden) showFormError("", "progress");
  }
}

function handleViewChange(e) {
  const id = e.target.id;
  if (id === "stRemOn") saveReminder({ enabled: e.target.checked });
  else if (id === "stRemDays") saveReminder({ days: Number(e.target.value) || 30 });
  else if (id === "stClAll") ["stClTitles", "stClPrefs"].forEach(x => { const n = document.getElementById(x); if (n) n.checked = e.target.checked; });
  else if (/^stCl(Titles|Prefs)$/.test(id) && !e.target.checked) { const n = document.getElementById("stClAll"); if (n) n.checked = false; }
}

for (const el of [desktopModalBackdrop, mobileSubLayer]) {
  el.addEventListener("change", handleViewChange);
  el.addEventListener("click", handleViewClick);
  el.addEventListener("submit", handleViewSubmit);
  el.addEventListener("input", handleViewInput);
  el.addEventListener("keydown", handleViewKeydown);
}

// Keep the full-screen layer exactly as tall as the visible area, so the docked
// footer (Save / Add) stays above the on-screen keyboard.
function fitLayerToViewport() {
  const vv = window.visualViewport;
  if (!vv) return;
  if (mobileSubLayer.classList.contains("open")) {
    mobileSubLayer.style.height = `${Math.round(vv.height)}px`;
    mobileSubLayer.style.top = `${Math.round(vv.offsetTop)}px`;
    mobileSubLayer.style.bottom = "auto";
  } else {
    mobileSubLayer.style.height = "";
    mobileSubLayer.style.top = "";
    mobileSubLayer.style.bottom = "";
  }
}
if (window.visualViewport) {
  visualViewport.addEventListener("resize", fitLayerToViewport);
  visualViewport.addEventListener("scroll", fitLayerToViewport);
}
mobileSubLayer.addEventListener("focusin", e => {
  if (!e.target.matches || !e.target.matches("input, select, textarea")) return;
  setTimeout(() => { try { e.target.scrollIntoView({ block: "center", behavior: "smooth" }); } catch {} }, 250);
});

// ==========================================
// TOAST
// ==========================================
let toastTimer = null;
function showToast(message, { actionLabel = null, onAction = null, duration = 4500 } = {}) {
  clearTimeout(toastTimer);
  toastEl.innerHTML = `<span>${escapeHTML(message)}</span>${actionLabel ? `<button type="button">${escapeHTML(actionLabel)}</button>` : ""}`;
  toastEl.hidden = false;
  const btn = toastEl.querySelector("button");
  if (btn && onAction) btn.addEventListener("click", () => { toastEl.hidden = true; onAction(); });
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, duration);
}

// ==========================================
// FILTER / SORT PILLS
// ==========================================
function setStatusMenuOpen(open) {
  statusPillWrap.classList.toggle("open", open);
  statusPillTrigger.setAttribute("aria-expanded", String(open));
}
function setSortMenuOpen(open) {
  sortPillWrap.classList.toggle("open", open);
  sortPillTrigger.setAttribute("aria-expanded", String(open));
}
function closeFilterDropdowns() { setStatusMenuOpen(false); setSortMenuOpen(false); }

function setLangMenuOpen(open) {
  langPicker.classList.toggle("open", open);
  langTrigger.setAttribute("aria-expanded", String(open));
}

statusPillTrigger.addEventListener("click", e => {
  e.stopPropagation();
  const willOpen = !statusPillWrap.classList.contains("open");
  setSortMenuOpen(false); setLangMenuOpen(false); setThemeMenuOpen(false);
  setStatusMenuOpen(willOpen);
});
sortPillTrigger.addEventListener("click", e => {
  e.stopPropagation();
  const willOpen = !sortPillWrap.classList.contains("open");
  setStatusMenuOpen(false); setLangMenuOpen(false); setThemeMenuOpen(false);
  setSortMenuOpen(willOpen);
});
favoritesFilterPill.addEventListener("click", () => {
  closeFilterDropdowns();
  favoritesOnly = !favoritesOnly;
  syncFilterPills();
  render();
});

statusPillMenu.addEventListener("click", e => {
  const btn = e.target.closest(".pill-menu-item");
  if (!btn) return;
  const chosen = btn.dataset.statusChoice;
  activeStatus = activeStatus === chosen ? null : chosen;
  setStatusMenuOpen(false);
  syncFilterPills();
  render();
});
sortPillMenu.addEventListener("click", e => {
  const btn = e.target.closest(".pill-menu-item");
  if (!btn) return;
  sortMode = btn.dataset.sortChoice || "updated";
  lsSet("sort", sortMode);
  setSortMenuOpen(false);
  syncFilterPills();
  render();
});

function syncFilterPills() {
  const counts = Object.fromEntries(STATUS_ORDER.map(s => [s, items.filter(i => i.status === s).length]));
  statusPillLabel.textContent = activeStatus ? statusLabel(activeStatus) : t("statusPillDefault");
  statusPillTrigger.classList.toggle("active", Boolean(activeStatus));
  statusPillMenu.innerHTML = STATUS_ORDER.map(s => {
    const sel = activeStatus === s;
    return `<button type="button" role="option" aria-selected="${sel}" class="pill-menu-item${sel ? " active" : ""}" data-status-choice="${s}"><span>${escapeHTML(statusLabel(s))}</span><span class="pill-menu-count">${counts[s]}</span></button>`;
  }).join("");

  const opt = SORT_OPTIONS.find(o => o.value === sortMode) || SORT_OPTIONS[0];
  sortPillLabel.textContent = `${t("sortPillPrefix")}: ${t(opt.shortKey)}`;
  sortPillTrigger.classList.toggle("active", sortMode !== "updated");
  sortPillMenu.innerHTML = SORT_OPTIONS.map(o => {
    const sel = o.value === sortMode;
    return `<button type="button" role="option" aria-selected="${sel}" class="pill-menu-item${sel ? " active" : ""}" data-sort-choice="${o.value}"><span>${escapeHTML(t(o.labelKey))}</span></button>`;
  }).join("");

  favoritesFilterPill.classList.toggle("active", favoritesOnly);
  favoritesFilterPill.setAttribute("aria-pressed", String(favoritesOnly));
  favoritesPillCount.textContent = String(items.filter(i => i.fav).length);
}

// ==========================================
// SEARCH
// ==========================================
let searchTimer = null;
search.addEventListener("input", () => {
  clearSearch.classList.toggle("visible", search.value.length > 0);
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { query = search.value; render(); }, 120);
});
clearSearch.addEventListener("click", () => {
  search.value = "";
  query = "";
  clearSearch.classList.remove("visible");
  render();
  search.focus();
});

// ==========================================
// RENDER
// ==========================================
function sortItems(list) {
  const collator = new Intl.Collator(getLangConfig().locale, { sensitivity: "base", numeric: true });
  const byTitle = (a, b) => collator.compare(a.title, b.title);
  const sorters = {
    updated: (a, b) => b.updated - a.updated || byTitle(a, b),
    added: (a, b) => b.added - a.added || byTitle(a, b),
    az: byTitle,
    za: (a, b) => byTitle(b, a),
    status: (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || byTitle(a, b),
    progress: (a, b) => progressRatio(b) - progressRatio(a) || byTitle(a, b)
  };
  return list.sort(sorters[sortMode] || sorters.updated);
}

function buildCardHTML(item) {
  const title = escapeHTML(item.title);
  const url = coverUrlFor(item);
  const fallback = `<div class="cover-placeholder">${IMAGE_SVG}</div>`;
  const cover = url
    ? `<img class="cover" src="${url}" alt="" loading="lazy" decoding="async">`
    : fallback;
  const favLabel = item.fav ? t("favTitleAriaRemove") : t("favTitleAriaAdd");
  const plusAria = t(item.unit === "episode" ? "plusEpisodeAria" : "plusChapterAria", { title: item.title });
  const pct = item.total ? Math.round(Math.min(1, item.current / item.total) * 100) : (item.status === "completed" ? 100 : null);
  return `
    <article class="card" tabindex="0" data-id="${escapeHTML(item.id)}" data-status="${item.status}" aria-label="${escapeHTML(t("editAria", { title: item.title }))}">
      <div class="cover-wrap">
        <button type="button" class="card-fav-btn${item.fav ? " is-favorited" : ""}" data-fav="${escapeHTML(item.id)}" aria-pressed="${item.fav}" aria-label="${escapeHTML(favLabel)}" title="${escapeHTML(favLabel)}">${item.fav ? STAR_FILLED_SVG : STAR_OUTLINE_SVG}</button>
        ${cover}
        <span class="progress-badge">${escapeHTML(progressLabel(item))}</span>
        ${item.status === "completed" ? "" : `<button type="button" class="card-plus-btn" data-plus="${escapeHTML(item.id)}" aria-label="${escapeHTML(plusAria)}" title="${escapeHTML(plusAria)}">+1</button>`}
      </div>
      <div class="card-content">
        <div>
          <h2>${title}</h2>
          ${item.platform ? `<div class="card-platform" title="${escapeHTML(item.platform)}">${escapeHTML(item.platform)}</div>` : ""}
          <div class="status" data-status-type="${item.status}">${escapeHTML(statusLabel(item.status))}</div>
        </div>
        ${pct === null ? "" : `<div class="progress-track" aria-hidden="true"><span style="width:${pct}%"></span></div>`}
      </div>
    </article>`;
}

function render() {
  const q = normalizeText(query);
  let list = items.filter(item => {
    if (activeStatus && item.status !== activeStatus) return false;
    if (favoritesOnly && !item.fav) return false;
    return !q || normalizeText(`${item.title} ${item.platform || ""}`).includes(q);
  });
  list = sortItems(list);

  resultsEl.textContent = items.length ? formatResultsCount(list.length, items.length) : "";

  if (!items.length) {
    gridEl.innerHTML = `<div class="empty"><p>${escapeHTML(t("emptyNoTitles"))}</p><div class="empty-actions"><button type="button" class="reset-btn" data-empty-add>${escapeHTML(t("addBtn"))}</button></div></div>`;
  } else if (!list.length) {
    gridEl.innerHTML = `<div class="empty"><p>${escapeHTML(t("emptyNoResults"))}</p><div class="empty-actions"><button type="button" class="reset-btn" data-empty-reset>${escapeHTML(t("resetBtn"))}</button></div></div>`;
  } else {
    gridEl.innerHTML = list.map(buildCardHTML).join("");
  }
  syncFilterPills();
}

// ==========================================
// CARD INTERACTIONS
// ==========================================
let lastQuickAdd = null;

async function quickAdd(id) {
  const item = items.find(i => i.id === id);
  if (!item) return;
  const before = { current: item.current, status: item.status, updated: item.updated };
  item.current = +(item.current + 1).toFixed(2);
  item.updated = Date.now();
  let completed = false;
  if (item.total && item.current >= item.total) {
    item.current = item.total;
    if (item.status !== "completed") { item.status = "completed"; completed = true; }
  } else if (item.status === "planned" || item.status === "onhold" || item.status === "dropped") {
    item.status = "reading";
  }
  render();
  persistItem(item);
  lastQuickAdd = { id, before };
  const msg = completed
    ? t("toastCompleted", { title: item.title })
    : t("toastProgress", { title: item.title, label: progressLabel(item) });
  showToast(msg, {
    actionLabel: t("toastUndo"),
    duration: 5500,
    onAction: async () => {
      const it = items.find(i => i.id === id);
      if (!it || !lastQuickAdd || lastQuickAdd.id !== id) return;
      Object.assign(it, lastQuickAdd.before);
      lastQuickAdd = null;
      render();
      persistItem(it);
    }
  });
}

async function toggleFav(id) {
  const item = items.find(i => i.id === id);
  if (!item) return;
  item.fav = !item.fav;
  render();
  persistItem(item);
}

gridEl.addEventListener("click", e => {
  if (e.target.closest("[data-empty-add]")) { openView("edit", { item: null }, e.target); return; }
  if (e.target.closest("[data-empty-reset]")) { resetFilters(); return; }
  const plus = e.target.closest("[data-plus]");
  if (plus) { e.stopPropagation(); quickAdd(plus.dataset.plus); return; }
  const fav = e.target.closest("[data-fav]");
  if (fav) { e.stopPropagation(); toggleFav(fav.dataset.fav); return; }
  const card = e.target.closest(".card");
  if (card) {
    const item = items.find(i => i.id === card.dataset.id);
    if (item) openView("edit", { item }, card);
  }
});

gridEl.addEventListener("keydown", e => {
  if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("card")) {
    e.preventDefault();
    const item = items.find(i => i.id === e.target.dataset.id);
    if (item) openView("edit", { item }, e.target);
  }
});

function resetFilters() {
  query = "";
  search.value = "";
  clearSearch.classList.remove("visible");
  activeStatus = null;
  favoritesOnly = false;
  render();
}

// ==========================================
// LANGUAGE DROPDOWN + TRANSLATIONS
// ==========================================
function buildLanguageDropdown() {
  langMenu.setAttribute("aria-label", t("langAria"));
  langMenu.innerHTML = Object.entries(LANGUAGE_META).map(([code, cfg]) => {
    const sel = code === currentLang;
    return `<button type="button" role="option" aria-selected="${sel}" class="dropdown-option${sel ? " active" : ""}" data-lang="${code}"><span>${escapeHTML(cfg.name)}</span><span class="dropdown-option-code">${escapeHTML(cfg.label)}</span></button>`;
  }).join("");
}

function applyTranslations() {
  const cfg = getLangConfig();
  document.documentElement.lang = cfg.htmlLang;
  langCurrentLabel.textContent = cfg.label;
  langTrigger.setAttribute("aria-label", `${t("langAria")}: ${cfg.name}`);
  langTrigger.title = `${t("langAria")}: ${cfg.name}`;

  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  headerDescription.innerHTML = t("descriptionHTML");
  footerCredit.textContent = t("footerText");

  search.placeholder = t("searchPlaceholder");
  search.setAttribute("aria-label", t("searchAria"));
  clearSearch.setAttribute("aria-label", t("clearSearchTitle"));
  clearSearch.title = t("clearSearchTitle");
  statusPillMenu.setAttribute("aria-label", t("statusPillDefault"));
  sortPillMenu.setAttribute("aria-label", t("sortPillPrefix"));

  mobileLayerBack.setAttribute("aria-label", t("backAria"));
  mobileLayerBack.title = t("backAria");
  mobileLayerCloseAll.setAttribute("aria-label", t("closeAria"));
  mobileLayerCloseAll.title = t("closeAria");
  desktopModalClose.setAttribute("aria-label", t("closeAria"));
  desktopModalClose.title = t("closeAria");
  backToTop.setAttribute("aria-label", t("backToTopAria"));
  backToTop.title = t("backToTopAria");

  syncNavButtonUI();
  syncHelpButtonUI();
  syncThemeUI();
  buildLanguageDropdown();
  if (activeView && activeView !== "edit") renderView();
  render();
}

function loadLanguage(code) {
  if (LANGUAGES[code]) return Promise.resolve(true);
  return new Promise(resolve => {
    const el = document.createElement("script");
    el.src = `lang/${code}.js`;
    el.onload = () => resolve(Boolean(LANGUAGES[code]));
    el.onerror = () => resolve(false);
    document.head.appendChild(el);
  });
}

async function setLanguage(lang) {
  if (!LANGUAGE_META[lang]) return;
  if (!(await loadLanguage(lang))) return;
  currentLang = lang;
  lsSet("lang", lang);
  applyTranslations();
}

langTrigger.addEventListener("click", e => {
  e.stopPropagation();
  const willOpen = !langPicker.classList.contains("open");
  setThemeMenuOpen(false);
  closeFilterDropdowns();
  setLangMenuOpen(willOpen);
});
langMenu.addEventListener("click", e => {
  const opt = e.target.closest(".dropdown-option");
  if (!opt) return;
  setLanguage(opt.dataset.lang);
  setLangMenuOpen(false);
  langTrigger.focus();
});

document.addEventListener("click", e => {
  if (!langPicker.contains(e.target)) setLangMenuOpen(false);
  if (!themePicker.contains(e.target)) setThemeMenuOpen(false);
  if (!statusPillWrap.contains(e.target)) setStatusMenuOpen(false);
  if (!sortPillWrap.contains(e.target)) setSortMenuOpen(false);
  if (isNavOpen && !activeView && Date.now() - lastLayerCloseAt > 80 &&
      !navSidebar.contains(e.target) && !navMorphTrigger.contains(e.target) && !helpTrigger.contains(e.target)) {
    closeAllLayers();
  }
});

// ==========================================
// BACK TO TOP
// ==========================================
window.addEventListener("scroll", () => backToTop.classList.toggle("show", window.scrollY > 600), { passive: true });
backToTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));

// ==========================================
// START
// ==========================================
async function init() {
  applyTranslations();
  db = await openDB();
  if (!db) {
    const banner = document.createElement("div");
    banner.className = "storage-banner";
    banner.textContent = t("storageUnavailable");
    document.body.appendChild(banner);
  } else {
    items = (await loadAll()).map(sanitizeStored).filter(Boolean);
  }
  render();
  checkReminder();
  window.__blt = { get items() { return items; }, persistItem, render, sanitizeItem };
}

// Stored records are already clean; this only guards against a hand-edited database.
function sanitizeStored(raw) { return sanitizeItem(raw); }

init();
})();

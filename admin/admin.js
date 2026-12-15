// FIREBASE IMPORTS & DASHBOARD STATE
import { auth, db } from "../firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

let allProducts = [];
let allOrders = [];
let openInquiriesCount = 0;
let ordersLoaded = false;
let productsLoaded = false;

let weeklyChart = null;
let categoryChart = null;
let selectedCategoryIndex = null;
let hoveredCategoryIndex = null;
const kpiSparklineCharts = {};
let toastTimer = null;

const kpiPeriods = {
  revenue: "monthly",
  orders: "monthly",
  dispatch: "weekly",
  catalog: "monthly"
};

// THEME & SIDEBAR PERSISTENCE (LOCALSTORAGE)
const THEME_STORAGE_KEY = "stride_admin_theme_prefs_v2";
const SIDEBAR_COLLAPSED_KEY = "stride_admin_sidebar_collapsed_v1";

const DEFAULT_PREFS = {
  colorMode: "Light",
  layoutWidth: "Full width",
  menuStyle: "Menu click",
  menuPosition: "Fixed",
  headerPosition: "Fixed",
  menuBg: "#0f172a",
  menuTone: "dark",
  headerBg: "#ffffff",
  headerTone: "light",
  primaryColor: "#f97316",
  themeBg: "#f1f5f9",
  themeBgTone: "light"
};

function loadSavedPreferences() {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function saveThemePreferences(prefs) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function loadSidebarCollapsedState() {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

function saveSidebarCollapsedState(collapsed) {
  try {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(Boolean(collapsed)));
  } catch {
    // Ignore storage quota errors
  }
}

let themePrefs = loadSavedPreferences();

// COLOR MATH, FORMATTING & UI HELPERS
function hexToRgb(hex) {
  const clean = String(hex || "").replace("#", "");
  if (clean.length !== 6) return { r: 249, g: 115, b: 22 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

function adjustHexBrightness(hex, amount) {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (v) => Math.max(0, Math.min(255, v + amount));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function isColorDark(hex) {
  const { r, g, b } = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.55;
}

function applyPrimaryPalette(primaryHex) {
  const { r, g, b } = hexToRgb(primaryHex);
  const root = document.documentElement;
  root.style.setProperty("--brand-50", `rgba(${r}, ${g}, ${b}, 0.1)`);
  root.style.setProperty("--brand-100", `rgba(${r}, ${g}, ${b}, 0.2)`);
  root.style.setProperty("--brand-400", adjustHexBrightness(primaryHex, 24));
  root.style.setProperty("--brand-500", primaryHex);
  root.style.setProperty("--brand-600", adjustHexBrightness(primaryHex, -18));
  root.style.setProperty("--brand-700", adjustHexBrightness(primaryHex, -36));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatPrice(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

function getInitials(name = "ZH") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "ZH";
  return parts
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function syncHeaderAdminIdentity(fullName, roleLabel = "Administrator") {
  const nameEl = document.getElementById("header-admin-full-name");
  const roleEl = document.getElementById("header-admin-role-label");
  const initialsEl = document.getElementById("header-admin-initials");
  if (nameEl) nameEl.textContent = fullName;
  if (roleEl) roleEl.textContent = roleLabel;
  if (initialsEl) initialsEl.textContent = getInitials(fullName);
}

function normalizeSalesCategory(rawCategory = "") {
  const val = String(rawCategory || "").trim().toLowerCase();
  if (!val) return null;
  if (val.includes("women") || val.includes("female") || val.includes("ladies")) return "Women";
  if (val.includes("men") || val.includes("male")) return "Men";
  if (val.includes("sport") || val.includes("track") || val.includes("athletic") || val.includes("run")) return "Sports";
  if (val.includes("casual") || val.includes("street") || val.includes("lifestyle")) return "Casual";
  return null;
}

function showAdminToast(message, isError = false) {
  const toast = document.getElementById("admin-toast");
  if (!toast) return;

  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className = `fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl shadow-lg text-xs font-bold text-white border-l-4 ${isError ? "bg-rose-700 border-rose-950" : "bg-slate-900 border-brand-500"
    }`;
  toast.classList.remove("hidden");
  toastTimer = setTimeout(() => toast.classList.add("hidden"), 2800);
}

function revealAdminContentIfReady() {
  if (ordersLoaded && productsLoaded) {
    document.getElementById("admin-loader")?.classList.add("hidden");
    document.getElementById("admin-main")?.classList.remove("hidden");
  }
}

// SIDEBAR, DRAWERS & THEME CUSTOMIZER CONTROLLER
function setMobileDrawer(open) {
  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("mobile-drawer-backdrop");
  sidebar?.classList.toggle("-translate-x-full", !open);
  backdrop?.classList.toggle("hidden", !open);
}

function setDesktopSidebarCollapsed(collapsed, persist = true) {
  const isCollapsed = Boolean(collapsed);
  if (persist) saveSidebarCollapsedState(isCollapsed);

  const sidebar = document.getElementById("sidebar");
  const expandBtn = document.getElementById("desktop-expand-sidebar-btn");
  const quickPills = document.getElementById("header-quick-pills");

  sidebar?.classList.toggle("lg-collapsed-completely", isCollapsed);

  if (expandBtn) {
    expandBtn.classList.toggle("lg:flex", isCollapsed);
    expandBtn.classList.toggle("hidden", !isCollapsed);
  }

  if (quickPills) {
    quickPills.classList.toggle("lg:flex", isCollapsed);
    quickPills.classList.toggle("hidden", !isCollapsed);
  }
}

function toggleProfileDropdown(forceState = null) {
  const dropdown = document.getElementById("admin-profile-dropdown");
  const trigger = document.getElementById("admin-profile-menu-btn");
  if (!dropdown) return;
  const shouldOpen = typeof forceState === "boolean" ? forceState : dropdown.classList.contains("hidden");
  dropdown.classList.toggle("hidden", !shouldOpen);
  trigger?.setAttribute("aria-expanded", String(shouldOpen));
}

function toggleCustomizerDrawer(open) {
  const drawer = document.getElementById("customizer-drawer");
  const backdrop = document.getElementById("customizer-backdrop");
  backdrop?.classList.toggle("hidden", !open);
  drawer?.classList.toggle("translate-x-full", !open);
}

function positionIconDefaultLabels() {
  document.querySelectorAll("#sidebar .sidebar-nav-item").forEach((item) => {
    const label = item.querySelector(".sidebar-item-label");
    if (!label) return;
    item.addEventListener("mouseenter", () => {
      if (themePrefs.menuStyle !== "Icon default") return;
      const rect = item.getBoundingClientRect();
      label.style.top = `${Math.round(rect.top + rect.height / 2 - 17)}px`;
    });
  });
}

function applyThemePreferences() {
  applyPrimaryPalette(themePrefs.primaryColor || "#f97316");

  // Dark / Light mode & Canvas background
  const isDarkMode = themePrefs.colorMode === "Dark" || themePrefs.themeBgTone === "dark";
  document.body.classList.toggle("admin-dark-mode", isDarkMode);

  const activeCanvasBg =
    themePrefs.colorMode === "Dark" && themePrefs.themeBgTone !== "dark" ? "#0b1120" : themePrefs.themeBg;

  document.body.style.backgroundColor = activeCanvasBg;
  const adminMain = document.getElementById("admin-main");
  const adminLoader = document.getElementById("admin-loader");
  if (adminMain) adminMain.style.backgroundColor = activeCanvasBg;
  if (adminLoader) adminLoader.style.backgroundColor = activeCanvasBg;

  // Sidebar surface & menu style
  const sidebar = document.getElementById("sidebar");
  if (sidebar) {
    const isLightMenu = themePrefs.menuTone === "light" || !isColorDark(themePrefs.menuBg);
    sidebar.style.backgroundColor = themePrefs.menuBg;
    sidebar.classList.toggle("sidebar-light-surface", isLightMenu);

    const isIconHover = themePrefs.menuStyle === "Icon hover";
    const isIconDefault = themePrefs.menuStyle === "Icon default";
    const isCompactRail = isIconHover || isIconDefault;

    sidebar.classList.toggle("menu-mode-icon-hover", isIconHover);
    sidebar.classList.toggle("menu-mode-icon-default", isIconDefault);
    sidebar.classList.toggle("lg:w-20", isCompactRail);
    sidebar.classList.toggle("lg:w-64", !isCompactRail);

    if (isIconHover) {
      sidebar.onmouseenter = () => {
        if (themePrefs.menuStyle === "Icon hover" && !sidebar.classList.contains("lg-collapsed-completely")) {
          sidebar.classList.remove("lg:w-20");
          sidebar.classList.add("lg:w-64");
        }
      };
      sidebar.onmouseleave = () => {
        if (themePrefs.menuStyle === "Icon hover" && !sidebar.classList.contains("lg-collapsed-completely")) {
          sidebar.classList.remove("lg:w-64");
          sidebar.classList.add("lg:w-20");
        }
      };
    } else {
      sidebar.onmouseenter = null;
      sidebar.onmouseleave = null;
    }
  }

  // Top header surface & scroll position
  const header = document.getElementById("admin-top-header");
  if (header) {
    const effectiveHeaderBg =
      themePrefs.colorMode === "Dark" && themePrefs.headerBg === "#ffffff" ? "#111827" : themePrefs.headerBg;
    header.style.backgroundColor = effectiveHeaderBg;
    header.classList.toggle("header-dark-surface", isColorDark(effectiveHeaderBg));
    document.body.classList.toggle("admin-header-scrollable", themePrefs.headerPosition === "Scrollable");
  }

  // Boxed vs Full width container
  const isBoxed = themePrefs.layoutWidth === "Boxed";
  document.body.classList.toggle("admin-boxed-layout", isBoxed);
  [document.getElementById("admin-main-container"), document.getElementById("admin-header-inner")].forEach((el) => {
    if (!el) return;
    el.classList.toggle("max-w-[1440px]", !isBoxed);
    el.classList.toggle("max-w-[1120px]", isBoxed);
  });

  document.body.classList.toggle("admin-menu-scrollable", themePrefs.menuPosition === "Scrollable");

  // Sync customizer pill buttons
  document.querySelectorAll(".pref-pill-btn").forEach((btn) => {
    const isSelected = themePrefs[btn.dataset.prefGroup] === btn.dataset.prefValue;
    const check = btn.querySelector(".pref-check");

    btn.classList.toggle("bg-brand-500", isSelected);
    btn.classList.toggle("text-white", isSelected);
    btn.classList.toggle("shadow-xs", isSelected);
    btn.classList.toggle("bg-slate-100", !isSelected);
    btn.classList.toggle("text-slate-800", !isSelected);

    if (check) {
      check.classList.toggle("hidden", !isSelected);
      check.classList.toggle("flex", isSelected);
    }
  });

  // Sync customizer color swatches
  document.querySelectorAll(".color-swatch-btn").forEach((swatch) => {
    const val = swatch.dataset.colorValue?.toLowerCase();
    const current = String(themePrefs[swatch.dataset.colorGroup] || "").toLowerCase();
    const isSelected = current === val;
    swatch.querySelector("i")?.classList.toggle("hidden", !isSelected);
    swatch.classList.toggle("ring-2", isSelected);
    swatch.classList.toggle("ring-brand-500", isSelected);
    swatch.classList.toggle("ring-offset-2", isSelected);
  });

  const primaryPicker = document.getElementById("custom-primary-color-input");
  const bgPicker = document.getElementById("custom-theme-bg-input");
  if (primaryPicker) primaryPicker.value = themePrefs.primaryColor;
  if (bgPicker) bgPicker.value = themePrefs.themeBg;

  if (ordersLoaded && productsLoaded) {
    renderCharts();
    renderAllKpiSparklines();
  }
}

// DASHBOARD TAB SWITCHER (OVERVIEW VS ACCOUNT SETTINGS)
function switchAdminTab(targetTabId, pageTitle = "Dashboard Overview") {
  if (!targetTabId) return;

  const isSettingTab = targetTabId === "setting-section";
  document.getElementById("admin-kpi-cards")?.classList.toggle("hidden", isSettingTab);

  document.querySelectorAll(".admin-tab-btn").forEach((btn) => {
    const active = btn.dataset.tab === targetTabId;
    btn.classList.toggle("bg-brand-500", active);
    btn.classList.toggle("text-white", active);
    btn.classList.toggle("font-semibold", active);
    btn.classList.toggle("text-slate-300", !active);
    btn.classList.toggle("hover:bg-slate-800/80", !active);
  });

  document.querySelectorAll(".top-pill-btn").forEach((pill) => {
    const active = pill.dataset.tab === targetTabId;
    pill.classList.toggle("bg-white", active);
    pill.classList.toggle("text-slate-900", active);
    pill.classList.toggle("font-bold", active);
    pill.classList.toggle("shadow-xs", active);
    pill.classList.toggle("text-slate-600", !active);
  });

  document.querySelectorAll(".admin-tab-content").forEach((sec) => sec.classList.add("hidden"));
  document.getElementById(targetTabId)?.classList.remove("hidden");

  const titleEl = document.getElementById("admin-page-title");
  if (titleEl) titleEl.textContent = pageTitle;

  setMobileDrawer(false);
  if (targetTabId === "overview-section") renderOverview();
}

// KPI SPARKLINES, ANALYTICS CHARTS & OVERVIEW TABLES
function getShoeTotalStock(shoe) {
  if (typeof shoe.manualStock === "number" && !Number.isNaN(shoe.manualStock)) {
    return Math.max(0, Number(shoe.manualStock));
  }
  if (shoe.sizeStock && typeof shoe.sizeStock === "object" && !Array.isArray(shoe.sizeStock)) {
    return Object.values(shoe.sizeStock).reduce((sum, n) => sum + Math.max(0, Number(n || 0)), 0);
  }
  return Math.max(0, Number(shoe.stock || 0));
}

function buildKpiSparklineSeries(kpiKey, period = "monthly") {
  const waveTemplates = {
    revenue: {
      weekly: [1.8, 3.2, 1.3, 5.1, 2.4, 4.3, 4.9],
      monthly: [1.6, 3.4, 1.2, 5.2, 2.2, 4.1, 4.8],
      yearly: [1.5, 3.0, 1.4, 4.9, 2.5, 4.2, 5.2]
    },
    orders: {
      weekly: [2.0, 3.6, 1.4, 5.3, 2.5, 4.2, 4.8],
      monthly: [1.9, 3.7, 1.3, 5.4, 2.3, 4.0, 4.9],
      yearly: [1.7, 3.5, 1.5, 5.0, 2.6, 4.3, 5.1]
    },
    dispatch: {
      weekly: [1.5, 2.6, 1.2, 4.6, 2.1, 3.4, 2.8],
      monthly: [1.7, 2.8, 1.4, 4.8, 2.0, 3.5, 3.0],
      yearly: [1.4, 2.5, 1.1, 4.4, 2.2, 3.2, 2.7]
    },
    catalog: {
      weekly: [1.7, 3.3, 1.4, 5.0, 2.3, 4.1, 5.0],
      monthly: [1.6, 3.5, 1.3, 5.2, 2.4, 4.2, 5.1],
      yearly: [1.8, 3.2, 1.5, 4.9, 2.6, 4.4, 5.3]
    }
  };

  const baseWave = waveTemplates[kpiKey]?.[period] || [1.8, 3.4, 1.4, 5.1, 2.4, 4.2, 4.9];

  let liveScale = 1;
  if (kpiKey === "revenue") {
    const revSum = allOrders
      .filter((o) => String(o.status || "").toLowerCase() !== "cancelled")
      .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
    if (revSum > 0) liveScale = 1 + Math.min(revSum / 10000, 0.35);
  } else if (kpiKey === "orders" && allOrders.length > 0) {
    liveScale = 1 + Math.min(allOrders.length / 100, 0.35);
  } else if (kpiKey === "dispatch") {
    const pending = allOrders.filter((o) => String(o.status || "Pending").toLowerCase() === "pending").length;
    if (pending > 0) liveScale = 1 + Math.min(pending / 25, 0.35);
  } else if (kpiKey === "catalog" && allProducts.length > 0) {
    liveScale = 1 + Math.min(allProducts.length / 50, 0.35);
  }

  return baseWave.map((pt, index) => {
    const periodShift = period === "weekly" ? 0.06 : period === "yearly" ? -0.05 : 0;
    const alt = index % 2 === 0 ? 1 + periodShift : 1 - periodShift;
    return Number((pt * liveScale * alt).toFixed(2));
  });
}

function renderSingleKpiSparkline(kpiKey) {
  if (typeof Chart === "undefined") return;
  const canvas = document.getElementById(`sparkline-${kpiKey}`);
  if (!canvas) return;

  const primary = themePrefs.primaryColor || "#f97316";
  const colorMap = {
    revenue: "#10b981",
    orders: primary,
    dispatch: "#f59e0b",
    catalog: "#9333ea"
  };

  const strokeColor = colorMap[kpiKey] || primary;
  const { r, g, b } = hexToRgb(strokeColor);
  const ctx = canvas.getContext("2d");

  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.clientHeight || 64);
  gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.34)`);
  gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.01)`);

  const series = buildKpiSparklineSeries(kpiKey, kpiPeriods[kpiKey] || "monthly");
  const labels = series.map((_, i) => `P${i + 1}`);

  if (kpiSparklineCharts[kpiKey]) {
    kpiSparklineCharts[kpiKey].data.labels = labels;
    kpiSparklineCharts[kpiKey].data.datasets[0].data = series;
    kpiSparklineCharts[kpiKey].data.datasets[0].borderColor = strokeColor;
    kpiSparklineCharts[kpiKey].data.datasets[0].backgroundColor = gradient;
    kpiSparklineCharts[kpiKey].update();
    return;
  }

  kpiSparklineCharts[kpiKey] = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          data: series,
          borderColor: strokeColor,
          borderWidth: 2.6,
          tension: 0.48,
          fill: true,
          backgroundColor: gradient,
          pointRadius: 0,
          pointHoverRadius: 3
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 450, easing: "easeInOutQuart" },
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: {
        x: { display: false },
        y: { display: false, beginAtZero: true }
      }
    }
  });
}

function renderAllKpiSparklines() {
  ["revenue", "orders", "dispatch", "catalog"].forEach(renderSingleKpiSparkline);
}

function getStatusBadge(status) {
  const normalized = status || "Pending";
  const map = {
    Pending: "bg-amber-50 text-amber-700 border border-amber-200/70",
    Processing: "bg-sky-50 text-sky-700 border border-sky-200/70",
    Shipped: "bg-blue-50 text-blue-700 border border-blue-200/70",
    Delivered: "bg-emerald-50 text-emerald-700 border border-emerald-200/70",
    Cancelled: "bg-rose-50 text-rose-600 border border-rose-200/70"
  };
  return `<span class="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${map[normalized] || "bg-slate-100 text-slate-700"
    }">${escapeHtml(normalized)}</span>`;
}

function formatShoeVariant(items = []) {
  if (!Array.isArray(items) || !items.length) return `<span class="text-slate-400">-</span>`;
  const first = items[0];
  const metaParts = [];
  if (first.size) metaParts.push(`Size ${escapeHtml(first.size)}`);
  if (items.length > 1) metaParts.push(`+${items.length - 1} more`);

  return `
    <span class="block text-xs font-bold text-slate-900">${escapeHtml(first.name || "Shoe")}</span>
    ${metaParts.length ? `<span class="block text-[11px] font-bold text-brand-600 mt-0.5">${metaParts.join(" &bull; ")}</span>` : ""}
  `;
}

function updateCategoryCenterDisplay(labels, values, colors) {
  const labelEl = document.getElementById("category-center-label");
  const valueEl = document.getElementById("category-center-value");
  const shareEl = document.getElementById("category-center-share");
  const dotEl = document.getElementById("category-center-dot");
  if (!labelEl || !valueEl || !shareEl || !dotEl) return;

  const totalUnits = values.reduce((sum, v) => sum + Number(v || 0), 0);
  const activeIdx = hoveredCategoryIndex ?? selectedCategoryIndex ?? 0;
  const safeIdx = Math.max(0, Math.min(labels.length - 1, activeIdx));
  const currentVal = Number(values[safeIdx] || 0);
  const pct = totalUnits > 0 ? Math.round((currentVal / totalUnits) * 100) : 0;

  dotEl.style.backgroundColor = colors[safeIdx] || "#f97316";
  labelEl.textContent = labels[safeIdx] || "Category";
  valueEl.textContent = currentVal.toLocaleString();
  shareEl.textContent = selectedCategoryIndex === safeIdx ? `${pct}% • Selected` : `${pct}% of ${totalUnits} units`;
}

function renderCharts() {
  const weeklyCtx = document.getElementById("weeklySalesChart")?.getContext("2d");
  const catCtx = document.getElementById("categorySalesChart")?.getContext("2d");
  if (!weeklyCtx || !catCtx || typeof Chart === "undefined") return;

  const primary = themePrefs.primaryColor || "#f97316";
  const { r, g, b } = hexToRgb(primary);

  // 1. Weekly Sales Line Chart
  const labels = [];
  const totals = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    labels.push(i === 0 ? "Today" : d.toLocaleDateString("en", { weekday: "short" }));

    const sum = allOrders
      .filter((o) => String(o.status).toLowerCase() !== "cancelled" && o.orderDate && String(o.orderDate).slice(0, 10) === key)
      .reduce((acc, o) => acc + Number(o.totalAmount || 0), 0);
    totals.push(sum);
  }

  weeklyChart?.destroy();
  weeklyChart = new Chart(weeklyCtx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Sales ($)",
          data: totals,
          borderColor: primary,
          backgroundColor: `rgba(${r}, ${g}, ${b}, 0.14)`,
          borderWidth: 3,
          fill: true,
          tension: 0.38,
          pointBackgroundColor: primary,
          pointRadius: 4
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, grid: { color: "#f1f5f9" } },
        x: { grid: { display: false } }
      }
    }
  });

  // 2. Sales by Category Doughnut Chart
  const catTotals = { Men: 0, Women: 0, Sports: 0, Casual: 0 };
  const catLookupById = {};
  const catLookupByName = {};

  allProducts.forEach((p) => {
    const normalizedProdCat = normalizeSalesCategory(p.category);
    if (!normalizedProdCat) return;
    if (p.id != null) catLookupById[String(p.id).trim()] = normalizedProdCat;
    if (p.name) catLookupByName[String(p.name).trim().toLowerCase()] = normalizedProdCat;
  });

  allOrders.forEach((o) => {
    if (String(o.status || "").toLowerCase() === "cancelled") return;
    (o.items || []).forEach((item) => {
      const itemId = String(item.id ?? item.productId ?? "").trim();
      const itemNameKey = String(item.name || "").trim().toLowerCase();

      const resolvedCat =
        normalizeSalesCategory(item.category) ||
        (itemId ? catLookupById[itemId] : null) ||
        (itemNameKey ? catLookupByName[itemNameKey] : null) ||
        normalizeSalesCategory(o.category) ||
        "Casual";

      if (catTotals[resolvedCat] !== undefined) {
        catTotals[resolvedCat] += Number(item.quantity || 1);
      }
    });
  });

  const catLabels = Object.keys(catTotals);
  const catValues = Object.values(catTotals);
  const catColors = [primary, "#0ea5e9", "#10b981", "#8b5cf6"];

  if (selectedCategoryIndex !== null && selectedCategoryIndex >= catLabels.length) {
    selectedCategoryIndex = null;
  }

  const toggleCategorySlice = (idx) => {
    selectedCategoryIndex = selectedCategoryIndex === idx ? null : idx;
    categoryChart.data.datasets[0].offset = catLabels.map((_, i) => (i === selectedCategoryIndex ? 14 : 0));
    categoryChart.update();
    updateCategoryCenterDisplay(catLabels, catValues, catColors);
  };

  updateCategoryCenterDisplay(catLabels, catValues, catColors);

  categoryChart?.destroy();
  categoryChart = new Chart(catCtx, {
    type: "doughnut",
    data: {
      labels: catLabels,
      datasets: [
        {
          data: catValues,
          backgroundColor: catColors,
          borderWidth: 2,
          borderColor: "#ffffff",
          offset: catLabels.map((_, idx) => (idx === selectedCategoryIndex ? 14 : 0)),
          hoverOffset: 14
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "66%",
      onHover: (_event, elements) => {
        hoveredCategoryIndex = elements?.length ? elements[0].index : null;
        updateCategoryCenterDisplay(catLabels, catValues, catColors);
      },
      onClick: (_event, elements) => {
        if (elements?.length) toggleCategorySlice(elements[0].index);
      },
      plugins: {
        tooltip: { enabled: false },
        legend: {
          position: "bottom",
          labels: { boxWidth: 12, font: { size: 11 } },
          onClick: (_e, legendItem) => toggleCategorySlice(legendItem.index)
        }
      }
    }
  });
}

function renderOverview() {
  const pendingCount = allOrders.filter((o) => (o.status || "Pending") === "Pending").length;
  const lowStockCount = allProducts.filter((p) => {
    const qty = getShoeTotalStock(p);
    return qty > 0 && qty <= 5;
  }).length;

  const pendingEl = document.getElementById("stat-pending-orders");
  const lowStockEl = document.getElementById("stat-lowstock-pill");
  const alertDot = document.getElementById("header-alert-dot");
  if (pendingEl) pendingEl.textContent = pendingCount;
  if (lowStockEl) lowStockEl.textContent = `${lowStockCount} Low Stock`;
  if (alertDot) alertDot.classList.toggle("hidden", pendingCount === 0 && openInquiriesCount === 0);

  // Top Selling Shoes
  const topShoesEl = document.getElementById("overview-top-shoes");
  if (topShoesEl) {
    const prodMap = {};
    allProducts.forEach((p) => {
      if (p.name) prodMap[p.name.toLowerCase()] = p;
    });

    const soldMap = {};
    allOrders.forEach((order) => {
      if (String(order.status).toLowerCase() === "cancelled") return;
      (order.items || []).forEach((item) => {
        const key = (item.name || "Shoe").toLowerCase();
        const catItem = prodMap[key] || {};
        if (!soldMap[key]) {
          soldMap[key] = {
            name: item.name || catItem.name || "Shoe",
            price: Number(item.price ?? catItem.price ?? 0),
            imageUrl: item.imageUrl || catItem.imageUrl || "",
            sold: 0
          };
        }
        soldMap[key].sold += Number(item.quantity || 1);
      });
    });

    const topFour = Object.values(soldMap).sort((a, b) => b.sold - a.sold).slice(0, 4);
    topShoesEl.innerHTML = topFour.length
      ? topFour
        .map(
          (s, idx) => `
              <div class="group flex items-center justify-between gap-3 p-2.5 rounded-xl border border-transparent hover:border-slate-200/80 hover:bg-slate-50/80 transition-all duration-200">
                <div class="flex items-center gap-3.5 min-w-0">
                  <span class="w-5 text-[11px] font-black text-slate-400 tabular-nums shrink-0">#${idx + 1}</span>
                  ${s.imageUrl
              ? `<img src="${escapeHtml(s.imageUrl)}" alt="${escapeHtml(s.name)}" class="w-12 h-12 rounded-xl object-cover bg-slate-100 border border-slate-200/70 shadow-2xs shrink-0 transition-transform duration-200 group-hover:scale-105" />`
              : `<div class="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center shrink-0"><i class="fa-solid fa-shoe-prints"></i></div>`
            }
                  <div class="min-w-0">
                    <p class="text-sm font-extrabold text-slate-900 truncate group-hover:text-brand-600 transition-colors">${escapeHtml(s.name)}</p>
                    <p class="text-xs font-semibold text-slate-500 tabular-nums mt-0.5">${formatPrice(s.price)}</p>
                  </div>
                </div>
                <span class="px-3 py-1 rounded-full text-xs font-extrabold bg-brand-50 text-brand-600 border border-brand-100 shrink-0 tabular-nums">${s.sold} sold</span>
              </div>
            `
        )
        .join("")
      : `<p class="py-6 text-center text-slate-400 text-xs">No shoe sales data yet.</p>`;
  }

  // Recent Orders
  const recentEl = document.getElementById("overview-recent-orders");
  if (recentEl) {
    const prodImgMap = {};
    allProducts.forEach((p) => {
      if (p.name) prodImgMap[p.name.toLowerCase()] = p.imageUrl || "";
    });

    const latest = allOrders.slice(0, 5);
    recentEl.innerHTML = latest.length
      ? latest
        .map((o) => {
          const firstItem = Array.isArray(o.items) && o.items.length ? o.items[0] : {};
          const shoeImg = firstItem.imageUrl || prodImgMap[(firstItem.name || "").toLowerCase()] || "";

          return `
              <tr class="hover:bg-slate-50/90 transition-colors">
                <td class="py-3 px-4 whitespace-nowrap">
                  ${shoeImg
              ? `<img src="${escapeHtml(shoeImg)}" alt="${escapeHtml(firstItem.name || "Shoe")}" class="w-10 h-10 rounded-xl object-cover bg-slate-100 border border-slate-200/70" />`
              : `<div class="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center"><i class="fa-solid fa-shoe-prints text-xs"></i></div>`
            }
                </td>
                <td class="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">${escapeHtml(o.customerName || "Customer")}</td>
                <td class="py-3 px-4 font-mono text-xs font-bold text-slate-600 whitespace-nowrap">#${escapeHtml(o.id.slice(0, 6).toUpperCase())}</td>
                <td class="py-3 px-4 whitespace-nowrap">${formatShoeVariant(o.items)}</td>
                <td class="py-3 px-4 font-extrabold text-slate-900 whitespace-nowrap tabular-nums">${formatPrice(o.totalAmount)}</td>
                <td class="py-3 px-4 whitespace-nowrap">${getStatusBadge(o.status)}</td>
              </tr>
            `;
        })
        .join("")
      : `<tr><td colspan="6" class="py-8 text-center text-slate-400 text-xs">No recent orders yet.</td></tr>`;
  }

  renderAllKpiSparklines();
  renderCharts();
}

// FIRESTORE REALTIME LISTENERS
function listenDashboardData() {
  onSnapshot(
    query(collection(db, "orders"), orderBy("orderDate", "desc")),
    (snap) => {
      const ordersStat = document.getElementById("stat-orders");
      const ordersBadge = document.getElementById("badge-orders-count");
      if (ordersStat) ordersStat.textContent = snap.size;
      if (ordersBadge) ordersBadge.textContent = snap.size;

      let netRevenue = 0;
      allOrders = snap.docs.map((d) => {
        const row = { id: d.id, ...d.data() };
        if (String(row.status).toLowerCase() !== "cancelled") {
          netRevenue += Number(row.totalAmount || 0);
        }
        return row;
      });

      const revStat = document.getElementById("stat-revenue");
      if (revStat) revStat.textContent = formatPrice(netRevenue);
      ordersLoaded = true;
      renderOverview();
      revealAdminContentIfReady();
    },
    (err) => {
      ordersLoaded = true;
      revealAdminContentIfReady();
      showAdminToast("Orders sync error: " + err.message, true);
    }
  );

  onSnapshot(
    collection(db, "products"),
    (snap) => {
      const prodStat = document.getElementById("stat-products");
      if (prodStat) prodStat.textContent = snap.size;
      allProducts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      productsLoaded = true;
      renderOverview();
      revealAdminContentIfReady();
    },
    (err) => {
      productsLoaded = true;
      revealAdminContentIfReady();
      showAdminToast("Catalog sync error: " + err.message, true);
    }
  );

  onSnapshot(
    collection(db, "messages"),
    (snap) => {
      let open = 0;
      snap.forEach((d) => {
        if (!d.data().resolved) open += 1;
      });
      openInquiriesCount = open;
      const msgBadge = document.getElementById("badge-messages-count");
      if (msgBadge) msgBadge.textContent = open;
      renderOverview();
    },
    (err) => showAdminToast("Messages sync error: " + err.message, true)
  );
}

// EVENT LISTENERS & AUTH GUARD
async function performAdminLogout() {
  try {
    await signOut(auth);
    window.location.href = "../auth/auth.html";
  } catch (err) {
    showAdminToast("Logout failed: " + err.message, true);
  }
}

function handleGlobalSearch(queryText) {
  const clean = (queryText || "").trim();
  if (!clean) return;
  window.location.href = `./products/products.html?q=${encodeURIComponent(clean)}`;
}

// KPI Period Selectors
document.querySelectorAll(".kpi-period-select").forEach((selectEl) => {
  selectEl.addEventListener("change", () => {
    const key = selectEl.dataset.kpi;
    if (!key) return;
    kpiPeriods[key] = selectEl.value;
    renderSingleKpiSparkline(key);
  });
});

// Desktop & Mobile Sidebar Controls
document.getElementById("desktop-collapse-sidebar-btn")?.addEventListener("click", () => setDesktopSidebarCollapsed(true, true));
document.getElementById("desktop-expand-sidebar-btn")?.addEventListener("click", () => setDesktopSidebarCollapsed(false, true));
document.getElementById("open-mobile-drawer-btn")?.addEventListener("click", () => setMobileDrawer(true));
document.getElementById("close-mobile-drawer-btn")?.addEventListener("click", () => setMobileDrawer(false));
document.getElementById("mobile-drawer-backdrop")?.addEventListener("click", () => setMobileDrawer(false));

// Overview & Setting Tab Buttons
document.querySelectorAll(".admin-tab-btn, .top-pill-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    switchAdminTab(btn.dataset.tab, btn.dataset.title || "Dashboard Overview");
  });
});

// Global Header Search Inputs
document.getElementById("global-header-search")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") handleGlobalSearch(e.target.value);
});
document.getElementById("mobile-header-search")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") handleGlobalSearch(e.target.value);
});

// Admin Profile Menu & Logout
document.getElementById("admin-profile-menu-btn")?.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleProfileDropdown();
});
document.getElementById("profile-option-settings-btn")?.addEventListener("click", () => {
  toggleProfileDropdown(false);
  switchAdminTab("setting-section", "Setting");
});
document.getElementById("profile-option-logout-btn")?.addEventListener("click", () => {
  toggleProfileDropdown(false);
  performAdminLogout();
});
document.getElementById("admin-logout-btn")?.addEventListener("click", performAdminLogout);

// Setting Section Navigation & Save
document.getElementById("setting-breadcrumb-dashboard-btn")?.addEventListener("click", () => {
  switchAdminTab("overview-section", "Dashboard Overview");
});
document.getElementById("setting-back-overview-btn")?.addEventListener("click", () => {
  switchAdminTab("overview-section", "Dashboard Overview");
});

document.getElementById("general-settings-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const firstName = (document.getElementById("setting-first-name")?.value || "").trim() || "Zahid";
  const lastName = (document.getElementById("setting-last-name")?.value || "").trim() || "Hussain";
  const address = (document.getElementById("setting-address")?.value || "").trim();
  const contact = (document.getElementById("setting-contact")?.value || "").trim();
  const email = (document.getElementById("setting-email")?.value || "").trim();
  const roleLabel = (document.getElementById("setting-role")?.value || "").trim() || "Administrator";

  const fullName = `${firstName} ${lastName}`.trim();
  syncHeaderAdminIdentity(fullName, roleLabel);

  try {
    const uid = auth.currentUser?.uid;
    if (uid) {
      await setDoc(
        doc(db, "users", uid),
        { firstName, lastName, fullName, address, contact, email, roleLabel },
        { merge: true }
      );
    }
    showAdminToast("General information updated");
  } catch (err) {
    showAdminToast("Save failed: " + err.message, true);
  }
});

// Right Theme Customizer Drawer
document.getElementById("header-settings-icon-btn")?.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleProfileDropdown(false);
  toggleCustomizerDrawer(true);
});
document.getElementById("close-customizer-drawer-btn")?.addEventListener("click", () => toggleCustomizerDrawer(false));
document.getElementById("customizer-backdrop")?.addEventListener("click", () => toggleCustomizerDrawer(false));

document.querySelectorAll(".customizer-tab-btn").forEach((tabBtn) => {
  tabBtn.addEventListener("click", () => {
    const targetPanel = tabBtn.dataset.customizerTab;
    document.querySelectorAll(".customizer-tab-btn").forEach((b) => {
      const active = b === tabBtn;
      b.classList.toggle("bg-white", active);
      b.classList.toggle("text-brand-500", active);
      b.classList.toggle("shadow-xs", active);
      b.classList.toggle("text-slate-700", !active);
    });
    document.querySelectorAll(".customizer-panel").forEach((panel) => {
      panel.classList.toggle("hidden", panel.id !== targetPanel);
    });
  });
});

document.querySelectorAll(".pref-pill-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const { prefGroup: group, prefValue: val } = btn.dataset;
    if (!group || !val) return;
    themePrefs[group] = val;
    if (group === "colorMode" && val === "Light" && themePrefs.themeBgTone === "dark") {
      themePrefs.themeBg = "#f1f5f9";
      themePrefs.themeBgTone = "light";
    }
    saveThemePreferences(themePrefs);
    applyThemePreferences();
  });
});

document.querySelectorAll(".color-swatch-btn").forEach((swatch) => {
  swatch.addEventListener("click", () => {
    const { colorGroup: group, colorValue: val, surfaceTone: tone } = swatch.dataset;
    if (!group || !val) return;

    themePrefs[group] = val;
    if (group === "menuBg" && tone) themePrefs.menuTone = tone;
    if (group === "headerBg" && tone) themePrefs.headerTone = tone;
    if (group === "themeBg" && tone) {
      themePrefs.themeBgTone = tone;
      themePrefs.colorMode = tone === "dark" ? "Dark" : "Light";
    }

    saveThemePreferences(themePrefs);
    applyThemePreferences();
  });
});

document.getElementById("custom-primary-color-input")?.addEventListener("input", (e) => {
  themePrefs.primaryColor = e.target.value;
  saveThemePreferences(themePrefs);
  applyThemePreferences();
});

document.getElementById("custom-theme-bg-input")?.addEventListener("input", (e) => {
  const chosenHex = e.target.value;
  const dark = isColorDark(chosenHex);
  themePrefs.themeBg = chosenHex;
  themePrefs.themeBgTone = dark ? "dark" : "light";
  themePrefs.colorMode = dark ? "Dark" : "Light";
  saveThemePreferences(themePrefs);
  applyThemePreferences();
});

document.getElementById("clear-all-customizer-btn")?.addEventListener("click", () => {
  themePrefs = { ...DEFAULT_PREFS };
  saveThemePreferences(themePrefs);
  applyThemePreferences();
  showAdminToast("Theme settings reset to default");
});

document.addEventListener("click", (e) => {
  const dropdown = document.getElementById("admin-profile-dropdown");
  const trigger = document.getElementById("admin-profile-menu-btn");
  if (dropdown && !dropdown.classList.contains("hidden") && !dropdown.contains(e.target) && !trigger?.contains(e.target)) {
    toggleProfileDropdown(false);
  }
});

// Initialize UI State & Auth Check
positionIconDefaultLabels();
setDesktopSidebarCollapsed(loadSidebarCollapsedState(), false);
applyThemePreferences();

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "../auth/auth.html";
    return;
  }

  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    if (!snap.exists() || snap.data().role !== "admin") {
      showAdminToast("Admin access required.", true);
      setTimeout(() => {
        window.location.href = "../index.html";
      }, 900);
      return;
    }

    const userData = snap.data();
    if (userData.firstName) document.getElementById("setting-first-name").value = userData.firstName;
    if (userData.lastName) document.getElementById("setting-last-name").value = userData.lastName;
    if (userData.address) document.getElementById("setting-address").value = userData.address;
    if (userData.contact) document.getElementById("setting-contact").value = userData.contact;
    if (userData.email) document.getElementById("setting-email").value = userData.email;
    if (userData.roleLabel) document.getElementById("setting-role").value = userData.roleLabel;

    const fullName =
      userData.fullName || `${userData.firstName || "Zahid"} ${userData.lastName || "Hussain"}`.trim();
    syncHeaderAdminIdentity(fullName, userData.roleLabel || "Administrator");

    listenDashboardData();
  } catch (err) {
    document.getElementById("admin-loader")?.classList.add("hidden");
    showAdminToast("Auth check failed: " + err.message, true);
  }
});
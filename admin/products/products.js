// FIREBASE IMPORTS & INVENTORY STATE
import { auth, db } from "../../firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
    collection,
    addDoc,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    deleteDoc,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

let allShoes = [];
let toastTimer = null;

// Category-wise default sizes
const CATEGORY_SIZE_LISTS = {
    Men: ["40", "41", "42", "43", "44"],
    Women: ["35", "36", "37", "38", "39"],
    Sport: ["38", "39", "40", "41", "42"],
    Casual: ["36", "38", "40", "41", "42"]
};

// Pagination & KPI Sparkline State
const ITEMS_PER_PAGE = 10;
let currentInventoryPage = 1;

const invSparklineCharts = {};
const invKpiPeriods = {
    total: "monthly",
    active: "monthly",
    low: "weekly",
    out: "monthly"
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

// COLOR MATH, FORMATTING & SIZE HELPERS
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

function formatAmount(value) {
    const num = Number(value || 0);
    return `$${num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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

function cleanSizeLabel(rawSize) {
    return String(rawSize ?? "")
        .replace(/^(uk|eu|us)\s*/i, "")
        .split(":")[0]
        .trim();
}

function getSizesForCategory(category) {
    return CATEGORY_SIZE_LISTS[category] || CATEGORY_SIZE_LISTS.Men;
}

function updateSizeHint(category) {
    const hintEl = document.getElementById("size-preset-hint");
    if (hintEl) {
        hintEl.textContent = `${category}: ${getSizesForCategory(category).join(", ")}`;
    }
}

function parseSizesList(rawText) {
    const seen = new Set();
    String(rawText || "")
        .split(",")
        .map((s) => cleanSizeLabel(s))
        .filter(Boolean)
        .forEach((sz) => seen.add(sz));
    return Array.from(seen);
}

function normalizeSizeList(shoe) {
    if (Array.isArray(shoe.sizes) && shoe.sizes.length) {
        return shoe.sizes.map(cleanSizeLabel).filter(Boolean);
    }
    if (shoe.sizeStock && typeof shoe.sizeStock === "object" && !Array.isArray(shoe.sizeStock)) {
        return Object.keys(shoe.sizeStock).map(cleanSizeLabel).filter(Boolean);
    }
    return getSizesForCategory(shoe.category || "Men");
}

function showToast(message, isError = false) {
    const toast = document.getElementById("admin-toast");
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.className = `fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl shadow-lg text-xs font-bold text-white border-l-4 ${isError ? "bg-rose-700 border-rose-950" : "bg-slate-900 border-brand-500"
        }`;
    toast.classList.remove("hidden");
    toastTimer = setTimeout(() => toast.classList.add("hidden"), 2800);
}

function hideInventoryLoader() {
    document.getElementById("admin-loader")?.classList.add("hidden");
    document.getElementById("admin-main")?.classList.remove("hidden");
}

// SIDEBAR, DRAWERS & THEME CUSTOMIZER CONTROLLER
function setMobileDrawer(open) {
    document.getElementById("sidebar")?.classList.toggle("-translate-x-full", !open);
    document.getElementById("mobile-drawer-backdrop")?.classList.toggle("hidden", !open);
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

function switchInventoryView(showSettings) {
    const catalogView = document.getElementById("inventory-catalog-view");
    const settingView = document.getElementById("setting-section");
    const titleEl = document.getElementById("admin-page-title");

    catalogView?.classList.toggle("hidden", showSettings);
    settingView?.classList.toggle("hidden", !showSettings);
    if (titleEl) titleEl.textContent = showSettings ? "Setting" : "Shoes & Inventory Management";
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

    const isDarkMode = themePrefs.colorMode === "Dark" || themePrefs.themeBgTone === "dark";
    document.body.classList.toggle("admin-dark-mode", isDarkMode);

    const activeCanvasBg =
        themePrefs.colorMode === "Dark" && themePrefs.themeBgTone !== "dark" ? "#0b1120" : themePrefs.themeBg;

    document.body.style.backgroundColor = activeCanvasBg;
    const adminMain = document.getElementById("admin-main");
    const adminLoader = document.getElementById("admin-loader");
    if (adminMain) adminMain.style.backgroundColor = activeCanvasBg;
    if (adminLoader) adminLoader.style.backgroundColor = activeCanvasBg;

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

    const header = document.getElementById("admin-top-header");
    if (header) {
        const effectiveHeaderBg =
            themePrefs.colorMode === "Dark" && themePrefs.headerBg === "#ffffff" ? "#111827" : themePrefs.headerBg;
        header.style.backgroundColor = effectiveHeaderBg;
        header.classList.toggle("header-dark-surface", isColorDark(effectiveHeaderBg));
        document.body.classList.toggle("admin-header-scrollable", themePrefs.headerPosition === "Scrollable");
    }

    const isBoxed = themePrefs.layoutWidth === "Boxed";
    document.body.classList.toggle("admin-boxed-layout", isBoxed);
    [document.getElementById("admin-main-container"), document.getElementById("admin-header-inner")].forEach((el) => {
        if (!el) return;
        el.classList.toggle("max-w-[1440px]", !isBoxed);
        el.classList.toggle("max-w-[1120px]", isBoxed);
    });

    document.body.classList.toggle("admin-menu-scrollable", themePrefs.menuPosition === "Scrollable");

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

    renderAllInventorySparklines();
}

// KPI SPARKLINES & STOCK STATUS HELPERS
function getTotalStock(shoe) {
    return Math.max(0, Number(shoe.stock ?? 0));
}

function getStockStatus(totalQty) {
    if (totalQty <= 0) {
        return {
            key: "Out of Stock",
            html: `<span class="inline-block px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-600 leading-tight">Out of Stock<br/><span class="font-semibold">Stock: 0</span></span>`
        };
    }
    if (totalQty <= 5) {
        return {
            key: "Low Stock",
            html: `<span class="inline-block px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-700 leading-tight">Low Stock<br/><span class="font-semibold">Stock: ${totalQty}</span></span>`
        };
    }
    return {
        key: "In Stock",
        html: `<span class="inline-block px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 leading-tight">In Stock<br/><span class="font-semibold">Stock: ${totalQty}</span></span>`
    };
}

function buildInventoryWaveSeries(kpiKey, period = "monthly") {
    const templates = {
        total: {
            weekly: [1.8, 3.2, 1.4, 5.0, 2.3, 4.2, 4.9],
            monthly: [1.6, 3.4, 1.3, 5.2, 2.2, 4.1, 4.8],
            yearly: [1.5, 3.0, 1.4, 4.9, 2.5, 4.3, 5.1]
        },
        active: {
            weekly: [2.0, 3.6, 1.5, 5.3, 2.5, 4.3, 4.9],
            monthly: [1.9, 3.7, 1.3, 5.4, 2.4, 4.1, 5.0],
            yearly: [1.7, 3.5, 1.6, 5.0, 2.6, 4.4, 5.2]
        },
        low: {
            weekly: [1.5, 2.6, 1.2, 4.6, 2.1, 3.4, 2.8],
            monthly: [1.7, 2.8, 1.4, 4.8, 2.0, 3.5, 3.0],
            yearly: [1.4, 2.5, 1.1, 4.4, 2.2, 3.2, 2.7]
        },
        out: {
            weekly: [1.4, 2.3, 1.1, 3.8, 1.9, 2.9, 2.2],
            monthly: [1.5, 2.5, 1.2, 4.0, 1.8, 3.1, 2.4],
            yearly: [1.3, 2.2, 1.0, 3.6, 1.9, 2.8, 2.1]
        }
    };

    const base = templates[kpiKey]?.[period] || [1.8, 3.3, 1.4, 5.0, 2.4, 4.1, 4.8];
    const countMap = {
        total: allShoes.length,
        active: allShoes.filter((s) => getTotalStock(s) > 0).length,
        low: allShoes.filter((s) => {
            const q = getTotalStock(s);
            return q > 0 && q <= 5;
        }).length,
        out: allShoes.filter((s) => getTotalStock(s) <= 0).length
    };

    const liveScale = 1 + Math.min((countMap[kpiKey] || 0) / 40, 0.35);

    return base.map((pt, idx) => {
        const shift = period === "weekly" ? 0.06 : period === "yearly" ? -0.05 : 0;
        const alt = idx % 2 === 0 ? 1 + shift : 1 - shift;
        return Number((pt * liveScale * alt).toFixed(2));
    });
}

function renderSingleInventorySparkline(kpiKey) {
    if (typeof Chart === "undefined") return;
    const canvas = document.getElementById(`inv-sparkline-${kpiKey}`);
    if (!canvas) return;

    const primary = themePrefs.primaryColor || "#f97316";
    const colorMap = {
        total: primary,
        active: "#10b981",
        low: "#f59e0b",
        out: "#9333ea"
    };

    const strokeColor = colorMap[kpiKey] || primary;
    const { r, g, b } = hexToRgb(strokeColor);
    const ctx = canvas.getContext("2d");

    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.clientHeight || 64);
    gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.34)`);
    gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.01)`);

    const series = buildInventoryWaveSeries(kpiKey, invKpiPeriods[kpiKey] || "monthly");
    const labels = series.map((_, i) => `P${i + 1}`);

    if (invSparklineCharts[kpiKey]) {
        invSparklineCharts[kpiKey].data.labels = labels;
        invSparklineCharts[kpiKey].data.datasets[0].data = series;
        invSparklineCharts[kpiKey].data.datasets[0].borderColor = strokeColor;
        invSparklineCharts[kpiKey].data.datasets[0].backgroundColor = gradient;
        invSparklineCharts[kpiKey].update();
        return;
    }

    invSparklineCharts[kpiKey] = new Chart(ctx, {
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

function renderAllInventorySparklines() {
    ["total", "active", "low", "out"].forEach(renderSingleInventorySparkline);
}

function updateInventoryKpiCards() {
    const totalCount = allShoes.length;
    const activeCount = allShoes.filter((s) => getTotalStock(s) > 0).length;
    const lowCount = allShoes.filter((s) => {
        const qty = getTotalStock(s);
        return qty > 0 && qty <= 5;
    }).length;
    const outCount = allShoes.filter((s) => getTotalStock(s) <= 0).length;

    const totalEl = document.getElementById("inv-stat-total");
    const activeEl = document.getElementById("inv-stat-active");
    const lowEl = document.getElementById("inv-stat-low");
    const outEl = document.getElementById("inv-stat-out");

    if (totalEl) totalEl.textContent = totalCount;
    if (activeEl) activeEl.textContent = activeCount;
    if (lowEl) lowEl.textContent = lowCount;
    if (outEl) outEl.textContent = outCount;

    renderAllInventorySparklines();
}

// DESCRIPTION POPOVER, FILTERING, PAGINATION & TABLE RENDERER
function positionDescPopover(btn) {
    const pop = btn?.parentElement?.querySelector(".desc-popover");
    if (!btn || !pop) return;
    const rect = btn.getBoundingClientRect();
    const popWidth = 288;
    const left = Math.max(12, Math.min(window.innerWidth - popWidth - 12, rect.left));
    const top = Math.min(window.innerHeight - 120, rect.bottom + 6);
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
}

window.toggleDescPopover = function toggleDescPopover(btn, event) {
    event?.stopPropagation();
    const pop = btn?.parentElement?.querySelector(".desc-popover");
    if (!pop) return;
    const wasPinned = pop.dataset.pinned === "true";
    document.querySelectorAll(".desc-popover").forEach((el) => {
        el.dataset.pinned = "false";
        el.classList.add("hidden");
    });
    if (!wasPinned) {
        positionDescPopover(btn);
        pop.dataset.pinned = "true";
        pop.classList.remove("hidden");
    }
};

document.addEventListener("mouseover", (e) => {
    const btn = e.target.closest(".group\\/desc button");
    if (btn) positionDescPopover(btn);
});

document.addEventListener("click", () => {
    document.querySelectorAll(".desc-popover").forEach((el) => {
        if (el.dataset.pinned === "true") {
            el.dataset.pinned = "false";
            el.classList.add("hidden");
        }
    });
});

function getFilteredShoes() {
    const search = (document.getElementById("inventory-search-input")?.value || "").toLowerCase().trim();
    const category = document.getElementById("inventory-category-filter")?.value || "All";
    const stockFilter = document.getElementById("inventory-stock-filter")?.value || "All";

    return allShoes.filter((shoe) => {
        const shoeCat = (shoe.category || "").toLowerCase();
        const matchCategory = category === "All" || shoeCat === category.toLowerCase();

        const totalQty = getTotalStock(shoe);
        const statusKey = getStockStatus(totalQty).key;
        const matchStock = stockFilter === "All" || statusKey === stockFilter;

        const colorsText = Array.isArray(shoe.colors)
            ? shoe.colors.join(" ").toLowerCase()
            : String(shoe.colors || "").toLowerCase();

        const matchSearch =
            !search ||
            (shoe.name || "").toLowerCase().includes(search) ||
            (shoe.brand || "").toLowerCase().includes(search) ||
            (shoe.sku || "").toLowerCase().includes(search) ||
            (shoe.description || "").toLowerCase().includes(search) ||
            colorsText.includes(search);

        return matchCategory && matchStock && matchSearch;
    });
}

function renderPaginationControls(totalItems, totalPages, startIdx, endIdx) {
    const infoEl = document.getElementById("inventory-pagination-info");
    const controlsEl = document.getElementById("inventory-pagination-controls");

    if (infoEl) {
        infoEl.textContent =
            totalItems === 0 ? "Showing 0–0 of 0 products" : `Showing ${startIdx + 1}–${endIdx} of ${totalItems} products`;
    }

    if (!controlsEl) return;
    if (totalItems <= ITEMS_PER_PAGE) {
        controlsEl.innerHTML = "";
        return;
    }

    const prevDisabled = currentInventoryPage <= 1;
    const nextDisabled = currentInventoryPage >= totalPages;

    let pagesHtml = "";
    for (let p = 1; p <= totalPages; p += 1) {
        const isActive = p === currentInventoryPage;
        pagesHtml += `
      <button type="button" data-inv-page="${p}"
        class="w-9 h-9 rounded-xl text-xs font-extrabold transition cursor-pointer ${isActive ? "bg-slate-900 text-white shadow-xs" : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
            }">
        ${p}
      </button>
    `;
    }

    controlsEl.innerHTML = `
    <button type="button" data-inv-page="${currentInventoryPage - 1}" ${prevDisabled ? "disabled" : ""}
      class="px-3.5 h-9 rounded-xl border border-slate-200 bg-white text-xs font-bold transition ${prevDisabled ? "text-slate-300 cursor-not-allowed" : "text-slate-700 hover:bg-slate-100 cursor-pointer"
        }">
      Previous
    </button>
    ${pagesHtml}
    <button type="button" data-inv-page="${currentInventoryPage + 1}" ${nextDisabled ? "disabled" : ""}
      class="px-3.5 h-9 rounded-xl border border-slate-200 bg-white text-xs font-bold transition ${nextDisabled ? "text-slate-300 cursor-not-allowed" : "text-slate-700 hover:bg-slate-100 cursor-pointer"
        }">
      Next
    </button>
  `;

    controlsEl.querySelectorAll("button[data-inv-page]").forEach((btn) => {
        btn.addEventListener("click", () => {
            if (btn.disabled) return;
            const targetPage = Number(btn.dataset.invPage);
            if (targetPage >= 1 && targetPage <= totalPages) {
                currentInventoryPage = targetPage;
                renderInventoryTable();
            }
        });
    });
}

function renderInventoryTable() {
    const tbody = document.getElementById("inventory-table-tbody");
    const countBadge = document.getElementById("inventory-count-badge");
    if (!tbody) return;

    const fullList = getFilteredShoes();
    const totalItems = fullList.length;

    if (countBadge) {
        countBadge.textContent = `${totalItems} ${totalItems === 1 ? "Product" : "Products"}`;
    }

    const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
    if (currentInventoryPage > totalPages) currentInventoryPage = totalPages;
    if (currentInventoryPage < 1) currentInventoryPage = 1;

    const startIdx = (currentInventoryPage - 1) * ITEMS_PER_PAGE;
    const endIdx = Math.min(startIdx + ITEMS_PER_PAGE, totalItems);
    const pageList = fullList.slice(startIdx, endIdx);

    renderPaginationControls(totalItems, totalPages, startIdx, endIdx);

    if (!pageList.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-slate-400 text-xs">No shoes match your current filter.</td></tr>`;
        return;
    }

    tbody.innerHTML = pageList
        .map((shoe) => {
            const colorsArr = Array.isArray(shoe.colors)
                ? shoe.colors
                : String(shoe.colors || "")
                    .split(",")
                    .map((c) => c.trim())
                    .filter(Boolean);

            const sizeList = normalizeSizeList(shoe);
            const totalQty = getTotalStock(shoe);
            const status = getStockStatus(totalQty);
            const skuText = shoe.sku ? ` &bull; ${escapeHtml(shoe.sku)}` : "";

            const fullDesc = String(shoe.description || "").trim();
            const descHtml = fullDesc
                ? `<div class="relative inline-block mt-1.5 group/desc">
             <button type="button" onclick="toggleDescPopover(this, event)"
               class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-brand-50 text-slate-600 hover:text-brand-600 border border-slate-200/70 text-[11px] font-semibold transition cursor-pointer">
               <i class="fa-regular fa-file-lines text-[11px]"></i>
               <span>Description</span>
             </button>
             <div class="desc-popover hidden group-hover/desc:block fixed z-50 w-72 max-w-[80vw] p-3 rounded-xl bg-slate-900 text-white text-xs leading-relaxed shadow-xl border border-slate-700 pointer-events-none">
               ${escapeHtml(fullDesc)}
             </div>
           </div>`
                : "";

            const colorBadgesHtml = colorsArr.length
                ? `<div class="flex flex-wrap gap-1.5 mt-2">${colorsArr
                    .map(
                        (clr) =>
                            `<span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold">${escapeHtml(clr)}</span>`
                    )
                    .join("")}</div>`
                : "";

            const sizeChipsHtml = sizeList
                .map(
                    (sz) => `
            <span class="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-slate-50 text-slate-700 border-slate-200/80">
              ${escapeHtml(sz)}
            </span>
          `
                )
                .join("");

            return `
        <tr class="hover:bg-slate-50/70 transition align-middle">
          <td class="py-4 px-5">
            <div class="flex items-start gap-3.5 min-w-[230px]">
              ${shoe.imageUrl
                    ? `<img src="${escapeHtml(shoe.imageUrl)}" alt="${escapeHtml(shoe.name)}" class="w-12 h-12 rounded-xl object-cover bg-slate-100 border border-slate-200/70 shrink-0" />`
                    : `<div class="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center shrink-0"><i class="fa-solid fa-shoe-prints"></i></div>`
                }
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="font-extrabold text-slate-900 text-sm">${escapeHtml(shoe.name || "Untitled Shoe")}</p>
                  ${shoe.featured
                    ? `<span class="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-700">Featured</span>`
                    : ""
                }
                </div>
                <p class="text-xs text-slate-500 mt-0.5">${escapeHtml(shoe.brand || "STRIDE")}${skuText}</p>
                ${descHtml}
                ${colorBadgesHtml}
              </div>
            </div>
          </td>

          <td class="py-4 px-4 text-xs sm:text-sm font-semibold text-slate-700 whitespace-nowrap">
            ${escapeHtml(shoe.category || "Men")}
          </td>

          <td class="py-4 px-4 whitespace-nowrap tabular-nums">
            <p class="text-sm font-extrabold text-slate-900">${formatAmount(shoe.price)}</p>
            ${Number(shoe.comparePrice || 0) > Number(shoe.price || 0)
                    ? `<p class="text-xs line-through text-slate-400 font-medium">${formatAmount(shoe.comparePrice)}</p>`
                    : ""
                }
          </td>

          <td class="py-4 px-4 max-w-xs">
            <div class="flex flex-wrap gap-1.5">${sizeChipsHtml}</div>
          </td>

          <td class="py-4 px-4 whitespace-nowrap">
            ${status.html}
          </td>

          <td class="py-4 px-5 text-right whitespace-nowrap">
            <div class="inline-flex items-center gap-2">
              <button type="button" onclick="openShoeModal('${escapeHtml(shoe.id)}')"
                class="p-2 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-brand-50 transition cursor-pointer" title="Edit Shoe">
                <i class="fa-regular fa-pen-to-square text-sm"></i>
              </button>
              <button type="button" onclick="removeShoe('${escapeHtml(shoe.id)}')"
                class="p-2 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer" title="Delete Shoe">
                <i class="fa-regular fa-trash-can text-sm"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
        })
        .join("");
}

function exportInventoryToExcel() {
    const list = getFilteredShoes();
    if (!list.length) {
        return showToast("No products available to export.", true);
    }

    const csvEscape = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const headers = [
        "SKU",
        "Shoe Name",
        "Brand",
        "Category",
        "Price ($)",
        "Compare Price ($)",
        "Description",
        "Colors",
        "Sizes",
        "Total Stock",
        "Status",
        "Featured"
    ];

    const rows = list.map((shoe) => {
        const totalQty = getTotalStock(shoe);
        const statusText = getStockStatus(totalQty).key;
        const colorsStr = Array.isArray(shoe.colors) ? shoe.colors.join(" | ") : String(shoe.colors || "");
        const sizesStr = normalizeSizeList(shoe).join(" | ");

        return [
            shoe.sku || "-",
            shoe.name || "Untitled Shoe",
            shoe.brand || "STRIDE",
            shoe.category || "Men",
            Number(shoe.price || 0),
            Number(shoe.comparePrice || 0),
            shoe.description || "",
            colorsStr,
            sizesStr,
            totalQty,
            statusText,
            shoe.featured ? "Yes" : "No"
        ]
            .map(csvEscape)
            .join(",");
    });

    const csvContent = "\uFEFF" + [headers.map(csvEscape).join(","), ...rows].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const dateTag = new Date().toISOString().slice(0, 10);

    link.href = url;
    link.download = `stride-inventory-report-${dateTag}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(`Exported ${list.length} products to Excel report`);
}

// ADD / EDIT / DELETE SHOE MODAL & FIRESTORE CRUD
function setShoeModalOpen(open) {
    const modal = document.getElementById("shoe-form-modal");
    if (!modal) return;
    modal.classList.toggle("hidden", !open);
    modal.classList.toggle("flex", open);
}

window.openShoeModal = function openShoeModal(shoeId = null) {
    switchInventoryView(false);
    const form = document.getElementById("shoe-catalog-form");
    const titleEl = document.getElementById("shoe-modal-title");
    form?.reset();

    if (shoeId) {
        const item = allShoes.find((s) => s.id === shoeId);
        if (!item) return;
        const validCategories = ["Men", "Women", "Sport", "Casual"];
        const matchedCat =
            validCategories.find((c) => c.toLowerCase() === String(item.category || "").toLowerCase()) || "Men";

        if (titleEl) titleEl.textContent = "Edit Shoe";
        document.getElementById("shoe-edit-id").value = item.id;
        document.getElementById("shoe-name").value = item.name || "";
        document.getElementById("shoe-brand").value = item.brand || "";
        document.getElementById("shoe-sku").value = item.sku || "";
        document.getElementById("shoe-category").value = matchedCat;
        document.getElementById("shoe-price").value = Number(item.price || 0);
        document.getElementById("shoe-compare-price").value = item.comparePrice ? Number(item.comparePrice) : "";
        document.getElementById("shoe-colors").value = Array.isArray(item.colors) ? item.colors.join(", ") : item.colors || "";
        document.getElementById("shoe-stock").value = getTotalStock(item);
        document.getElementById("shoe-description").value = item.description || "";
        document.getElementById("shoe-sizes-input").value = normalizeSizeList(item).join(", ");
        document.getElementById("shoe-image").value = item.imageUrl || "";
        document.getElementById("shoe-featured").checked = Boolean(item.featured);
        updateSizeHint(matchedCat);
    } else {
        if (titleEl) titleEl.textContent = "Add New Shoe";
        document.getElementById("shoe-edit-id").value = "";
        document.getElementById("shoe-category").value = "Men";
        document.getElementById("shoe-sizes-input").value = getSizesForCategory("Men").join(", ");
        updateSizeHint("Men");
    }

    setShoeModalOpen(true);
};

document.getElementById("shoe-category")?.addEventListener("change", (e) => {
    const selectedCategory = e.target.value;
    const sizesInput = document.getElementById("shoe-sizes-input");
    if (sizesInput) {
        sizesInput.value = getSizesForCategory(selectedCategory).join(", ");
    }
    updateSizeHint(selectedCategory);
});

window.removeShoe = async function removeShoe(shoeId) {
    if (!confirm("Are you sure you want to delete this shoe from inventory?")) return;
    try {
        await deleteDoc(doc(db, "products", shoeId));
        showToast("Shoe removed from inventory");
    } catch (err) {
        showToast("Delete failed: " + err.message, true);
    }
};

document.getElementById("shoe-catalog-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();

    const editId = document.getElementById("shoe-edit-id")?.value.trim();
    const sizes = parseSizesList(document.getElementById("shoe-sizes-input")?.value);
    if (!sizes.length) {
        return showToast("Enter at least one size.", true);
    }

    const totalStock = Math.max(0, Number(document.getElementById("shoe-stock")?.value || 0));
    const sizeStock = {};
    sizes.forEach((sz) => {
        sizeStock[sz] = totalStock;
    });

    const colors = (document.getElementById("shoe-colors")?.value || "")
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);

    const payload = {
        name: document.getElementById("shoe-name")?.value.trim() || "",
        brand: document.getElementById("shoe-brand")?.value.trim() || "STRIDE",
        sku: document.getElementById("shoe-sku")?.value.trim() || "",
        category: document.getElementById("shoe-category")?.value || "Men",
        price: Number(document.getElementById("shoe-price")?.value || 0),
        comparePrice: Number(document.getElementById("shoe-compare-price")?.value || 0),
        description: document.getElementById("shoe-description")?.value.trim() || "",
        colors,
        sizes,
        sizeStock,
        stock: totalStock,
        imageUrl: document.getElementById("shoe-image")?.value.trim() || "",
        featured: Boolean(document.getElementById("shoe-featured")?.checked)
    };

    try {
        if (editId) {
            await updateDoc(doc(db, "products", editId), payload);
            showToast("Shoe updated in Firestore");
        } else {
            await addDoc(collection(db, "products"), {
                ...payload,
                createdAt: new Date().toISOString()
            });
            showToast("New shoe added to Firestore");
        }
        setShoeModalOpen(false);
    } catch (err) {
        showToast("Save failed: " + err.message, true);
    }
});

// FIRESTORE REALTIME LISTENERS
function listenInventoryAndBadges() {
    onSnapshot(
        collection(db, "products"),
        (snap) => {
            allShoes = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            updateInventoryKpiCards();
            renderInventoryTable();
            hideInventoryLoader();
        },
        (err) => {
            hideInventoryLoader();
            showToast("Inventory sync error: " + err.message, true);
        }
    );

    onSnapshot(collection(db, "orders"), (snap) => {
        const el = document.getElementById("badge-orders-count");
        if (el) el.textContent = snap.size;
    });

    onSnapshot(collection(db, "messages"), (snap) => {
        let open = 0;
        snap.forEach((d) => {
            if (!d.data().resolved) open += 1;
        });
        const el = document.getElementById("badge-messages-count");
        if (el) el.textContent = open;
        document.getElementById("header-alert-dot")?.classList.toggle("hidden", open === 0);
    });
}

// EVENT LISTENERS, URL QUERY HANDLING & AUTH GUARD
async function performAdminLogout() {
    try {
        await signOut(auth);
        window.location.href = "../../auth/auth.html";
    } catch (err) {
        showToast("Logout failed: " + err.message, true);
    }
}

document.getElementById("open-add-shoe-modal-btn")?.addEventListener("click", () => window.openShoeModal());
document.getElementById("sidebar-open-add-modal-btn")?.addEventListener("click", () => window.openShoeModal());
document.getElementById("close-shoe-modal-btn")?.addEventListener("click", () => setShoeModalOpen(false));
document.getElementById("cancel-shoe-modal-btn")?.addEventListener("click", () => setShoeModalOpen(false));
document.getElementById("export-inventory-btn")?.addEventListener("click", exportInventoryToExcel);

document.querySelectorAll(".inv-kpi-period-select").forEach((sel) => {
    sel.addEventListener("change", (e) => {
        const key = e.target.dataset.invKpi;
        if (key) {
            invKpiPeriods[key] = e.target.value;
            renderSingleInventorySparkline(key);
        }
    });
});

document.getElementById("inventory-search-input")?.addEventListener("input", () => {
    currentInventoryPage = 1;
    renderInventoryTable();
});
document.getElementById("inventory-category-filter")?.addEventListener("change", () => {
    currentInventoryPage = 1;
    renderInventoryTable();
});
document.getElementById("inventory-stock-filter")?.addEventListener("change", () => {
    currentInventoryPage = 1;
    renderInventoryTable();
});

function syncQuickSearch(val) {
    switchInventoryView(false);
    const invInput = document.getElementById("inventory-search-input");
    if (invInput) {
        invInput.value = val;
        currentInventoryPage = 1;
        renderInventoryTable();
    }
}
document.getElementById("top-quick-search")?.addEventListener("input", (e) => syncQuickSearch(e.target.value));
document.getElementById("mobile-quick-search")?.addEventListener("input", (e) => syncQuickSearch(e.target.value));

// Desktop & Mobile Sidebar Controls
document.getElementById("desktop-collapse-sidebar-btn")?.addEventListener("click", () => setDesktopSidebarCollapsed(true, true));
document.getElementById("desktop-expand-sidebar-btn")?.addEventListener("click", () => setDesktopSidebarCollapsed(false, true));
document.getElementById("open-mobile-drawer-btn")?.addEventListener("click", () => setMobileDrawer(true));
document.getElementById("close-mobile-drawer-btn")?.addEventListener("click", () => setMobileDrawer(false));
document.getElementById("mobile-drawer-backdrop")?.addEventListener("click", () => setMobileDrawer(false));

// Profile Dropdown & Logout
document.getElementById("admin-profile-menu-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleProfileDropdown();
});
document.getElementById("profile-option-settings-btn")?.addEventListener("click", () => {
    toggleProfileDropdown(false);
    switchInventoryView(true);
});
document.getElementById("profile-option-logout-btn")?.addEventListener("click", () => {
    toggleProfileDropdown(false);
    performAdminLogout();
});
document.getElementById("admin-logout-btn")?.addEventListener("click", performAdminLogout);

// Setting View Navigation & Save
document.getElementById("setting-breadcrumb-dashboard-btn")?.addEventListener("click", () => switchInventoryView(false));
document.getElementById("setting-back-inventory-btn")?.addEventListener("click", () => switchInventoryView(false));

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
        showToast("General information updated");
    } catch (err) {
        showToast("Save failed: " + err.message, true);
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
    showToast("Theme settings reset to default");
});

document.addEventListener("click", (e) => {
    const dropdown = document.getElementById("admin-profile-dropdown");
    const trigger = document.getElementById("admin-profile-menu-btn");
    if (dropdown && !dropdown.classList.contains("hidden") && !dropdown.contains(e.target) && !trigger?.contains(e.target)) {
        toggleProfileDropdown(false);
    }
});

// Handle URL Query Params
function applyUrlQueryActions() {
    const params = new URLSearchParams(window.location.search);
    const queryTerm = params.get("q");
    const action = params.get("action");

    if (queryTerm) {
        const topSearch = document.getElementById("top-quick-search");
        if (topSearch) topSearch.value = queryTerm;
        syncQuickSearch(queryTerm);
    }

    if (action === "add") {
        window.openShoeModal();
    }
}

// Initialize UI State & Auth Check
positionIconDefaultLabels();
setDesktopSidebarCollapsed(loadSidebarCollapsedState(), false);
applyThemePreferences();

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "../../auth/auth.html";
        return;
    }

    try {
        const snap = await getDoc(doc(db, "users", user.uid));
        if (!snap.exists() || snap.data().role !== "admin") {
            showToast("Admin privileges required.", true);
            setTimeout(() => {
                window.location.href = "../../index.html";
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

        listenInventoryAndBadges();
        applyUrlQueryActions();
    } catch (err) {
        document.getElementById("admin-loader")?.classList.add("hidden");
        showToast("Auth error: " + err.message, true);
    }
});
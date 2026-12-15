// FIREBASE IMPORTS & CUSTOMERS STATE
import { auth, db } from "../../firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
    collection,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

let allCustomers = [];
let allOrders = [];
let toastTimer = null;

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

// COLOR MATH, FORMATTING & IDENTITY HELPERS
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

function toDateSafe(rawDate) {
    if (!rawDate) return null;
    const dateObj = typeof rawDate?.toDate === "function" ? rawDate.toDate() : new Date(rawDate);
    return Number.isNaN(dateObj.getTime()) ? null : dateObj;
}

function formatDateShort(rawDate) {
    if (!rawDate) return "-";
    const dateObj = toDateSafe(rawDate);
    return dateObj ? dateObj.toISOString().slice(0, 10) : String(rawDate).slice(0, 10);
}

function getTimestampMs(rawDate) {
    const dateObj = toDateSafe(rawDate);
    return dateObj ? dateObj.getTime() : 0;
}

function resolveCustomerName(user = {}) {
    const full = String(user.fullName || user.name || user.displayName || "").trim();
    if (full) return full;

    const combined = `${String(user.firstName || "").trim()} ${String(user.lastName || "").trim()}`.trim();
    if (combined) return combined;

    const email = String(user.email || "").trim();
    if (email.includes("@")) return email.split("@")[0];
    return "Unnamed User";
}

function getInitials(name = "", email = "") {
    const clean = String(name || "").trim();
    if (clean) {
        const parts = clean.split(/\s+/);
        return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || "CU";
    }
    return String(email || "CU").slice(0, 2).toUpperCase();
}

function syncHeaderAdminIdentity(fullName, roleLabel = "Administrator") {
    const nameEl = document.getElementById("header-admin-full-name");
    const roleEl = document.getElementById("header-admin-role-label");
    const initialsEl = document.getElementById("header-admin-initials");
    if (nameEl) nameEl.textContent = fullName;
    if (roleEl) roleEl.textContent = roleLabel;
    if (initialsEl) initialsEl.textContent = getInitials(fullName);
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

function hideCustomersLoader() {
    document.getElementById("admin-loader")?.classList.add("hidden");
    document.getElementById("admin-main")?.classList.remove("hidden");
}

// SIDEBAR, DRAWERS & THEME CUSTOMIZER CONTROLLER
function setDrawer(open) {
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

function switchCustomersView(showSettings) {
    const customersView = document.getElementById("customers-main-view");
    const settingView = document.getElementById("setting-section");
    const titleEl = document.getElementById("admin-page-title");

    customersView?.classList.toggle("hidden", showSettings);
    settingView?.classList.toggle("hidden", !showSettings);
    if (titleEl) titleEl.textContent = showSettings ? "Setting" : "Customers Management";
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
}

// CUSTOMER STATS, TABLE RENDERING & MODAL ACTIONS
function getCustomerOrderStats(customer) {
    const email = String(customer.email || "").toLowerCase().trim();
    const uid = String(customer.uid || customer.id || "").trim();

    const matching = allOrders.filter((order) => {
        const oUid = String(order.userId || order.uid || "").trim();
        const oEmail = String(order.customerEmail || order.email || "").toLowerCase().trim();
        return (uid && oUid === uid) || (email && oEmail === email);
    });

    const valid = matching.filter((o) => String(o.status).toLowerCase() !== "cancelled");
    const totalSpend = valid.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);

    return { orderCount: matching.length, totalSpend, orders: matching };
}

function renderCustomersTable() {
    const tbody = document.getElementById("customers-table-tbody");
    if (!tbody) return;

    const totalPill = document.getElementById("customers-total-pill");
    const activePill = document.getElementById("customers-active-pill");
    const activeCount = allCustomers.filter((u) => String(u.status || "active").toLowerCase() !== "blocked").length;

    if (totalPill) totalPill.textContent = `${allCustomers.length} Total`;
    if (activePill) activePill.textContent = `${activeCount} Active`;

    const search = (document.getElementById("customers-search-input")?.value || "").toLowerCase().trim();
    const roleFilter = document.getElementById("customers-role-filter")?.value || "All";
    const statusFilter = document.getElementById("customers-status-filter")?.value || "All";

    const list = allCustomers
        .filter((user) => {
            const name = resolveCustomerName(user);
            const role = String(user.role || "user").toLowerCase();
            const status = String(user.status || "active").toLowerCase();

            const matchRole =
                roleFilter === "All" ||
                (roleFilter === "user" ? role !== "admin" : role === roleFilter.toLowerCase());
            const matchStatus = statusFilter === "All" || status === statusFilter.toLowerCase();
            const matchSearch =
                !search ||
                name.toLowerCase().includes(search) ||
                String(user.email || "").toLowerCase().includes(search) ||
                String(user.uid || user.id || "").toLowerCase().includes(search);

            return matchRole && matchStatus && matchSearch;
        })
        .sort((a, b) => getTimestampMs(b.createdAt || b.joinedAt) - getTimestampMs(a.createdAt || a.joinedAt));

    if (!list.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-slate-400 text-xs">No customers match your filter.</td></tr>`;
        return;
    }

    tbody.innerHTML = list
        .map((user) => {
            const name = resolveCustomerName(user);
            const email = user.email || "-";
            const role = String(user.role || "user").toLowerCase();
            const status = String(user.status || "active").toLowerCase();
            const isBlocked = status === "blocked";
            const joinedDate = formatDateShort(user.createdAt || user.joinedAt);
            const stats = getCustomerOrderStats(user);

            return `
        <tr class="hover:bg-slate-50/70 transition align-middle">
          <td class="py-4 px-5">
            <div class="flex items-center gap-3 min-w-[210px]">
              <div class="w-10 h-10 rounded-xl bg-orange-50 text-brand-600 font-extrabold text-xs flex items-center justify-center shrink-0 border border-orange-200/70">
                ${escapeHtml(getInitials(name, email))}
              </div>
              <div class="min-w-0">
                <p class="font-bold text-slate-900 text-sm truncate">${escapeHtml(name)}</p>
                <p class="text-xs text-slate-500 truncate">${escapeHtml(email)}</p>
              </div>
            </div>
          </td>

          <td class="py-4 px-4 whitespace-nowrap">
            <span class="inline-block px-2.5 py-1 rounded-full text-xs font-bold ${role === "admin"
                    ? "bg-purple-50 text-purple-700 border border-purple-200/70"
                    : "bg-slate-100 text-slate-700"
                }">${escapeHtml(role)}</span>
          </td>

          <td class="py-4 px-4 text-xs text-slate-500 whitespace-nowrap">${escapeHtml(joinedDate)}</td>

          <td class="py-4 px-4 whitespace-nowrap tabular-nums">
            <p class="text-sm font-extrabold text-slate-900">${formatPrice(stats.totalSpend)}</p>
            <p class="text-xs text-slate-500">${stats.orderCount} ${stats.orderCount === 1 ? "order" : "orders"}</p>
          </td>

          <td class="py-4 px-4 whitespace-nowrap">
            <span class="inline-block px-2.5 py-1 rounded-full text-xs font-bold ${isBlocked
                    ? "bg-rose-50 text-rose-600 border border-rose-200/70"
                    : "bg-emerald-50 text-emerald-700 border border-emerald-200/70"
                }">${isBlocked ? "Blocked" : "Active"}</span>
          </td>

          <td class="py-4 px-5 text-right whitespace-nowrap">
            <div class="inline-flex items-center gap-1.5">
              <button type="button" onclick="openCustomerModal('${escapeHtml(user.id)}')"
                class="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-brand-500 text-slate-700 hover:text-white transition cursor-pointer">
                Details
              </button>
              <button type="button" onclick="toggleCustomerStatus('${escapeHtml(user.id)}', '${escapeHtml(status)}')"
                class="px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${isBlocked
                    ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                    : "bg-rose-50 hover:bg-rose-100 text-rose-600"
                }">
                ${isBlocked ? "Unblock" : "Block"}
              </button>
            </div>
          </td>
        </tr>
      `;
        })
        .join("");
}

window.toggleCustomerStatus = async function toggleCustomerStatus(userId, currentStatus) {
    const nextStatus = currentStatus === "blocked" ? "active" : "blocked";
    try {
        await updateDoc(doc(db, "users", userId), { status: nextStatus });
        showToast(`Account marked as ${nextStatus}`);
    } catch (err) {
        showToast("Status update failed: " + err.message, true);
    }
};

function setCustomerModalOpen(open) {
    const modal = document.getElementById("customer-detail-modal");
    if (!modal) return;
    modal.classList.toggle("hidden", !open);
    modal.classList.toggle("flex", open);
}

window.openCustomerModal = function openCustomerModal(userId) {
    const user = allCustomers.find((u) => u.id === userId);
    if (!user) return;

    const name = resolveCustomerName(user);
    const stats = getCustomerOrderStats(user);
    document.getElementById("customer-modal-name").textContent = name;

    const ordersHtml = stats.orders.length
        ? stats.orders
            .map(
                (o) => `
            <div class="flex items-center justify-between py-2.5 border-b border-slate-100 last:border-none text-xs">
              <div>
                <p class="font-bold text-slate-900">#${escapeHtml(o.orderNumber || o.id.slice(0, 6).toUpperCase())}</p>
                <p class="text-slate-400">${escapeHtml(formatDateShort(o.orderDate))} &bull; ${escapeHtml(o.status || "Pending")}</p>
              </div>
              <p class="font-extrabold text-slate-900 tabular-nums">${formatPrice(o.totalAmount)}</p>
            </div>
          `
            )
            .join("")
        : `<p class="py-4 text-xs text-slate-400">No orders found for this customer.</p>`;

    document.getElementById("customer-modal-body").innerHTML = `
    <div class="bg-slate-50 rounded-xl p-4 border border-slate-200/70 space-y-1.5 text-xs">
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">Name:</span><span class="font-bold text-slate-900">${escapeHtml(name)}</span></div>
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">Email:</span><span class="font-bold text-slate-900">${escapeHtml(user.email || "-")}</span></div>
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">Role:</span><span class="font-bold text-slate-800">${escapeHtml(user.role || "user")}</span></div>
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">Joined:</span><span class="font-bold text-slate-800">${escapeHtml(formatDateShort(user.createdAt || user.joinedAt))}</span></div>
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">Status:</span><span class="font-bold text-brand-600">${escapeHtml(user.status || "active")}</span></div>
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">Total Spend:</span><span class="font-extrabold text-slate-900 tabular-nums">${formatPrice(stats.totalSpend)} (${stats.orderCount} orders)</span></div>
    </div>

    <div>
      <p class="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">Past Orders</p>
      <div class="bg-white rounded-xl border border-slate-200/70 px-4">
        ${ordersHtml}
      </div>
    </div>
  `;

    setCustomerModalOpen(true);
};

// FIRESTORE REALTIME LISTENERS
function listenCustomersAndBadges() {
    onSnapshot(
        collection(db, "users"),
        (snap) => {
            allCustomers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            renderCustomersTable();
            hideCustomersLoader();
        },
        (err) => {
            hideCustomersLoader();
            showToast("Users sync error: " + err.message, true);
        }
    );

    onSnapshot(collection(db, "orders"), (snap) => {
        allOrders = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const badge = document.getElementById("badge-orders-count");
        if (badge) badge.textContent = snap.size;
        renderCustomersTable();
    });

    onSnapshot(collection(db, "messages"), (snap) => {
        let open = 0;
        snap.forEach((d) => {
            if (!d.data().resolved) open += 1;
        });
        const badge = document.getElementById("badge-messages-count");
        if (badge) badge.textContent = open;
        document.getElementById("header-alert-dot")?.classList.toggle("hidden", open === 0);
    });
}

// EVENT LISTENERS, URL QUERY & AUTH GUARD
async function performAdminLogout() {
    try {
        await signOut(auth);
        window.location.href = "../../auth/auth.html";
    } catch (err) {
        showToast("Logout failed: " + err.message, true);
    }
}

document.getElementById("customers-search-input")?.addEventListener("input", renderCustomersTable);
document.getElementById("customers-role-filter")?.addEventListener("change", renderCustomersTable);
document.getElementById("customers-status-filter")?.addEventListener("change", renderCustomersTable);

function syncSearch(val) {
    switchCustomersView(false);
    const inp = document.getElementById("customers-search-input");
    if (inp) {
        inp.value = val;
        renderCustomersTable();
    }
}
document.getElementById("top-quick-search")?.addEventListener("input", (e) => syncSearch(e.target.value));
document.getElementById("mobile-quick-search")?.addEventListener("input", (e) => syncSearch(e.target.value));

// Customer Detail Modal Controls
document.getElementById("close-customer-modal-btn")?.addEventListener("click", () => setCustomerModalOpen(false));
document.getElementById("done-customer-modal-btn")?.addEventListener("click", () => setCustomerModalOpen(false));

// Desktop & Mobile Sidebar Controls
document.getElementById("desktop-collapse-sidebar-btn")?.addEventListener("click", () => setDesktopSidebarCollapsed(true, true));
document.getElementById("desktop-expand-sidebar-btn")?.addEventListener("click", () => setDesktopSidebarCollapsed(false, true));
document.getElementById("open-mobile-drawer-btn")?.addEventListener("click", () => setDrawer(true));
document.getElementById("close-mobile-drawer-btn")?.addEventListener("click", () => setDrawer(false));
document.getElementById("mobile-drawer-backdrop")?.addEventListener("click", () => setDrawer(false));

// Profile Dropdown & Logout
document.getElementById("admin-profile-menu-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleProfileDropdown();
});
document.getElementById("profile-option-settings-btn")?.addEventListener("click", () => {
    toggleProfileDropdown(false);
    switchCustomersView(true);
});
document.getElementById("profile-option-logout-btn")?.addEventListener("click", () => {
    toggleProfileDropdown(false);
    performAdminLogout();
});
document.getElementById("admin-logout-btn")?.addEventListener("click", performAdminLogout);

// Setting View Navigation & Save
document.getElementById("setting-breadcrumb-customers-btn")?.addEventListener("click", () => switchCustomersView(false));
document.getElementById("setting-back-customers-btn")?.addEventListener("click", () => switchCustomersView(false));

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

// Theme Customizer Drawer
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

// Apply Search Param If Present
function applyUrlQueryFilter() {
    const q = new URLSearchParams(window.location.search).get("q");
    if (!q) return;
    const topInput = document.getElementById("top-quick-search");
    if (topInput) topInput.value = q;
    syncSearch(q);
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

        listenCustomersAndBadges();
        applyUrlQueryFilter();
    } catch (err) {
        document.getElementById("admin-loader")?.classList.add("hidden");
        showToast("Auth error: " + err.message, true);
    }
});
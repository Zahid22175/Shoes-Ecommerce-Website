// FIREBASE IMPORTS & ORDERS STATE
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

const FALLBACK_SHOE_IMAGE =
  "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=300&q=80";

let allOrders = [];
let allProducts = [];
let selectedOrderStatus = "All";
let currentInvoiceOrder = null;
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

function formatOrderDate(rawDate) {
  if (!rawDate) return "-";
  if (typeof rawDate?.toDate === "function") {
    return rawDate.toDate().toISOString().slice(0, 10);
  }
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return String(rawDate).slice(0, 10);
  return parsed.toISOString().slice(0, 10);
}

function formatOrderCode(order) {
  if (order.orderNumber) return String(order.orderNumber);
  if (order.orderId) return String(order.orderId);
  return `ORD-${String(order.id || "").slice(0, 5).toUpperCase()}`;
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

function hideOrdersLoader() {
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

function switchOrdersView(showSettings) {
  const ordersView = document.getElementById("orders-main-view");
  const settingView = document.getElementById("setting-section");
  const titleEl = document.getElementById("admin-page-title");

  ordersView?.classList.toggle("hidden", showSettings);
  settingView?.classList.toggle("hidden", !showSettings);
  if (titleEl) titleEl.textContent = showSettings ? "Setting" : "Customer Orders";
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

// ORDER ITEMS, IMAGE RESOLUTION & CUSTOMER EXTRACTORS
function normalizeAdminOrderImageUrl(rawUrl = "") {
  const value = String(rawUrl || "").trim();
  if (!value) return "";
  if (/^(https?:\/\/|data:|blob:)/i.test(value)) return value;
  return `../../${value.replace(/^(\.\.\/|\.\/|\/)+/, "")}`;
}

function resolveShoeImage(item, fallbackOrder = {}) {
  const directImg =
    item?.imageUrl ||
    item?.image ||
    item?.img ||
    item?.thumbnail ||
    fallbackOrder?.imageUrl ||
    fallbackOrder?.image ||
    "";
  if (directImg) return normalizeAdminOrderImageUrl(directImg);

  const pid = item?.productId || item?.id || fallbackOrder?.productId || "";
  if (pid) {
    const byId = allProducts.find((p) => p.id === pid);
    if (byId?.imageUrl) return normalizeAdminOrderImageUrl(byId.imageUrl);
  }

  const itemName = String(
    item?.name || item?.title || item?.shoeName || fallbackOrder?.shoeName || fallbackOrder?.productName || ""
  )
    .toLowerCase()
    .trim();

  if (itemName) {
    const byName = allProducts.find((p) => String(p.name || "").toLowerCase().trim() === itemName);
    if (byName?.imageUrl) return normalizeAdminOrderImageUrl(byName.imageUrl);
  }

  return "";
}

function getNormalizedOrderItems(order) {
  const rawItems = Array.isArray(order.items) ? order.items : [];
  if (rawItems.length) {
    return rawItems.map((item) => ({
      title: item.name || item.title || item.shoeName || "Shoe Item",
      qty: Number(item.quantity || item.qty || 1),
      size: item.size ? String(item.size).replace(/^(uk|eu|us)\s*/i, "").trim() : "",
      color: item.color ? String(item.color).trim() : "",
      imageUrl: resolveShoeImage(item, order)
    }));
  }

  return [
    {
      title: order.shoeName || order.productName || "STRIDE Order",
      qty: Number(order.quantity || 1),
      size: order.size ? String(order.size).replace(/^(uk|eu|us)\s*/i, "").trim() : "",
      color: order.color ? String(order.color).trim() : "",
      imageUrl: resolveShoeImage({}, order)
    }
  ];
}

function getOrderItemsSummary(order) {
  return getNormalizedOrderItems(order)
    .map((item) => {
      const meta = [item.size ? `Size ${item.size}` : "", item.color].filter(Boolean).join(" • ");
      return `${item.title} ×${item.qty}${meta ? ` (${meta})` : ""}`;
    })
    .join(" | ");
}

function renderOrderShoeImagesCell(order) {
  const items = getNormalizedOrderItems(order);

  const cardsHtml = items
    .map((item) => {
      if (item.imageUrl) {
        return `
          <div class="relative shrink-0 w-12 h-12 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 shadow-2xs" title="${escapeHtml(item.title)}">
            <img src="${escapeHtml(item.imageUrl)}"
                 alt="${escapeHtml(item.title)}"
                 onerror="this.onerror=null;this.src='${FALLBACK_SHOE_IMAGE}';"
                 class="w-full h-full object-cover" />
            ${item.qty > 1
            ? `<span class="absolute bottom-0.5 right-0.5 px-1.5 py-0.5 rounded-md bg-slate-900/85 text-white text-[10px] font-extrabold leading-none">×${item.qty}</span>`
            : ""
          }
          </div>
        `;
      }
      return `
        <div class="shrink-0 w-12 h-12 rounded-xl bg-slate-100 border border-slate-200/80 text-slate-400 flex items-center justify-center" title="${escapeHtml(item.title)}">
          <i class="fa-solid fa-shoe-prints text-sm"></i>
        </div>
      `;
    })
    .join("");

  return `<div class="order-images-strip flex items-center gap-2 max-w-[165px] overflow-x-auto pb-1">${cardsHtml}</div>`;
}

function renderOrderShoeDetailsCell(order) {
  const items = getNormalizedOrderItems(order);

  return `
    <div class="space-y-2.5 min-w-[210px] max-w-xs">
      ${items
      .map((item) => {
        const sizeBadge = item.size
          ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-extrabold bg-brand-50 text-brand-700 border border-brand-200/90">
                 <i class="fa-solid fa-ruler-horizontal text-[10px] text-brand-500"></i>
                 <span>Size ${escapeHtml(item.size)}</span>
               </span>`
          : "";

        const colorBadge = item.color
          ? `<span class="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200/70">
                 ${escapeHtml(item.color)}
               </span>`
          : "";

        return `
            <div>
              <p class="font-bold text-slate-900 text-xs sm:text-sm leading-snug">${escapeHtml(item.title)}</p>
              <div class="flex flex-wrap items-center gap-1.5 mt-1">
                <span class="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-extrabold bg-slate-900 text-white tabular-nums">
                  ×${item.qty}
                </span>
                ${sizeBadge}
                ${colorBadge}
              </div>
            </div>
          `;
      })
      .join("")}
    </div>
  `;
}

function getOrderCustomerName(order) {
  return (
    order.customerName ||
    order.fullName ||
    order.shippingAddress?.fullName ||
    order.customer?.name ||
    "Guest Customer"
  );
}

function getOrderCustomerContact(order) {
  return (
    order.customerPhone ||
    order.phone ||
    order.shippingAddress?.phone ||
    order.customerEmail ||
    order.email ||
    "-"
  );
}

// KPI CARDS, ORDERS TABLE & STATUS UPDATES
function updateOrderKpis() {
  const activeOrders = allOrders.filter((o) => String(o.status || "").toLowerCase() !== "cancelled");
  const netRevenue = activeOrders.reduce((sum, o) => sum + Number(o.totalAmount || o.total || 0), 0);

  const pendingDispatch = allOrders.filter((o) => {
    const st = String(o.status || "Pending").toLowerCase();
    return st === "pending" || st === "processing";
  }).length;

  const lowStockCount = allProducts.filter((p) => {
    const stock = Number(p.stock ?? p.quantity ?? 0);
    return stock > 0 && stock <= 5;
  }).length;

  const revEl = document.getElementById("kpi-net-revenue");
  const totEl = document.getElementById("kpi-total-orders");
  const penEl = document.getElementById("kpi-pending-dispatch");
  const catEl = document.getElementById("kpi-shoe-catalog");
  const lowEl = document.getElementById("kpi-low-stock-badge");

  if (revEl) revEl.textContent = formatPrice(netRevenue);
  if (totEl) totEl.textContent = allOrders.length;
  if (penEl) penEl.textContent = pendingDispatch;
  if (catEl) catEl.textContent = allProducts.length;
  if (lowEl) lowEl.textContent = `${lowStockCount} Low Stock`;
}

function renderOrdersTable() {
  const tbody = document.getElementById("orders-table-tbody");
  if (!tbody) return;

  const search = (document.getElementById("orders-search-input")?.value || "").toLowerCase().trim();

  const filtered = allOrders.filter((order) => {
    const status = String(order.status || "Pending");
    const matchStatus =
      selectedOrderStatus === "All" || status.toLowerCase() === selectedOrderStatus.toLowerCase();

    const code = formatOrderCode(order).toLowerCase();
    const customer = getOrderCustomerName(order).toLowerCase();
    const contact = getOrderCustomerContact(order).toLowerCase();
    const itemsText = getOrderItemsSummary(order).toLowerCase();

    const matchSearch =
      !search ||
      code.includes(search) ||
      customer.includes(search) ||
      contact.includes(search) ||
      itemsText.includes(search);

    return matchStatus && matchSearch;
  });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-10 text-center text-slate-400 text-xs">No matching orders found.</td></tr>`;
    return;
  }

  const statuses = ["Pending", "Shipped", "Delivered", "Cancelled"];

  tbody.innerHTML = filtered
    .map((order) => {
      const code = formatOrderCode(order);
      const dateStr = formatOrderDate(order.orderDate || order.createdAt);
      const customerName = getOrderCustomerName(order);
      const customerContact = getOrderCustomerContact(order);
      const shoeImagesHtml = renderOrderShoeImagesCell(order);
      const shoeDetailsHtml = renderOrderShoeDetailsCell(order);
      const total = Number(order.totalAmount ?? order.total ?? 0);
      const currentStatus = String(order.status || "Pending");

      const statusOptions = statuses
        .map(
          (st) =>
            `<option value="${escapeHtml(st)}" ${st.toLowerCase() === currentStatus.toLowerCase() ? "selected" : ""
            }>${escapeHtml(st)}</option>`
        )
        .join("");

      const statusToneClass =
        currentStatus.toLowerCase() === "delivered"
          ? "border-emerald-300 bg-emerald-50/70 text-emerald-800"
          : currentStatus.toLowerCase() === "cancelled"
            ? "border-rose-300 bg-rose-50/70 text-rose-700"
            : currentStatus.toLowerCase() === "shipped"
              ? "border-sky-300 bg-sky-50/70 text-sky-800"
              : "border-slate-200 bg-white text-slate-800";

      return `
        <tr class="hover:bg-slate-50/70 transition align-middle">
          <td class="py-4 px-5 whitespace-nowrap">
            <p class="font-extrabold text-slate-900 text-sm">${escapeHtml(code)}</p>
            <p class="text-xs text-slate-400 mt-0.5 tabular-nums">${escapeHtml(dateStr)}</p>
          </td>

          <td class="py-4 px-4 whitespace-nowrap">
            <p class="font-bold text-slate-900 text-sm">${escapeHtml(customerName)}</p>
            <p class="text-xs text-slate-500 mt-0.5">${escapeHtml(customerContact)}</p>
          </td>

          <td class="py-4 px-4">${shoeImagesHtml}</td>
          <td class="py-4 px-4">${shoeDetailsHtml}</td>

          <td class="py-4 px-4 whitespace-nowrap tabular-nums">
            <p class="font-extrabold text-slate-900 text-sm">${formatPrice(total)}</p>
          </td>

          <td class="py-4 px-4 whitespace-nowrap">
            <select onchange="updateOrderStatus('${escapeHtml(order.id)}', this.value)"
              class="border rounded-xl px-3 py-1.5 text-xs font-bold focus:outline-none focus:border-brand-500 cursor-pointer ${statusToneClass}">
              ${statusOptions}
            </select>
          </td>

          <td class="py-4 px-5 text-right whitespace-nowrap">
            <button type="button" onclick="openOrderInvoiceModal('${escapeHtml(order.id)}')"
              class="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-2xs transition cursor-pointer">
              Invoice
            </button>
          </td>
        </tr>
      `;
    })
    .join("");
}

window.updateOrderStatus = async function updateOrderStatus(orderId, newStatus) {
  try {
    await updateDoc(doc(db, "orders", orderId), { status: newStatus });
    showToast(`Order marked as ${newStatus}`);
  } catch (err) {
    showToast("Status update failed: " + err.message, true);
  }
};

// INVOICE MODAL & PDF DOWNLOAD (JSPDF)
function setInvoiceModalOpen(open) {
  const modal = document.getElementById("order-invoice-modal");
  if (!modal) return;
  modal.classList.toggle("hidden", !open);
  modal.classList.toggle("flex", open);
}

window.openOrderInvoiceModal = function openOrderInvoiceModal(orderId) {
  const order = allOrders.find((o) => o.id === orderId);
  if (!order) return;

  currentInvoiceOrder = order;
  const code = formatOrderCode(order);
  const dateStr = formatOrderDate(order.orderDate || order.createdAt);
  const customerName = getOrderCustomerName(order);
  const contact = getOrderCustomerContact(order);
  const total = Number(order.totalAmount ?? order.total ?? 0);
  const items = Array.isArray(order.items) ? order.items : [];

  document.getElementById("invoice-modal-title").textContent = `Invoice #${code}`;

  const itemsRowsHtml = items.length
    ? items
      .map((item) => {
        const name = item.name || item.title || item.shoeName || "Shoe Item";
        const qty = Number(item.quantity || item.qty || 1);
        const price = Number(item.price || item.unitPrice || 0);
        const imgUrl = resolveShoeImage(item, order);
        const metaText =
          [item.size ? `Size ${item.size}` : "", item.color || ""].filter(Boolean).join(" • ") || "Standard";

        return `
            <div class="flex items-center justify-between gap-3 py-2.5 border-b border-slate-100 last:border-none text-xs">
              <div class="flex items-center gap-2.5 min-w-0">
                ${imgUrl
            ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(name)}" onerror="this.onerror=null;this.src='${FALLBACK_SHOE_IMAGE}';" class="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0" />`
            : ""
          }
                <div class="min-w-0">
                  <p class="font-bold text-slate-900 truncate">${escapeHtml(name)} ×${qty}</p>
                  <p class="text-brand-600 font-semibold">${escapeHtml(metaText)}</p>
                </div>
              </div>
              <p class="font-bold text-slate-900 tabular-nums shrink-0">${formatPrice(price * qty || total)}</p>
            </div>
          `;
      })
      .join("")
    : `<p class="py-2 text-xs font-semibold text-slate-700">${escapeHtml(getOrderItemsSummary(order))}</p>`;

  document.getElementById("invoice-modal-body").innerHTML = `
    <div class="bg-slate-50 rounded-xl p-4 border border-slate-200/70 space-y-1.5 text-xs">
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">Order Code:</span><span class="font-extrabold text-slate-900">${escapeHtml(code)}</span></div>
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">Order Date:</span><span class="font-bold text-slate-800">${escapeHtml(dateStr)}</span></div>
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">Customer:</span><span class="font-bold text-slate-900">${escapeHtml(customerName)}</span></div>
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">Contact:</span><span class="font-bold text-slate-800">${escapeHtml(contact)}</span></div>
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">Status:</span><span class="font-bold text-brand-600">${escapeHtml(order.status || "Pending")}</span></div>
    </div>

    <div>
      <p class="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">Items Breakdown</p>
      <div class="bg-white rounded-xl border border-slate-200/70 px-4">
        ${itemsRowsHtml}
      </div>
    </div>

    <div class="flex items-center justify-between pt-2 text-sm">
      <span class="font-bold text-slate-600">Grand Total</span>
      <span class="text-lg font-black text-slate-900 tabular-nums">${formatPrice(total)}</span>
    </div>
  `;

  setInvoiceModalOpen(true);
};

function downloadOrderInvoicePdf(order) {
  if (!order) return;
  const jsPDF = window.jspdf?.jsPDF;
  if (!jsPDF) {
    showToast("PDF library failed to load.", true);
    return;
  }

  const docPdf = new jsPDF();
  const code = formatOrderCode(order);

  docPdf.setFontSize(18);
  docPdf.text("STRIDE - Official Order Invoice", 14, 20);

  docPdf.setFontSize(11);
  docPdf.text(`Invoice / Order ID: ${code}`, 14, 34);
  docPdf.text(`Date: ${formatOrderDate(order.orderDate || order.createdAt)}`, 14, 42);
  docPdf.text(`Customer: ${getOrderCustomerName(order)}`, 14, 50);
  docPdf.text(`Contact: ${getOrderCustomerContact(order)}`, 14, 58);
  docPdf.text(`Status: ${order.status || "Pending"}`, 14, 66);
  docPdf.text(`Items: ${getOrderItemsSummary(order)}`, 14, 76, { maxWidth: 180 });

  docPdf.setFontSize(13);
  docPdf.text(`Total Amount: ${formatPrice(order.totalAmount ?? order.total ?? 0)}`, 14, 96);

  docPdf.save(`${code}-invoice.pdf`);
  showToast(`Downloaded ${code}-invoice.pdf`);
}

// FIRESTORE REALTIME LISTENERS
function listenOrdersPageData() {
  onSnapshot(
    collection(db, "orders"),
    (snap) => {
      allOrders = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          const da = new Date(a.orderDate || a.createdAt || 0).getTime();
          const dbTime = new Date(b.orderDate || b.createdAt || 0).getTime();
          return dbTime - da;
        });

      const badge = document.getElementById("badge-orders-count");
      if (badge) badge.textContent = snap.size;

      updateOrderKpis();
      renderOrdersTable();
      hideOrdersLoader();
    },
    (err) => {
      hideOrdersLoader();
      showToast("Orders sync error: " + err.message, true);
    }
  );

  onSnapshot(collection(db, "products"), (snap) => {
    allProducts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    updateOrderKpis();
    renderOrdersTable();
  });

  onSnapshot(collection(db, "messages"), (snap) => {
    let unread = 0;
    snap.forEach((d) => {
      if (!d.data().resolved) unread += 1;
    });
    const badge = document.getElementById("badge-messages-count");
    if (badge) badge.textContent = unread;
    document.getElementById("header-alert-dot")?.classList.toggle("hidden", unread === 0);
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

document.querySelectorAll(".order-filter-pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    selectedOrderStatus = pill.dataset.orderStatus || "All";
    document.querySelectorAll(".order-filter-pill").forEach((p) => {
      const active = p === pill;
      p.classList.toggle("bg-brand-500", active);
      p.classList.toggle("text-white", active);
      p.classList.toggle("font-bold", active);
      p.classList.toggle("shadow-xs", active);
      p.classList.toggle("text-slate-600", !active);
      p.classList.toggle("font-semibold", !active);
    });
    renderOrdersTable();
  });
});

document.getElementById("orders-search-input")?.addEventListener("input", renderOrdersTable);

function handleTopSearch(val) {
  switchOrdersView(false);
  const inp = document.getElementById("orders-search-input");
  if (inp) {
    inp.value = val;
    renderOrdersTable();
  }
}
document.getElementById("global-header-search")?.addEventListener("input", (e) => handleTopSearch(e.target.value));
document.getElementById("mobile-header-search")?.addEventListener("input", (e) => handleTopSearch(e.target.value));

// Invoice Modal Controls
document.getElementById("close-invoice-modal-btn")?.addEventListener("click", () => setInvoiceModalOpen(false));
document.getElementById("done-invoice-modal-btn")?.addEventListener("click", () => setInvoiceModalOpen(false));
document.getElementById("download-invoice-pdf-btn")?.addEventListener("click", () => {
  downloadOrderInvoicePdf(currentInvoiceOrder);
});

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
  switchOrdersView(true);
});
document.getElementById("profile-option-logout-btn")?.addEventListener("click", () => {
  toggleProfileDropdown(false);
  performAdminLogout();
});
document.getElementById("admin-logout-btn")?.addEventListener("click", performAdminLogout);

// Setting View Navigation & Save
document.getElementById("setting-breadcrumb-orders-btn")?.addEventListener("click", () => switchOrdersView(false));
document.getElementById("setting-back-orders-btn")?.addEventListener("click", () => switchOrdersView(false));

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

// Apply Search Param If Present
function applyUrlQueryFilter() {
  const q = new URLSearchParams(window.location.search).get("q");
  if (!q) return;
  const topInput = document.getElementById("global-header-search");
  if (topInput) topInput.value = q;
  handleTopSearch(q);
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

    listenOrdersPageData();
    applyUrlQueryFilter();
  } catch (err) {
    document.getElementById("admin-loader")?.classList.add("hidden");
    showToast("Auth check failed: " + err.message, true);
  }
});
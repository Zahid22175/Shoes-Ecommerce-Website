/* =========================================================
   1. FIREBASE IMPORTS & GLOBAL STATE
   ========================================================= */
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

// Coupons, active filter aur toast timer state
let allCoupons = [];
let activeFilter = "All";
let toastTimer = null;

// Theme customizer storage key aur default preferences
const THEME_STORAGE_KEY = "stride_admin_theme_prefs_v2";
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

// localStorage se saved theme settings load karna
function loadSavedPreferences() {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

// Theme settings ko localStorage mein save karna (refresh persistence ke liye)
function saveThemePreferences(prefs) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

let themePrefs = loadSavedPreferences();

/* =========================================================
   2. HELPER FUNCTIONS (Color Math, Escape, Format & Layout)
   ========================================================= */

// Hex color ko RGB object mein convert karna
function hexToRgb(hex) {
  const clean = String(hex || "").replace("#", "");
  if (clean.length !== 6) return { r: 249, g: 115, b: 22 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

// Hex color ki brightness adjust karna
function adjustHexBrightness(hex, amount) {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (v) => Math.max(0, Math.min(255, v + amount));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

// Luminance ke zariye check karna ke surface dark hai ya light
function isColorDark(hex) {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.55;
}

// Primary accent color ko CSS variables par apply karna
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

// XSS se bachne ke liye HTML strings escape karna
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Currency amount ko USD format mein convert karna
function formatPrice(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

// Check karna ke coupon expiry date guzar chuki hai ya nahi
function isCouponExpired(coupon) {
  if (!coupon.expiryDate) return false;
  const today = new Date().toISOString().slice(0, 10);
  return String(coupon.expiryDate) < today;
}

// Check karna ke coupon active aur usable hai ya nahi
function isCouponUsable(coupon) {
  return coupon.active !== false && !isCouponExpired(coupon);
}

// Toast notification show karna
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

// Coupons loader hide karke main content show karna
function hideCouponsLoader() {
  document.getElementById("admin-loader")?.classList.add("hidden");
  document.getElementById("admin-main")?.classList.remove("hidden");
}

// Mobile sidebar drawer open/close karna
function setMobileDrawer(open) {
  document.getElementById("sidebar")?.classList.toggle("-translate-x-full", !open);
  document.getElementById("mobile-drawer-backdrop")?.classList.toggle("hidden", !open);
}

// Desktop sidebar collapse (<) / expand (>) aur top quick pills toggle
function setDesktopSidebarCollapsed(collapsed) {
  const sidebar = document.getElementById("sidebar");
  const expandBtn = document.getElementById("desktop-expand-sidebar-btn");
  const quickPills = document.getElementById("header-quick-pills");

  if (sidebar) {
    sidebar.classList.toggle("lg-collapsed-completely", collapsed);
  }
  if (expandBtn) {
    expandBtn.classList.toggle("lg:flex", collapsed);
    expandBtn.classList.toggle("hidden", !collapsed);
  }
  if (quickPills) {
    quickPills.classList.toggle("lg:flex", collapsed);
    quickPills.classList.toggle("hidden", !collapsed);
  }
}

// Admin profile dropdown (Zahid Hussain) open/close karna
function toggleProfileDropdown(forceState = null) {
  const dropdown = document.getElementById("admin-profile-dropdown");
  const trigger = document.getElementById("admin-profile-menu-btn");
  if (!dropdown) return;
  const shouldOpen = typeof forceState === "boolean" ? forceState : dropdown.classList.contains("hidden");
  dropdown.classList.toggle("hidden", !shouldOpen);
  trigger?.setAttribute("aria-expanded", String(shouldOpen));
}

// Right Theme & Layout Customizer Drawer open/close karna
function toggleCustomizerDrawer(open) {
  const drawer = document.getElementById("customizer-drawer");
  const backdrop = document.getElementById("customizer-backdrop");
  if (open) {
    backdrop?.classList.remove("hidden");
    drawer?.classList.remove("translate-x-full");
  } else {
    drawer?.classList.add("translate-x-full");
    backdrop?.classList.add("hidden");
  }
}

// Coupons view aur Setting page view ke darmiyan switch karna
function switchCouponsView(showSettings) {
  const couponsView = document.getElementById("coupons-main-view");
  const settingView = document.getElementById("setting-section");
  const titleEl = document.getElementById("admin-page-title");

  if (showSettings) {
    couponsView?.classList.add("hidden");
    settingView?.classList.remove("hidden");
    if (titleEl) titleEl.textContent = "Setting";
  } else {
    settingView?.classList.add("hidden");
    couponsView?.classList.remove("hidden");
    if (titleEl) titleEl.textContent = "Promo Codes & Discounts";
  }
}

// Icon Default mode mein hover labels ki position set karna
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

// Tamam theme colors, text contrast aur layout preferences UI par apply karna
function applyThemePreferences() {
  applyPrimaryPalette(themePrefs.primaryColor || "#f97316");

  // Theme background & dark mode contrast
  const isDarkMode = themePrefs.colorMode === "Dark" || themePrefs.themeBgTone === "dark";
  document.body.classList.toggle("admin-dark-mode", isDarkMode);

  const adminMain = document.getElementById("admin-main");
  const adminLoader = document.getElementById("admin-loader");
  const activeCanvasBg =
    themePrefs.colorMode === "Dark" && themePrefs.themeBgTone !== "dark" ? "#0b1120" : themePrefs.themeBg;

  document.body.style.backgroundColor = activeCanvasBg;
  if (adminMain) adminMain.style.backgroundColor = activeCanvasBg;
  if (adminLoader) adminLoader.style.backgroundColor = activeCanvasBg;

  // Menu background & text contrast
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

  // Header background & text contrast
  const header = document.getElementById("admin-top-header");
  if (header) {
    const effectiveHeaderBg =
      themePrefs.colorMode === "Dark" && themePrefs.headerBg === "#ffffff" ? "#111827" : themePrefs.headerBg;
    const isDarkHeader = isColorDark(effectiveHeaderBg);
    header.style.backgroundColor = effectiveHeaderBg;
    header.classList.toggle("header-dark-surface", isDarkHeader);
    document.body.classList.toggle("admin-header-scrollable", themePrefs.headerPosition === "Scrollable");
  }

  // Full width vs Boxed layout
  const isBoxed = themePrefs.layoutWidth === "Boxed";
  document.body.classList.toggle("admin-boxed-layout", isBoxed);
  const mainContainer = document.getElementById("admin-main-container");
  const headerInner = document.getElementById("admin-header-inner");
  [mainContainer, headerInner].forEach((el) => {
    if (!el) return;
    el.classList.toggle("max-w-[1440px]", !isBoxed);
    el.classList.toggle("max-w-[1120px]", isBoxed);
  });

  // Fixed vs Scrollable menu position
  document.body.classList.toggle("admin-menu-scrollable", themePrefs.menuPosition === "Scrollable");

  // Theme Style pills active state sync karna
  document.querySelectorAll(".pref-pill-btn").forEach((btn) => {
    const group = btn.dataset.prefGroup;
    const val = btn.dataset.prefValue;
    const isSelected = themePrefs[group] === val;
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

  // Theme Colors swatches checkmarks sync karna
  document.querySelectorAll(".color-swatch-btn").forEach((swatch) => {
    const group = swatch.dataset.colorGroup;
    const val = swatch.dataset.colorValue?.toLowerCase();
    const current = String(themePrefs[group] || "").toLowerCase();
    const isSelected = current === val;
    const icon = swatch.querySelector("i");
    if (icon) icon.classList.toggle("hidden", !isSelected);
    swatch.classList.toggle("ring-2", isSelected);
    swatch.classList.toggle("ring-brand-500", isSelected);
    swatch.classList.toggle("ring-offset-2", isSelected);
  });

  // Custom color pickers ki values sync karna
  const primaryPicker = document.getElementById("custom-primary-color-input");
  const bgPicker = document.getElementById("custom-theme-bg-input");
  if (primaryPicker) primaryPicker.value = themePrefs.primaryColor;
  if (bgPicker) bgPicker.value = themePrefs.themeBg;
}

/* =========================================================
   3. SUMMARY KPI CARDS UPDATE
   ========================================================= */

// Total, active aur inactive/expired coupon counts update karna
function updateCouponStats() {
  const total = allCoupons.length;
  const active = allCoupons.filter((c) => isCouponUsable(c)).length;
  const inactive = total - active;

  const totalEl = document.getElementById("stat-total-coupons");
  const activeEl = document.getElementById("stat-active-coupons");
  const inactiveEl = document.getElementById("stat-inactive-coupons");

  if (totalEl) totalEl.textContent = total;
  if (activeEl) activeEl.textContent = active;
  if (inactiveEl) inactiveEl.textContent = inactive;
}

/* =========================================================
   4. PROMO CODES TABLE RENDERING
   ========================================================= */

// Filtered promo codes ko table mein render karna
function renderCouponsTable() {
  const tbody = document.getElementById("coupons-table-tbody");
  if (!tbody) return;

  const search = (document.getElementById("coupons-search-input")?.value || "").toLowerCase().trim();

  const filtered = allCoupons.filter((coupon) => {
    const usable = isCouponUsable(coupon);
    const matchFilter =
      activeFilter === "All" ||
      (activeFilter === "Active" && usable) ||
      (activeFilter === "Inactive" && !usable);

    const codeStr = String(coupon.code || "").toLowerCase();
    const descStr = String(coupon.description || "").toLowerCase();
    const matchSearch = !search || codeStr.includes(search) || descStr.includes(search);

    return matchFilter && matchSearch;
  });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-slate-400 text-xs">No promo codes found.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((coupon) => {
      const code = String(coupon.code || "").toUpperCase();
      const isPercent = String(coupon.discountType || "percent") === "percent";
      const discountLabel = isPercent
        ? `${Number(coupon.discountValue || 0)}% OFF`
        : `${formatPrice(coupon.discountValue)} OFF`;

      const minOrder = Number(coupon.minOrder || 0);
      const expired = isCouponExpired(coupon);
      const isActive = coupon.active !== false && !expired;

      const statusBadge = expired
        ? `<span class="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-600 border border-rose-200/70">Expired</span>`
        : isActive
          ? `<span class="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/70">Active</span>`
          : `<span class="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200/80">Paused</span>`;

      return `
           <tr class="hover:bg-slate-50/80 transition align-middle">
             <!-- Promo Code & Copy Button -->
             <td class="py-4 px-5 whitespace-nowrap">
               <div class="flex items-center gap-2">
                 <span class="px-3 py-1 rounded-lg bg-orange-50 border border-brand-200 text-brand-700 font-mono text-xs font-extrabold tracking-wider">
                   ${escapeHtml(code)}
                 </span>
                 <button type="button" onclick="copyPromoCode('${escapeHtml(code)}')"
                   class="p-1.5 rounded-lg text-slate-400 hover:text-brand-600 hover:bg-slate-100 transition cursor-pointer"
                   title="Copy Code">
                   <i class="fa-regular fa-copy text-xs"></i>
                 </button>
               </div>
               ${coupon.description
          ? `<p class="text-xs text-slate-500 mt-1">${escapeHtml(coupon.description)}</p>`
          : ""
        }
             </td>
   
             <!-- Discount Amount -->
             <td class="py-4 px-4 whitespace-nowrap font-extrabold text-slate-900 text-sm">
               ${escapeHtml(discountLabel)}
             </td>
   
             <!-- Minimum Order -->
             <td class="py-4 px-4 whitespace-nowrap text-xs font-semibold text-slate-600 tabular-nums">
               ${minOrder > 0 ? formatPrice(minOrder) : "No minimum"}
             </td>
   
             <!-- Expiry Date -->
             <td class="py-4 px-4 whitespace-nowrap text-xs font-semibold text-slate-600 tabular-nums">
               ${coupon.expiryDate ? escapeHtml(coupon.expiryDate) : "No expiry"}
             </td>
   
             <!-- Status -->
             <td class="py-4 px-4 whitespace-nowrap">
               ${statusBadge}
             </td>
   
             <!-- Actions -->
             <td class="py-4 px-5 text-right whitespace-nowrap">
               <div class="inline-flex items-center gap-1.5">
                 <button type="button" onclick="toggleCouponStatus('${escapeHtml(coupon.id)}', ${coupon.active === false})"
                   class="px-2.5 py-1 rounded-lg text-xs font-bold ${coupon.active === false
          ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
          : "bg-amber-50 text-amber-700 hover:bg-amber-100"
        } transition cursor-pointer">
                   ${coupon.active === false ? "Activate" : "Pause"}
                 </button>
                 <button type="button" onclick="openCouponModal('${escapeHtml(coupon.id)}')"
                   class="p-2 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-orange-50 transition cursor-pointer"
                   title="Edit">
                   <i class="fa-regular fa-pen-to-square text-sm"></i>
                 </button>
                 <button type="button" onclick="deleteCouponItem('${escapeHtml(coupon.id)}')"
                   class="p-2 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer"
                   title="Delete">
                   <i class="fa-regular fa-trash-can text-sm"></i>
                 </button>
               </div>
             </td>
           </tr>
         `;
    })
    .join("");
}

/* =========================================================
   5. CREATE, EDIT, TOGGLE, COPY & DELETE PROMO CODE
   ========================================================= */

// Create / Edit modal open ya close karna
function toggleCouponModal(open) {
  const modal = document.getElementById("coupon-form-modal");
  modal?.classList.toggle("hidden", !open);
  modal?.classList.toggle("flex", open);
}

// Create ya Edit mode mein coupon modal open karna
window.openCouponModal = function openCouponModal(couponId = null) {
  const form = document.getElementById("coupon-form");
  const titleEl = document.getElementById("coupon-modal-title");
  form?.reset();

  if (couponId) {
    const item = allCoupons.find((c) => c.id === couponId);
    if (!item) return;
    if (titleEl) titleEl.textContent = "Edit Promo Code";
    document.getElementById("coupon-edit-id").value = item.id;
    document.getElementById("coupon-code").value = item.code || "";
    document.getElementById("coupon-type").value = item.discountType || "percent";
    document.getElementById("coupon-value").value = Number(item.discountValue || 0);
    document.getElementById("coupon-min-order").value = item.minOrder ? Number(item.minOrder) : "";
    document.getElementById("coupon-expiry").value = item.expiryDate || "";
    document.getElementById("coupon-description").value = item.description || "";
    document.getElementById("coupon-active").checked = item.active !== false;
  } else {
    if (titleEl) titleEl.textContent = "Create Promo Code";
    document.getElementById("coupon-edit-id").value = "";
    document.getElementById("coupon-active").checked = true;
  }

  toggleCouponModal(true);
};

// Promo code clipboard par copy karna
window.copyPromoCode = async function copyPromoCode(code) {
  try {
    await navigator.clipboard.writeText(code);
    showToast(`Copied "${code}" to clipboard`);
  } catch {
    showToast(`Promo Code: ${code}`);
  }
};

// Coupon active/paused status toggle karna
window.toggleCouponStatus = async function toggleCouponStatus(couponId, nextActive) {
  try {
    await updateDoc(doc(db, "coupons", couponId), { active: Boolean(nextActive) });
    showToast(nextActive ? "Promo code activated" : "Promo code paused");
  } catch (err) {
    showToast("Status update failed: " + err.message, true);
  }
};

// Coupon Firestore se delete karna
window.deleteCouponItem = async function deleteCouponItem(couponId) {
  if (!confirm("Delete this promo code permanently?")) return;
  try {
    await deleteDoc(doc(db, "coupons", couponId));
    showToast("Promo code deleted");
  } catch (err) {
    showToast("Delete failed: " + err.message, true);
  }
};

// Coupon create ya update form submit handler
document.getElementById("coupon-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const editId = document.getElementById("coupon-edit-id")?.value.trim();
  const code = (document.getElementById("coupon-code")?.value || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!code) return showToast("Enter a valid promo code.", true);

  const payload = {
    code,
    discountType: document.getElementById("coupon-type")?.value || "percent",
    discountValue: Number(document.getElementById("coupon-value")?.value || 0),
    minOrder: Number(document.getElementById("coupon-min-order")?.value || 0),
    expiryDate: document.getElementById("coupon-expiry")?.value || "",
    description: document.getElementById("coupon-description")?.value.trim() || "",
    active: Boolean(document.getElementById("coupon-active")?.checked)
  };

  try {
    if (editId) {
      await updateDoc(doc(db, "coupons", editId), payload);
      showToast("Promo code updated");
    } else {
      await addDoc(collection(db, "coupons"), { ...payload, createdAt: new Date().toISOString() });
      showToast("New promo code created");
    }
    toggleCouponModal(false);
  } catch (err) {
    showToast("Save failed: " + err.message, true);
  }
});

/* =========================================================
   6. FIRESTORE REALTIME LISTENERS (coupons, orders & messages)
   ========================================================= */
function listenCouponsPageData() {
  // Coupons live sync & latest-first sorting
  onSnapshot(
    collection(db, "coupons"),
    (snap) => {
      allCoupons = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      allCoupons.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      updateCouponStats();
      renderCouponsTable();
      hideCouponsLoader();
    },
    (err) => {
      hideCouponsLoader();
      showToast("Coupons sync error: " + err.message, true);
    }
  );

  // Orders count badge live sync
  onSnapshot(collection(db, "orders"), (snap) => {
    const badge = document.getElementById("badge-orders-count");
    if (badge) badge.textContent = snap.size;
  });

  // Open messages count badge & alert dot live sync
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

/* =========================================================
   7. EVENT LISTENERS, DROPDOWN, CUSTOMIZER, LOGOUT & AUTH GUARD
   ========================================================= */

// Admin logout handler
async function performAdminLogout() {
  try {
    await signOut(auth);
    window.location.href = "../../auth/auth.html";
  } catch (err) {
    showToast("Logout failed: " + err.message, true);
  }
}

// Coupon modal open/close listeners
document.getElementById("open-add-coupon-modal-btn")?.addEventListener("click", () => window.openCouponModal());
document.getElementById("close-coupon-modal-btn")?.addEventListener("click", () => toggleCouponModal(false));
document.getElementById("cancel-coupon-modal-btn")?.addEventListener("click", () => toggleCouponModal(false));

// Filter pills listeners (All / Active / Inactive)
document.querySelectorAll(".coupon-filter-pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    activeFilter = pill.dataset.couponFilter || "All";
    document.querySelectorAll(".coupon-filter-pill").forEach((p) => {
      const active = p === pill;
      p.classList.toggle("bg-brand-500", active);
      p.classList.toggle("text-white", active);
      p.classList.toggle("font-bold", active);
      p.classList.toggle("shadow-xs", active);
      p.classList.toggle("text-slate-600", !active);
      p.classList.toggle("font-semibold", !active);
    });
    renderCouponsTable();
  });
});

// Search listeners
document.getElementById("coupons-search-input")?.addEventListener("input", renderCouponsTable);

function syncSearch(val) {
  switchCouponsView(false);
  const inp = document.getElementById("coupons-search-input");
  if (inp) {
    inp.value = val;
    renderCouponsTable();
  }
}
document.getElementById("global-header-search")?.addEventListener("input", (e) => syncSearch(e.target.value));
document.getElementById("mobile-header-search")?.addEventListener("input", (e) => syncSearch(e.target.value));

// Desktop sidebar collapse (<) & expand (>)
document.getElementById("desktop-collapse-sidebar-btn")?.addEventListener("click", () => {
  setDesktopSidebarCollapsed(true);
});
document.getElementById("desktop-expand-sidebar-btn")?.addEventListener("click", () => {
  setDesktopSidebarCollapsed(false);
});

// Mobile drawer listeners
document.getElementById("open-mobile-drawer-btn")?.addEventListener("click", () => setMobileDrawer(true));
document.getElementById("close-mobile-drawer-btn")?.addEventListener("click", () => setMobileDrawer(false));
document.getElementById("mobile-drawer-backdrop")?.addEventListener("click", () => setMobileDrawer(false));

// Profile dropdown (Zahid Hussain) -> Settings & Logout
document.getElementById("admin-profile-menu-btn")?.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleProfileDropdown();
});
document.getElementById("profile-option-settings-btn")?.addEventListener("click", () => {
  toggleProfileDropdown(false);
  switchCouponsView(true);
});
document.getElementById("profile-option-logout-btn")?.addEventListener("click", () => {
  toggleProfileDropdown(false);
  performAdminLogout();
});
document.getElementById("admin-logout-btn")?.addEventListener("click", performAdminLogout);

// Setting view breadcrumb & back button
document.getElementById("setting-breadcrumb-coupons-btn")?.addEventListener("click", () => switchCouponsView(false));
document.getElementById("setting-back-coupons-btn")?.addEventListener("click", () => switchCouponsView(false));

// General information form save handler
document.getElementById("general-settings-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const firstName = (document.getElementById("setting-first-name")?.value || "").trim() || "Zahid";
  const lastName = (document.getElementById("setting-last-name")?.value || "").trim() || "Hussain";
  const address = (document.getElementById("setting-address")?.value || "").trim();
  const contact = (document.getElementById("setting-contact")?.value || "").trim();
  const email = (document.getElementById("setting-email")?.value || "").trim();
  const roleLabel = (document.getElementById("setting-role")?.value || "").trim() || "Administrator";

  const fullName = `${firstName} ${lastName}`.trim();
  const nameEl = document.getElementById("header-admin-full-name");
  const roleEl = document.getElementById("header-admin-role-label");
  if (nameEl) nameEl.textContent = fullName;
  if (roleEl) roleEl.textContent = roleLabel;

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

// Gear icon -> Theme & Layout Customizer Drawer
document.getElementById("header-settings-icon-btn")?.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleProfileDropdown(false);
  toggleCustomizerDrawer(true);
});
document.getElementById("close-customizer-drawer-btn")?.addEventListener("click", () => toggleCustomizerDrawer(false));
document.getElementById("customizer-backdrop")?.addEventListener("click", () => toggleCustomizerDrawer(false));

// Drawer tabs (Theme Style / Theme Colors)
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

// Theme Style preference buttons
document.querySelectorAll(".pref-pill-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const group = btn.dataset.prefGroup;
    const val = btn.dataset.prefValue;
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

// Theme Colors swatches
document.querySelectorAll(".color-swatch-btn").forEach((swatch) => {
  swatch.addEventListener("click", () => {
    const group = swatch.dataset.colorGroup;
    const val = swatch.dataset.colorValue;
    const tone = swatch.dataset.surfaceTone;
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

// Custom color pickers (Primary & Theme Background)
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

// Clear all customizer settings
document.getElementById("clear-all-customizer-btn")?.addEventListener("click", () => {
  themePrefs = { ...DEFAULT_PREFS };
  saveThemePreferences(themePrefs);
  applyThemePreferences();
  showToast("Theme settings reset to default");
});

// Bahar click karne par profile dropdown close karna
document.addEventListener("click", (e) => {
  const dropdown = document.getElementById("admin-profile-dropdown");
  const trigger = document.getElementById("admin-profile-menu-btn");
  if (dropdown && !dropdown.classList.contains("hidden") && !dropdown.contains(e.target) && !trigger?.contains(e.target)) {
    toggleProfileDropdown(false);
  }
});

// Initial theme aur icon-default hover labels setup
positionIconDefaultLabels();
applyThemePreferences();

// Firebase Auth guard aur admin profile hydration
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "../../auth/auth.html";
    return;
  }

  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    if (!snap.exists() || snap.data().role !== "admin") {
      showToast("Admin access required.", true);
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
    if (userData.fullName) document.getElementById("header-admin-full-name").textContent = userData.fullName;

    listenCouponsPageData();
  } catch (err) {
    document.getElementById("admin-loader")?.classList.add("hidden");
    showToast("Auth check failed: " + err.message, true);
  }
});
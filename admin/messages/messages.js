// FIREBASE IMPORTS & MESSAGES STATE
import { auth, db } from "../../firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
    collection,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    deleteDoc,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

let allMessages = [];
let activeFilter = "All";
let selectedMessageDoc = null;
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

function formatSentDate(rawDate) {
    if (!rawDate) return "-";
    const dateObj = typeof rawDate?.toDate === "function" ? rawDate.toDate() : new Date(rawDate);
    if (Number.isNaN(dateObj.getTime())) return String(rawDate);
    return dateObj.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function isMessageResolved(msg) {
    return Boolean(msg.resolved) || String(msg.status || "").toLowerCase() === "resolved";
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

function hideMessagesLoader() {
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

function switchMessagesView(showSettings) {
    const messagesView = document.getElementById("messages-main-view");
    const settingView = document.getElementById("setting-section");
    const titleEl = document.getElementById("admin-page-title");

    messagesView?.classList.toggle("hidden", showSettings);
    settingView?.classList.toggle("hidden", !showSettings);
    if (titleEl) titleEl.textContent = showSettings ? "Setting" : "Customer Messages";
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

// SUMMARY COUNTS, TABLE RENDERING & MESSAGE ACTIONS
function updateMessageSummary() {
    const total = allMessages.length;
    const resolved = allMessages.filter((m) => isMessageResolved(m)).length;
    const open = total - resolved;

    const totalEl = document.getElementById("stat-total-messages");
    const openEl = document.getElementById("stat-open-messages");
    const resolvedEl = document.getElementById("stat-resolved-messages");
    const sideBadge = document.getElementById("badge-messages-count");
    const alertDot = document.getElementById("header-alert-dot");

    if (totalEl) totalEl.textContent = total;
    if (openEl) openEl.textContent = open;
    if (resolvedEl) resolvedEl.textContent = resolved;
    if (sideBadge) sideBadge.textContent = open;
    if (alertDot) alertDot.classList.toggle("hidden", open === 0);
}

function renderMessagesTable() {
    const tbody = document.getElementById("messages-table-tbody");
    if (!tbody) return;

    const search = (document.getElementById("messages-search-input")?.value || "").toLowerCase().trim();

    const filtered = allMessages.filter((msg) => {
        const resolved = isMessageResolved(msg);
        const matchFilter =
            activeFilter === "All" ||
            (activeFilter === "Open" && !resolved) ||
            (activeFilter === "Resolved" && resolved);

        const senderName = String(msg.name || "").toLowerCase();
        const senderEmail = String(msg.email || "").toLowerCase();
        const subject = String(msg.subject || "").toLowerCase();
        const bodyText = String(msg.message || "").toLowerCase();

        const matchSearch =
            !search ||
            senderName.includes(search) ||
            senderEmail.includes(search) ||
            subject.includes(search) ||
            bodyText.includes(search);

        return matchFilter && matchSearch;
    });

    if (!filtered.length) {
        tbody.innerHTML = `<tr><td colspan="5" class="py-10 text-center text-slate-400 text-xs">No contact messages match your filter.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered
        .map((msg) => {
            const resolved = isMessageResolved(msg);
            const name = msg.name || "Customer";
            const email = msg.email || "-";
            const subject = msg.subject || "General Inquiry";
            const text = msg.message || "";
            const sentAt = formatSentDate(msg.createdAt);

            const statusBadge = resolved
                ? `<span class="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/70">Resolved</span>`
                : `<span class="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-orange-50 text-brand-600 border border-orange-200/80">Open</span>`;

            return `
        <tr class="hover:bg-slate-50/80 transition align-top">
          <td class="py-4 px-5 whitespace-nowrap">
            <p class="font-extrabold text-slate-900 text-sm">${escapeHtml(name)}</p>
            <p class="text-xs text-slate-500 mt-0.5">${escapeHtml(email)}</p>
          </td>

          <td class="py-4 px-4 max-w-md">
            <p class="font-bold text-slate-900 text-sm">${escapeHtml(subject)}</p>
            <p class="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">${escapeHtml(text)}</p>
          </td>

          <td class="py-4 px-4 whitespace-nowrap text-xs font-semibold text-slate-500 tabular-nums">
            ${escapeHtml(sentAt)}
          </td>

          <td class="py-4 px-4 whitespace-nowrap">${statusBadge}</td>

          <td class="py-4 px-5 text-right whitespace-nowrap">
            <div class="inline-flex items-center gap-1.5">
              <button type="button" onclick="openMessageModal('${escapeHtml(msg.id)}')"
                class="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-brand-500 text-slate-700 hover:text-white transition cursor-pointer">
                View
              </button>
              <button type="button" onclick="toggleMessageResolved('${escapeHtml(msg.id)}', ${!resolved})"
                class="px-3 py-1.5 rounded-xl text-xs font-bold ${resolved
                    ? "bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200"
                    : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                } transition cursor-pointer">
                ${resolved ? "Reopen" : "Resolve"}
              </button>
              <button type="button" onclick="deleteMessageDoc('${escapeHtml(msg.id)}')"
                class="p-2 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer"
                title="Delete Message">
                <i class="fa-regular fa-trash-can text-sm"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
        })
        .join("");
}

function setMessageModalOpen(open) {
    const modal = document.getElementById("message-detail-modal");
    if (!modal) return;
    modal.classList.toggle("hidden", !open);
    modal.classList.toggle("flex", open);
    if (!open) selectedMessageDoc = null;
}

window.openMessageModal = function openMessageModal(msgId) {
    const msg = allMessages.find((m) => m.id === msgId);
    if (!msg) return;

    selectedMessageDoc = msg;
    const resolved = isMessageResolved(msg);
    const subject = msg.subject || "Customer Inquiry";
    const name = msg.name || "Customer";
    const email = msg.email || "";

    document.getElementById("message-modal-subject").textContent = subject;

    document.getElementById("message-modal-body").innerHTML = `
    <div class="bg-slate-50 rounded-xl p-4 border border-slate-200/70 space-y-1.5 text-xs">
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">From:</span><span class="font-bold text-slate-900">${escapeHtml(name)}</span></div>
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">Email:</span><span class="font-bold text-slate-800">${escapeHtml(email || "-")}</span></div>
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">Sent At:</span><span class="font-semibold text-slate-700">${escapeHtml(formatSentDate(msg.createdAt))}</span></div>
      <div class="flex justify-between"><span class="text-slate-500 font-semibold">Status:</span><span class="font-bold ${resolved ? "text-emerald-600" : "text-brand-600"}">${resolved ? "Resolved" : "Open"}</span></div>
    </div>

    <div class="bg-white rounded-xl border border-slate-200/80 p-4">
      <p class="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Message Body</p>
      <p class="text-sm text-slate-800 whitespace-pre-line leading-relaxed">${escapeHtml(msg.message || "")}</p>
    </div>
  `;

    const mailBtn = document.getElementById("message-mailto-btn");
    if (mailBtn) {
        const encodedSub = encodeURIComponent(`Re: ${subject}`);
        mailBtn.href = email ? `mailto:${encodeURIComponent(email)}?subject=${encodedSub}` : "#";
    }

    const resolveBtn = document.getElementById("toggle-resolve-modal-btn");
    if (resolveBtn) {
        resolveBtn.textContent = resolved ? "Mark Open" : "Mark Resolved";
    }

    setMessageModalOpen(true);
};

window.toggleMessageResolved = async function toggleMessageResolved(msgId, nextResolved) {
    try {
        await updateDoc(doc(db, "messages", msgId), {
            resolved: Boolean(nextResolved),
            status: nextResolved ? "Resolved" : "Open"
        });
        showToast(nextResolved ? "Message marked as resolved" : "Message reopened");
    } catch (err) {
        showToast("Update failed: " + err.message, true);
    }
};

window.deleteMessageDoc = async function deleteMessageDoc(msgId) {
    if (!confirm("Delete this customer message permanently?")) return;
    try {
        await deleteDoc(doc(db, "messages", msgId));
        showToast("Message deleted");
    } catch (err) {
        showToast("Delete failed: " + err.message, true);
    }
};

// FIRESTORE REALTIME LISTENERS
function listenMessagesPageData() {
    onSnapshot(
        collection(db, "messages"),
        (snap) => {
            allMessages = snap.docs
                .map((d) => ({ id: d.id, ...d.data() }))
                .sort((a, b) => {
                    const ta = new Date(a.createdAt?.toDate ? a.createdAt.toDate() : a.createdAt || 0).getTime();
                    const tb = new Date(b.createdAt?.toDate ? b.createdAt.toDate() : b.createdAt || 0).getTime();
                    return tb - ta;
                });

            updateMessageSummary();
            renderMessagesTable();
            hideMessagesLoader();
        },
        (err) => {
            hideMessagesLoader();
            showToast("Messages sync error: " + err.message, true);
        }
    );

    onSnapshot(collection(db, "orders"), (snap) => {
        const badge = document.getElementById("badge-orders-count");
        if (badge) badge.textContent = snap.size;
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

document.querySelectorAll(".msg-filter-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
        activeFilter = pill.dataset.msgFilter || "All";
        document.querySelectorAll(".msg-filter-pill").forEach((p) => {
            const active = p === pill;
            p.classList.toggle("bg-brand-500", active);
            p.classList.toggle("text-white", active);
            p.classList.toggle("font-bold", active);
            p.classList.toggle("shadow-xs", active);
            p.classList.toggle("text-slate-600", !active);
            p.classList.toggle("font-semibold", !active);
        });
        renderMessagesTable();
    });
});

document.getElementById("messages-search-input")?.addEventListener("input", renderMessagesTable);

function syncSearchInput(val) {
    switchMessagesView(false);
    const inp = document.getElementById("messages-search-input");
    if (inp) {
        inp.value = val;
        renderMessagesTable();
    }
}
document.getElementById("global-header-search")?.addEventListener("input", (e) => syncSearchInput(e.target.value));
document.getElementById("mobile-header-search")?.addEventListener("input", (e) => syncSearchInput(e.target.value));

// Message Modal Controls
document.getElementById("close-message-modal-btn")?.addEventListener("click", () => setMessageModalOpen(false));
document.getElementById("close-message-done-btn")?.addEventListener("click", () => setMessageModalOpen(false));
document.getElementById("toggle-resolve-modal-btn")?.addEventListener("click", async () => {
    if (!selectedMessageDoc) return;
    const nextState = !isMessageResolved(selectedMessageDoc);
    await toggleMessageResolved(selectedMessageDoc.id, nextState);
    setMessageModalOpen(false);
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
    switchMessagesView(true);
});
document.getElementById("profile-option-logout-btn")?.addEventListener("click", () => {
    toggleProfileDropdown(false);
    performAdminLogout();
});
document.getElementById("admin-logout-btn")?.addEventListener("click", performAdminLogout);

// Setting View Navigation & Save
document.getElementById("setting-breadcrumb-messages-btn")?.addEventListener("click", () => switchMessagesView(false));
document.getElementById("setting-back-messages-btn")?.addEventListener("click", () => switchMessagesView(false));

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
    syncSearchInput(q);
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
        if (userData.roleLabel) document.getElementById("setting-role").value = userData.roleLabel;

        const fullName =
            userData.fullName || `${userData.firstName || "Zahid"} ${userData.lastName || "Hussain"}`.trim();
        syncHeaderAdminIdentity(fullName, userData.roleLabel || "Administrator");

        listenMessagesPageData();
        applyUrlQueryFilter();
    } catch (err) {
        document.getElementById("admin-loader")?.classList.add("hidden");
        showToast("Auth check failed: " + err.message, true);
    }
});
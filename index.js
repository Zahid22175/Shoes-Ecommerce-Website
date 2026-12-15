import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, onSnapshot, query, limit } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// CONSTANTS & AUTH SESSION STATE
const featuredGrid = document.getElementById("featured-products-grid");

const DEFAULT_SHOE_IMAGE =
  "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=85";
const DEFAULT_POPUP_IMAGE =
  "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=300&q=80";

const MEN_EU_SIZES = ["39", "40", "41", "42", "43", "44", "45"];
const WOMEN_EU_SIZES = ["36", "37", "38", "39", "40", "41"];
const ALL_EU_SIZES = ["36", "37", "38", "39", "40", "41", "42", "43", "44", "45"];

const animatedCardIds = new Set();
let rowObserver = null;
let authReady = false;
let currentAuthUser = auth.currentUser || null;
let bagPopupTimer = null;

// Track Firebase auth state for cart auth guard
onAuthStateChanged(auth, (user) => {
  currentAuthUser = user || null;
  authReady = true;
});

function hasActiveSession() {
  if (auth.currentUser || currentAuthUser) return true;
  if (!authReady) {
    try {
      return Object.keys(localStorage).some((key) => key.startsWith("firebase:authUser:"));
    } catch {
      return false;
    }
  }
  return false;
}

function redirectToLogin() {
  try {
    sessionStorage.setItem(
      "stride_post_login_redirect",
      window.location.pathname + window.location.search
    );
  } catch {
    // Ignore storage quota/access issues
  }
  window.location.href = "auth/auth.html";
}

// IMAGE PATH, CATEGORY & SIZE HELPERS
function resolveHomeImageUrl(rawUrl, fallbackUrl = DEFAULT_SHOE_IMAGE) {
  const url = String(rawUrl || "").trim();
  if (!url) return fallbackUrl;
  if (/^(https?:)?\/\//i.test(url) || url.startsWith("data:")) return url;
  // Normalize "../images/S1.jpg" or "/images/S1.jpg" -> "images/S1.jpg" for root index.html
  return url.replace(/^(\.\.\/)+/, "").replace(/^\.?\//, "");
}

function isSportCategory(cat = "") {
  const normalized = String(cat).trim().toLowerCase();
  return (
    normalized === "sport" ||
    normalized === "sports" ||
    normalized === "sports & track" ||
    normalized.includes("sport") ||
    normalized.includes("track")
  );
}

function formatCategoryLabel(category = "") {
  const raw = String(category).trim();
  if (!raw) return "Footwear";
  return isSportCategory(raw) ? "Sport" : raw;
}

function getCategorySizes(category = "", rawSizes = null, sizeStock = null) {
  const cat = String(category).trim().toLowerCase();

  let candidateSizes = Array.isArray(rawSizes) ? rawSizes : [];
  if (!candidateSizes.length && sizeStock && typeof sizeStock === "object") {
    candidateSizes = Object.keys(sizeStock);
  }

  if (candidateSizes.length > 0) {
    const normalized = candidateSizes.map((s) => String(s).trim());
    const hasEuScale = normalized.some((s) => Number(s) >= 34);

    if (hasEuScale) {
      if (cat.includes("women") || cat.includes("female") || cat.includes("ladies")) {
        const filtered = normalized.filter((s) => WOMEN_EU_SIZES.includes(s));
        return filtered.length ? filtered : WOMEN_EU_SIZES;
      }
      if (cat.includes("men") || cat.includes("male")) {
        const filtered = normalized.filter((s) => MEN_EU_SIZES.includes(s));
        return filtered.length ? filtered : MEN_EU_SIZES;
      }
      if (isSportCategory(cat)) {
        const filtered = normalized.filter((s) => ALL_EU_SIZES.includes(s));
        return filtered.length ? filtered : ALL_EU_SIZES;
      }
      return normalized;
    }
  }

  if (cat.includes("women") || cat.includes("female") || cat.includes("ladies")) {
    return WOMEN_EU_SIZES;
  }
  if (cat.includes("men") || cat.includes("male")) {
    return MEN_EU_SIZES;
  }
  return ALL_EU_SIZES;
}

// STORAGE & WISHLIST HELPERS
function getStoredArray(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function isProductWishlisted(productId) {
  const wishlist = getStoredArray("stride_wishlist");
  return wishlist.some((w) => String(w.id) === String(productId));
}

function toggleWishlistItem(item) {
  let wishlist = getStoredArray("stride_wishlist");
  const exists = wishlist.some((w) => String(w.id) === String(item.id));
  let isAdded = false;

  if (exists) {
    wishlist = wishlist.filter((w) => String(w.id) !== String(item.id));
  } else {
    wishlist.push(item);
    isAdded = true;
  }

  localStorage.setItem("stride_wishlist", JSON.stringify(wishlist));
  window.dispatchEvent(new Event("storageUpdate"));
  return isAdded;
}

function addItemToCart(item) {
  if (!hasActiveSession()) {
    redirectToLogin();
    return;
  }

  const cart = getStoredArray("stride_cart");
  const existingIndex = cart.findIndex(
    (c) => String(c.id) === String(item.id) && String(c.size) === String(item.size)
  );

  if (existingIndex > -1) {
    if (cart[existingIndex].quantity < item.stock) {
      cart[existingIndex].quantity += 1;
    }
  } else {
    cart.push(item);
  }

  localStorage.setItem("stride_cart", JSON.stringify(cart));
  window.dispatchEvent(new Event("storageUpdate"));
}

// FEATURED PRODUCTS LOADER & CARD BUILDER
function loadFeaturedProducts() {
  if (!featuredGrid) return;

  const q = query(collection(db, "products"), limit(9));

  onSnapshot(q, (snapshot) => {
    if (snapshot.empty) {
      featuredGrid.innerHTML = `
        <div class="col-span-full text-center py-14 sm:py-20 px-4 bg-white rounded-3xl sm:rounded-[2.5rem] border border-zinc-200/80 shadow-sm">
          <p class="text-zinc-900 font-black text-base sm:text-lg tracking-tight">No drops available yet.</p>
          <p class="text-zinc-400 text-xs mt-1">Admin can add sneakers from the Dashboard.</p>
        </div>
      `;
      return;
    }

    featuredGrid.innerHTML = "";
    snapshot.forEach((docSnap, index) => {
      const product = { id: docSnap.id, ...docSnap.data() };
      featuredGrid.insertAdjacentHTML("beforeend", createProductCard(product, index));
    });

    initRowByRowAnimations();
    attachCardEvents();
    syncWishlistButtons();
  });
}

function createProductCard(product, index = 0) {
  const stockCount = Number(product.stock) || 0;
  const inStock = stockCount > 0;
  const lowStock = inStock && stockCount <= 5;
  const sizes = getCategorySizes(product.category, product.sizes, product.sizeStock);
  const defaultSize = sizes[0];
  const categoryLabel = formatCategoryLabel(product.category);
  const safeImage = resolveHomeImageUrl(product.imageUrl, DEFAULT_SHOE_IMAGE);
  const normalizedProduct = { ...product, imageUrl: safeImage };

  const colIndex = index % 3;
  const slideClass =
    colIndex === 0 ? "row-slide-left" : colIndex === 1 ? "row-slide-bottom" : "row-slide-right";
  const alreadyAnimated = animatedCardIds.has(String(product.id));

  const descriptionText =
    product.description && String(product.description).trim()
      ? String(product.description).trim()
      : "Engineered with responsive cushioning, breathable mesh, and supreme comfort for all-day wear.";

  const isWishlisted = isProductWishlisted(product.id);

  let stockBadge = `<span class="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-600">
    <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> In Stock (${stockCount})
  </span>`;

  if (lowStock) {
    stockBadge = `<span class="inline-flex items-center gap-1.5 text-[11px] font-bold text-orange-600">
      <span class="w-1.5 h-1.5 rounded-full bg-orange-500 animate-ping"></span> ${stockCount} in low stock
    </span>`;
  } else if (!inStock) {
    stockBadge = `<span class="inline-flex items-center gap-1.5 text-[11px] font-bold text-red-500">
      <span class="w-1.5 h-1.5 rounded-full bg-red-500"></span> Sold Out
    </span>`;
  }

  return `
    <div class="featured-slot h-full min-w-0">
      <div style="--row-col: ${colIndex};"
           data-slide-class="${slideClass}"
           class="product-card featured-card-pro ${alreadyAnimated ? slideClass : ""} group relative bg-white rounded-3xl sm:rounded-[2.5rem] border border-zinc-200/80 hover:border-orange-500 p-3 sm:p-3.5 shadow-[0_10px_40px_rgb(0,0,0,0.03)] hover:shadow-[0_26px_65px_rgba(234,88,12,0.15)] hover:-translate-y-2.5 transition-all duration-300 ease-out flex flex-col justify-between h-full"
           data-id="${product.id}"
           data-selected-size="${defaultSize}">

        <!-- Product Image & Quick Actions -->
        <div class="relative h-60 sm:h-72 rounded-2xl sm:rounded-[2rem] bg-gradient-to-br from-zinc-100 via-zinc-50 to-zinc-200/60 overflow-hidden flex items-center justify-center">
          <div class="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.8)_0%,transparent_70%)]"></div>

          <img src="${safeImage}"
               alt="${product.name}"
               class="relative z-10 w-full h-full object-cover group-hover:scale-110 group-hover:-rotate-2 transition-transform duration-500 ease-out ${!inStock ? "grayscale opacity-75" : ""}" />

          <div class="card-shine-beam pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent z-15"></div>

          <div class="absolute top-3 left-3 sm:top-4 sm:left-4 z-20 flex flex-col gap-1.5">
            <span class="bg-orange-600/95 backdrop-blur-md text-white text-[10px] font-black uppercase tracking-widest px-3 sm:px-3.5 py-1.5 rounded-full shadow-md shadow-orange-600/20">
              ${categoryLabel}
            </span>
            ${lowStock ? `<span class="bg-orange-600 text-white text-[9px] font-black uppercase tracking-widest px-3 py-1 rounded-full shadow-md w-fit animate-pulse">Hot Drop</span>` : ""}
          </div>

          <div class="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 flex flex-col gap-2">
            <button type="button"
                    class="wishlist-toggle-btn w-10 h-10 sm:w-11 sm:h-11 rounded-full backdrop-blur-md flex items-center justify-center shadow-lg transition-all duration-300 cursor-pointer ${isWishlisted ? "bg-orange-600 text-white scale-105 shadow-orange-600/30 hover:bg-orange-500" : "bg-white/90 text-zinc-800 hover:bg-orange-600 hover:text-white"}"
                    data-id="${product.id}"
                    data-name="${product.name}"
                    data-price="${product.price}"
                    data-image="${safeImage}"
                    title="Wishlist"
                    aria-label="Toggle Wishlist">
              <svg class="w-4 h-4 transition-transform active:scale-125 ${isWishlisted ? "fill-current" : ""}" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
            </button>

            <button type="button"
                    class="quick-view-btn w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/90 hover:bg-orange-600 backdrop-blur-md text-zinc-800 hover:text-white flex items-center justify-center shadow-lg opacity-100 sm:opacity-0 sm:translate-y-2 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 transition-all duration-300 cursor-pointer"
                    data-product='${JSON.stringify(normalizedProduct).replace(/'/g, "&apos;")}'
                    title="Quick View"
                    aria-label="Quick View">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            </button>
          </div>
        </div>

        <!-- Product Details, EU Size Selector & Price -->
        <div class="px-2 sm:px-3.5 pt-4 pb-2 flex-1 flex flex-col justify-between">
          <div>
            <div class="flex items-center justify-between gap-2 mb-2">
              ${stockBadge}
              <div class="flex items-center gap-1 bg-amber-50 px-2 py-0.5 rounded-full text-amber-600 text-xs font-black shrink-0">
                <svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                </svg>
                <span>${product.rating || "4.9"}</span>
              </div>
            </div>

            <h3 class="font-black text-zinc-950 text-base sm:text-lg tracking-tight leading-snug group-hover:text-orange-600 transition-colors line-clamp-1">
              ${product.name}
            </h3>

            <p class="text-xs text-zinc-500 mt-1.5 line-clamp-2 leading-relaxed">
              ${descriptionText}
            </p>

            ${inStock ? `
              <div class="mt-3.5 sm:mt-4">
                <span class="text-[10px] font-extrabold uppercase tracking-widest text-zinc-400 block mb-1.5">Select EU Size</span>
                <div class="flex flex-wrap gap-1.5">
                  ${sizes.map((size, idx) => `
                    <button type="button"
                            class="card-size-pill px-2.5 sm:px-3 py-1 rounded-xl text-[11px] font-black border transition-all cursor-pointer ${idx === 0 ? "bg-orange-600 text-white border-orange-600 shadow-sm shadow-orange-600/25" : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:border-orange-400"}"
                            data-size="${size}">
                      ${size}
                    </button>
                  `).join("")}
                </div>
              </div>
            ` : ""}
          </div>

          <div class="mt-5 sm:mt-6 pt-3.5 sm:pt-4 border-t border-zinc-100 flex items-center justify-between gap-2.5">
            <div class="min-w-0">
              <span class="text-[10px] uppercase font-black text-zinc-400 tracking-wider block">Price</span>
              <span class="text-xl sm:text-2xl font-black text-zinc-950 tracking-tight truncate">$${Number(product.price).toFixed(2)}</span>
            </div>

            <button type="button"
                    class="add-to-cart-btn flex items-center justify-center gap-2 px-4 sm:px-6 py-3 sm:py-3.5 rounded-2xl text-xs font-black uppercase tracking-wider transition-all duration-300 shrink-0 ${inStock ? "bg-orange-600 hover:bg-orange-500 text-white shadow-lg shadow-orange-600/25 hover:shadow-orange-600/40 active:scale-95 cursor-pointer" : "bg-zinc-100 text-zinc-400 cursor-not-allowed"}"
                    ${!inStock ? "disabled" : ""}
                    data-id="${product.id}"
                    data-name="${product.name}"
                    data-price="${product.price}"
                    data-image="${safeImage}"
                    data-stock="${product.stock}">
              ${inStock ? `
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                </svg>
                <span>Add</span>
              ` : "Sold Out"}
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

// WISHLIST SYNC, FEEDBACK POPUPS & CARD EVENTS
function applyWishlistVisualState(btn, isWishlisted) {
  if (!btn) return;
  const svg = btn.querySelector("svg");
  btn.classList.toggle("bg-orange-600", isWishlisted);
  btn.classList.toggle("hover:bg-orange-500", isWishlisted);
  btn.classList.toggle("text-white", isWishlisted);
  btn.classList.toggle("scale-105", isWishlisted);
  btn.classList.toggle("shadow-orange-600/30", isWishlisted);
  btn.classList.toggle("bg-white/90", !isWishlisted);
  btn.classList.toggle("text-zinc-800", !isWishlisted);
  svg?.classList.toggle("fill-current", isWishlisted);
}

function syncWishlistButtons() {
  const wishlist = getStoredArray("stride_wishlist");
  const wishlistedIds = new Set(wishlist.map((w) => String(w.id)));

  document.querySelectorAll(".wishlist-toggle-btn").forEach((wishBtn) => {
    const isWishlisted = wishlistedIds.has(String(wishBtn.dataset.id || ""));
    applyWishlistVisualState(wishBtn, isWishlisted);
  });
}

function showAddToBagPopup(item) {
  document.getElementById("stride-bag-popup")?.remove();
  if (bagPopupTimer) clearTimeout(bagPopupTimer);

  const cart = getStoredArray("stride_cart");
  const totalItems = cart.reduce((sum, entry) => sum + (Number(entry.quantity) || 1), 0);
  const subtotal = cart.reduce(
    (sum, entry) => sum + (Number(entry.price) || 0) * (Number(entry.quantity) || 1),
    0
  );
  const popupImg = resolveHomeImageUrl(item.imageUrl, DEFAULT_POPUP_IMAGE);

  const popup = document.createElement("div");
  popup.id = "stride-bag-popup";
  popup.className =
    "fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[999] w-[calc(100vw-2rem)] max-w-md bg-white rounded-3xl border border-zinc-200/90 shadow-[0_28px_70px_rgba(15,23,42,0.24)] overflow-hidden scale-95 opacity-0 transition-all duration-300";

  popup.innerHTML = `
    <div class="bg-gradient-to-r from-orange-600 to-orange-500 px-5 py-3.5 flex items-center justify-between text-white">
      <div class="flex items-center gap-2.5">
        <span class="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center shrink-0">
          <svg class="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </span>
        <span class="text-xs font-black uppercase tracking-wider">Added to Shopping Bag</span>
      </div>
      <button type="button" id="close-bag-popup-btn" aria-label="Close notification"
              class="w-7 h-7 rounded-full hover:bg-white/20 flex items-center justify-center transition cursor-pointer">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <div class="p-5">
      <div class="flex items-center gap-4">
        <div class="w-20 h-20 rounded-2xl bg-zinc-100 border border-zinc-200/70 overflow-hidden shrink-0">
          <img src="${popupImg}"
               alt="${item.name}"
               class="w-full h-full object-cover" />
        </div>
        <div class="min-w-0 flex-1">
          <p class="text-base font-black text-zinc-950 truncate">${item.name}</p>
          <div class="flex items-center gap-2 mt-1.5">
            <span class="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-orange-50 text-orange-600 border border-orange-200/70 text-[11px] font-black">
              EU ${item.size}
            </span>
            <span class="text-xs font-bold text-zinc-400">Qty: 1</span>
          </div>
          <p class="text-base font-black text-zinc-900 mt-1.5">$${Number(item.price).toFixed(2)}</p>
        </div>
      </div>

      <div class="mt-4 pt-3.5 border-t border-zinc-100 flex items-center justify-between text-xs">
        <span class="font-bold text-zinc-500">Bag Total (${totalItems} ${totalItems === 1 ? "pair" : "pairs"})</span>
        <span class="font-black text-orange-600 text-sm">$${subtotal.toFixed(2)}</span>
      </div>

      <div class="mt-4 grid grid-cols-2 gap-3">
        <button type="button" id="continue-shopping-popup-btn"
                class="py-3 px-3.5 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-zinc-800 text-[11px] font-black uppercase tracking-wider transition cursor-pointer">
          Keep Shopping
        </button>
        <a href="checkout/checkout.html"
           class="py-3 px-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-black uppercase tracking-wider text-center shadow-md shadow-orange-600/20 transition flex items-center justify-center gap-1.5">
          <span>Checkout</span>
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </a>
      </div>
    </div>
  `;

  document.body.appendChild(popup);

  const dismissPopup = () => {
    popup.classList.add("scale-95", "opacity-0");
    popup.classList.remove("scale-100", "opacity-100");
    setTimeout(() => popup.remove(), 280);
  };

  popup.querySelector("#close-bag-popup-btn")?.addEventListener("click", dismissPopup);
  popup.querySelector("#continue-shopping-popup-btn")?.addEventListener("click", dismissPopup);

  requestAnimationFrame(() => {
    popup.classList.remove("scale-95", "opacity-0");
    popup.classList.add("scale-100", "opacity-100");
  });

  bagPopupTimer = setTimeout(dismissPopup, 4500);
}

function showToast(message) {
  document.getElementById("stride-toast")?.remove();

  const toast = document.createElement("div");
  toast.id = "stride-toast";
  toast.className =
    "fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 max-w-[calc(100vw-2rem)] bg-orange-600 text-white px-4 sm:px-6 py-3.5 sm:py-4 rounded-2xl shadow-2xl border border-white/10 text-xs font-extrabold uppercase tracking-wider flex items-center gap-3 transform translate-y-10 opacity-0 transition-all duration-300";
  toast.innerHTML = `<span class="w-2.5 h-2.5 rounded-full bg-white animate-ping shrink-0"></span><span class="truncate">${message}</span>`;
  document.body.appendChild(toast);

  setTimeout(() => toast.classList.remove("translate-y-10", "opacity-0"), 10);
  setTimeout(() => {
    toast.classList.add("translate-y-10", "opacity-0");
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

function attachCardEvents() {
  document.querySelectorAll(".card-size-pill").forEach((pill) => {
    pill.addEventListener("click", (e) => {
      const card = e.target.closest(".product-card");
      if (!card) return;

      card.querySelectorAll(".card-size-pill").forEach((p) => {
        p.classList.remove("bg-orange-600", "text-white", "border-orange-600", "shadow-sm", "shadow-orange-600/25");
        p.classList.add("bg-zinc-50", "text-zinc-600", "border-zinc-200");
      });

      pill.classList.remove("bg-zinc-50", "text-zinc-600", "border-zinc-200");
      pill.classList.add("bg-orange-600", "text-white", "border-orange-600", "shadow-sm", "shadow-orange-600/25");
      card.dataset.selectedSize = pill.dataset.size;
    });
  });

  document.querySelectorAll(".quick-view-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const product = JSON.parse(btn.getAttribute("data-product"));
      openQuickView(product);
    });
  });

  document.querySelectorAll(".wishlist-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const isAdded = toggleWishlistItem({
        id: btn.dataset.id,
        name: btn.dataset.name,
        price: Number(btn.dataset.price),
        imageUrl: resolveHomeImageUrl(btn.dataset.image, DEFAULT_SHOE_IMAGE)
      });
      syncWishlistButtons();
      showToast(isAdded ? "Saved to Wishlist!" : "Removed from Wishlist");
    });
  });

  document.querySelectorAll(".add-to-cart-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!hasActiveSession()) {
        redirectToLogin();
        return;
      }

      const card = btn.closest(".product-card");
      const chosenSize = (card && card.dataset.selectedSize) || "39";

      const item = {
        id: btn.dataset.id,
        name: btn.dataset.name,
        price: Number(btn.dataset.price),
        imageUrl: resolveHomeImageUrl(btn.dataset.image, DEFAULT_SHOE_IMAGE),
        stock: Number(btn.dataset.stock),
        size: chosenSize,
        quantity: 1
      };

      addItemToCart(item);
      showAddToBagPopup(item);

      const originalHTML = btn.innerHTML;
      btn.classList.remove("bg-orange-600", "hover:bg-orange-500");
      btn.classList.add("bg-emerald-600");
      btn.innerHTML = `<span>&#10003; Added</span>`;
      setTimeout(() => {
        btn.classList.remove("bg-emerald-600");
        btn.classList.add("bg-orange-600", "hover:bg-orange-500");
        btn.innerHTML = originalHTML;
      }, 1000);
    });
  });
}

// QUICK VIEW MODAL
function closeQuickView() {
  const modal = document.getElementById("quick-view-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
  document.body.classList.remove("overflow-hidden");
}

function initQuickViewModalControls() {
  const modal = document.getElementById("quick-view-modal");
  const closeBtn = document.getElementById("quick-view-close-btn");
  if (!modal) return;

  closeBtn?.addEventListener("click", closeQuickView);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeQuickView();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.classList.contains("hidden")) {
      closeQuickView();
    }
  });
}

function openQuickView(product) {
  const modal = document.getElementById("quick-view-modal");
  const content = document.getElementById("quick-view-content");
  if (!modal || !content) return;

  const sizes = getCategorySizes(product.category, product.sizes, product.sizeStock);
  const stockCount = Number(product.stock) || 0;
  const inStock = stockCount > 0;
  const defaultSize = sizes[0];
  const categoryLabel = formatCategoryLabel(product.category);
  const safeImage = resolveHomeImageUrl(product.imageUrl, DEFAULT_SHOE_IMAGE);
  const isWishlisted = isProductWishlisted(product.id);

  const descriptionText =
    product.description && String(product.description).trim()
      ? String(product.description).trim()
      : "A timeless design that gives you a clean and modern look. Comfortable fit makes them ideal for daily use.";

  content.className = "grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-stretch";

  content.innerHTML = `
    <div class="md:col-span-5 flex flex-col justify-between bg-zinc-50 rounded-2xl p-3 border border-zinc-200/80 min-w-0">
      <div class="relative h-56 sm:h-64 rounded-xl overflow-hidden bg-white border border-zinc-200/60">
        <img src="${safeImage}"
             alt="${product.name}"
             class="w-full h-full object-cover ${!inStock ? "grayscale opacity-75" : ""}" />
        <span class="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-orange-600/95 text-white text-[10px] font-black uppercase tracking-widest">
          ${categoryLabel}
        </span>
      </div>

      <div class="grid grid-cols-3 gap-1.5 mt-2.5 text-center">
        <div class="bg-white rounded-lg py-1.5 px-1 border border-zinc-200/70">
          <span class="block text-[9px] font-black uppercase text-zinc-900 truncate">All-Day Fit</span>
          <span class="block text-[9px] text-zinc-500 truncate">Soft Cushion</span>
        </div>
        <div class="bg-white rounded-lg py-1.5 px-1 border border-zinc-200/70">
          <span class="block text-[9px] font-black uppercase text-zinc-900 truncate">Upper Build</span>
          <span class="block text-[9px] text-zinc-500 truncate">Breathable</span>
        </div>
        <div class="bg-white rounded-lg py-1.5 px-1 border border-zinc-200/70">
          <span class="block text-[9px] font-black uppercase text-orange-600 truncate">30-Day</span>
          <span class="block text-[9px] text-zinc-500 truncate">Easy Swap</span>
        </div>
      </div>
    </div>

    <div class="md:col-span-7 flex flex-col justify-between pr-0 md:pr-6 min-w-0">
      <div class="space-y-3">
        <span class="inline-block bg-orange-50 text-orange-600 border border-orange-200/70 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest">
          ${categoryLabel}
        </span>

        <div>
          <h2 id="qv-modal-title" class="text-xl sm:text-2xl font-black text-zinc-950 tracking-tight leading-snug">
            ${product.name}
          </h2>
          <p class="text-xl sm:text-2xl font-black text-zinc-950 mt-1">
            $${Number(product.price).toFixed(2)}
          </p>
        </div>

        <p class="text-xs sm:text-sm text-zinc-600 leading-relaxed">
          ${descriptionText}
        </p>

        ${inStock ? `
          <div class="pt-1">
            <div class="flex items-center justify-between mb-1.5">
              <label for="qv-size-select" class="block text-[10px] font-black uppercase tracking-wider text-zinc-600">
                Select EU Size
              </label>
              <span id="qv-selected-label" class="text-[11px] font-black text-orange-600">
                EU ${defaultSize}
              </span>
            </div>

            <div id="qv-size-pills" class="flex flex-wrap gap-1.5">
              ${sizes.map((s, i) => `
                <button type="button"
                        data-qv-size="${s}"
                        class="qv-size-pill px-3 py-1.5 rounded-xl text-xs font-black border transition cursor-pointer ${i === 0 ? "bg-orange-600 text-white border-orange-600" : "bg-zinc-50 text-zinc-700 border-zinc-200 hover:border-orange-500"}">
                  ${s}
                </button>
              `).join("")}
            </div>

            <select id="qv-size-select" class="sr-only" aria-hidden="true">
              ${sizes.map((s) => `<option value="${s}">${s}</option>`).join("")}
            </select>
          </div>
        ` : ""}

        <div class="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <span class="font-bold flex items-center gap-1.5 ${inStock ? "text-emerald-600" : "text-red-600"}">
            <span class="w-2 h-2 rounded-full ${inStock ? "bg-emerald-500" : "bg-red-500"}"></span>
            <span>${inStock ? `${stockCount} pairs in stock` : "Out of stock"}</span>
          </span>
          <span class="text-zinc-500 font-medium">Dispatch within 24–48h</span>
        </div>
      </div>

      <div class="flex items-center gap-2.5 pt-4 mt-4 border-t border-zinc-100">
        <button type="button"
                id="qv-wishlist-btn"
                aria-label="Save to Wishlist"
                class="w-12 h-12 rounded-2xl border flex items-center justify-center transition shrink-0 cursor-pointer ${isWishlisted ? "bg-orange-50 border-orange-300 text-orange-600" : "bg-zinc-50 border-zinc-200 text-zinc-700 hover:border-orange-400 hover:text-orange-600"}">
          <svg class="w-5 h-5 ${isWishlisted ? "fill-current" : ""}" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
          </svg>
        </button>

        <button type="button"
                id="qv-add-btn"
                ${!inStock ? "disabled" : ""}
                class="flex-1 h-12 px-5 rounded-2xl font-black text-xs uppercase tracking-widest text-white transition flex items-center justify-center gap-2 ${inStock ? "bg-orange-600 hover:bg-orange-500 shadow-lg shadow-orange-600/20 active:scale-[0.99] cursor-pointer" : "bg-zinc-300 cursor-not-allowed"}">
          ${inStock ? `
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
            </svg>
            <span>Add to Shopping Bag</span>
          ` : "Out of Stock"}
        </button>
      </div>
    </div>
  `;

  modal.classList.remove("hidden");
  modal.classList.add("flex");
  document.body.classList.add("overflow-hidden");

  const wishBtn = document.getElementById("qv-wishlist-btn");
  wishBtn?.addEventListener("click", () => {
    const added = toggleWishlistItem({
      id: product.id,
      name: product.name,
      price: Number(product.price),
      imageUrl: safeImage
    });
    syncWishlistButtons();

    wishBtn.classList.toggle("bg-orange-50", added);
    wishBtn.classList.toggle("border-orange-300", added);
    wishBtn.classList.toggle("text-orange-600", added);
    wishBtn.classList.toggle("bg-zinc-50", !added);
    wishBtn.classList.toggle("border-zinc-200", !added);
    wishBtn.classList.toggle("text-zinc-700", !added);
    wishBtn.querySelector("svg")?.classList.toggle("fill-current", added);

    showToast(added ? "Saved to Wishlist!" : "Removed from Wishlist");
  });

  if (inStock) {
    const selectEl = document.getElementById("qv-size-select");
    const labelEl = document.getElementById("qv-selected-label");

    content.querySelectorAll(".qv-size-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        content.querySelectorAll(".qv-size-pill").forEach((p) => {
          p.classList.remove("bg-orange-600", "text-white", "border-orange-600");
          p.classList.add("bg-zinc-50", "text-zinc-700", "border-zinc-200");
        });

        pill.classList.remove("bg-zinc-50", "text-zinc-700", "border-zinc-200");
        pill.classList.add("bg-orange-600", "text-white", "border-orange-600");

        const chosen = pill.dataset.qvSize;
        if (selectEl) selectEl.value = chosen;
        if (labelEl) labelEl.textContent = `EU ${chosen}`;
      });
    });

    document.getElementById("qv-add-btn")?.addEventListener("click", () => {
      if (!hasActiveSession()) {
        redirectToLogin();
        return;
      }

      const selectedSize = selectEl ? selectEl.value : defaultSize;
      const item = {
        id: product.id,
        name: product.name,
        price: Number(product.price),
        imageUrl: safeImage,
        stock: stockCount,
        size: selectedSize,
        quantity: 1
      };

      addItemToCart(item);
      closeQuickView();
      showAddToBagPopup(item);
    });
  }
}

window.addEventListener("storageUpdate", syncWishlistButtons);
window.addEventListener("storage", syncWishlistButtons);

// SCROLL ANIMATIONS, ARCHIVE VAULT & HERO BANNER SLIDER
function initRowByRowAnimations() {
  if (!featuredGrid) return;
  rowObserver?.disconnect();

  const cards = featuredGrid.querySelectorAll(".featured-card-pro");
  if (!cards.length) return;

  rowObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const card = entry.target;
        const slideClass = card.dataset.slideClass || "row-slide-left";
        const cardId = String(card.dataset.id || "");

        if (!card.classList.contains(slideClass)) card.classList.add(slideClass);
        if (cardId) animatedCardIds.add(cardId);
        rowObserver.unobserve(card);
      });
    },
    { threshold: 0.25, rootMargin: "0px 0px -85px 0px" }
  );

  cards.forEach((card) => {
    if (!animatedCardIds.has(String(card.dataset.id || ""))) {
      rowObserver.observe(card);
    }
  });
}

function observeSectionOnce(sectionId, selector, visibleClass) {
  const section = document.getElementById(sectionId);
  const targets = section?.querySelectorAll(selector);
  if (!section || !targets?.length) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        targets.forEach((el) => {
          const cls = el.dataset.catDir || visibleClass;
          el.classList.add(cls);
        });
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.25, rootMargin: "0px 0px -85px 0px" }
  );

  observer.observe(section);
}

function initArchiveVaultShowcase() {
  const section = document.getElementById("archive-release-section");
  if (!section) return;

  const tabButtons = section.querySelectorAll(".vault-tab-btn");
  const specPanel = document.getElementById("vault-spec-panel");
  const specHeading = document.getElementById("vault-spec-heading");
  const specDesc = document.getElementById("vault-spec-desc");
  const specMetric = document.getElementById("vault-spec-metric");
  const euButtons = section.querySelectorAll(".vault-eu-btn");
  const chosenSizeEl = document.getElementById("vault-chosen-size");

  const specData = {
    cushion: {
      heading: "Dual-Density Nitro Foam",
      desc: "Soft heel impact absorption with responsive forefoot rebound for long days on foot.",
      metric: "35% OFF"
    },
    upper: {
      heading: "Engineered Knit + Suede Overlay",
      desc: "Breathable airflow channels paired with structured side panels for locked-in support.",
      metric: "48h Dispatch"
    },
    fit: {
      heading: "True-to-Size EU Cut + Easy Swap",
      desc: "Balanced toe box room with hassle-free 30-day size exchanges if your pair needs adjustment.",
      metric: "30-Day Swap"
    }
  };

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      tabButtons.forEach((b) => {
        b.classList.remove("bg-white", "text-zinc-950", "shadow-xs");
        b.classList.add("text-zinc-500");
      });

      btn.classList.remove("text-zinc-500");
      btn.classList.add("bg-white", "text-zinc-950", "shadow-xs");

      const info = specData[btn.dataset.tab] || specData.cushion;
      if (specHeading) specHeading.textContent = info.heading;
      if (specDesc) specDesc.textContent = info.desc;
      if (specMetric) specMetric.textContent = info.metric;

      if (specPanel) {
        specPanel.classList.remove("vault-spec-animate");
        void specPanel.offsetWidth;
        specPanel.classList.add("vault-spec-animate");
      }
    });
  });

  euButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      euButtons.forEach((b) => {
        b.classList.remove("bg-orange-600", "text-white", "border-orange-600", "shadow-xs");
        b.classList.add("bg-zinc-50", "text-zinc-700", "border-zinc-200");
      });

      btn.classList.remove("bg-zinc-50", "text-zinc-700", "border-zinc-200");
      btn.classList.add("bg-orange-600", "text-white", "border-orange-600", "shadow-xs");

      if (chosenSizeEl && btn.dataset.eu) {
        chosenSizeEl.textContent = `EU ${btn.dataset.eu} Ready`;
      }
    });
  });
}

function initHomeBannerSlider() {
  const banner = document.getElementById("home-studio-banner");
  const track = document.getElementById("home-banner-track");
  const slides = Array.from(document.querySelectorAll("#home-banner-track .home-banner-slide"));
  const prevBtn = document.getElementById("home-banner-prev");
  const nextBtn = document.getElementById("home-banner-next");
  const dots = Array.from(document.querySelectorAll("#home-banner-dots .home-banner-dot"));
  const progressBar = document.getElementById("home-banner-progress");

  const badgeText = document.getElementById("home-banner-badge-text");
  const titleEl = document.getElementById("home-banner-title");
  const descEl = document.getElementById("home-banner-desc");
  const primaryCta = document.getElementById("home-banner-primary-cta");
  const primaryLabel = document.getElementById("home-banner-primary-label");

  if (!banner || !track || !slides.length) return;

  const slideContent = [
    {
      badge: "STRIDE Studio • Drop 01",
      titleHtml: 'LIGHTWEIGHT SPEED. <span style="color:#ea580c;">EVERYDAY GRIP.</span>',
      desc: "Responsive cushioning, breathable mesh, and durable street traction built for daily wear and active movement.",
      ctaLabel: "Shop Now",
      ctaHref: "shop/shop.html"
    },
    {
      badge: "Women's Studio • Drop 02",
      titleHtml: 'LIGHTER STEP. <span style="color:#ea580c;">PURE FORM.</span>',
      desc: "Featherweight comfort and soft cloud midsoles crafted for all-day movement in EU sizes 36–41.",
      ctaLabel: "Shop Women's",
      ctaHref: "shop/shop.html?category=Women"
    },
    {
      badge: "Sport Series • Drop 03",
      titleHtml: 'ENGINEERED GRIP. <span style="color:#ea580c;">ZERO LIMITS.</span>',
      desc: "High-rebound energy plates and breathable knit uppers built for track pace, gym sessions, and active training.",
      ctaLabel: "Explore Sports",
      ctaHref: "shop/shop.html?category=Sports"
    }
  ];

  let currentSlide = 0;
  let progress = 0;
  let autoTimer = null;
  const slideDurationMs = 5000;
  const tickMs = 50;

  function resetProgressBar() {
    progress = 0;
    if (progressBar) progressBar.style.width = "0%";
  }

  function startAutoSlide() {
    if (autoTimer) clearInterval(autoTimer);
    autoTimer = setInterval(() => {
      progress += (tickMs / slideDurationMs) * 100;
      if (progressBar) progressBar.style.width = `${Math.min(progress, 100)}%`;
      if (progress >= 100) goToSlide(currentSlide + 1, false);
    }, tickMs);
  }

  function goToSlide(index, restartTimer = true) {
    currentSlide = (index + slides.length) % slides.length;
    track.style.transform = `translate3d(-${currentSlide * 100}%, 0, 0)`;

    const item = slideContent[currentSlide];
    if (item) {
      if (badgeText) badgeText.textContent = item.badge;
      if (titleEl) titleEl.innerHTML = item.titleHtml;
      if (descEl) descEl.textContent = item.desc;
      if (primaryLabel) primaryLabel.textContent = item.ctaLabel;
      if (primaryCta) primaryCta.href = item.ctaHref;
    }

    dots.forEach((dot, idx) => {
      const isActive = idx === currentSlide;
      dot.className = isActive
        ? "home-banner-dot w-7 h-2 rounded-full transition-all cursor-pointer"
        : "home-banner-dot w-2.5 h-2 rounded-full transition-all cursor-pointer";
      dot.style.backgroundColor = isActive ? "#ea580c" : "#a1a1aa";
      dot.setAttribute("aria-current", isActive ? "true" : "false");
    });

    resetProgressBar();
    if (restartTimer) startAutoSlide();
  }

  prevBtn?.addEventListener("click", () => goToSlide(currentSlide - 1, true));
  nextBtn?.addEventListener("click", () => goToSlide(currentSlide + 1, true));

  dots.forEach((dot) => {
    dot.addEventListener("click", () => {
      const target = Number(dot.dataset.slideTo);
      if (!Number.isNaN(target)) goToSlide(target, true);
    });
  });

  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName?.toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    const modalOpen = !document.getElementById("quick-view-modal")?.classList.contains("hidden");
    if (modalOpen) return;

    if (e.key === "ArrowLeft") goToSlide(currentSlide - 1, true);
    if (e.key === "ArrowRight") goToSlide(currentSlide + 1, true);
  });

  goToSlide(0, true);
}

// INITIALIZE HOME PAGE
initHomeBannerSlider();
initQuickViewModalControls();
observeSectionOnce("category-section", ".cat-slider-card", "slide-from-left");
observeSectionOnce("stride-blog-section", ".blog-card-wait", "is-blog-visible");
observeSectionOnce("archive-release-section", ".vault-anim-wait", "is-vault-shown");
initArchiveVaultShowcase();
loadFeaturedProducts();
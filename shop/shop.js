import { auth, db } from "../firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// DOM REFERENCES, CONSTANTS & STATE
const shopGrid = document.getElementById("shop-products-grid");
const paginationEl = document.getElementById("shop-pagination");
const searchInput = document.getElementById("search-input");
const sortSelect = document.getElementById("sort-select");
const inStockCheckbox = document.getElementById("in-stock-only");
const resultsCountEl = document.getElementById("results-count");
const resetFiltersBtn = document.getElementById("reset-filters-btn");

const MEN_EU_SIZES = ["39", "40", "41", "42", "43", "44", "45"];
const WOMEN_EU_SIZES = ["36", "37", "38", "39", "40", "41"];
const ALL_EU_SIZES = ["36", "37", "38", "39", "40", "41", "42", "43", "44", "45"];

const PAGE_ONE_LIMIT = 16;
const SUBSEQUENT_PAGE_LIMIT = 12;

let allProducts = [];
let filteredProductsCache = [];
let currentPage = 1;
let initialUrlFilterApplied = false;
let shopCardObserver = null;
let authReady = false;
let currentAuthUser = auth.currentUser || null;
let bagPopupTimer = null;

// AUTH SESSION GUARD HELPERS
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
    // Ignore storage errors
  }
  window.location.href = "../auth/auth.html";
}

// IMAGE, CATEGORY & EU SIZE HELPERS
function resolveShopImageUrl(rawUrl = "") {
  const value = String(rawUrl || "").trim();
  const fallback = "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=600&q=80";

  if (!value) return fallback;
  if (/^(https?:\/\/|data:|blob:)/i.test(value)) return value;

  const cleanRelative = value.replace(/^(\.\.\/|\.\/|\/)+/, "");
  return `../${cleanRelative}`;
}

function getCategorySizes(category = "", rawSizes = null) {
  const cat = String(category).trim().toLowerCase();

  if (Array.isArray(rawSizes) && rawSizes.length > 0) {
    const normalized = rawSizes.map((s) => String(s).trim());
    const hasEuScale = normalized.some((s) => Number(s) >= 35);

    if (hasEuScale) {
      if (cat.includes("women") || cat.includes("female") || cat.includes("ladies")) {
        const filtered = normalized.filter((s) => WOMEN_EU_SIZES.includes(s));
        return filtered.length ? filtered : WOMEN_EU_SIZES;
      }
      if (cat.includes("men") || cat.includes("male")) {
        const filtered = normalized.filter((s) => MEN_EU_SIZES.includes(s));
        return filtered.length ? filtered : MEN_EU_SIZES;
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

function isSportCategoryMatch(productCategory = "", selectedCategory = "") {
  const prodCat = String(productCategory || "").trim().toLowerCase();
  const selCat = String(selectedCategory || "").trim().toLowerCase();

  if (!prodCat || !selCat) return false;
  if (prodCat === selCat) return true;

  if (selCat.includes("sport") || selCat.includes("track")) {
    return prodCat.includes("sport") || prodCat.includes("track");
  }
  return false;
}

function formatCategoryBadge(category = "") {
  const raw = String(category || "").trim();
  if (!raw) return "Sneakers";
  const lower = raw.toLowerCase();
  if (lower === "sport" || lower === "sports" || lower.includes("sport") || lower.includes("track")) {
    return "Sport";
  }
  return raw;
}

// PAGINATION (16 ITEMS PAGE 1, 12 ITEMS SUBSEQUENT PAGES)
function getTotalPages(totalItems) {
  if (totalItems <= PAGE_ONE_LIMIT) return 1;
  return 1 + Math.ceil((totalItems - PAGE_ONE_LIMIT) / SUBSEQUENT_PAGE_LIMIT);
}

function getPageSliceRange(page, totalItems) {
  if (totalItems <= 0 || page <= 1) {
    return { start: 0, end: Math.min(PAGE_ONE_LIMIT, totalItems) };
  }
  const start = PAGE_ONE_LIMIT + (page - 2) * SUBSEQUENT_PAGE_LIMIT;
  const end = Math.min(start + SUBSEQUENT_PAGE_LIMIT, totalItems);
  return { start, end };
}

function goToShopPage(targetPage, shouldScroll = true) {
  const totalPages = getTotalPages(filteredProductsCache.length);
  currentPage = Math.min(Math.max(1, targetPage), totalPages);

  updateResultsSummary(filteredProductsCache.length, totalPages);

  const { start, end } = getPageSliceRange(currentPage, filteredProductsCache.length);
  renderGrid(filteredProductsCache.slice(start, end));
  renderPagination(totalPages);

  if (shouldScroll && shopGrid) {
    shopGrid.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function updateResultsSummary(totalItems, totalPages) {
  if (!resultsCountEl) return;

  if (totalItems === 0) {
    resultsCountEl.textContent = "Showing 0 Products";
    return;
  }

  const { start, end } = getPageSliceRange(currentPage, totalItems);
  const pageText = totalPages > 1 ? ` • Page ${currentPage} of ${totalPages}` : "";
  resultsCountEl.textContent = `Showing ${start + 1}–${end} of ${totalItems} ${totalItems === 1 ? "Product" : "Products"}${pageText}`;
}

function renderPagination(totalPages) {
  if (!paginationEl) return;

  if (filteredProductsCache.length === 0 || totalPages <= 1) {
    paginationEl.innerHTML = "";
    return;
  }

  const prevDisabled = currentPage <= 1;
  const nextDisabled = currentPage >= totalPages;

  let pageButtonsHtml = "";
  for (let p = 1; p <= totalPages; p += 1) {
    const isActive = p === currentPage;
    pageButtonsHtml += `
      <button type="button"
              data-page="${p}"
              aria-current="${isActive ? "page" : "false"}"
              class="shop-page-btn min-w-[40px] h-10 px-3 rounded-2xl text-xs font-black transition cursor-pointer ${isActive
        ? "bg-orange-600 text-white shadow-md shadow-orange-600/25 border border-orange-600"
        : "bg-white text-zinc-700 border border-zinc-200 hover:border-orange-500 hover:text-orange-600"
      }">
        ${p}
      </button>
    `;
  }

  paginationEl.innerHTML = `
    <button type="button"
            data-page="${currentPage - 1}"
            ${prevDisabled ? "disabled" : ""}
            class="shop-page-prev h-10 px-4 rounded-2xl text-xs font-black border transition ${prevDisabled
      ? "bg-zinc-50 text-zinc-300 border-zinc-200 cursor-not-allowed"
      : "bg-white text-zinc-700 border-zinc-200 hover:border-orange-500 hover:text-orange-600 cursor-pointer"
    }">
      Previous
    </button>

    <div class="flex flex-wrap items-center justify-center gap-1.5">
      ${pageButtonsHtml}
    </div>

    <button type="button"
            data-page="${currentPage + 1}"
            ${nextDisabled ? "disabled" : ""}
            class="shop-page-next h-10 px-4 rounded-2xl text-xs font-black border transition ${nextDisabled
      ? "bg-zinc-50 text-zinc-300 border-zinc-200 cursor-not-allowed"
      : "bg-white text-zinc-700 border-zinc-200 hover:border-orange-500 hover:text-orange-600 cursor-pointer"
    }">
      Next
    </button>
  `;

  paginationEl.querySelectorAll("button[data-page]").forEach((btn) => {
    if (btn.disabled) return;
    btn.addEventListener("click", () => {
      const nextPage = Number(btn.dataset.page);
      if (!Number.isNaN(nextPage)) goToShopPage(nextPage, true);
    });
  });
}

// FIRESTORE REALTIME CATALOG & FILTERING
function initShop() {
  onSnapshot(collection(db, "products"), (snapshot) => {
    allProducts = [];
    snapshot.forEach((docSnap) => {
      allProducts.push({ id: docSnap.id, ...docSnap.data() });
    });

    // Apply ?category=... query parameter once on initial load
    if (!initialUrlFilterApplied) {
      initialUrlFilterApplied = true;
      const catParam = new URLSearchParams(window.location.search).get("category");
      if (catParam) {
        const radio = document.querySelector(`input[name="category-filter"][value="${catParam}"]`);
        if (radio) radio.checked = true;
      }
    }

    filterAndRenderProducts(false);
  });
}

function filterAndRenderProducts(shouldScroll = false) {
  const checkedRadio = document.querySelector('input[name="category-filter"]:checked');
  const selectedCategory = checkedRadio ? checkedRadio.value : "All";
  const searchQuery = searchInput ? searchInput.value.toLowerCase().trim() : "";
  const sortValue = sortSelect ? sortSelect.value : "default";
  const onlyInStock = inStockCheckbox ? inStockCheckbox.checked : false;

  const filtered = allProducts.filter((p) => {
    const matchesCategory =
      selectedCategory === "All" ||
      p.category === selectedCategory ||
      isSportCategoryMatch(p.category, selectedCategory);
    const matchesSearch =
      (p.name && p.name.toLowerCase().includes(searchQuery)) ||
      (p.brand && p.brand.toLowerCase().includes(searchQuery));
    const matchesStock = !onlyInStock || (Number(p.stock) || 0) > 0;
    return matchesCategory && matchesSearch && matchesStock;
  });

  if (sortValue === "low-high") {
    filtered.sort((a, b) => Number(a.price) - Number(b.price));
  } else if (sortValue === "high-low") {
    filtered.sort((a, b) => Number(b.price) - Number(a.price));
  }

  filteredProductsCache = filtered;
  currentPage = 1;

  const hasActiveFilters =
    selectedCategory !== "All" ||
    searchQuery.length > 0 ||
    onlyInStock ||
    sortValue !== "default";

  resetFiltersBtn?.classList.toggle("hidden", !hasActiveFilters);
  goToShopPage(1, shouldScroll);
}

// PRODUCT GRID RENDERER & SCROLL ANIMATION
function initShopScrollCards() {
  const cards = shopGrid?.querySelectorAll(".shop-scroll-card");
  if (!cards?.length) return;

  shopCardObserver?.disconnect();

  shopCardObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const card = entry.target;
        card.classList.add(card.dataset.shopDir || "animate-from-left");
        shopCardObserver.unobserve(card);
      });
    },
    { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
  );

  cards.forEach((card) => {
    card.classList.remove("animate-from-left", "animate-from-right");
    shopCardObserver.observe(card);
  });
}

function renderGrid(products) {
  if (!shopGrid) return;

  if (products.length === 0) {
    shopGrid.innerHTML = `
      <div class="col-span-full bg-white p-8 sm:p-12 rounded-2xl sm:rounded-3xl border border-zinc-200 text-center shadow-sm">
        <p class="text-zinc-800 font-extrabold text-base sm:text-lg">No footwear found matching your filter.</p>
        <p class="text-zinc-400 text-xs sm:text-sm mt-1">Try searching with another keyword or switching categories.</p>
      </div>
    `;
    return;
  }

  shopGrid.innerHTML = "";
  products.forEach((product, index) => {
    shopGrid.insertAdjacentHTML("beforeend", createProductCard(product, index));
  });

  attachCardEvents();
  syncShopWishlistButtons();
  initShopScrollCards();
}

function createProductCard(product, index = 0) {
  const stockCount = Number(product.stock) || 0;
  const inStock = stockCount > 0;
  const lowStock = inStock && stockCount <= 5;
  const defaultSize = getCategorySizes(product.category, product.sizes)[0];
  const slideDir = index % 2 === 0 ? "animate-from-left" : "animate-from-right";
  const imageSrc = resolveShopImageUrl(product.imageUrl);
  const categoryBadge = formatCategoryBadge(product.category);

  let stockBadge = `<span class="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold text-emerald-600">
    <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span> In Stock (${stockCount})
  </span>`;

  if (lowStock) {
    stockBadge = `<span class="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold text-orange-600">
      <span class="w-1.5 h-1.5 rounded-full bg-orange-500 animate-ping shrink-0"></span> ${stockCount} in low stock
    </span>`;
  } else if (!inStock) {
    stockBadge = `<span class="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold text-red-500">
      <span class="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0"></span> Sold Out
    </span>`;
  }

  const wishlist = JSON.parse(localStorage.getItem("stride_wishlist")) || [];
  const isWishlisted = wishlist.some((w) => String(w.id) === String(product.id));

  return `
    <div style="--shop-card-idx: ${index % 5};" data-shop-dir="${slideDir}"
         class="shop-scroll-card group min-w-0 bg-white rounded-2xl sm:rounded-3xl border border-zinc-200/80 shadow-sm hover:shadow-2xl hover:border-orange-500 transition-all duration-500 overflow-hidden flex flex-col">

      <!-- Image & Quick Actions -->
      <div class="relative h-52 sm:h-60 lg:h-64 bg-gradient-to-b from-zinc-100 to-zinc-50 overflow-hidden flex items-center justify-center p-3 sm:p-4">
        <img src="${imageSrc}"
             alt="${product.name}"
             loading="lazy"
             class="w-full h-full object-cover rounded-xl sm:rounded-2xl group-hover:scale-110 group-hover:rotate-1 transition-all duration-700" />

        <div class="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 flex flex-col space-y-2">
          <button type="button"
                  class="wishlist-toggle-btn p-2 sm:p-2.5 backdrop-blur-md rounded-full shadow-lg transition-all duration-300 cursor-pointer ${isWishlisted
      ? "bg-orange-600 hover:bg-orange-500 text-white shadow-orange-600/30"
      : "bg-white/95 hover:bg-orange-600 text-zinc-800 hover:text-white"
    }"
                  data-id="${product.id}"
                  data-name="${product.name}"
                  data-price="${product.price}"
                  data-image="${imageSrc}"
                  title="Wishlist">
            <svg class="w-4 h-4 ${isWishlisted ? "fill-current" : ""}" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            </svg>
          </button>

          <button type="button"
                  class="quick-view-btn p-2 sm:p-2.5 bg-white/95 hover:bg-orange-600 backdrop-blur-md text-zinc-800 hover:text-white rounded-full shadow-lg opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transform translate-x-0 lg:translate-x-2 lg:group-hover:translate-x-0 transition-all duration-300 cursor-pointer"
                  data-product='${JSON.stringify({ ...product, imageUrl: imageSrc }).replace(/'/g, "&apos;")}'
                  title="Quick View">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
          </button>
        </div>

        <div class="absolute top-3 left-3 sm:top-3.5 sm:left-3.5 z-10 flex flex-col gap-1.5 max-w-[65%]">
          <span class="bg-orange-600/95 backdrop-blur-md text-white text-[9px] sm:text-[10px] font-black uppercase tracking-widest px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-full shadow-md shadow-orange-600/20 w-fit truncate">
            ${categoryBadge}
          </span>
          ${lowStock ? `<span class="bg-orange-600 text-white text-[9px] font-black uppercase tracking-widest px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full shadow-md w-fit animate-pulse">Hot Drop</span>` : ""}
        </div>
      </div>

      <!-- Product Info & Add to Cart -->
      <div class="p-4 sm:p-5 lg:p-6 flex-1 flex flex-col justify-between bg-white min-w-0">
        <div class="min-w-0">
          <div class="mb-1.5 sm:mb-2">${stockBadge}</div>
          <h3 class="font-black text-zinc-900 text-sm sm:text-base line-clamp-1 group-hover:text-orange-600 transition">${product.name}</h3>
          <p class="text-[11px] sm:text-xs font-bold text-zinc-400 mt-1 uppercase tracking-wider truncate">${product.brand || "STRIDE Originals"}</p>
        </div>

        <div class="mt-4 sm:mt-6 pt-3.5 sm:pt-4 border-t border-zinc-100 flex items-center justify-between gap-2 min-w-0">
          <div class="min-w-0">
            <span class="text-[9px] sm:text-[10px] uppercase font-bold text-zinc-400 block">Price</span>
            <span class="text-lg sm:text-xl font-black text-zinc-950 truncate block">$${Number(product.price).toFixed(2)}</span>
          </div>

          <button type="button"
                  class="add-to-cart-btn shrink-0 whitespace-nowrap px-3.5 sm:px-4 lg:px-5 py-2.5 sm:py-3 rounded-full text-[11px] sm:text-xs font-black uppercase tracking-wider transition-all duration-300 cursor-pointer ${inStock
      ? "bg-orange-600 hover:bg-orange-500 text-white shadow-md shadow-orange-600/20 hover:shadow-orange-600/35"
      : "bg-zinc-100 text-zinc-400 cursor-not-allowed"
    }"
                  ${!inStock ? "disabled" : ""}
                  data-id="${product.id}"
                  data-name="${product.name}"
                  data-price="${product.price}"
                  data-image="${imageSrc}"
                  data-stock="${product.stock}"
                  data-default-size="${defaultSize}">
            ${inStock ? "Add to Cart" : "Sold Out"}
          </button>
        </div>
      </div>
    </div>
  `;
}

// WISHLIST SYNC & CARD INTERACTION LISTENERS
function syncShopWishlistButtons() {
  const wishlist = JSON.parse(localStorage.getItem("stride_wishlist")) || [];
  const wishlistedIds = new Set(wishlist.map((w) => String(w.id)));

  document.querySelectorAll(".wishlist-toggle-btn").forEach((btn) => {
    const isWishlisted = wishlistedIds.has(String(btn.dataset.id || ""));
    const svg = btn.querySelector("svg");

    if (isWishlisted) {
      btn.classList.remove("bg-white/95", "text-zinc-800");
      btn.classList.add("bg-orange-600", "hover:bg-orange-500", "text-white", "shadow-orange-600/30");
      svg?.classList.add("fill-current");
    } else {
      btn.classList.remove("bg-orange-600", "hover:bg-orange-500", "text-white", "shadow-orange-600/30");
      btn.classList.add("bg-white/95", "hover:bg-orange-600", "text-zinc-800", "hover:text-white");
      svg?.classList.remove("fill-current");
    }
  });
}

function attachCardEvents() {
  document.querySelectorAll(".quick-view-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const product = JSON.parse(btn.getAttribute("data-product"));
      openQuickView(product);
    });
  });

  document.querySelectorAll(".wishlist-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      toggleWishlistItem({
        id: btn.dataset.id,
        name: btn.dataset.name,
        price: Number(btn.dataset.price),
        imageUrl: btn.dataset.image
      });
      syncShopWishlistButtons();
    });
  });

  document.querySelectorAll(".add-to-cart-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!hasActiveSession()) {
        redirectToLogin();
        return;
      }

      const item = {
        id: btn.dataset.id,
        name: btn.dataset.name,
        price: Number(btn.dataset.price),
        imageUrl: btn.dataset.image,
        stock: Number(btn.dataset.stock),
        size: btn.dataset.defaultSize || "39",
        quantity: 1
      };

      addItemToCart(item);
      showAddToBagPopup(item);
    });
  });
}

// QUICK VIEW MODAL
function closeQuickViewModal() {
  const modal = document.getElementById("quick-view-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
  document.body.classList.remove("overflow-hidden");
}

function initQuickViewControls() {
  const modal = document.getElementById("quick-view-modal");
  const closeBtn = document.getElementById("close-quick-view");
  if (!modal) return;

  closeBtn?.addEventListener("click", closeQuickViewModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeQuickViewModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.classList.contains("hidden")) {
      closeQuickViewModal();
    }
  });
}

function openQuickView(product) {
  const modal = document.getElementById("quick-view-modal");
  const content = document.getElementById("quick-view-content");
  if (!modal || !content) return;

  const sizes = getCategorySizes(product.category, product.sizes);
  const stockCount = Number(product.stock) || 0;
  const inStock = stockCount > 0;
  const defaultSize = sizes[0];
  const imageSrc = resolveShopImageUrl(product.imageUrl);
  const categoryBadge = formatCategoryBadge(product.category);

  content.className = "grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-stretch min-w-0";

  content.innerHTML = `
    <div class="md:col-span-5 min-w-0 flex flex-col justify-between bg-zinc-50 rounded-2xl p-3 border border-zinc-200/80">
      <div class="relative h-52 sm:h-60 rounded-xl overflow-hidden bg-white border border-zinc-200/60">
        <img src="${imageSrc}"
             alt="${product.name}"
             class="w-full h-full object-cover ${!inStock ? "grayscale opacity-75" : ""}" />
        <span class="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-orange-600/95 text-white text-[9px] font-black uppercase tracking-widest shadow-sm">
          ${categoryBadge}
        </span>
      </div>

      <div class="grid grid-cols-3 gap-1.5 mt-2.5 text-center">
        <div class="bg-white rounded-xl py-1.5 px-1 border border-zinc-200/70 min-w-0">
          <span class="block text-[9px] font-black uppercase text-zinc-900 truncate">All-Day Fit</span>
          <span class="block text-[9px] text-zinc-500 truncate">Soft Cushion</span>
        </div>
        <div class="bg-white rounded-xl py-1.5 px-1 border border-zinc-200/70 min-w-0">
          <span class="block text-[9px] font-black uppercase text-zinc-900 truncate">Upper Build</span>
          <span class="block text-[9px] text-zinc-500 truncate">Breathable</span>
        </div>
        <div class="bg-white rounded-xl py-1.5 px-1 border border-zinc-200/70 min-w-0">
          <span class="block text-[9px] font-black uppercase text-orange-600 truncate">30-Day</span>
          <span class="block text-[9px] text-zinc-500 truncate">Easy Swap</span>
        </div>
      </div>
    </div>

    <div class="md:col-span-7 min-w-0 flex flex-col justify-between pr-0 md:pr-5">
      <div class="space-y-3 min-w-0">
        <span class="inline-block bg-orange-50 text-orange-600 border border-orange-200/70 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest">
          ${categoryBadge}
        </span>

        <div>
          <h2 id="qv-modal-title" class="text-xl sm:text-2xl font-black text-zinc-950 tracking-tight leading-snug break-words">
            ${product.name}
          </h2>
          <p class="text-xl sm:text-2xl font-black text-zinc-950 mt-1">
            $${Number(product.price).toFixed(2)}
          </p>
        </div>

        <p class="text-xs sm:text-sm text-zinc-600 leading-relaxed">
          ${product.description || "Flexible and lightweight sneakers for daily use. Designed to keep your feet comfortable throughout the day."}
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

        <div class="flex items-center justify-between gap-2 pt-0.5 text-xs">
          <span class="font-bold flex items-center gap-1.5 ${inStock ? "text-emerald-600" : "text-red-600"}">
            <span class="w-2 h-2 rounded-full shrink-0 ${inStock ? "bg-emerald-500" : "bg-red-500"}"></span>
            <span>${inStock ? `${stockCount} pairs in stock` : "Out of stock"}</span>
          </span>
          <span class="text-zinc-500 font-medium">Dispatch within 24–48h</span>
        </div>

        <div class="bg-zinc-50 border border-zinc-200/70 rounded-xl px-3.5 py-2.5 flex items-center justify-between text-[11px]">
          <span class="text-zinc-500 font-semibold">True to EU sizing &bull; Free size exchange</span>
          <span class="font-black text-zinc-900">${product.brand || "STRIDE"}</span>
        </div>
      </div>

      <button type="button"
              id="qv-add-btn"
              ${!inStock ? "disabled" : ""}
              class="mt-4 w-full py-3.5 px-5 rounded-2xl font-black text-xs uppercase tracking-widest text-white transition flex items-center justify-center gap-2 cursor-pointer ${inStock ? "bg-orange-600 hover:bg-orange-500 shadow-lg shadow-orange-600/20 active:scale-[0.99]" : "bg-zinc-300 cursor-not-allowed"}">
        ${inStock ? `
          <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
          </svg>
          <span>Add to Shopping Bag</span>
        ` : "Out of Stock"}
      </button>
    </div>
  `;

  modal.classList.remove("hidden");
  modal.classList.add("flex");
  document.body.classList.add("overflow-hidden");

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
        imageUrl: imageSrc,
        stock: stockCount,
        size: selectedSize,
        quantity: 1
      };

      addItemToCart(item);
      closeQuickViewModal();
      showAddToBagPopup(item);
    });
  }
}

// LOCALSTORAGE WISHLIST, CART & CONFIRMATION POPUP
function toggleWishlistItem(item) {
  let wishlist = JSON.parse(localStorage.getItem("stride_wishlist")) || [];
  const exists = wishlist.some((w) => String(w.id) === String(item.id));
  wishlist = exists
    ? wishlist.filter((w) => String(w.id) !== String(item.id))
    : [...wishlist, item];
  localStorage.setItem("stride_wishlist", JSON.stringify(wishlist));
  window.dispatchEvent(new Event("storageUpdate"));
}

function addItemToCart(item) {
  if (!hasActiveSession()) {
    redirectToLogin();
    return;
  }

  let cart = JSON.parse(localStorage.getItem("stride_cart")) || [];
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

function showAddToBagPopup(item) {
  document.getElementById("stride-bag-popup")?.remove();
  if (bagPopupTimer) clearTimeout(bagPopupTimer);

  const cart = JSON.parse(localStorage.getItem("stride_cart")) || [];
  const totalItems = cart.reduce((sum, entry) => sum + (Number(entry.quantity) || 1), 0);
  const subtotal = cart.reduce(
    (sum, entry) => sum + (Number(entry.price) || 0) * (Number(entry.quantity) || 1),
    0
  );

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
          <img src="${item.imageUrl || "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=300&q=80"}"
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
        <a href="../checkout/checkout.html"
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

// FILTER, SEARCH, RESET & STORAGE LISTENERS
document.querySelectorAll('input[name="category-filter"]').forEach((radio) => {
  radio.addEventListener("change", () => filterAndRenderProducts(false));
});
searchInput?.addEventListener("input", () => filterAndRenderProducts(false));
sortSelect?.addEventListener("change", () => filterAndRenderProducts(false));
inStockCheckbox?.addEventListener("change", () => filterAndRenderProducts(false));

resetFiltersBtn?.addEventListener("click", () => {
  const allRadio = document.querySelector('input[name="category-filter"][value="All"]');
  if (allRadio) allRadio.checked = true;
  if (searchInput) searchInput.value = "";
  if (sortSelect) sortSelect.value = "default";
  if (inStockCheckbox) inStockCheckbox.checked = false;
  filterAndRenderProducts(false);
});

window.addEventListener("storageUpdate", syncShopWishlistButtons);

// INITIALIZE SHOP PAGE
initQuickViewControls();
initShop();
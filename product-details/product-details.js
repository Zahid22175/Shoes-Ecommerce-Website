// product-details/product-details.js
import { db } from "../firebase-config.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const container = document.getElementById("product-details-container");

const MEN_EU_SIZES = ["39", "40", "41", "42", "43", "44", "45"];
const WOMEN_EU_SIZES = ["36", "37", "38", "39", "40", "41"];
const ALL_EU_SIZES = ["36", "37", "38", "39", "40", "41", "42", "43", "44", "45"];

function resolveDetailImageUrl(rawUrl = "") {
  const value = String(rawUrl || "").trim();
  const fallback = "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=85";

  if (!value) return fallback;
  if (/^(https?:\/\/|data:|blob:)/i.test(value)) return value;

  const cleanRelative = value.replace(/^(\.\.\/|\.\/|\/)+/, "");
  return `../${cleanRelative}`;
}

function formatDetailCategory(category = "") {
  const raw = String(category || "").trim();
  if (!raw) return "Sneakers";
  const lower = raw.toLowerCase();
  if (lower === "sport" || lower === "sports" || lower.includes("sport") || lower.includes("track")) {
    return "Sport";
  }
  return raw;
}

function getDetailSizes(category = "", rawSizes = null, sizeStock = null) {
  const cat = String(category || "").trim().toLowerCase();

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

async function loadProductDetails() {
  if (!container) return;

  const urlParams = new URLSearchParams(window.location.search);
  const productId = urlParams.get("id");

  if (!productId) {
    container.innerHTML = `
      <div class="col-span-full text-center py-20 bg-white rounded-3xl border border-zinc-200 shadow-sm px-4">
        <p class="text-zinc-900 font-extrabold text-lg">Product not found.</p>
        <p class="text-zinc-500 text-xs sm:text-sm mt-1">Open a shoe from the Shop or Home catalog to view its full details.</p>
        <a href="../shop/shop.html" class="inline-block mt-5 px-6 py-3 bg-orange-600 text-white font-black text-xs uppercase tracking-wider rounded-full hover:bg-orange-500 transition shadow-md shadow-orange-600/20">Return to Shop</a>
      </div>
    `;
    return;
  }

  try {
    const docRef = doc(db, "products", productId);
    const docSnap = await getDoc(docRef);

    if (!docSnap.exists()) {
      container.innerHTML = `
        <div class="col-span-full text-center py-20 bg-white rounded-3xl border border-zinc-200 shadow-sm px-4">
          <p class="text-zinc-900 font-extrabold text-lg">This shoe no longer exists in inventory.</p>
          <a href="../shop/shop.html" class="inline-block mt-5 px-6 py-3 bg-orange-600 text-white font-black text-xs uppercase tracking-wider rounded-full hover:bg-orange-500 transition">Browse Catalog</a>
        </div>
      `;
      return;
    }

    const product = { id: docSnap.id, ...docSnap.data() };
    renderProductDetails(product);
  } catch (error) {
    container.innerHTML = `
      <div class="col-span-full text-center py-20 bg-white rounded-3xl border border-red-200 text-red-600 font-semibold px-4">
        Error loading product: ${error.message}
      </div>
    `;
  }
}

function renderProductDetails(product) {
  const stockCount = Number(product.stock) || 0;
  const inStock = stockCount > 0;
  const sizes = getDetailSizes(product.category, product.sizes, product.sizeStock);
  const imageSrc = resolveDetailImageUrl(product.imageUrl);
  const categoryBadge = formatDetailCategory(product.category);

  const defaultIdx = Math.min(2, sizes.length - 1);
  let selectedSize = sizes[defaultIdx] || sizes[0] || "41";

  const wishlist = JSON.parse(localStorage.getItem("stride_wishlist")) || [];
  let isWishlisted = wishlist.some((w) => String(w.id) === String(product.id));

  container.innerHTML = `
    <!-- Left Image Showcase -->
    <div class="lg:col-span-6 bg-gradient-to-b from-zinc-100 to-zinc-50 rounded-3xl border border-zinc-200/80 p-6 sm:p-8 flex items-center justify-center relative overflow-hidden shadow-sm">
      <span class="absolute top-5 left-5 bg-orange-600 text-white text-xs font-black uppercase tracking-widest px-4 py-1.5 rounded-full shadow">
        ${categoryBadge}
      </span>
      <img src="${imageSrc}"
           alt="${product.name}"
           class="w-full h-72 sm:h-96 object-cover rounded-2xl shadow-xl transform hover:scale-105 transition duration-700 ${!inStock ? 'grayscale opacity-75' : ''}" />
    </div>

    <!-- Right Product Info & Actions -->
    <div class="lg:col-span-6 space-y-6">
      <div>
        <div class="flex items-center justify-between gap-3 mb-1">
          <p class="text-xs font-black uppercase tracking-widest text-orange-600">${product.brand || "STRIDE Originals"}</p>
          <a href="../shop/shop.html" class="text-xs font-bold text-zinc-500 hover:text-orange-600 transition">&larr; Back to Shop</a>
        </div>
        <h1 class="text-3xl sm:text-4xl font-black tracking-tight text-zinc-950">${product.name}</h1>
        <p class="text-3xl font-black text-zinc-900 mt-3">$${Number(product.price).toFixed(2)}</p>
      </div>

      <p class="text-zinc-600 text-sm sm:text-base leading-relaxed">
        ${product.description || "Engineered with responsive carbon-plate cushioning, ultra-breathable technical knit upper, and high-traction rubber outsole designed for all-day athletic performance and street comfort."}
      </p>

      <!-- Size Selection -->
      <div>
        <label class="block text-xs font-black uppercase tracking-wider text-zinc-700 mb-3">
          Select EU Size <span id="detail-selected-size-label" class="text-orange-600 ml-1">(EU ${selectedSize})</span>
        </label>
        <div id="size-selector" class="flex flex-wrap gap-2.5">
          ${sizes.map((s, idx) => `
            <button type="button"
                    class="size-btn px-4 sm:px-5 py-2.5 rounded-2xl text-xs font-extrabold border transition cursor-pointer ${idx === defaultIdx
      ? "border-orange-600 bg-orange-50 text-orange-600"
      : "border-zinc-200 bg-white text-zinc-800 hover:border-orange-500"
    }"
                    data-size="${s}">
              EU ${s}
            </button>
          `).join("")}
        </div>
      </div>

      <!-- Stock Status -->
      <div class="flex items-center space-x-2">
        <span class="w-2.5 h-2.5 rounded-full ${inStock ? "bg-emerald-500 animate-pulse" : "bg-red-500"}"></span>
        <span class="text-xs font-bold ${inStock ? "text-emerald-700" : "text-red-700"}">
          ${inStock ? `${stockCount} pairs available in stock` : "Currently Sold Out"}
        </span>
      </div>

      <!-- Add to Cart & Wishlist Actions -->
      <div class="pt-6 border-t border-zinc-200 flex flex-col sm:flex-row gap-3.5">
        <button type="button"
                id="detail-wishlist-btn"
                class="px-5 py-4 rounded-full font-black text-xs uppercase tracking-wider border transition flex items-center justify-center gap-2 cursor-pointer ${isWishlisted
      ? "bg-orange-50 border-orange-400 text-orange-600"
      : "bg-white border-zinc-200 text-zinc-800 hover:border-orange-500 hover:text-orange-600"
    }">
          <svg class="w-4 h-4 ${isWishlisted ? "fill-current" : ""}" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
          </svg>
          <span>${isWishlisted ? "Wishlisted" : "Wishlist"}</span>
        </button>

        <button type="button"
                id="add-to-cart-detail-btn"
                ${!inStock ? "disabled" : ""}
                class="flex-1 py-4 rounded-full font-black text-xs uppercase tracking-wider text-white transition shadow-lg cursor-pointer ${inStock
      ? "bg-orange-600 hover:bg-orange-500 shadow-orange-600/25"
      : "bg-zinc-300 cursor-not-allowed"
    }">
          ${inStock ? "Add to Bag" : "Out of Stock"}
        </button>
      </div>
    </div>
  `;

  const sizeLabelEl = document.getElementById("detail-selected-size-label");
  document.querySelectorAll(".size-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".size-btn").forEach((b) => {
        b.classList.remove("border-orange-600", "bg-orange-50", "text-orange-600");
        b.classList.add("border-zinc-200", "bg-white", "text-zinc-800");
      });
      btn.classList.remove("border-zinc-200", "bg-white", "text-zinc-800");
      btn.classList.add("border-orange-600", "bg-orange-50", "text-orange-600");
      selectedSize = btn.dataset.size;
      if (sizeLabelEl) sizeLabelEl.textContent = `(EU ${selectedSize})`;
    });
  });

  const wishBtn = document.getElementById("detail-wishlist-btn");
  wishBtn?.addEventListener("click", () => {
    let currentWishlist = JSON.parse(localStorage.getItem("stride_wishlist")) || [];
    const exists = currentWishlist.some((w) => String(w.id) === String(product.id));

    if (exists) {
      currentWishlist = currentWishlist.filter((w) => String(w.id) !== String(product.id));
      isWishlisted = false;
    } else {
      currentWishlist.push({
        id: product.id,
        name: product.name,
        price: Number(product.price),
        imageUrl: imageSrc
      });
      isWishlisted = true;
    }

    localStorage.setItem("stride_wishlist", JSON.stringify(currentWishlist));
    window.dispatchEvent(new Event("storageUpdate"));

    wishBtn.className = `px-5 py-4 rounded-full font-black text-xs uppercase tracking-wider border transition flex items-center justify-center gap-2 cursor-pointer ${isWishlisted
        ? "bg-orange-50 border-orange-400 text-orange-600"
        : "bg-white border-zinc-200 text-zinc-800 hover:border-orange-500 hover:text-orange-600"
      }`;
    const svg = wishBtn.querySelector("svg");
    const span = wishBtn.querySelector("span");
    if (svg) svg.classList.toggle("fill-current", isWishlisted);
    if (span) span.textContent = isWishlisted ? "Wishlisted" : "Wishlist";
  });

  if (inStock) {
    document.getElementById("add-to-cart-detail-btn")?.addEventListener("click", () => {
      const item = {
        id: product.id,
        name: product.name,
        price: Number(product.price),
        imageUrl: imageSrc,
        stock: stockCount,
        size: selectedSize,
        quantity: 1
      };

      let cart = JSON.parse(localStorage.getItem("stride_cart")) || [];
      const existingIndex = cart.findIndex((c) => String(c.id) === String(item.id) && String(c.size) === String(item.size));

      if (existingIndex > -1) {
        if (cart[existingIndex].quantity < item.stock) {
          cart[existingIndex].quantity += 1;
        }
      } else {
        cart.push(item);
      }

      localStorage.setItem("stride_cart", JSON.stringify(cart));
      window.dispatchEvent(new Event("storageUpdate"));

      const cartDrawer = document.getElementById("cart-drawer");
      if (cartDrawer) cartDrawer.classList.remove("translate-x-full");
    });
  }
}

loadProductDetails();
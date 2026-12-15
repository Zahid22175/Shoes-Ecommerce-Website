import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// PATH DETECTION (ROOT VS SUBFOLDER) & SIZE CHART DATA
const isSubfolder =
  window.location.pathname.includes("/blog/") ||
  window.location.pathname.includes("/shop/") ||
  window.location.pathname.includes("/about/") ||
  window.location.pathname.includes("/contact/") ||
  window.location.pathname.includes("/checkout/") ||
  window.location.pathname.includes("/orders/") ||
  window.location.pathname.includes("/product-details/") ||
  window.location.pathname.includes("/auth/") ||
  window.location.pathname.includes("/admin/");

const basePath = isSubfolder ? "../" : "./";

const SIZE_CHART = [
  { eu: "36", usM: "4", usW: "5.5", uk: "3", cm: 22.5 },
  { eu: "37", usM: "5", usW: "6.5", uk: "4", cm: 23.2 },
  { eu: "38", usM: "5.5", usW: "7", uk: "4.5", cm: 23.8 },
  { eu: "39", usM: "6.5", usW: "8", uk: "5.5", cm: 24.5 },
  { eu: "40", usM: "7", usW: "8.5", uk: "6", cm: 25.0 },
  { eu: "41", usM: "8", usW: "9.5", uk: "7", cm: 25.8 },
  { eu: "42", usM: "8.5", usW: "10", uk: "7.5", cm: 26.2 },
  { eu: "43", usM: "9.5", usW: "11", uk: "8.5", cm: 27.1 },
  { eu: "44", usM: "10", usW: "11.5", uk: "9", cm: 27.5 },
  { eu: "45", usM: "11", usW: "12.5", uk: "10", cm: 28.3 },
  { eu: "46", usM: "12", usW: "13.5", uk: "11", cm: 29.2 }
];

// APP INITIALIZATION & STORAGE SYNC LISTENERS====
document.addEventListener("DOMContentLoaded", () => {
  injectLayout();
  renderStrideFooter();
  populateSizeGuideTable();
  highlightActiveNav();
  setupCommonListeners();
  checkAuthUser();
  renderWishlistDrawer();
  renderCartDrawer();
});

window.addEventListener("storageUpdate", () => {
  renderWishlistDrawer();
  renderCartDrawer();
});

// NAVBAR, SIDEBARS & MODALS INJECTION
function injectLayout() {
  const headerHTML = `
    <!-- Navigation Bar -->
    <nav class="bg-white/95 backdrop-blur-xl border-b border-zinc-200/70 sticky top-0 z-40 w-full
     transition-all duration-300">

      <div class="max-w-7xl 2xl:max-w-[90rem] mx-auto px-3 sm:px-6 lg:px-8">
        <div class="flex justify-between h-16 sm:h-20 items-center gap-2 min-w-0">

          <!-- Hamburger Button -->
          <div class="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <button id="mobile-menu-btn" type="button" class="md:hidden p-2 rounded-xl text-zinc-900 
              hover:bg-zinc-100 hover:text-orange-600 transition focus:outline-none cursor-pointer"
              aria-label="Open Navigation Menu">

              <svg class="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M4 6h16M4 12h16M4 18h16"/>
              </svg>
            </button>

            <a href="${basePath}index.html" class="text-xl sm:text-3xl font-black tracking-tighter text-zinc-950
             uppercase whitespace-nowrap">
              STRIDE<span class="text-orange-600">.</span>
            </a>
          </div>

          <!-- Desktop & Large-Tablet Navigation Links -->
          <div class="hidden md:flex items-center space-x-5 lg:space-x-8 xl:space-x-10 min-w-0">
            <a href="${basePath}index.html" data-nav-page="home" class="nav-link inline-flex flex-col
              items-center text-xs font-extrabold uppercase tracking-[0.18em] lg:tracking-[0.2em] text-zinc-600
              hover:text-orange-600 transition py-1 whitespace-nowrap">
              <span>Home</span>
              <span class="nav-indicator hidden h-0.5 w-full bg-orange-600 rounded-full mt-1"></span>
            </a>

            <a href="${basePath}shop/shop.html" data-nav-page="shop" class="nav-link inline-flex flex-col
              items-center text-xs font-extrabold uppercase tracking-[0.18em] lg:tracking-[0.2em] text-zinc-600
              hover:text-orange-600 transition py-1 whitespace-nowrap">
              <span>Shop</span>
              <span class="nav-indicator hidden h-0.5 w-full bg-orange-600 rounded-full mt-1"></span>
            </a>
            
            <a href="${basePath}blog/blog.html" data-nav-page="blog" class="nav-link inline-flex flex-col 
              items-center text-xs font-extrabold uppercase tracking-[0.18em] lg:tracking-[0.2em] text-zinc-600 
              hover:text-orange-600 transition py-1 whitespace-nowrap">
              <span>Blog</span>
              <span class="nav-indicator hidden h-0.5 w-full bg-orange-600 rounded-full mt-1"></span>
            </a>

            <a href="${basePath}about/about.html" data-nav-page="about" class="nav-link inline-flex flex-col
              items-center text-xs font-extrabold uppercase tracking-[0.18em] lg:tracking-[0.2em] text-zinc-600
              hover:text-orange-600 transition py-1 whitespace-nowrap">
              <span>About</span>
              <span class="nav-indicator hidden h-0.5 w-full bg-orange-600 rounded-full mt-1"></span>
            </a>

            <a href="${basePath}contact/contact.html" data-nav-page="contact" class="nav-link inline-flex flex-col 
              items-center text-xs font-extrabold uppercase tracking-[0.18em] lg:tracking-[0.2em] text-zinc-600
              hover:text-orange-600 transition py-1 whitespace-nowrap">
              <span>Contact</span>
              <span class="nav-indicator hidden h-0.5 w-full bg-orange-600 rounded-full mt-1"></span>
            </a>
          </div>

          <!-- Wishlist, Cart & Auth Controls -->
          <div class="flex items-center gap-0.5 sm:gap-2 lg:gap-3 shrink-0">

            <!-- Wishlist Drawer Trigger -->
            <button id="wishlist-btn" type="button" class="relative p-2 sm:p-2.5 rounded-full hover:bg-zinc-100
             text-zinc-800 hover:text-orange-600 transition cursor-pointer" aria-label="Wishlist">

              <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/></svg>
              <span id="wishlist-badge" class="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 bg-orange-600 text-white text-[9px] rounded-full h-4 w-4 flex items-center justify-center font-black">0</span>
            </button>

            <!-- Cart Drawer Trigger -->
            <button id="cart-btn" type="button" class="relative p-2 sm:p-2.5 rounded-full hover:bg-zinc-100
             text-zinc-800 hover:text-orange-600 transition cursor-pointer" aria-label="Cart">

              <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"/></svg>
              <span id="cart-badge" class="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 bg-zinc-950 text-white text-[9px] rounded-full h-4 w-4 flex items-center justify-center font-black">0</span>
            </button>

            <!-- Tablet & Desktop Auth Container -->
            <div id="auth-container" class="hidden sm:block">
              <a href="${basePath}auth/auth.html" class="inline-block bg-zinc-950 hover:bg-orange-600 text-white
                px-4 sm:px-5 lg:px-6 py-2 sm:py-2.5 lg:py-3 rounded-full text-xs font-black uppercase tracking-wider
                transition-all duration-300 shadow-md shadow-zinc-950/10 whitespace-nowrap">
                Login
              </a>
            </div>
          </div>
        </div>
      </div>
    </nav>

    <!-- Slide-In Drawer -->
    <div id="mobile-drawer-backdrop" class="fixed inset-0 z-40 md:hidden bg-zinc-950/60 backdrop-blur-xs
        opacity-0 pointer-events-none transition-opacity duration-300">
    </div>

    <!-- Slide-In Mobile Navigation Drawer -->
    <aside id="mobile-menu" class="fixed inset-y-0 left-0 z-50 md:hidden w-[min(85vw,340px)] max-w-full bg-white
        border-r border-zinc-200/90 shadow-2xl -translate-x-full transition-transform duration-300 ease-out flex
        flex-col justify-between overflow-y-auto overflow-x-hidden">

      <div class="min-w-0">

        <!-- Drawer Top Header -->
        <div class="flex items-center justify-between px-4 sm:px-5 py-4 bg-zinc-950 text-white border-b border-zinc-800">
          <a href="${basePath}index.html" class="text-xl font-black tracking-tighter uppercase">
            STRIDE<span class="text-orange-500">.</span>
          </a>

          <button id="close-mobile-menu" type="button" aria-label="Close Menu"
            class="w-9 h-9 rounded-xl bg-zinc-900 hover:bg-orange-600 text-zinc-300 hover:text-white flex 
            items-center justify-center transition cursor-pointer">
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <!-- Drawer Navigation Links -->
        <div class="px-4 sm:px-5 py-5 space-y-1.5 border-b border-zinc-100">
          <span class="block text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400 mb-2.5">Menu</span>

          <a href="${basePath}index.html" data-nav-page="home" class="mobile-nav-link flex items-center 
             justify-between px-3 py-2.5 rounded-xl text-sm font-black uppercase tracking-wider text-zinc-700
             hover:bg-orange-50/70 hover:text-orange-600 transition">

            <span>Home</span>
            <span class="mobile-nav-dot hidden w-2 h-2 rounded-full bg-orange-600"></span>
          </a>

          <a href="${basePath}shop/shop.html" data-nav-page="shop" class="mobile-nav-link flex items-center
             justify-between px-3 py-2.5 rounded-xl text-sm font-black uppercase tracking-wider text-zinc-700 
             hover:bg-orange-50/70 hover:text-orange-600 transition">

            <span>Shop</span>
            <span class="mobile-nav-dot hidden w-2 h-2 rounded-full bg-orange-600"></span>
          </a>

          <a href="${basePath}blog/blog.html" data-nav-page="blog" class="mobile-nav-link flex items-center 
             justify-between px-3 py-2.5 rounded-xl text-sm font-black uppercase tracking-wider text-zinc-700 
             hover:bg-orange-50/70 hover:text-orange-600 transition">

            <span>Blog</span>
            <span class="mobile-nav-dot hidden w-2 h-2 rounded-full bg-orange-600"></span>
          </a>

          <a href="${basePath}about/about.html" data-nav-page="about" class="mobile-nav-link flex items-center 
             justify-between px-3 py-2.5 rounded-xl text-sm font-black uppercase tracking-wider text-zinc-700 
             hover:bg-orange-50/70 hover:text-orange-600 transition">

            <span>About US</span>
            <span class="mobile-nav-dot hidden w-2 h-2 rounded-full bg-orange-600"></span>
          </a>

          <a href="${basePath}contact/contact.html" data-nav-page="contact" class="mobile-nav-link flex items-center
             justify-between px-3 py-2.5 rounded-xl text-sm font-black uppercase tracking-wider text-zinc-700 
             hover:bg-orange-50/70 hover:text-orange-600 transition">

            <span>Contact US</span>
            <span class="mobile-nav-dot hidden w-2 h-2 rounded-full bg-orange-600"></span>
          </a>
        </div>
      </div>

      <!-- Bottom Auth & Quick Info -->
      <div class="p-4 sm:p-5 bg-zinc-50/80 border-t border-zinc-100 space-y-4 min-w-0">
        <div id="mobile-auth-container">

          <a href="${basePath}auth/auth.html" class="block w-full text-center bg-zinc-950 hover:bg-orange-600 
          text-white py-3.5 rounded-full text-xs font-black uppercase tracking-widest transition shadow-lg">
            Login / Register
          </a>
        </div>

        <p class="text-[11px] text-zinc-400 text-center font-medium">
          STRIDE Footwear &bull; EU 36–46
        </p>
      </div>
    </aside>

    <!-- Wishlist Slide -->
    <div id="wishlist-drawer" class="fixed inset-y-0 right-0 max-w-full hidden transform translate-x-full 
    transition-transform duration-300 ease-in-out z-50">
    
      <div class="w-screen max-w-[min(100vw,28rem)] h-full bg-white shadow-2xl border-l 
       border-zinc-200 flex flex-col overflow-x-hidden">
       
        <div class="p-4 sm:p-6 flex items-center justify-between border-b border-zinc-100 
         bg-zinc-950 text-white shrink-0">
          <div class="flex items-center space-x-2 min-w-0">

            <span class="w-2 h-2 rounded-full bg-orange-500 shrink-0"></span>
            <h2 class="text-xs font-black uppercase tracking-[0.2em] truncate">Saved Wishlist</h2>
          </div>

          <button id="close-wishlist" type="button" aria-label="Close Wishlist" class="text-zinc-400
           hover:text-white p-1 transition cursor-pointer shrink-0">
            <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
        
        <div id="wishlist-items-container" class="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 min-w-0"></div>
      </div>
    </div>

    <!-- Shopping Bag Slide -->
    <div id="cart-drawer" class="fixed inset-y-0 right-0 max-w-full hidden transform translate-x-full 
    transition-transform duration-300 ease-in-out z-50">
    
      <div class="w-screen max-w-[min(100vw,28rem)] h-full bg-white shadow-2xl border-l 
      border-zinc-200 flex flex-col overflow-x-hidden">

        <div class="p-4 sm:p-6 flex items-center justify-between border-b border-zinc-100
         bg-zinc-950 text-white shrink-0">
          <div class="flex items-center space-x-2 min-w-0">

            <span class="w-2 h-2 rounded-full bg-orange-500 shrink-0"></span>
            <h2 class="text-xs font-black uppercase tracking-[0.2em] truncate">Shopping Bag</h2>
          </div>

          <button id="close-cart" type="button" aria-label="Close Shopping Bag" class="text-zinc-400 
          hover:text-white p-1 transition cursor-pointer shrink-0">
            <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
        
        <div id="cart-items-container" class="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 min-w-0"></div>
        <div class="p-4 sm:p-6 border-t border-zinc-200 bg-zinc-50 shrink-0">
          <div class="flex justify-between mb-4 font-black text-zinc-950 text-sm sm:text-base">
            <span>Subtotal:</span>
            <span id="cart-subtotal">$0.00</span>
          </div>
          <a href="${basePath}checkout/checkout.html" class="block w-full bg-zinc-950 hover:bg-orange-600 
           text-white text-center py-3.5 sm:py-4 rounded-full text-xs font-black uppercase tracking-widest
           transition shadow-xl shadow-zinc-950/20">Proceed to Checkout</a>
        </div>
      </div>
    </div>

    <!-- Quick View Modal -->
    <div id="quick-view-modal" class="fixed inset-0 bg-zinc-950/70 backdrop-blur-md hidden items-center
     justify-center z-50 p-3 sm:p-6 overflow-y-auto">

      <div class="bg-white rounded-2xl sm:rounded-3xl max-w-2xl lg:max-w-3xl w-full max-h-[90dvh] 
      overflow-y-auto p-4 sm:p-8 relative shadow-2xl border border-zinc-100 my-auto min-w-0">
        
      <button id="close-quick-view" type="button" aria-label="Close Quick View"
          class="absolute top-3.5 right-3.5 sm:top-5 sm:right-5 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full
            bg-zinc-100 text-zinc-700 hover:bg-orange-600 hover:text-white flex items-center justify-center
            transition cursor-pointer shadow-xs">
          <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
        
        <div id="quick-view-content" class="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 lg:gap-8 
        items-stretch min-w-0"></div>
      </div>
    </div>

    <!-- Size Guide Modal -->
    <div id="size-guide-modal" class="fixed inset-0 z-50 hidden items-center justify-center bg-zinc-950/75
       backdrop-blur-md p-3 sm:p-6 overflow-y-auto">
       
      <div class="bg-white rounded-2xl sm:rounded-[2.25rem] max-w-2xl w-full relative
          shadow-[0_30px_90px_rgba(0,0,0,0.25)] border border-zinc-200/90 max-h-[90dvh] flex flex-col
          overflow-hidden my-auto min-w-0">

        <div class="flex items-center justify-between gap-3 px-4 sm:px-8 py-4 bg-white border-b 
        border-zinc-100 shrink-0">

          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-2 h-2 rounded-full bg-orange-600 shrink-0"></span>
            <span class="text-xs font-black uppercase tracking-[0.14em] sm:tracking-[0.18em] text-zinc-900 truncate">
              STRIDE EU Size Guide
            </span>
          </div>

          <button type="button" id="close-size-guide-btn" aria-label="Close size guide"
            class="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-zinc-100 hover:bg-orange-600 text-zinc-700
             hover:text-white flex items-center justify-center text-sm font-black transition shrink-0 cursor-pointer">
            &#10005;
          </button>
        </div>

        <div class="p-4 sm:p-8 overflow-y-auto space-y-5 sm:space-y-6 min-w-0">
          <div class="bg-[#FAFAFA] border border-zinc-200/80 rounded-2xl sm:rounded-3xl p-4 sm:p-5 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">

              <span class="text-[10px] font-black uppercase tracking-[0.2em] text-orange-600">
                Quick EU Size Finder
              </span>

              <span class="text-[11px] font-bold text-zinc-400">
                Measure heel to longest toe
              </span>
            </div>

            <div class="flex flex-col sm:flex-row sm:items-center gap-3">
              <div class="flex-1 min-w-0">

                <label for="foot-cm-input" class="block text-xs font-bold text-zinc-700 mb-1">
                  Foot Length (in cm)
                </label>

                <input type="number" id="foot-cm-input" step="0.5" min="21" max="32" placeholder="e.g. 25.0"
                  class="w-full bg-white text-zinc-900 placeholder-zinc-400 border border-zinc-200 rounded-xl px-4 py-2.5 text-xs font-bold focus:border-orange-600 focus:ring-2 focus:ring-orange-600/15 focus:outline-none transition" />
              </div>

              <div id="size-finder-result"
                class="sm:w-56 bg-orange-50/60 border border-orange-200/80 rounded-2xl 
                px-4 py-3 text-center sm:text-left shrink-0 min-w-0">

                <span class="block text-[10px] font-black uppercase tracking-wider text-orange-600">
                  Suggested EU Size
                </span>

                <span id="suggested-eu-size" class="block text-sm font-black text-zinc-950 mt-0.5 truncate">
                  Enter cm (22–30)
                </span>
              </div>
            </div>
          </div>

          <div class="overflow-x-auto rounded-2xl border border-zinc-200/80 max-w-full">
            <table class="w-full text-left border-collapse text-xs min-w-[420px]">
              <thead>

                <tr class="bg-[#FAFAFA] border-b border-zinc-200/80 text-[10px] font-black uppercase
                 tracking-wider text-zinc-500">
                  <th class="py-3 px-3 sm:px-4 text-orange-600">EU Size</th>
                  <th class="py-3 px-3 sm:px-4">US Men</th>
                  <th class="py-3 px-3 sm:px-4">US Women</th>
                  <th class="py-3 px-3 sm:px-4">UK</th>
                  <th class="py-3 px-3 sm:px-4">Foot (cm)</th>
                </tr>
              </thead>

              <tbody id="size-guide-tbody" class="divide-y divide-zinc-100 font-bold text-zinc-700"></tbody>
            </table>
          </div>

          <div class="bg-orange-50/70 border-l-4 border-orange-600 rounded-r-2xl p-4">
            <p class="text-xs font-bold text-zinc-800 leading-relaxed">
              <span class="text-orange-600 font-black uppercase tracking-wider mr-1">Fit Tip:</span>
              Men EU sizes run 39–45 and Women EU sizes run 36–41. Between sizes? Go up 1 EU size for daily comfort.
            </p>
          </div>
        </div>
      </div>
    </div>

    <!-- Returns & Exchanges Modal -->
    <div id="returns-modal" class="fixed inset-0 z-50 hidden items-center justify-center bg-zinc-950/75
       backdrop-blur-md p-3 sm:p-6 overflow-y-auto">

      <div class="bg-white rounded-2xl sm:rounded-[2.25rem] max-w-2xl w-full relative
         shadow-[0_30px_90px_rgba(0,0,0,0.25)] border border-zinc-200/90 max-h-[90dvh] flex flex-col 
         overflow-hidden my-auto min-w-0">

        <div class="flex items-center justify-between gap-3 px-4 sm:px-8 py-4 bg-white border-b
         border-zinc-100 shrink-0">

          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-2 h-2 rounded-full bg-orange-600 shrink-0"></span>
            <span class="text-xs font-black uppercase tracking-[0.14em] sm:tracking-[0.18em] text-zinc-900 truncate">
              Returns &amp; Exchanges
            </span>
          </div>

          <button type="button" id="close-returns-modal-btn" aria-label="Close returns modal"
            class="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-zinc-100 hover:bg-orange-600 text-zinc-700 hover:text-white flex items-center justify-center text-sm font-black transition shrink-0 cursor-pointer">
            &#10005;
          </button>
        </div>

        <div class="p-4 sm:p-8 overflow-y-auto space-y-5 sm:space-y-6 text-xs sm:text-sm text-zinc-600 min-w-0">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
            <div class="bg-[#FAFAFA] border border-zinc-200/80 rounded-2xl p-3.5 min-w-0">

              <span class="block text-[10px] font-black uppercase tracking-widest text-orange-600">
                Timeframe
              </span>

              <p class="text-sm font-black text-zinc-950 mt-1">7 Days</p>
              <p class="text-[11px] text-zinc-500 mt-0.5">From delivery date</p>
            </div>

            <div class="bg-[#FAFAFA] border border-zinc-200/80 rounded-2xl p-3.5 min-w-0">
              <span class="block text-[10px] font-black uppercase tracking-widest text-orange-600">
                Sizing
              </span>

              <p class="text-sm font-black text-zinc-950 mt-1">Easy Swap</p>
              <p class="text-[11px] text-zinc-500 mt-0.5">Subject to stock</p>
            </div>

            <div class="bg-[#FAFAFA] border border-zinc-200/80 rounded-2xl p-3.5 min-w-0">
              <span class="block text-[10px] font-black uppercase tracking-widest text-orange-600">
                Condition
              </span>

              <p class="text-sm font-black text-zinc-950 mt-1">Unworn Only</p>
              <p class="text-[11px] text-zinc-500 mt-0.5">With original box</p>
            </div>
          </div>

          <div class="inline-flex flex-wrap p-1 rounded-2xl bg-orange-50/70 border border-orange-200/80 gap-1">
            <button type="button" id="tab-return-rules" class="px-3.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs
               font-black uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-sm 
               shadow-orange-600/20 transition cursor-pointer">
              Return Rules
            </button>

            <button type="button" id="tab-exchange-steps" class="px-3.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs 
              font-black uppercase tracking-wider text-orange-700 hover:bg-orange-600 hover:text-white transition 
              cursor-pointer">
              Size Exchange
            </button>
          </div>

          <div id="panel-return-rules" class="space-y-3 sm:space-y-4">
            <div class="bg-[#FAFAFA] border border-zinc-200/80 border-l-4 border-l-orange-600 rounded-2xl p-4">

              <span class="block text-[10px] font-black uppercase tracking-[0.18em] text-orange-600 mb-1">
                Eligibility Summary
              </span>

              <p class="font-bold text-zinc-800 leading-relaxed">
                Footwear can be returned within 7 days of delivery if unworn, clean, and packed in its original box.
              </p>
            </div>

            <div class="space-y-2.5">
              <div class="flex items-start gap-3 p-3 rounded-2xl bg-white border border-zinc-200/70">

                <span class="w-5 h-5 rounded-full bg-orange-50 text-orange-600 text-xs font-black flex 
                items-center justify-center shrink-0 mt-0.5">&#10003;</span>
                
                <p class="text-xs sm:text-sm text-zinc-700 font-medium">
                  Shoes must have clean, scuff-free outsoles and show no signs of outdoor wear or creasing.
                </p>
              </div>

              <div class="flex items-start gap-3 p-3 rounded-2xl bg-white border border-zinc-200/70">
                <span class="w-5 h-5 rounded-full bg-orange-50 text-orange-600 text-xs font-black flex 
                items-center justify-center shrink-0 mt-0.5">&#10003;</span>

                <p class="text-xs sm:text-sm text-zinc-700 font-medium">
                  Include the original shoe box, wrapping paper, and tags without tape or labels stuck 
                  directly on the box.
                </p>
              </div>

              <div class="flex items-start gap-3 p-3 rounded-2xl bg-white border border-zinc-200/70">
                <span class="w-5 h-5 rounded-full bg-orange-50 text-orange-600 text-xs font-black flex 
                items-center justify-center shrink-0 mt-0.5">&#10003;</span>

                <p class="text-xs sm:text-sm text-zinc-700 font-medium">
                  Discounted clearance items or final-sale pairs may have separate terms depending on the promotion.
                </p>
              </div>
            </div>
          </div>

          <div id="panel-exchange-steps" class="hidden space-y-3">
            <div class="flex items-start gap-3 sm:gap-3.5 p-3.5 sm:p-4 rounded-2xl bg-[#FAFAFA] border
             border-zinc-200/80">

              <span class="w-7 h-7 rounded-xl bg-orange-600 text-white text-xs font-black flex items-center
               justify-center shrink-0">01</span>

              <div class="min-w-0">
                <h4 class="text-xs sm:text-sm font-black text-zinc-950 uppercase tracking-wide">Check 
                Target EU Size &amp; Availability</h4>
                
                <p class="text-xs text-zinc-600 mt-1 leading-relaxed">
                  Confirm your foot measurement in cm or EU size first so your replacement pair fits right 
                  the second time.
                </p>
              </div>
            </div>

            <div class="flex items-start gap-3 sm:gap-3.5 p-3.5 sm:p-4 rounded-2xl bg-[#FAFAFA] border 
            border-zinc-200/80">

              <span class="w-7 h-7 rounded-xl bg-orange-600 text-white text-xs font-black flex items-center 
              justify-center shrink-0">02</span>
              
              <div class="min-w-0">
                <h4 class="text-xs sm:text-sm font-black text-zinc-950 uppercase tracking-wide">Pack &amp; 
                Send Back Unworn Pair</h4>

                <p class="text-xs text-zinc-600 mt-1 leading-relaxed">
                  Place the unused shoes inside their original box and outer protective packaging
                   within 7 days of receiving your order.
                </p>
              </div>
            </div>

            <div class="flex items-start gap-3 sm:gap-3.5 p-3.5 sm:p-4 rounded-2xl bg-[#FAFAFA] border 
            border-zinc-200/80">

              <span class="w-7 h-7 rounded-xl bg-orange-600 text-white text-xs font-black flex items-center 
              justify-center shrink-0">03</span>

              <div class="min-w-0">
                <h4 class="text-xs sm:text-sm font-black text-zinc-950 uppercase tracking-wide">Quality Check &amp;
                Replacement Dispatch</h4>

                <p class="text-xs text-zinc-600 mt-1 leading-relaxed">
                  Once our team verifies the pair's condition, your requested replacement EU size is 
                  processed and sent out.
                </p>
              </div>
            </div>
          </div>

          <div class="pt-4 border-t border-zinc-100 flex flex-col sm:flex-row items-stretch sm:items-center 
          justify-between gap-3">

            <button type="button" id="returns-to-size-guide-btn"
              class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 
               hover:bg-orange-600 text-zinc-900 hover:text-white text-xs font-black uppercase tracking-wider
               transition cursor-pointer">

              <span>Open EU Size Guide</span>
              <span>&rarr;</span>
            </button>

            <button type="button" id="returns-got-it-btn"
              class="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black 
              uppercase tracking-widest shadow-md shadow-orange-600/20 transition cursor-pointer">
              Got It
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML("afterbegin", headerHTML);
}

// FOOTER
function renderStrideFooter() {
  let footerContainer = document.getElementById("stride-footer");
  if (!footerContainer) {
    footerContainer = document.createElement("div");
    footerContainer.id = "stride-footer";
    document.body.appendChild(footerContainer);
  }

  footerContainer.className = "w-full max-w-full overflow-visible";

  const currentYear = new Date().getFullYear();

  footerContainer.innerHTML = `
    <footer class="stride-footer-wait relative mt-24 sm:mt-32 w-full max-w-full text-zinc-300 select-none
     overflow-x-clip">

      <!-- Dark Footer -->
      <div class="relative pt-0 pb-6 sm:pb-8">

        <div aria-hidden="true" class="pointer-events-none absolute inset-x-0 bottom-0 top-10 sm:top-14
          bg-[#141416] origin-bottom-left -skew-y-2 border-t-2 border-zinc-800/90 
          shadow-[0_-12px_35px_rgba(0,0,0,0.22)]">
        </div>

        <div aria-hidden="true" class="pointer-events-none absolute inset-x-0 bottom-0 top-14
           sm:top-20 bg-[#141416]">
        </div>

        <div aria-hidden="true" class="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-6
          w-80 sm:w-[520px] h-36 sm:h-48 rounded-full bg-orange-600/15 blur-3xl">
        </div>

        <div class="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-center">

          <img
            src="${basePath}images/Footer.png"
            alt="STRIDE Performance Footwear"
             class="w-72 sm:w-96 lg:w-[440px] h-auto max-h-48 sm:max-h-60 lg:max-h-64 -mt-20 sm:-mt-28
             lg:-mt-32 object-contain drop-shadow-[0_24px_32px_rgba(0,0,0,0.78)] hover:scale-[1.02] 
             transition-transform duration-300"
          />
        </div>
      </div>

      <!-- Background Image & Vignette -->
      <div class="relative bg-[#141416] pt-2 pb-8 overflow-hidden">
        <img
          src="https://images.unsplash.com/photo-1556906781-9a412961c28c?auto=format&fit=crop&w=1600&q=75"
          alt="Sport Shoes" aria-hidden="true"
          class="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-35
           grayscale scale-105"
        />

        <div aria-hidden="true" class="pointer-events-none absolute inset-0 
          bg-gradient-to-b from-[#141416] via-[#141416]/85 to-[#0d0d0f]/95">
        </div>

        <div aria-hidden="true" class="pointer-events-none absolute -bottom-24 right-1/4 w-96  
           h-60 rounded-full bg-orange-600/10 blur-3xl">
        </div>

        <div class="relative z-10 max-w-7xl 2xl:max-w-[90rem] mx-auto px-4 sm:px-6 lg:px-8">

          <!-- Header Row & Social Icons -->
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 
          pb-8 mb-9 border-b border-zinc-800/90">

            <a href="${basePath}index.html" class="inline-flex items-center gap-2.5 group w-fit">
              <span class="w-9 h-9 rounded-xl bg-orange-600 group-hover:bg-orange-500 text-white
               font-black text-lg flex items-center justify-center shadow-sm shadow-orange-600/30 transition-colors">
                S
              </span>

              <div>
                <span class="block text-xl sm:text-2xl font-black tracking-tight text-white uppercase leading-none">
                  STRIDE<span class="text-orange-500">.</span>
                </span>

                <span class="block text-[11px] text-zinc-400 mt-0.5">
                  Footwear &amp; Everyday Street Store
                </span>
              </div>
            </a>

            <!-- Social Links -->
            <div class="flex items-center gap-2.5">
              <a href="https://www.linkedin.com/in/zahid-hussain-88035533a/" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn"
                class="w-9 h-9 rounded-lg bg-zinc-900/90 hover:bg-orange-600 text-zinc-300 hover:text-white border border-zinc-800 hover:border-orange-500 flex items-center justify-center transition-colors">
                <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19ZM8.34 17.34V10.67H6.12V17.34H8.34ZM7.23 9.75C7.98 9.75 8.45 9.25 8.45 8.63C8.44 7.99 7.98 7.5 7.25 7.5C6.52 7.5 6.04 7.99 6.04 8.63C6.04 9.25 6.5 9.75 7.22 9.75H7.23ZM17.88 17.34V13.56C17.88 11.53 16.8 10.59 15.36 10.59C14.2 10.59 13.68 11.23 13.39 11.68V10.67H11.17C11.2 11.15 11.17 17.34 11.17 17.34H13.39V13.62C13.39 13.42 13.41 13.22 13.47 13.08C13.63 12.68 13.99 12.27 14.6 12.27C15.39 12.27 15.71 12.87 15.71 13.75V17.34H17.88Z"/>
                </svg>
              </a>

              <a href="https://github.com/Zahid22175" target="_blank" rel="noopener noreferrer" aria-label="GitHub"
                class="w-9 h-9 rounded-lg bg-zinc-900/90 hover:bg-orange-600 text-zinc-300 hover:text-white border border-zinc-800 hover:border-orange-500 flex items-center justify-center transition-colors">
                <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M12 2C6.475 2 2 6.475 2 12C2 16.425 4.8625 20.1625 8.8375 21.4875C9.3375 21.575 9.525 21.275 9.525 21.0125C9.525 20.775 9.5125 19.9875 9.5125 19.15C7 19.6125 6.35 18.5375 6.15 17.975C6.0375 17.6875 5.55 16.8 5.125 16.5625C4.775 16.375 4.275 15.9125 5.1125 15.9C5.9 15.8875 6.4625 16.625 6.65 16.925C7.55 18.4375 8.9875 18.0125 9.5625 17.75C9.65 17.1 9.9125 16.6625 10.2 16.4125C7.975 16.1625 5.65 15.3 5.65 11.475C5.65 10.3875 6.0375 9.4875 6.675 8.7875C6.575 8.5375 6.225 7.5125 6.775 6.1375C6.775 6.1375 7.6125 5.875 9.525 7.1625C10.325 6.9375 11.175 6.825 12.025 6.825C12.875 6.825 13.725 6.9375 14.525 7.1625C16.4375 5.8625 17.275 6.1375 17.275 6.1375C17.825 7.5125 17.475 8.5375 17.375 8.7875C18.0125 9.4875 18.4 10.375 18.4 11.475C18.4 15.3125 16.0625 16.1625 13.8375 16.4125C14.2 16.725 14.5125 17.325 14.5125 18.2625C14.5125 19.6 14.5 20.675 14.5 21.0125C14.5 21.275 14.6875 21.5875 15.1875 21.4875C19.1375 20.1625 22 16.4125 22 12C22 6.475 17.525 2 12 2Z"/>
                </svg>
              </a>

              <a href="https://www.facebook.com/zahidkhan.zahidkhan.779642" target="_blank" rel="noopener noreferrer" aria-label="Facebook"
                class="w-9 h-9 rounded-lg bg-zinc-900/90 hover:bg-orange-600 text-zinc-300 hover:text-white border border-zinc-800 hover:border-orange-500 flex items-center justify-center transition-colors">
                <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M13.5 9H16V6H13.5C11.57 6 10 7.57 10 9.5V11H8V14H10V21H13V14H15.5L16 11H13V9.5C13 9.22 13.22 9 13.5 9Z"/>
                </svg>
              </a>

              <a href="https://www.instagram.com/zahid_hussain1512/" target="_blank" rel="noopener noreferrer" aria-label="Instagram"
                class="w-9 h-9 rounded-lg bg-zinc-900/90 hover:bg-orange-600 text-zinc-300 hover:text-white border border-zinc-800 hover:border-orange-500 flex items-center justify-center transition-colors">
                <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M7.8 2H16.2C19.4 2 22 4.6 22 7.8V16.2C22 19.4 19.4 22 16.2 22H7.8C4.6 22 2 19.4 2 16.2V7.8C2 4.6 4.6 2 7.8 2ZM7.6 4C5.61 4 4 5.61 4 7.6V16.4C4 18.39 5.61 20 7.6 20H16.4C18.39 20 20 18.39 20 16.4V7.6C20 5.61 18.39 4 16.4 4H7.6ZM17.25 5.5C17.81 5.5 18.25 5.94 18.25 6.5C18.25 7.06 17.81 7.5 17.25 7.5C16.69 7.5 16.25 7.06 16.25 6.5C16.25 5.94 16.69 5.5 17.25 5.5ZM12 7C14.76 7 17 9.24 17 12C17 14.76 14.76 17 12 17C9.24 17 7 14.76 7 12C7 9.24 9.24 7 12 7ZM12 9C10.34 9 9 10.34 9 12C9 13.66 10.34 15 12 15C13.66 15 15 13.66 15 12C15 10.34 13.66 9 12 9Z"/>
                </svg>
              </a>
            </div>
          </div>

          <!-- Column Grid -->
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10 pb-10 border-b border-zinc-800/90">

            <!-- Categories -->
            <div>
              <h3 class="text-sm font-bold text-white mb-4 flex items-center gap-2">
                <span class="w-1.5 h-1.5 rounded-full bg-orange-500"></span>
                <span>Categories</span>
              </h3>

              <ul class="space-y-2.5 text-xs text-zinc-400">
                <li><a href="${basePath}shop/shop.html?category=Men" class="hover:text-orange-400 hover:translate-x-1 inline-block transition-all">Men's Footwear</a></li>
                <li><a href="${basePath}shop/shop.html?category=Women" class="hover:text-orange-400 hover:translate-x-1 inline-block transition-all">Women's Footwear</a></li>
                <li><a href="${basePath}shop/shop.html?category=Sports" class="hover:text-orange-400 hover:translate-x-1 inline-block transition-all">Sports &amp; Track</a></li>
                <li><a href="${basePath}shop/shop.html?category=Casual" class="hover:text-orange-400 hover:translate-x-1 inline-block transition-all">Street Casual</a></li>
              </ul>
            </div>

            <!-- Explore -->
            <div>
              <h3 class="text-sm font-bold text-white mb-4 flex items-center gap-2">
                <span class="w-1.5 h-1.5 rounded-full bg-orange-500"></span>
                <span>Explore</span>
              </h3>

              <ul class="space-y-2.5 text-xs text-zinc-400">
                <li><a href="${basePath}index.html" class="hover:text-orange-400 hover:translate-x-1 inline-block transition-all">Home</a></li>
                <li><a href="${basePath}shop/shop.html" class="hover:text-orange-400 hover:translate-x-1 inline-block transition-all">Shop All</a></li>
                <li><a href="${basePath}blog/blog.html" class="hover:text-orange-400 hover:translate-x-1 inline-block transition-all">Journal &amp; Blog</a></li>
                <li><a href="${basePath}about/about.html" class="hover:text-orange-400 hover:translate-x-1 inline-block transition-all">About STRIDE</a></li>
                <li><a href="${basePath}contact/contact.html" class="hover:text-orange-400 hover:translate-x-1 inline-block transition-all">Contact Us</a></li>
              </ul>
            </div>

            <!-- Customer Care -->
            <div>
              <h3 class="text-sm font-bold text-white mb-4 flex items-center gap-2">
                <span class="w-1.5 h-1.5 rounded-full bg-orange-500"></span>
                <span>Customer Care</span>
              </h3>

              <ul class="space-y-2.5 text-xs text-zinc-400">
                <li>
                  <button type="button" id="footer-size-guide-btn" class="hover:text-orange-400
                   hover:translate-x-1 inline-block transition-all text-left cursor-pointer">
                    EU Size Guide
                  </button>
                </li>

                <li>
                  <button type="button" id="footer-returns-btn" class="hover:text-orange-400 
                  hover:translate-x-1 inline-block transition-all text-left cursor-pointer">
                    Returns &amp; Exchanges
                  </button>
                </li>

                <li><a href="${basePath}orders/orders.html" class="hover:text-orange-400 hover:translate-x-1 inline-block transition-all">Track Orders</a></li>
                <li><a href="mailto:support@stridefootwear.com" class="hover:text-orange-400 transition-colors">support@stridefootwear.com</a></li>
              </ul>
            </div>

            <!-- Newsletter -->
            <div>
              <h3 class="text-sm font-bold text-white mb-2.5">Newsletter</h3>
              <p class="text-xs text-zinc-400 leading-relaxed mb-4">
                Subscribe to receive the latest footwear drops, restocks, and exclusive offers.
              </p>

              <form id="footer-newsletter-form" class="space-y-3">
                <div class="relative flex items-center bg-zinc-900/95 border border-zinc-700/80 
                focus-within:border-orange-500 rounded-lg overflow-hidden transition-colors">
                  <input
                    type="email"
                    id="footer-newsletter-email"
                    required
                    placeholder="Your email..."
                    class="w-full bg-transparent px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
                  />

                  <span class="pr-3 text-orange-500 text-xs font-bold">&rarr;</span>
                </div>

                <button type="submit"
                  class="px-7 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs 
                  font-extrabold shadow-sm shadow-orange-600/25 transition-colors cursor-pointer">
                  Subscribe
                </button>
              </form>
            </div>
          </div>

          <!-- Bottom Copyright Row -->
          <div class="pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
            <p>STRIDE Footwear &copy; ${currentYear} All rights reserved.</p>
            <p>Built for daily movement &amp; comfort.</p>
          </div>

        </div>
      </div>
    </footer>

    <!-- Top Image Only -->
    <img
      src="${basePath}images/arrow.png"
      id="footer-scroll-top-btn"
      alt="Scroll to top"
      title="Scroll to top"
      style="width: 110px;"
      class="fixed bottom-5 right-5 sm:bottom-7 sm:right-7 z-40 w-24 sm:w-28 lg:w-32 h-auto
       object-contain drop-shadow-[0_12px_22px_rgba(0,0,0,0.5)] opacity-0 translate-y-4 pointer-events-none 
       transition-all duration-300 hover:-translate-y-1.5 active:scale-95 cursor-pointer select-none"
    />
  `;

  initFooterScrollReveal();
  initFooterNewsletter();
  initFooterScrollTop();
}

function initFooterScrollTop() {
  const scrollTopBtn = document.getElementById("footer-scroll-top-btn");
  if (!scrollTopBtn) return;

  const toggleVisibility = () => {
    const isScrolled = window.scrollY > 220 || document.documentElement.scrollTop > 220;
    scrollTopBtn.classList.toggle("opacity-0", !isScrolled);
    scrollTopBtn.classList.toggle("translate-y-4", !isScrolled);
    scrollTopBtn.classList.toggle("pointer-events-none", !isScrolled);
    scrollTopBtn.classList.toggle("opacity-100", isScrolled);
    scrollTopBtn.classList.toggle("translate-y-0", isScrolled);
  };

  window.addEventListener("scroll", toggleVisibility, { passive: true });
  toggleVisibility();

  scrollTopBtn.addEventListener("click", () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  });
}

function initFooterScrollReveal() {
  const footerEl = document.querySelector("#stride-footer .stride-footer-wait");
  if (!footerEl) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        footerEl.classList.add("is-footer-shown");
        observer.unobserve(footerEl);
      });
    },
    { threshold: 0.05 }
  );

  observer.observe(footerEl);
}

function initFooterNewsletter() {
  const form = document.getElementById("footer-newsletter-form");
  const input = document.getElementById("footer-newsletter-email");
  if (!form || !input) return;

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = input.value.trim();
    if (!email) return;

    input.value = "";
    if (typeof showToast === "function") {
      showToast(`Subscribed ${email} for STRIDE drops!`);
    }
  });
}

// SIZE GUIDE & RETURNS MODAL
function populateSizeGuideTable() {
  const sizeTbodyEl = document.getElementById("size-guide-tbody");
  if (!sizeTbodyEl) return;

  sizeTbodyEl.innerHTML = SIZE_CHART.map((row) => `
    <tr class="hover:bg-orange-50/50 transition">
      <td class="py-2.5 sm:py-3 px-3 sm:px-4 font-black text-orange-600 whitespace-nowrap">EU ${row.eu}</td>
      <td class="py-2.5 sm:py-3 px-3 sm:px-4 font-bold text-zinc-900 whitespace-nowrap">US ${row.usM}</td>
      <td class="py-2.5 sm:py-3 px-3 sm:px-4 whitespace-nowrap">US ${row.usW}</td>
      <td class="py-2.5 sm:py-3 px-3 sm:px-4 whitespace-nowrap">UK ${row.uk}</td>
      <td class="py-2.5 sm:py-3 px-3 sm:px-4 text-zinc-800 font-extrabold whitespace-nowrap">${row.cm} cm</td>
    </tr>
  `).join("");
}

function openSizeGuideModal() {
  const modal = document.getElementById("size-guide-modal");
  if (!modal) return;
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  document.body.classList.add("overflow-hidden");
}

function closeSizeGuideModal() {
  const modal = document.getElementById("size-guide-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
  document.body.classList.remove("overflow-hidden");
}

function switchReturnsTab(mode = "return") {
  const isExchange = mode === "exchange";
  const panelReturnEl = document.getElementById("panel-return-rules");
  const panelExchangeEl = document.getElementById("panel-exchange-steps");
  const tabReturnBtn = document.getElementById("tab-return-rules");
  const tabExchangeBtn = document.getElementById("tab-exchange-steps");

  panelReturnEl?.classList.toggle("hidden", isExchange);
  panelExchangeEl?.classList.toggle("hidden", !isExchange);

  if (tabReturnBtn && tabExchangeBtn) {
    const activeCls = "px-3.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-black uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-sm shadow-orange-600/20 transition cursor-pointer";
    const idleCls = "px-3.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-black uppercase tracking-wider text-orange-700 hover:bg-orange-600 hover:text-white transition cursor-pointer";
    tabReturnBtn.className = isExchange ? idleCls : activeCls;
    tabExchangeBtn.className = isExchange ? activeCls : idleCls;
  }
}

function openReturnsModal() {
  const modal = document.getElementById("returns-modal");
  if (!modal) return;
  switchReturnsTab("return");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  document.body.classList.add("overflow-hidden");
}

function closeReturnsModal() {
  const modal = document.getElementById("returns-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
  document.body.classList.remove("overflow-hidden");
}

// ACTIVE NAVIGATION LINK HIGHLIGHTER
function highlightActiveNav() {
  const path = window.location.pathname.toLowerCase();

  let activeKey = "";
  if (path.includes("/shop")) {
    activeKey = "shop";
  } else if (path.includes("/blog")) {
    activeKey = "blog";
  } else if (path.includes("/about")) {
    activeKey = "about";
  } else if (path.includes("/contact")) {
    activeKey = "contact";
  } else if (path.endsWith("/") || path.endsWith("/index.html")) {
    activeKey = "home";
  }

  document.querySelectorAll(".nav-link").forEach((link) => {
    const isActive = link.dataset.navPage === activeKey;
    const indicator = link.querySelector(".nav-indicator");

    link.classList.remove("text-orange-600", "text-zinc-900", "text-zinc-600", "text-zinc-500", "font-black");

    if (isActive) {
      link.classList.add("text-orange-600", "font-black");
      link.setAttribute("aria-current", "page");
      indicator?.classList.remove("hidden");
    } else {
      link.classList.add("text-zinc-600");
      link.removeAttribute("aria-current");
      indicator?.classList.add("hidden");
    }
  });

  document.querySelectorAll(".mobile-nav-link").forEach((link) => {
    const isActive = link.dataset.navPage === activeKey;
    const dot = link.querySelector(".mobile-nav-dot");

    link.classList.remove("text-orange-600", "text-zinc-900", "text-zinc-700", "text-zinc-600", "bg-orange-50");

    if (isActive) {
      link.classList.add("text-orange-600", "bg-orange-50");
      link.setAttribute("aria-current", "page");
      dot?.classList.remove("hidden");
    } else {
      link.classList.add("text-zinc-700");
      link.removeAttribute("aria-current");
      dot?.classList.add("hidden");
    }
  });
}

// SIDEBARS & INFO MODALS
function setupCommonListeners() {
  const mobileBtn = document.getElementById("mobile-menu-btn");
  const closeMobileBtn = document.getElementById("close-mobile-menu");
  const mobileMenu = document.getElementById("mobile-menu");
  const mobileBackdrop = document.getElementById("mobile-drawer-backdrop");

  function openMobileDrawer() {
    if (!mobileMenu) return;
    mobileMenu.classList.remove("-translate-x-full");
    mobileMenu.classList.add("translate-x-0");
    mobileBackdrop?.classList.remove("opacity-0", "pointer-events-none");
    mobileBackdrop?.classList.add("opacity-100");
    document.body.classList.add("overflow-hidden");
  }

  function closeMobileDrawer() {
    if (!mobileMenu) return;
    mobileMenu.classList.remove("translate-x-0");
    mobileMenu.classList.add("-translate-x-full");
    mobileBackdrop?.classList.add("opacity-0", "pointer-events-none");
    mobileBackdrop?.classList.remove("opacity-100");
    document.body.classList.remove("overflow-hidden");
  }

  mobileBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const isOpen = mobileMenu?.classList.contains("translate-x-0");
    if (isOpen) {
      closeMobileDrawer();
    } else {
      openMobileDrawer();
    }
  });

  closeMobileBtn?.addEventListener("click", closeMobileDrawer);
  mobileBackdrop?.addEventListener("click", closeMobileDrawer);

  mobileMenu?.querySelectorAll("a").forEach((anchor) => {
    anchor.addEventListener("click", closeMobileDrawer);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeMobileDrawer();
      closeSizeGuideModal();
      closeReturnsModal();
    }
  });

  // Wishlist Drawer Controls
  const wishlistDrawer = document.getElementById("wishlist-drawer");
  const wishlistBtn = document.getElementById("wishlist-btn");
  const closeWishlist = document.getElementById("close-wishlist");

  if (wishlistBtn && wishlistDrawer) {
    wishlistBtn.addEventListener("click", () => {
      closeMobileDrawer();
      wishlistDrawer.classList.remove("hidden");
      wishlistDrawer.classList.add("flex");
      setTimeout(() => wishlistDrawer.classList.remove("translate-x-full"), 10);
    });
  }
  if (closeWishlist && wishlistDrawer) {
    closeWishlist.addEventListener("click", () => {
      wishlistDrawer.classList.add("translate-x-full");
      setTimeout(() => {
        wishlistDrawer.classList.add("hidden");
        wishlistDrawer.classList.remove("flex");
      }, 300);
    });
  }

  // Shopping Bag Controls
  const cartDrawer = document.getElementById("cart-drawer");
  const cartBtn = document.getElementById("cart-btn");
  const closeCart = document.getElementById("close-cart");

  if (cartBtn && cartDrawer) {
    cartBtn.addEventListener("click", () => {
      closeMobileDrawer();
      cartDrawer.classList.remove("hidden");
      cartDrawer.classList.add("flex");
      setTimeout(() => cartDrawer.classList.remove("translate-x-full"), 10);
    });
  }
  if (closeCart && cartDrawer) {
    closeCart.addEventListener("click", () => {
      cartDrawer.classList.add("translate-x-full");
      setTimeout(() => {
        cartDrawer.classList.add("hidden");
        cartDrawer.classList.remove("flex");
      }, 300);
    });
  }

  // Quick View Close Button
  const qvModal = document.getElementById("quick-view-modal");
  const closeQv = document.getElementById("close-quick-view");
  if (closeQv && qvModal) {
    closeQv.addEventListener("click", () => {
      qvModal.classList.add("hidden");
      qvModal.classList.remove("flex");
      document.body.classList.remove("overflow-hidden");
    });
  }

  // Footer Triggers & Info Modals
  document.getElementById("footer-size-guide-btn")?.addEventListener("click", openSizeGuideModal);
  document.getElementById("footer-returns-btn")?.addEventListener("click", openReturnsModal);

  const sizeModal = document.getElementById("size-guide-modal");
  document.getElementById("close-size-guide-btn")?.addEventListener("click", closeSizeGuideModal);
  sizeModal?.addEventListener("click", (e) => {
    if (e.target === sizeModal) closeSizeGuideModal();
  });

  const footCmInput = document.getElementById("foot-cm-input");
  const suggestedSizeEl = document.getElementById("suggested-eu-size");
  footCmInput?.addEventListener("input", () => {
    if (!suggestedSizeEl) return;
    const cmVal = parseFloat(footCmInput.value);
    if (Number.isNaN(cmVal) || cmVal <= 0) {
      suggestedSizeEl.textContent = "Enter cm (22–30)";
      return;
    }
    const match = SIZE_CHART.find((item) => cmVal <= item.cm) || SIZE_CHART[SIZE_CHART.length - 1];
    suggestedSizeEl.textContent = `EU ${match.eu}`;
  });

  const returnsModal = document.getElementById("returns-modal");
  document.getElementById("close-returns-modal-btn")?.addEventListener("click", closeReturnsModal);
  document.getElementById("returns-got-it-btn")?.addEventListener("click", closeReturnsModal);
  document.getElementById("tab-return-rules")?.addEventListener("click", () => switchReturnsTab("return"));
  document.getElementById("tab-exchange-steps")?.addEventListener("click", () => switchReturnsTab("exchange"));
  document.getElementById("returns-to-size-guide-btn")?.addEventListener("click", () => {
    closeReturnsModal();
    openSizeGuideModal();
  });
  returnsModal?.addEventListener("click", (e) => {
    if (e.target === returnsModal) closeReturnsModal();
  });
}

// WISHLIST & CART RENDERING
function renderWishlistDrawer() {
  const container = document.getElementById("wishlist-items-container");
  const badge = document.getElementById("wishlist-badge");
  if (!container || !badge) return;

  const wishlist = JSON.parse(localStorage.getItem("stride_wishlist")) || [];
  badge.textContent = wishlist.length;

  if (wishlist.length === 0) {
    container.innerHTML = `<p class="text-zinc-400 text-center mt-12 text-sm font-medium">
    Your wishlist is currently empty.</p>`;
    return;
  }

  container.innerHTML = wishlist.map((item) => `
    <div class="flex items-center space-x-3 sm:space-x-4 border-b border-zinc-100 pb-4 min-w-0">
      <img src="${item.imageUrl}" alt="${item.name}" class="w-14 h-14 sm:w-16 sm:h-16 object-cover rounded-xl bg-zinc-100 shrink-0" />
      <div class="flex-1 min-w-0">
        <h4 class="text-xs sm:text-sm font-extrabold text-zinc-950 truncate">${item.name}</h4>
        <p class="text-xs font-bold text-orange-600 mt-0.5">$${Number(item.price).toFixed(2)}</p>
        <div class="flex flex-wrap gap-3 sm:space-x-4 mt-2">
          <button onclick="moveWishlistToCart('${item.id}')" class="text-xs font-bold text-zinc-950 hover:text-orange-600 underline cursor-pointer">Move to Cart</button>
          <button onclick="removeWishlistItem('${item.id}')" class="text-xs font-semibold text-red-500 hover:underline cursor-pointer">Remove</button>
        </div>
      </div>
    </div>
  `).join("");
}

function renderCartDrawer() {
  const container = document.getElementById("cart-items-container");
  const badge = document.getElementById("cart-badge");
  const subtotalEl = document.getElementById("cart-subtotal");
  const cart = JSON.parse(localStorage.getItem("stride_cart")) || [];

  const totalQty = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  if (badge) badge.textContent = totalQty;
  if (subtotalEl) subtotalEl.textContent = `$${subtotal.toFixed(2)}`;
  if (!container) return;

  if (cart.length === 0) {
    container.innerHTML = `<p class="text-zinc-400 text-center mt-12 text-sm font-medium">Your shopping bag is empty.</p>`;
    return;
  }

  container.innerHTML = cart.map((item, idx) => `
    <div class="flex items-center space-x-3 sm:space-x-4 border-b border-zinc-100 pb-4 min-w-0">
      <img src="${item.imageUrl}" alt="${item.name}" class="w-14 h-14 sm:w-16 sm:h-16 object-cover rounded-xl bg-zinc-100 shrink-0" />
      <div class="flex-1 min-w-0">
        <h4 class="text-xs sm:text-sm font-extrabold text-zinc-900 truncate">${item.name}</h4>
        <p class="text-xs text-zinc-500 mt-0.5 truncate">Size: EU ${item.size} &bull; <span class="font-bold text-zinc-800">$${Number(item.price).toFixed(2)}</span></p>
        <div class="flex flex-wrap items-center gap-2 sm:space-x-2.5 mt-2">
          <button onclick="updateCartQty(${idx}, -1)" class="w-6 h-6 border border-zinc-300 hover:border-zinc-950 rounded-md text-xs font-extrabold transition cursor-pointer shrink-0">-</button>
          <span class="text-xs font-extrabold">${item.quantity}</span>
          <button onclick="updateCartQty(${idx}, 1)" class="w-6 h-6 border border-zinc-300 hover:border-zinc-950 rounded-md text-xs font-extrabold transition cursor-pointer shrink-0">+</button>
          <button onclick="removeCartItem(${idx})" class="ml-auto text-xs font-semibold text-red-500 hover:underline cursor-pointer">Remove</button>
        </div>
      </div>
    </div>
  `).join("");
}

// GLOBAL WISHLIST & CART ACTION
window.removeWishlistItem = (id) => {
  let wishlist = JSON.parse(localStorage.getItem("stride_wishlist")) || [];
  wishlist = wishlist.filter((w) => w.id !== id);
  localStorage.setItem("stride_wishlist", JSON.stringify(wishlist));
  window.dispatchEvent(new Event("storageUpdate"));
};

window.moveWishlistToCart = (id) => {
  const wishlist = JSON.parse(localStorage.getItem("stride_wishlist")) || [];
  const item = wishlist.find((w) => w.id === id);
  if (!item) return;

  let cart = JSON.parse(localStorage.getItem("stride_cart")) || [];
  cart.push({ ...item, size: "39", quantity: 1, stock: 10 });
  localStorage.setItem("stride_cart", JSON.stringify(cart));
  window.removeWishlistItem(id);
  document.getElementById("wishlist-drawer")?.classList.add("translate-x-full");
  document.getElementById("cart-drawer")?.classList.remove("translate-x-full");
};

window.updateCartQty = (index, delta) => {
  let cart = JSON.parse(localStorage.getItem("stride_cart")) || [];
  if (!cart[index]) return;
  const newQty = cart[index].quantity + delta;
  if (newQty <= 0) {
    cart.splice(index, 1);
  } else if (newQty <= (cart[index].stock || 99)) {
    cart[index].quantity = newQty;
  }
  localStorage.setItem("stride_cart", JSON.stringify(cart));
  window.dispatchEvent(new Event("storageUpdate"));
};

window.removeCartItem = (index) => {
  let cart = JSON.parse(localStorage.getItem("stride_cart")) || [];
  cart.splice(index, 1);
  localStorage.setItem("stride_cart", JSON.stringify(cart));
  window.dispatchEvent(new Event("storageUpdate"));
};

// FIREBASE AUTH STATE
async function handleStrideLogout() {
  await signOut(auth);
  window.location.href = `${basePath}index.html`;
}

function checkAuthUser() {
  const authContainer = document.getElementById("auth-container");
  const mobileAuthContainer = document.getElementById("mobile-auth-container");

  onAuthStateChanged(auth, async (user) => {
    if (user) {
      const userDoc = await getDoc(doc(db, "users", user.uid));
      if (userDoc.exists() && userDoc.data().role === "admin") {
        window.location.href = `${basePath}admin/admin.html`;
        return;
      }

      const userName = userDoc.exists() ? (userDoc.data().fullName || "Account") : "Account";

      if (authContainer) {
        authContainer.innerHTML = `
          <div class="relative group">
            <button type="button" class="flex items-center space-x-1.5 text-xs font-extrabold uppercase 
            tracking-wider text-zinc-900 hover:text-orange-600 py-2 cursor-pointer">

              <span class="max-w-[95px] lg:max-w-[130px] truncate">${userName}</span>
              <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
            </button>

            <div class="absolute right-0 w-48 bg-white border border-zinc-200 rounded-2xl shadow-xl py-2 hidden group-hover:block group-focus-within:block z-50">
              <a href="${basePath}orders/orders.html" class="block px-4 py-2 text-xs font-bold text-zinc-700 hover:bg-orange-50 hover:text-orange-600">My Orders</a>
              <button type="button" id="logout-btn" class="w-full text-left px-4 py-2 text-xs font-bold text-red-600 hover:bg-red-50 cursor-pointer">Logout</button>
            </div>
          </div>
        `;
        document.getElementById("logout-btn")?.addEventListener("click", handleStrideLogout);
      }

      if (mobileAuthContainer) {
        mobileAuthContainer.innerHTML = `
          <div class="rounded-2xl border border-zinc-200 bg-white p-3.5 space-y-3 min-w-0">
            <div class="flex items-center justify-between gap-2 min-w-0">
              <span class="text-[10px] font-black uppercase tracking-widest text-orange-600 shrink-0">Signed In</span>
              <span class="text-xs font-black uppercase tracking-wider text-zinc-950 truncate">${userName}</span>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <a href="${basePath}orders/orders.html"
                class="py-2.5 px-2.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 text-zinc-900 
                text-[11px] font-extrabold uppercase tracking-wider text-center transition truncate">
                My Orders
              </a>

              <button type="button" id="mobile-logout-btn"
                class="py-2.5 px-2.5 rounded-xl bg-zinc-950 hover:bg-orange-600 text-white text-[11px] 
                font-extrabold uppercase tracking-wider text-center transition cursor-pointer truncate">
                Logout
              </button>
            </div>
          </div>
        `;
        document.getElementById("mobile-logout-btn")?.addEventListener("click", handleStrideLogout);
      }
    } else {
      if (authContainer) {
        authContainer.innerHTML = `<a href="${basePath}auth/auth.html" class="inline-block bg-orange-600 
         hover:bg-orange-500 text-white px-4 sm:px-5 py-2 rounded-full text-xs font-extrabold uppercase
         tracking-wider transition shadow-sm whitespace-nowrap">Login</a>`;
      }
      if (mobileAuthContainer) {
        mobileAuthContainer.innerHTML = `
          <a href="${basePath}auth/auth.html" class="block w-full text-center bg-zinc-950 hover:bg-orange-600 
           text-white py-3.5 rounded-full text-xs font-black uppercase tracking-widest transition shadow-lg">
            Login / Register
          </a>
        `;
      }
    }
  });
}
// FIREBASE IMPORTS & ORDERS STATE
import { auth, db } from "../firebase-config.js";
import {
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const DEFAULT_SHOE_IMAGE =
  "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=400&q=80";

const ordersContainer = document.getElementById("orders-container");
const ordersToolbar = document.getElementById("orders-toolbar");
const searchInput = document.getElementById("orders-search-input");
const tabButtons = Array.from(document.querySelectorAll("#orders-status-tabs .order-tab-btn"));
const summaryStatCards = Array.from(document.querySelectorAll(".summary-stat-card"));

const statTotalOrdersEl = document.getElementById("stat-total-orders");
const statInProgressEl = document.getElementById("stat-in-progress");
const statDeliveredEl = document.getElementById("stat-delivered");
const statReturnsEl = document.getElementById("stat-returns");

const detailsModal = document.getElementById("order-details-modal");
const detailsBox = document.getElementById("order-details-box");
const trackModal = document.getElementById("order-track-modal");
const trackBox = document.getElementById("order-track-box");

let allOrdersCache = [];
let activeFilter = "all";
let searchTerm = "";

// FORMATTERS & STATUS HELPERS
function formatMoney(amount) {
  return `$${Number(amount || 0).toFixed(2)}`;
}

function formatDate(raw) {
  if (!raw) return "Recent";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "Recent";
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

function parseTimestamp(order) {
  if (!order?.orderDate) return 0;
  const t = Date.parse(order.orderDate);
  return Number.isNaN(t) ? 0 : t;
}

function getShortOrderCode(docId) {
  return `STR-${String(docId || "").toUpperCase().slice(0, 6)}`;
}

function isDeliveredFinal(status = "") {
  const s = String(status).toLowerCase();
  return s.includes("deliver") && !s.includes("out");
}

function isCancelledOrReturn(status = "") {
  const s = String(status).toLowerCase();
  return s.includes("cancel") || s.includes("return");
}

function getStatusCategory(status = "") {
  const s = String(status).toLowerCase();
  if (s.includes("return")) return "return";
  if (s.includes("cancel")) return "cancelled";
  if (isDeliveredFinal(s)) return "delivered";
  if (s.includes("ship") || s.includes("out")) return "shipped";
  if (s.includes("process")) return "processing";
  return "pending";
}

function getStatusPillClasses(status = "") {
  const category = getStatusCategory(status);
  if (category === "return" || category === "cancelled") return "bg-red-50 text-red-700 border-red-200";
  if (category === "delivered") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (category === "shipped") return "bg-orange-50 text-orange-700 border-orange-200";
  if (category === "processing") return "bg-sky-50 text-sky-700 border-sky-200";
  return "bg-amber-50 text-amber-700 border-amber-200";
}

function getDeliverySummary(status = "", rawDate = "") {
  const s = String(status).toLowerCase();
  const base = rawDate ? new Date(rawDate) : new Date();
  const validBase = Number.isNaN(base.getTime()) ? new Date() : base;

  const addDays = (days) => {
    const copy = new Date(validBase);
    copy.setDate(copy.getDate() + days);
    return copy.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  if (s.includes("return")) return { headline: "Return requested / processed", subtext: "Check details for return status" };
  if (s.includes("cancel")) return { headline: "Order was cancelled", subtext: "No delivery scheduled" };
  if (isDeliveredFinal(s)) return { headline: "Delivered to destination", subtext: "Completed order" };
  if (s.includes("out")) return { headline: "Out for delivery today", subtext: `Est. delivery: ${addDays(1)}` };
  if (s.includes("ship")) return { headline: "Your package is on its way", subtext: `Est. delivery: ${addDays(2)} – ${addDays(4)}` };
  if (s.includes("process")) return { headline: "We're preparing your order", subtext: `Est. delivery: ${addDays(4)} – ${addDays(6)}` };
  return { headline: "Order received by STRIDE", subtext: `Est. delivery: ${addDays(5)} – ${addDays(7)}` };
}

function getJourneyStage(status = "") {
  const s = String(status).toLowerCase();
  if (isCancelledOrReturn(s)) return -1;
  if (isDeliveredFinal(s)) return 6;
  if (s.includes("out")) return 5;
  if (s.includes("ship")) return 4;
  if (s.includes("process")) return 3;
  if (s.includes("confirm")) return 2;
  return 1;
}

function summarizeOrderItems(order = {}) {
  const items = Array.isArray(order.items) ? order.items : [];
  const primaryItem = items[0] || {};
  const extraItemsCount = items.length > 1 ? items.length - 1 : 0;
  const totalQty = items.reduce((sum, it) => sum + Number(it.quantity || 1), 0);
  const subtotal = items.reduce((sum, it) => sum + Number(it.price || 0) * Number(it.quantity || 1), 0);
  return { items, primaryItem, extraItemsCount, totalQty, subtotal };
}

// COUNTS, FILTERING & ORDER CARD RENDERER
function updateCountsAndSidebar() {
  const counts = {
    all: allOrdersCache.length,
    pending: 0,
    processing: 0,
    shipped: 0,
    delivered: 0,
    cancelled: 0,
    returns: 0
  };

  allOrdersCache.forEach(({ data }) => {
    const category = getStatusCategory(data.status || "Pending");
    if (category === "return") {
      counts.returns += 1;
    } else if (category === "cancelled") {
      counts.cancelled += 1;
      counts.returns += 1;
    } else {
      counts[category] += 1;
    }
  });

  if (statTotalOrdersEl) statTotalOrdersEl.textContent = String(counts.all);
  if (statInProgressEl) statInProgressEl.textContent = String(counts.pending + counts.processing + counts.shipped);
  if (statDeliveredEl) statDeliveredEl.textContent = String(counts.delivered);
  if (statReturnsEl) statReturnsEl.textContent = String(counts.returns);

  const pad = (n) => String(n).padStart(2, "0");
  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = pad(val);
  };

  setText("count-all", counts.all);
  setText("count-pending", counts.pending);
  setText("count-processing", counts.processing);
  setText("count-shipped", counts.shipped);
  setText("count-delivered", counts.delivered);
  setText("count-cancelled", counts.cancelled);
}

function getFilteredOrders() {
  const q = searchTerm.trim().toLowerCase();

  return allOrdersCache.filter(({ id, data }) => {
    const status = data.status || "Pending";

    let matchesFilter = true;
    if (activeFilter === "in_progress") {
      matchesFilter = !isDeliveredFinal(status) && !isCancelledOrReturn(status);
    } else if (activeFilter === "returns") {
      matchesFilter = isCancelledOrReturn(status);
    } else if (activeFilter === "delivered") {
      matchesFilter = isDeliveredFinal(status);
    } else if (activeFilter !== "all") {
      matchesFilter = String(status).toLowerCase().includes(activeFilter);
    }

    if (!matchesFilter) return false;
    if (!q) return true;

    const codeMatch = getShortOrderCode(id).toLowerCase().includes(q) || String(id).toLowerCase().includes(q);
    const items = Array.isArray(data.items) ? data.items : [];
    const itemMatch = items.some((it) => String(it.name || "").toLowerCase().includes(q));
    return codeMatch || itemMatch;
  });
}

function renderOrderCard(entry) {
  const { id, data: order } = entry;
  const code = getShortOrderCode(id);
  const dateText = formatDate(order.orderDate);
  const statusText = order.status || "Pending";
  const pillClass = getStatusPillClasses(statusText);
  const deliveryInfo = getDeliverySummary(statusText, order.orderDate);
  const { primaryItem, extraItemsCount, totalQty } = summarizeOrderItems(order);
  const totalAmount = Number(order.totalAmount || 0);

  return `
    <article class="bg-white rounded-3xl border border-zinc-200/85 hover:border-orange-300 p-5 sm:p-6 shadow-2xs transition">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-zinc-100">
        <div class="flex flex-wrap items-center gap-2 text-xs">
          <span class="font-black text-zinc-950 tracking-tight">Order #${code}</span>
          <span class="text-zinc-300">&bull;</span>
          <span class="text-zinc-500 font-semibold">Placed ${dateText}</span>
          ${extraItemsCount > 0 ? `
            <span class="px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 text-[10px] font-black">
              +${extraItemsCount} more ${extraItemsCount === 1 ? "item" : "items"}
            </span>
          ` : ""}
        </div>

        <span class="px-3 py-1 rounded-full text-[11px] font-black border ${pillClass}">${statusText}</span>
      </div>

      <div class="flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div class="flex items-center gap-4 min-w-0">
          <img src="${primaryItem.imageUrl || DEFAULT_SHOE_IMAGE}" alt="${primaryItem.name || "STRIDE Footwear"}"
            class="w-20 h-20 rounded-2xl object-cover bg-zinc-100 border border-zinc-200/70 shrink-0 block" />
          <div class="min-w-0">
            <h2 class="text-sm sm:text-base font-black text-zinc-950 truncate">${primaryItem.name || "STRIDE Footwear"}</h2>
            <p class="text-xs text-zinc-500 font-medium mt-0.5 truncate">${primaryItem.category || "STRIDE Studio Collection"}</p>
            <p class="text-xs text-zinc-600 font-semibold mt-1.5">Size ${primaryItem.size || "—"} &middot; Total Qty: ${totalQty}</p>
            <p class="text-sm sm:text-base font-black text-zinc-950 mt-1.5">${formatMoney(totalAmount)}</p>
          </div>
        </div>

        <div class="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end justify-between gap-3 shrink-0">
          <div class="sm:text-left md:text-right">
            <p class="text-xs font-extrabold text-zinc-900">${deliveryInfo.headline}</p>
            <p class="text-[11px] text-zinc-500 mt-0.5">${deliveryInfo.subtext}</p>
          </div>

          <div class="flex items-center gap-2.5">
            <button type="button" data-open-track="${id}"
              class="open-track-btn px-4 py-2.5 rounded-full bg-zinc-950 hover:bg-orange-600 text-white text-xs font-extrabold transition cursor-pointer">
              Track order
            </button>
            <button type="button" data-open-details="${id}"
              class="open-details-btn px-4 py-2.5 rounded-full bg-white hover:bg-orange-50 text-zinc-900 hover:text-orange-600 border border-zinc-200 hover:border-orange-300 text-xs font-extrabold transition cursor-pointer">
              Details
            </button>
          </div>
        </div>
      </div>
    </article>
  `;
}

// DETAILS & LIVE TRACK MODALS
function setModalOpen(modalEl, open) {
  if (!modalEl) return;
  modalEl.classList.toggle("hidden", !open);
  modalEl.classList.toggle("flex", open);

  const anyOpen =
    !detailsModal?.classList.contains("hidden") || !trackModal?.classList.contains("hidden");
  document.body.classList.toggle("overflow-hidden", anyOpen);
}

function openDetailsModal(orderId) {
  const entry = allOrdersCache.find((item) => item.id === orderId);
  if (!entry || !detailsModal || !detailsBox) return;

  const { id, data: order } = entry;
  const code = getShortOrderCode(id);
  const statusText = order.status || "Pending";
  const pillClass = getStatusPillClasses(statusText);
  const delivered = isDeliveredFinal(statusText);
  const { items, subtotal } = summarizeOrderItems(order);

  const total = Number(order.totalAmount || subtotal);
  const shippingFee = Math.max(0, Number((total - subtotal).toFixed(2)));
  const canCancel = !["shipped", "out", "delivered", "cancelled", "return"].some((st) =>
    String(statusText).toLowerCase().includes(st)
  );

  const itemsListHTML = items
    .map((item) => {
      const qty = Number(item.quantity || 1);
      const price = Number(item.price || 0);
      return `
        <div class="flex items-start gap-3.5 pb-3.5 mb-3.5 border-b border-zinc-100 last:border-b-0 last:pb-0 last:mb-0">
          <img src="${item.imageUrl || DEFAULT_SHOE_IMAGE}" alt="${item.name || "STRIDE Pair"}"
            class="w-14 h-14 rounded-2xl object-cover bg-zinc-100 border border-zinc-200/70 shrink-0 block" />
          <div class="min-w-0 flex-1">
            <h4 class="text-sm font-black text-zinc-950 truncate">${item.name || "STRIDE Footwear"}</h4>
            <p class="text-xs text-zinc-500 mt-0.5">Size ${item.size || "—"} &middot; ${item.category || "Footwear"}</p>
            <p class="text-xs text-zinc-500 mt-0.5">Quantity: ${qty}</p>
            <p class="text-sm font-black text-zinc-950 mt-1">${formatMoney(price * qty)}</p>
          </div>
        </div>
      `;
    })
    .join("");

  detailsBox.innerHTML = `
    <div class="px-6 py-4 border-b border-zinc-100 flex items-start justify-between gap-4 shrink-0">
      <div>
        <span class="text-[10px] font-black uppercase tracking-[0.2em] text-orange-600 block">Purchase Summary</span>
        <h3 id="details-modal-title" class="text-xl font-black text-zinc-950 mt-0.5">Order #${code}</h3>
        <p class="text-xs text-zinc-500">Placed on ${formatDate(order.orderDate)}</p>
      </div>
      <button type="button" data-close-details="true" aria-label="Close details popup"
        class="w-8 h-8 rounded-full hover:bg-zinc-100 text-zinc-500 hover:text-zinc-900 flex items-center justify-center text-lg font-bold transition cursor-pointer">&times;</button>
    </div>

    <div class="p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-start overflow-y-auto flex-1">
      <div class="md:col-span-7 space-y-4">
        <div>${itemsListHTML}</div>

        <div class="pt-3.5 border-t border-zinc-100">
          <span class="text-[10px] font-black uppercase tracking-widest text-zinc-400 block mb-1">Shipping Address</span>
          <p class="text-xs sm:text-sm font-semibold text-zinc-800 leading-relaxed">
            ${order.customerName ? `${order.customerName}, ` : ""}${order.shippingAddress || "Address not provided"}${order.city ? `, ${order.city}` : ""}
          </p>
          ${order.phone ? `<p class="text-xs text-zinc-500 mt-1">Phone: ${order.phone}</p>` : ""}
        </div>

        <div class="pt-3.5 border-t border-zinc-100">
          <span class="text-[10px] font-black uppercase tracking-widest text-zinc-400 block mb-1">Payment</span>
          <p class="text-xs sm:text-sm font-extrabold text-zinc-900">${order.paymentMethod || "Cash on Delivery"}</p>
          <p class="text-xs text-zinc-500 mt-0.5">${delivered ? "Paid on delivery" : "Pending on delivery"}</p>
        </div>
      </div>

      <div class="md:col-span-5 bg-zinc-50/90 rounded-2xl border border-zinc-200/75 p-4 space-y-2.5">
        <h4 class="text-xs font-black uppercase tracking-wider text-zinc-900">Order total</h4>
        <div class="flex items-center justify-between text-xs text-zinc-600">
          <span>Subtotal</span>
          <span class="font-bold text-zinc-900">${formatMoney(subtotal)}</span>
        </div>
        <div class="flex items-center justify-between text-xs text-zinc-600">
          <span>Shipping</span>
          <span class="font-bold text-zinc-900">${shippingFee === 0 ? "Free" : formatMoney(shippingFee)}</span>
        </div>
        <div class="pt-2.5 border-t border-zinc-200/80 flex items-center justify-between">
          <span class="text-sm font-black text-zinc-950">Total</span>
          <span class="text-base font-black text-orange-600">${formatMoney(total)}</span>
        </div>
        <div class="pt-1">
          <span class="inline-block px-3 py-1 rounded-full text-[11px] font-black border ${pillClass}">${statusText}</span>
        </div>
      </div>
    </div>

    <div class="px-6 py-3.5 bg-zinc-50/80 border-t border-zinc-100 flex flex-wrap items-center justify-end gap-2 shrink-0">
      ${canCancel ? `
        <button type="button" data-cancel-order="${id}"
          class="px-4 py-2 rounded-full bg-white hover:bg-red-50 text-red-600 border border-red-200 text-xs font-extrabold transition cursor-pointer">
          Cancel order
        </button>
      ` : ""}
      <button type="button" data-switch-track="${id}"
        class="px-5 py-2 rounded-full bg-zinc-950 hover:bg-orange-600 text-white text-xs font-extrabold transition cursor-pointer">
        Track order
      </button>
      <button type="button" data-close-details="true"
        class="px-5 py-2 rounded-full bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-200 text-xs font-extrabold transition cursor-pointer">
        Close
      </button>
    </div>
  `;

  setModalOpen(detailsModal, true);
}

function openTrackModal(orderId) {
  const entry = allOrdersCache.find((item) => item.id === orderId);
  if (!entry || !trackModal || !trackBox) return;

  const { id, data: order } = entry;
  const code = getShortOrderCode(id);
  const statusText = order.status || "Pending";
  const pillClass = getStatusPillClasses(statusText);
  const stage = getJourneyStage(statusText);
  const deliveryInfo = getDeliverySummary(statusText, order.orderDate);
  const { items, primaryItem, totalQty } = summarizeOrderItems(order);

  const steps = [
    { stepNum: 1, title: "Order Placed", activeDesc: `${formatDate(order.orderDate)} · We received your order` },
    { stepNum: 2, title: "Confirmed", activeDesc: "Your order has been confirmed" },
    { stepNum: 3, title: "Processing", activeDesc: "Your shoes are being prepared" },
    { stepNum: 4, title: "Shipped", activeDesc: "Package handed over to courier" },
    { stepNum: 5, title: "Out for Delivery", activeDesc: "Rider is on the way to your address" },
    { stepNum: 6, title: "Delivered", activeDesc: "Package delivered to customer" }
  ];

  const stepsHTML = steps
    .map((st, idx) => {
      const isCancelled = stage === -1;
      const isCompleted = !isCancelled && stage >= st.stepNum;
      const isCurrent = !isCancelled && stage === st.stepNum && stage < 6;
      const hasNext = idx < steps.length - 1;

      let indicatorHTML = `<span class="w-2 h-2 rounded-full bg-zinc-400"></span>`;
      let circleStyle = "bg-zinc-100 border-zinc-200 text-zinc-400";

      if (isCancelled) {
        indicatorHTML = "&times;";
        circleStyle = "bg-red-50 border-red-200 text-red-600";
      } else if (isCurrent) {
        indicatorHTML = "&#10003;";
        circleStyle = "bg-orange-50 border-orange-300 text-orange-600";
      } else if (isCompleted) {
        indicatorHTML = "&#10003;";
        circleStyle = "bg-emerald-50 border-emerald-200 text-emerald-600";
      }

      const lineStyle = isCompleted && !isCurrent && hasNext ? "bg-emerald-300" : "bg-zinc-200";
      const subText = isCancelled
        ? idx === 0 ? "Order was cancelled / returned" : "Cancelled"
        : isCompleted ? st.activeDesc : "Waiting for this step";

      return `
        <div class="flex items-stretch gap-3">
          <div class="flex flex-col items-center">
            <div class="w-7 h-7 rounded-full border flex items-center justify-center text-[11px] font-black shrink-0 ${circleStyle}">
              ${indicatorHTML}
            </div>
            ${hasNext ? `<div class="w-0.5 flex-1 my-0.5 ${lineStyle}"></div>` : ""}
          </div>
          <div class="${hasNext ? "pb-2.5" : "pb-0.5"} min-w-0">
            <p class="text-xs sm:text-sm font-extrabold leading-tight ${isCompleted ? "text-zinc-950" : "text-zinc-400"}">${st.title}</p>
            <p class="text-[11px] mt-0.5 leading-snug ${isCurrent ? "text-orange-600 font-semibold" : isCompleted ? "text-zinc-500" : "text-zinc-400"}">${subText}</p>
          </div>
        </div>
      `;
    })
    .join("");

  trackBox.innerHTML = `
    <div class="px-5 py-3.5 border-b border-zinc-100 flex items-start justify-between gap-3 shrink-0">
      <div>
        <span class="text-[10px] font-black uppercase tracking-[0.2em] text-orange-600 block">Live Order Journey</span>
        <h3 id="track-modal-title" class="text-lg sm:text-xl font-black text-zinc-950 mt-0.5">Order #${code}</h3>
        <p class="text-[11px] text-zinc-500">Placed on ${formatDate(order.orderDate)}</p>
      </div>
      <button type="button" data-close-track="true" aria-label="Close tracking popup"
        class="w-8 h-8 rounded-full hover:bg-zinc-100 text-zinc-500 hover:text-zinc-900 flex items-center justify-center text-lg font-bold transition cursor-pointer shrink-0">&times;</button>
    </div>

    <div class="p-5 space-y-3.5 overflow-y-auto flex-1">
      <div class="p-3 rounded-2xl border border-zinc-200/80 bg-white flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <img src="${primaryItem.imageUrl || DEFAULT_SHOE_IMAGE}" alt="${primaryItem.name || "STRIDE Pair"}"
            class="w-11 h-11 rounded-xl object-cover bg-zinc-100 border border-zinc-200/70 shrink-0 block" />
          <div class="min-w-0">
            <h4 class="text-xs sm:text-sm font-black text-zinc-950 truncate">
              ${primaryItem.name || "STRIDE Footwear"}${items.length > 1 ? ` +${items.length - 1}` : ""}
            </h4>
            <p class="text-[11px] text-zinc-500">Size ${primaryItem.size || "—"} &middot; Qty ${totalQty}</p>
          </div>
        </div>
        <span class="px-2.5 py-1 rounded-full text-[10px] font-black border shrink-0 ${pillClass}">${statusText}</span>
      </div>

      <div class="px-3.5 py-2.5 rounded-2xl bg-zinc-50 border border-zinc-200/75 space-y-1.5 text-xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-zinc-500 font-medium">Courier</span>
          <span class="font-extrabold text-zinc-900">${order.courierName || "STRIDE Express Logistics"}</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-zinc-500 font-medium">Tracking number</span>
          <span class="font-mono font-extrabold text-zinc-900">${order.trackingNumber || code}</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-zinc-500 font-medium">Estimated delivery</span>
          <span class="font-extrabold text-zinc-900">${deliveryInfo.subtext.replace(/^Est\. delivery:\s*/i, "")}</span>
        </div>
      </div>

      <div class="pt-0.5">${stepsHTML}</div>
    </div>

    <div class="px-5 py-3 bg-zinc-50/80 border-t border-zinc-100 flex items-center justify-end gap-2 shrink-0">
      <button type="button" data-switch-details="${id}"
        class="px-4 py-2 rounded-full bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-200 text-xs font-extrabold transition cursor-pointer">
        View details
      </button>
      <button type="button" data-close-track="true"
        class="px-5 py-2 rounded-full bg-zinc-950 hover:bg-orange-600 text-white text-xs font-extrabold transition cursor-pointer">
        Done
      </button>
    </div>
  `;

  setModalOpen(trackModal, true);
}

// RENDERING, EVENTS & FIRESTORE AUTH LISTENER
function syncActiveControlsUI() {
  tabButtons.forEach((b) => {
    const active = (b.dataset.filter || "all") === activeFilter;
    b.className = active
      ? "order-tab-btn px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border-b-2 border-orange-600 text-orange-600 bg-orange-50/60 transition cursor-pointer shrink-0 whitespace-nowrap"
      : "order-tab-btn px-2.5 py-1.5 rounded-lg text-[11px] font-bold border-b-2 border-transparent text-zinc-500 hover:text-zinc-900 transition cursor-pointer shrink-0 whitespace-nowrap";
  });

  summaryStatCards.forEach((card) => {
    const isSelected = (card.dataset.quickFilter || "") === activeFilter;
    card.classList.toggle("ring-2", isSelected);
    card.classList.toggle("ring-orange-600/20", isSelected);
    card.classList.toggle("border-orange-500", isSelected);
  });
}

function renderOrdersList() {
  if (!ordersContainer) return;

  updateCountsAndSidebar();
  syncActiveControlsUI();

  if (!allOrdersCache.length) {
    ordersToolbar?.classList.add("hidden");
    ordersContainer.innerHTML = `
      <div class="bg-white p-14 rounded-3xl border border-zinc-200/85 text-center shadow-2xs">
        <div class="w-12 h-12 rounded-2xl bg-orange-50 text-orange-600 font-black text-lg flex items-center justify-center mx-auto mb-3">0</div>
        <h2 class="text-lg font-black text-zinc-950">No orders yet</h2>
        <p class="text-xs sm:text-sm text-zinc-500 mt-1">Your placed footwear orders will appear here live.</p>
        <a href="../shop/shop.html"
          class="inline-flex items-center gap-2 mt-5 px-6 py-3 rounded-full bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold transition">
          <span>Browse Shop</span>
          <span>&rarr;</span>
        </a>
      </div>
    `;
    return;
  }

  ordersToolbar?.classList.remove("hidden");

  const filtered = getFilteredOrders();
  if (!filtered.length) {
    ordersContainer.innerHTML = `
      <div class="bg-white p-12 rounded-3xl border border-zinc-200/85 text-center shadow-2xs">
        <p class="text-sm font-black text-zinc-950">No matching orders found</p>
        <p class="text-xs text-zinc-500 mt-1">Try switching the filter or clearing your search.</p>
      </div>
    `;
    return;
  }

  ordersContainer.innerHTML = filtered.map((entry) => renderOrderCard(entry)).join("");
}

function initEvents() {
  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.filter || "all";
      renderOrdersList();
    });
  });

  summaryStatCards.forEach((card) => {
    card.addEventListener("click", () => {
      activeFilter = card.dataset.quickFilter || "all";
      renderOrdersList();
    });
  });

  searchInput?.addEventListener("input", (e) => {
    searchTerm = e.target.value || "";
    renderOrdersList();
  });

  ordersContainer?.addEventListener("click", (e) => {
    const trackBtn = e.target.closest(".open-track-btn");
    if (trackBtn) {
      openTrackModal(trackBtn.dataset.openTrack);
      return;
    }

    const detailsBtn = e.target.closest(".open-details-btn");
    if (detailsBtn) {
      openDetailsModal(detailsBtn.dataset.openDetails);
    }
  });

  trackModal?.addEventListener("click", (e) => {
    if (e.target === trackModal || e.target.closest("[data-close-track]")) {
      setModalOpen(trackModal, false);
      return;
    }

    const switchDetailsBtn = e.target.closest("[data-switch-details]");
    if (switchDetailsBtn) {
      const targetId = switchDetailsBtn.dataset.switchDetails;
      setModalOpen(trackModal, false);
      openDetailsModal(targetId);
    }
  });

  detailsModal?.addEventListener("click", async (e) => {
    if (e.target === detailsModal || e.target.closest("[data-close-details]")) {
      setModalOpen(detailsModal, false);
      return;
    }

    const switchTrackBtn = e.target.closest("[data-switch-track]");
    if (switchTrackBtn) {
      const targetId = switchTrackBtn.dataset.switchTrack;
      setModalOpen(detailsModal, false);
      openTrackModal(targetId);
      return;
    }

    const cancelBtn = e.target.closest("[data-cancel-order]");
    if (cancelBtn) {
      const targetId = cancelBtn.dataset.cancelOrder;
      if (!targetId) return;
      cancelBtn.disabled = true;
      cancelBtn.textContent = "Cancelling...";
      try {
        await updateDoc(doc(db, "orders", targetId), { status: "Cancelled" });
        setModalOpen(detailsModal, false);
      } catch (err) {
        console.error("Failed to cancel order:", err);
        cancelBtn.disabled = false;
        cancelBtn.textContent = "Cancel order";
      }
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      setModalOpen(detailsModal, false);
      setModalOpen(trackModal, false);
    }
  });
}

function loadUserOrders(uid) {
  const q = query(collection(db, "orders"), where("userId", "==", uid));
  onSnapshot(q, (snapshot) => {
    allOrdersCache = snapshot.docs
      .map((docSnap) => ({ id: docSnap.id, data: docSnap.data() }))
      .sort((a, b) => parseTimestamp(b.data) - parseTimestamp(a.data));

    renderOrdersList();
  });
}

onAuthStateChanged(auth, (user) => {
  if (!user) {
    alert("Please log in to view your orders.");
    window.location.href = "../auth/auth.html";
    return;
  }
  loadUserOrders(user.uid);
});

initEvents();
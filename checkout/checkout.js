// // checkout/checkout.js
// import { auth, db } from "../firebase-config.js";
// import { collection, addDoc, doc, getDoc, updateDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
// import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

// const checkoutItemsContainer = document.getElementById("checkout-items-list");
// const checkoutTotalEl = document.getElementById("checkout-total");
// const checkoutForm = document.getElementById("checkout-form");

// let currentUser = null;

// onAuthStateChanged(auth, (user) => {
//     if (user) {
//         currentUser = user;
//         getDoc(doc(db, "users", user.uid)).then((docSnap) => {
//             if (docSnap.exists() && docSnap.data().fullName) {
//                 document.getElementById("shipping-name").value = docSnap.data().fullName;
//             }
//         });
//     }
// });

// function loadCheckoutSummary() {
//     const cart = JSON.parse(localStorage.getItem("stride_cart")) || [];
//     if (cart.length === 0) {
//         alert("Your cart is empty!");
//         window.location.href = "../shop/shop.html";
//         return;
//     }

//     let total = 0;
//     checkoutItemsContainer.innerHTML = cart.map((item) => {
//         total += item.price * item.quantity;
//         return `
//       <div class="flex items-center space-x-4 text-sm">
//         <img src="${item.imageUrl}" alt="${item.name}" class="w-16 h-16 object-cover rounded-2xl bg-zinc-100" />
//         <div class="flex-1">
//           <p class="font-extrabold text-zinc-900 line-clamp-1">${item.name}</p>
//           <p class="text-xs font-medium text-zinc-500 mt-0.5">Size: ${item.size} &bull; Qty: ${item.quantity}</p>
//         </div>
//         <span class="font-black text-zinc-950">$${(item.price * item.quantity).toFixed(2)}</span>
//       </div>
//     `;
//     }).join("");

//     checkoutTotalEl.textContent = `$${total.toFixed(2)}`;
// }

// checkoutForm.addEventListener("submit", async (e) => {
//     e.preventDefault();
//     const cart = JSON.parse(localStorage.getItem("stride_cart")) || [];
//     if (cart.length === 0) return;

//     const orderData = {
//         userId: currentUser ? currentUser.uid : "guest",
//         customerName: document.getElementById("shipping-name").value,
//         phone: document.getElementById("shipping-phone").value,
//         city: document.getElementById("shipping-city").value,
//         shippingAddress: document.getElementById("shipping-address").value,
//         items: cart,
//         totalAmount: cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
//         status: "Pending",
//         orderDate: new Date().toISOString()
//     };

//     try {
//         await addDoc(collection(db, "orders"), orderData);

//         for (const item of cart) {
//             const productRef = doc(db, "products", item.id);
//             const productSnap = await getDoc(productRef);
//             if (productSnap.exists()) {
//                 const currentStock = Number(productSnap.data().stock || 0);
//                 const newStock = Math.max(0, currentStock - item.quantity);
//                 await updateDoc(productRef, { stock: newStock });
//             }
//         }

//         localStorage.removeItem("stride_cart");
//         window.dispatchEvent(new Event("storageUpdate"));

//         alert("Order placed successfully!");
//         window.location.href = "../orders/orders.html";
//     } catch (error) {
//         alert("Failed to place order: " + error.message);
//     }
// });

// loadCheckoutSummary();












// checkout/checkout.js
import { auth, db } from "../firebase-config.js";
import { collection, addDoc, doc, getDoc, updateDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const checkoutItemsContainer = document.getElementById("checkout-items-list");
const checkoutTotalEl = document.getElementById("checkout-total");
const checkoutForm = document.getElementById("checkout-form");

let currentUser = null;

onAuthStateChanged(auth, (user) => {
    if (user) {
        currentUser = user;
        getDoc(doc(db, "users", user.uid)).then((docSnap) => {
            if (docSnap.exists() && docSnap.data().fullName) {
                document.getElementById("shipping-name").value = docSnap.data().fullName;
            }
        });
    }
});

function loadCheckoutSummary() {
    const cart = JSON.parse(localStorage.getItem("stride_cart")) || [];
    if (cart.length === 0) {
        alert("Your cart is empty!");
        window.location.href = "../shop/shop.html";
        return;
    }

    let total = 0;
    checkoutItemsContainer.innerHTML = cart.map((item) => {
        total += item.price * item.quantity;
        return `
      <div class="flex items-center space-x-4 text-sm">
        <img src="${item.imageUrl}" alt="${item.name}" class="w-16 h-16 object-cover rounded-2xl bg-zinc-100" />
        <div class="flex-1">
          <p class="font-extrabold text-zinc-900 line-clamp-1">${item.name}</p>
          <p class="text-xs font-medium text-zinc-500 mt-0.5">Size: ${item.size} &bull; Qty: ${item.quantity}</p>
        </div>
        <span class="font-black text-zinc-950">$${(item.price * item.quantity).toFixed(2)}</span>
      </div>
    `;
    }).join("");

    checkoutTotalEl.textContent = `$${total.toFixed(2)}`;
}

function showOrderSuccessPopup(details = {}) {
    const existing = document.getElementById("stride-order-success-modal");
    if (existing) existing.remove();

    const orderIdText = details.orderId ? String(details.orderId) : "";
    const formattedTotal =
        typeof details.totalAmount === "number" && !Number.isNaN(details.totalAmount)
            ? `$${details.totalAmount.toFixed(2)}`
            : details.totalAmount
                ? String(details.totalAmount)
                : "";

    const overlay = document.createElement("div");
    overlay.id = "stride-order-success-modal";
    overlay.className =
        "fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-zinc-950/35 backdrop-blur-xs opacity-0 transition-opacity duration-300";

    overlay.innerHTML = `
      <div id="stride-order-success-card"
           class="w-full max-w-md bg-white rounded-3xl border border-zinc-200/90 shadow-[0_28px_75px_rgba(15,23,42,0.24)] overflow-hidden scale-95 transition-all duration-300">

        <div class="bg-gradient-to-r from-orange-600 to-orange-500 px-6 py-4 flex items-center justify-between text-white">
          <div class="flex items-center gap-2.5">
            <span class="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </span>
            <span class="text-xs font-black uppercase tracking-wider">Order Confirmation</span>
          </div>
          <button type="button" id="close-order-success-btn" aria-label="Close popup"
                  class="w-7 h-7 rounded-full hover:bg-white/20 flex items-center justify-center transition cursor-pointer">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div class="p-6 text-center">
          <div class="w-16 h-16 mx-auto rounded-2xl bg-orange-50 border border-orange-200/80 text-orange-600 flex items-center justify-center shadow-xs">
            <svg class="w-8 h-8" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>

          <h2 class="mt-4 text-xl sm:text-2xl font-black text-zinc-950 tracking-tight">
            Order Place Successful
          </h2>
          <p class="mt-1.5 text-xs sm:text-sm text-zinc-500 leading-relaxed">
            Thank you for shopping with STRIDE. Your order has been placed and is now being processed.
          </p>

          ${orderIdText || formattedTotal ? `
            <div class="mt-4 rounded-2xl bg-zinc-50 border border-zinc-200/80 p-3.5 text-left space-y-2 text-xs">
              ${orderIdText ? `
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold text-zinc-500">Order ID</span>
                  <span class="font-black text-zinc-900 truncate max-w-[65%]">#${orderIdText}</span>
                </div>
              ` : ""}
              ${formattedTotal ? `
                <div class="flex items-center justify-between gap-2 ${orderIdText ? "pt-2 border-t border-zinc-200/70" : ""}">
                  <span class="font-bold text-zinc-500">Total Amount</span>
                  <span class="font-black text-orange-600 text-sm">${formattedTotal}</span>
                </div>
              ` : ""}
            </div>
          ` : ""}

          <div class="mt-5 grid grid-cols-2 gap-3">
            <a href="../index.html"
               class="py-3 px-4 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-zinc-800 text-[11px] font-black uppercase tracking-wider transition flex items-center justify-center">
              Keep Shopping
            </a>
            <a href="../orders/orders.html"
               class="py-3 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-black uppercase tracking-wider shadow-md shadow-orange-600/20 transition flex items-center justify-center">
              My Orders
            </a>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    document.body.classList.add("overflow-hidden");

    const card = overlay.querySelector("#stride-order-success-card");

    const closePopup = () => {
        overlay.classList.remove("opacity-100");
        overlay.classList.add("opacity-0");
        card?.classList.remove("scale-100");
        card?.classList.add("scale-95");
        document.body.classList.remove("overflow-hidden");
        setTimeout(() => overlay.remove(), 280);
    };

    overlay.querySelector("#close-order-success-btn")?.addEventListener("click", closePopup);
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closePopup();
    });

    requestAnimationFrame(() => {
        overlay.classList.remove("opacity-0");
        overlay.classList.add("opacity-100");
        card?.classList.remove("scale-95");
        card?.classList.add("scale-100");
    });
}

checkoutForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const cart = JSON.parse(localStorage.getItem("stride_cart")) || [];
    if (cart.length === 0) return;

    const totalAmount = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

    const orderData = {
        userId: currentUser ? currentUser.uid : "guest",
        customerName: document.getElementById("shipping-name").value,
        phone: document.getElementById("shipping-phone").value,
        city: document.getElementById("shipping-city").value,
        shippingAddress: document.getElementById("shipping-address").value,
        items: cart,
        totalAmount,
        status: "Pending",
        orderDate: new Date().toISOString()
    };

    try {
        const orderRef = await addDoc(collection(db, "orders"), orderData);

        for (const item of cart) {
            const productRef = doc(db, "products", item.id);
            const productSnap = await getDoc(productRef);
            if (productSnap.exists()) {
                const currentStock = Number(productSnap.data().stock || 0);
                const newStock = Math.max(0, currentStock - item.quantity);
                await updateDoc(productRef, { stock: newStock });
            }
        }

        localStorage.removeItem("stride_cart");
        window.dispatchEvent(new Event("storageUpdate"));

        checkoutItemsContainer.innerHTML = `
          <div class="py-6 text-center text-xs font-bold text-zinc-500">
            Bag cleared — order #${orderRef.id} confirmed.
          </div>
        `;
        checkoutTotalEl.textContent = "$0.00";

        showOrderSuccessPopup({
            orderId: orderRef.id,
            totalAmount
        });
    } catch (error) {
        alert("Failed to place order: " + error.message);
    }
});

loadCheckoutSummary();
# STRIDE Footwear — Full-Stack E-Commerce & Admin Platform

**STRIDE Footwear** is a responsive e-commerce web application and admin management system built with **HTML5**, **Tailwind CSS**, **Vanilla JavaScript (ES Modules)**, and **Firebase (Authentication & Cloud Firestore)**. It covers storefront shopping, live order tracking, role-based access control, and an administrative dashboard for managing inventory, orders, customers, promo codes, and messages.

---

## Key Features

### Customer Storefront
* **Dynamic Catalog & Quick View:** Real-time product listings synced from Firestore with EU size selection, stock/low-stock indicators, quick-view modal, wishlist management, and shopping bag notifications.
* **Order History & Live Tracking:** Authenticated customers can view past orders, filter by status (`All`, `Pending`, `Processing`, `Shipped`, `Delivered`, `Cancelled`), search orders/items, inspect purchase breakdowns, cancel eligible orders, and track delivery stages.
* **Role-Based Authentication:** Sign up, sign in, and password reset flows powered by Firebase Auth, with automatic routing for customers and administrators.

### Admin Dashboard
* **Store & User Management:** Dedicated modules for store overview/analytics, shoes & inventory, orders, customers (including account status/blocking and order spend history), customer messages, and promo codes/coupons.
* **Persistent UI Customizer:** Theme color mode, layout width, menu/header behavior, and accent/surface color preferences saved in `localStorage` alongside sidebar state persistence.

---

## Tech Stack

* **Frontend:** HTML5, CSS3, Tailwind CSS, Vanilla JavaScript (ES6 Modules)
* **Backend & Database:** Firebase Authentication, Firebase Cloud Firestore
* **Icons & Typography:** Font Awesome, Plus Jakarta Sans (Google Fonts)
* **Hosting:** GitHub Pages

---

## Project Structure

```text
.
├── index.html              # Storefront home page
├── index.js                # Home banner, featured products, quick view & cart/wishlist logic
├── style.css               # Shared storefront & admin styling
├── firebase-config.js      # Firebase app, Auth, and Firestore initialization
├── auth/
│   ├── auth.html           # Login, sign-up, and password reset UI
│   └── auth.js             # Firebase Auth & Firestore role routing logic
├── shop/                   # Product catalog & shopping experience
├── checkout/               # Cart & order placement flow
├── orders/
│   ├── orders.html         # Customer order history & modals
│   └── orders.js           # Realtime order filtering, tracking & cancellation
└── admin/
    ├── admin.html          # Admin overview dashboard
    ├── customers/
    │   ├── customers.html  # Customers table, settings & theme customizer
    │   └── customers.js    # Realtime users/orders/messages sync & UI state
    ├── products/           # Shoes & inventory management
    ├── orders/             # Admin order status management
    ├── messages/           # Customer support messages
    └── coupons/            # Promotional codes management

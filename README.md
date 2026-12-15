# 👟 STRIDE Footwear - Full-Stack E-Commerce & Admin Platform

A comprehensive, responsive web-based **Footwear E-Commerce & Store Management System** designed to deliver a seamless online sneaker shopping experience alongside complete administrative control over products, orders, customers, coupons, and support messages. Built using modern frontend technologies and Firebase cloud services.

---

## ✨ Live Demo

🌐 Live Website: [STRIDE Footwear Live](https://zahid22175.github.io/Shoes-Ecommerce-Website/index.html)

---

## 🚀 Features

* **Role-Based Access Control:** Separate user experiences and protected routing for Customers and Administrators.
* **Dynamic Footwear Catalog:** Real-time product listings synced from Firestore with EU size selection (`36–45`), category filtering, and live stock/low-stock badges.
* **Quick View & Wishlist:** Interactive quick-view product modal, persistent wishlist saving, and instant shopping bag popups.
* **Shopping Cart & Checkout Flow:** Full cart management with size-level tracking, coupon code discounts, order placement, and downloadable PDF invoices.
* **Order History & Live Tracking:** Customers can filter orders (`All`, `Pending`, `Processing`, `Shipped`, `Delivered`, `Cancelled`), search by order ID or product, cancel eligible orders, and inspect step-by-step delivery progress.
* **Product Reviews & Ratings:** Customer star ratings and verified product feedback system.
* **Admin Dashboard:** Centralized management for store analytics, footwear inventory, customer orders, user accounts, promo codes, and customer inquiries.
* **Responsive UI/UX:** Fully optimized for mobile, tablet, and desktop screens with consistent navigation and footer architecture.
* **Secure Authentication:** User registration, login, session persistence, and password reset powered by Firebase Authentication.
* **Real-Time Database:** Live data synchronization across storefront and admin modules powered by Cloud Firestore.

---

## 🔑 Demo Login Credentials

You can explore the customer storefront and protected features using a demo account.

| Role | Email | Password |
| :--- | :--- | :--- |
| 👤 Customer Account | `customer@stride.com` | `123456` |
| 🛡️ Admin Dashboard | Private Access | Restricted |

> **Note:** Replace the demo customer email/password above with your actual test account credentials from Firebase Authentication. Admin access remains restricted to authorized administrator accounts.

---

## 🛠️ Tech Stack

* **HTML5 / CSS3** – Semantic page structure and custom styling
* **Tailwind CSS & Bootstrap** – Modern utility-first styling and responsive grid components
* **JavaScript (ES6+ Modules)** – Modular client-side architecture and dynamic state management
* **Firebase Authentication** – Secure user signup, login, and role-based access control
* **Cloud Firestore** – Real-time cloud NoSQL database for products, orders, users, coupons, and messages
* **Font Awesome & Plus Jakarta Sans** – Dedicated UI icons and clean typography
* **Git & GitHub Pages** – Version control and live static hosting

---

## 📁 Folder Structure

```text
Shoes-Ecommerce-Website/
├── index.html                  # Storefront landing page & featured drops
├── index.js                    # Banner slider, featured catalog, quick view & cart/wishlist logic
├── common.js                   # Shared navbar, account dropdown, footer & cart/wishlist badge sync
├── style.css                   # Global custom styles, animations & responsive rules
├── firebase-config.js          # Firebase app, Authentication & Cloud Firestore configuration
├── images/                     # Product photos, hero banners & brand assets
├── auth/
│   ├── auth.html               # Sign-in, registration & password reset interface
│   └── auth.js                 # Firebase Auth handlers & role-based redirect logic
├── shop/
│   ├── shop.html               # Full footwear catalog with filters, search & pagination
│   └── shop.js                 # Live Firestore product filtering, sorting & product details
├── about/
│   └── about.html              # Brand story, craftsmanship & store overview
├── contact/
│   ├── contact.html            # Customer support & inquiry form
│   └── contact.js              # Firestore message submission handler
├── checkout/
│   ├── checkout.html           # Cart summary, shipping details & payment checkout
│   └── checkout.js             # Order creation, stock updates & promo code validation
├── orders/
│   ├── orders.html             # Customer order history & live tracking modals
│   └── orders.js               # Real-time order filtering, status tracking & order cancellation
└── admin/
    ├── admin.html              # Admin overview dashboard & store analytics
    ├── products/               # Add, edit, delete & manage footwear inventory
    ├── orders/                 # Manage customer orders & update delivery statuses
    ├── customers/
    │   ├── customers.html      # Customer directory & dashboard UI customizer
    │   └── customers.js        # Real-time user management & spend analytics
    ├── coupons/                # Create & manage promotional discount codes
    └── messages/               # View & respond to customer contact submissions
```

---

## 👨‍💻 Developer

**Zahid Hussain**

* GitHub: [View My GitHub Profile](https://github.com/zahid22175)
* LinkedIn: [Connect on LinkedIn](https://www.linkedin.com/in/zahid-hussain-88035533a/)

---

## 🔥 Firebase Integration

STRIDE Footwear uses Firebase services to power authentication and real-time store operations:

* **Firebase Authentication** for customer registration, login, and password recovery.
* **Cloud Firestore** for storing and syncing `products`, `orders`, `users`, `coupons`, `reviews`, and `messages`.
* **Real-Time Listeners (`onSnapshot`)** for instant stock updates, order tracking, and admin dashboard metrics.
* **Role-Based Routing** to separate customer shopping views from restricted admin controls.

---

## 📱 Responsive Design

The application is engineered to provide a consistent, adaptive user experience across:

* **Desktop Computers**
* **Tablets**
* **Mobile Devices**

---

## 💡 Project Highlights

* Full-stack e-commerce architecture built with modular HTML, CSS, and Vanilla JavaScript.
* Dedicated customer storefront and administrative control panel.
* Real-time Firebase Firestore synchronization for inventory and order tracking.
* Clean orange-accented light UI with cross-page navigation and footer consistency.
* Complete end-to-end shopping workflow from browsing to order delivery tracking.

---

## 🤝 Feedback & Contributions

Suggestions, feedback, and improvements are always welcome!

If you find this project useful, consider giving the repository a ⭐.

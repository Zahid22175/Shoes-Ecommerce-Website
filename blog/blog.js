// EDITORIAL ARTICLES DATA & QUICK TIPS
const BLOG_POSTS = [
  {
    id: "clean-white-sneakers",
    category: "Sneaker Care",
    title: "How to Keep White Mesh & Leather Sneakers Crisp All Year",
    readTime: "4 min read",
    date: "Nov 2026",
    image: "../images/blog/B1.jpg",
    excerpt: "Simple step-by-step care routine using mild soap, soft bristles, and air drying without ruining midsole foam.",
    paragraphs: [
      "Daily dust and road grime build up quickly on lightweight mesh and smooth leather uppers. Start by removing laces and brushing away dry dirt with a soft-bristle brush before any liquid touches the shoe.",
      "Mix lukewarm water with a few drops of mild sneaker cleaner or gentle liquid soap. Work in small circular motions across the upper and midsole—avoid harsh bleach or stiff wire brushes that can scratch coatings or weaken stitching.",
      "Stuff the inside lightly with clean white paper or shoe trees so the silhouette holds its shape, and let pairs air-dry naturally away from direct radiators or harsh sunlight."
    ]
  },
  {
    id: "find-exact-us-shoe-size",
    category: "Sizing Guide",
    title: "How to Measure Your Foot & Pick the Right Size Every Time",
    readTime: "5 min read",
    date: "Nov 2026",
    image: "../images/blog/B2.jpg",
    excerpt: "Measure later in the day, account for sock thickness, and leave a thumb's width of space at the toe box.",
    paragraphs: [
      "Feet naturally swell slightly over the course of walking and standing, so measuring in the afternoon or evening gives a much more accurate reading than first thing in the morning.",
      "Place a piece of paper flat against a wall, step onto it with your heel touching the edge, and mark the tip of your longest toe. Measure in centimeters or inches and compare both feet—one foot is often slightly longer.",
      "For performance runners or daily trainers, leave roughly half a thumb's width of breathing room in front of your longest toe so your foot has room to expand during longer wear."
    ]
  },
  {
    id: "five-ways-style-low-tops",
    category: "Street Style",
    title: "5 Effortless Ways to Style Everyday Low-Top Sneakers",
    readTime: "4 min read",
    date: "Oct 2026",
    image: "../images/blog/B3.jpg",
    excerpt: "Balance proportions with relaxed chinos, tailored cropped trousers, or clean heavyweight tees.",
    paragraphs: [
      "Clean low-top sneakers work best when the hem of your pants sits cleanly above or right at the collar without heavy bunching. Tapered joggers, relaxed straight chinos, and cropped denim all pair naturally with low profiles.",
      "Keep outfits anchored around two or three complementary tones so a standout colorway—like crimson, slate, or warm earth—acts as the focal point rather than competing with busy prints.",
      "Fresh, tension-even laces and clean white or tonal midsoles immediately make casual outfits look intentional and sharp."
    ]
  },
  {
    id: "cushioning-vs-responsiveness",
    category: "Performance",
    title: "Soft Cushion vs. Snappy Response: Which Runner Fits Your Stride?",
    readTime: "6 min read",
    date: "Oct 2026",
    image: "../images/blog/B4.jpg",
    excerpt: "Compare plush daily recovery trainers with lively, energetic midsoles for tempo sessions and long walks.",
    paragraphs: [
      "Plush, higher-stack midsoles absorb impact smoothly on hard pavement and excel on recovery days, travel, and long hours on your feet.",
      "More responsive, firmer compounds return energy faster when you pick up the pace, giving a connected, nimble feel for track intervals, gym circuits, and brisk daily movement.",
      "Many runners keep a simple two-pair rotation: one cushioned everyday trainer for high-mileage comfort and one lighter, snappier pair for faster days."
    ]
  },
  {
    id: "build-three-pair-rotation",
    category: "Street Style",
    title: "Why a 3-Pair Footwear Rotation Extends the Life of Every Shoe",
    readTime: "3 min read",
    date: "Sep 2026",
    image: "../images/blog/B5.jpg",
    excerpt: "Giving foam midsoles time to decompress and insoles time to dry helps your favorite pairs last longer.",
    paragraphs: [
      "Underneath every step, midsole foam compresses and absorbs moisture from normal wear. Wearing the same pair every single day leaves little recovery time between sessions.",
      "Rotating between two or three pairs lets cushioning materials rebound more evenly and keeps interiors drier and fresher over months of regular use.",
      "A balanced trio—one daily runner, one versatile casual sneaker, and one sporty all-rounder—covers almost every occasion without clutter."
    ]
  },
  {
    id: "break-in-new-sneakers",
    category: "Sizing Guide",
    title: "Breaking In New Leather & Court Pairs Without Blisters",
    readTime: "4 min read",
    date: "Nov 2026",
    image: "../images/blog/B6.jpg",
    excerpt: "Short indoor sessions, padded crew socks, and heel-lock lacing help firm uppers mold comfortably.",
    paragraphs: [
      "Stiffer leather and structured court uppers often need a gentle break-in period before full-day outings. Start by wearing new pairs indoors or on short errands for an hour or two.",
      "Pair them with mid-weight cushioned socks that cover the ankle bone so friction spots around the heel collar stay protected while materials soften.",
      "If your heel slips slightly, try runner's loop lacing on the top eyelets to lock the midfoot securely without over-tightening across the instep."
    ]
  }
];

const CATEGORY_SHOP_LINKS = {
  Performance: "../shop/shop.html?category=Sports",
  "Street Style": "../shop/shop.html?category=Casual",
  "Sneaker Care": "../shop/shop.html",
  "Sizing Guide": "../shop/shop.html"
};

const ARTICLE_PRO_TIPS = {
  "clean-white-sneakers": [
    "Always brush dry dirt off before adding water or cleaner.",
    "Avoid bleach, washing machines, and direct heat/sunlight.",
    "Stuff with clean white paper while air-drying to hold shape."
  ],
  "find-exact-us-shoe-size": [
    "Measure feet later in the day with your usual socks on.",
    "Check both left and right feet and size up for the longer one.",
    "Keep about half a thumb's width room at the toe box."
  ],
  "five-ways-style-low-tops": [
    "Let trousers sit cleanly above or right at the ankle collar.",
    "Keep outfits to 2–3 balanced colors so sneakers stand out.",
    "Keep laces even and midsoles wiped clean for a sharp look."
  ],
  "cushioning-vs-responsiveness": [
    "Pick higher-stack plush foam for long walks, travel, and recovery.",
    "Pick snappier, firmer midsoles for tempo runs and quick drills.",
    "A 2-pair rotation covers both easy days and faster sessions."
  ],
  "build-three-pair-rotation": [
    "Give foam midsoles rest days so cushioning rebounds evenly.",
    "Rotate pairs to keep interiors drier and fresher over time.",
    "Build a balanced trio: daily runner, street pair, and sport pair."
  ],
  "break-in-new-sneakers": [
    "Start with short indoor wears before full-day outings.",
    "Use cushioned crew socks to protect the heel collar early on.",
    "Use runner's loop lacing if your heel slips slightly."
  ]
};

// DOM REFERENCES & STATE
const gridEl = document.getElementById("blog-articles-grid");
const searchEl = document.getElementById("blog-search-input");
const countEl = document.getElementById("blog-results-count");
const filterBtns = document.querySelectorAll(".blog-filter-btn");
const modalEl = document.getElementById("article-modal");
const modalBodyEl = document.getElementById("article-modal-body");
const closeModalBtn = document.getElementById("close-article-modal-btn");

let activeCategory = "All";
let blogCardObserver = null;

// FILTERING, SCROLL ANIMATIONS & ARTICLES GRID RENDERER
function setActivePillStyle(selectedBtn) {
  filterBtns.forEach((btn) => {
    btn.classList.remove("border-orange-600", "bg-orange-600", "text-white", "shadow-md", "shadow-orange-600/25");
    btn.classList.add("border-zinc-200", "bg-zinc-50", "text-zinc-700", "hover:border-orange-500", "hover:text-orange-600");
  });

  selectedBtn.classList.remove("border-zinc-200", "bg-zinc-50", "text-zinc-700", "hover:border-orange-500", "hover:text-orange-600");
  selectedBtn.classList.add("border-orange-600", "bg-orange-600", "text-white", "shadow-md", "shadow-orange-600/25");
}

function initBlogScrollAnimations() {
  const cards = gridEl?.querySelectorAll(".blog-scroll-card");
  if (!cards?.length) return;

  blogCardObserver?.disconnect();

  blogCardObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const card = entry.target;
        card.classList.add(card.dataset.blogDir || "blog-in-left");
        blogCardObserver.unobserve(card);
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -20px 0px" }
  );

  cards.forEach((card) => {
    card.classList.remove("blog-in-left", "blog-in-right");
    blogCardObserver.observe(card);
  });
}

function renderBlogPosts() {
  if (!gridEl) return;
  const query = (searchEl?.value || "").toLowerCase().trim();

  const filtered = BLOG_POSTS.filter((post) => {
    const matchesCat = activeCategory === "All" || post.category === activeCategory;
    const matchesQuery =
      post.title.toLowerCase().includes(query) ||
      post.excerpt.toLowerCase().includes(query) ||
      post.category.toLowerCase().includes(query);
    return matchesCat && matchesQuery;
  });

  if (countEl) {
    countEl.textContent = `${filtered.length} ${filtered.length === 1 ? "Story" : "Stories"}`;
  }

  if (!filtered.length) {
    gridEl.innerHTML = `
      <div class="col-span-full bg-white rounded-[2rem] border border-zinc-200/80 p-12 text-center shadow-sm">
        <p class="text-zinc-900 font-black text-lg">No articles match your filter.</p>
        <p class="text-zinc-400 text-sm mt-1">Try another category or clear your search keyword.</p>
      </div>
    `;
    return;
  }

  gridEl.innerHTML = filtered
    .map((post, idx) => {
      const dirClass = idx % 2 === 0 ? "blog-in-left" : "blog-in-right";
      return `
        <article data-open-article="${post.id}"
          style="--blog-idx: ${idx % 3};"
          data-blog-dir="${dirClass}"
          class="blog-scroll-card cursor-pointer group bg-white rounded-[2rem] border border-zinc-200/80 hover:border-orange-500 p-3.5 shadow-[0_10px_35px_rgb(0,0,0,0.03)] hover:shadow-[0_20px_50px_rgb(0,0,0,0.08)] hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between">
          <div>
            <div class="relative h-56 rounded-[1.5rem] bg-zinc-100 overflow-hidden">
              <img src="${post.image}" alt="${post.title}"
                class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
              <div class="absolute inset-0 bg-gradient-to-t from-zinc-950/55 via-transparent to-transparent"></div>

              <span class="absolute top-3.5 left-3.5 px-3 py-1 rounded-full bg-orange-600/95 backdrop-blur-md text-white text-[10px] font-black uppercase tracking-widest shadow-md shadow-orange-600/20">
                ${post.category}
              </span>

              <span class="absolute bottom-3.5 left-3.5 px-2.5 py-1 rounded-lg bg-white/95 backdrop-blur-md text-zinc-950 text-[10px] font-black tracking-wider">
                #${String(idx + 1).padStart(2, "0")}
              </span>

              <span class="absolute bottom-3.5 right-3.5 px-2.5 py-1 rounded-lg bg-zinc-950/85 backdrop-blur-md text-orange-400 text-[10px] font-bold">
                ${post.readTime}
              </span>
            </div>

            <div class="px-2.5 pt-4 pb-2">
              <p class="text-[11px] font-bold uppercase tracking-wider text-zinc-400">${post.date}</p>
              <h2 class="text-lg font-black text-zinc-950 mt-1 leading-snug group-hover:text-orange-600 transition-colors line-clamp-2">
                ${post.title}
              </h2>
              <p class="text-xs text-zinc-500 mt-2 leading-relaxed line-clamp-2">${post.excerpt}</p>
            </div>
          </div>

          <div class="px-2.5 pt-3.5 pb-1.5 mt-3 border-t border-zinc-100 flex items-center justify-between">
            <span class="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-zinc-900 group-hover:text-orange-600 transition">
              <span>Read Story</span>
              <span class="group-hover:translate-x-1 transition-transform">&rarr;</span>
            </span>

            <span class="w-8 h-8 rounded-full bg-zinc-100 group-hover:bg-orange-600 text-zinc-700 group-hover:text-white flex items-center justify-center text-xs font-black transition">
              &nearr;
            </span>
          </div>
        </article>
      `;
    })
    .join("");

  initBlogScrollAnimations();
}

// READER MODAL, SHARE LINK & READING PROGRESS
async function copyArticleLink(id, btnEl) {
  const url = new URL(window.location.href);
  url.searchParams.set("article", id);
  const shareUrl = url.toString();

  try {
    await navigator.clipboard.writeText(shareUrl);
  } catch {
    const tempInput = document.createElement("input");
    tempInput.value = shareUrl;
    document.body.appendChild(tempInput);
    tempInput.select();
    document.execCommand("copy");
    document.body.removeChild(tempInput);
  }

  if (btnEl) {
    const originalText = btnEl.textContent;
    btnEl.textContent = "Copied!";
    btnEl.classList.add("bg-orange-600", "text-white");
    setTimeout(() => {
      btnEl.textContent = originalText;
      btnEl.classList.remove("bg-orange-600", "text-white");
    }, 1600);
  }
}

function openArticleById(id) {
  const post = BLOG_POSTS.find((item) => item.id === id);
  if (!post || !modalEl || !modalBodyEl) return;

  const currentIndex = BLOG_POSTS.findIndex((item) => item.id === id);
  const prevPost = BLOG_POSTS[(currentIndex - 1 + BLOG_POSTS.length) % BLOG_POSTS.length];
  const nextPost = BLOG_POSTS[(currentIndex + 1) % BLOG_POSTS.length];
  const shopHref = CATEGORY_SHOP_LINKS[post.category] || "../shop/shop.html";
  const proTips = ARTICLE_PRO_TIPS[post.id] || [];

  modalBodyEl.innerHTML = `
    <!-- Split Editorial Header -->
    <div class="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center bg-[#FAFAFA] border border-zinc-200/80 rounded-[1.75rem] p-4 sm:p-5">
      <div class="sm:col-span-5 relative h-48 sm:h-44 rounded-2xl overflow-hidden bg-zinc-100 border border-zinc-200/70">
        <img src="${post.image}" alt="${post.title}" class="w-full h-full object-cover object-center" />
        <span class="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-zinc-950/85 backdrop-blur-md text-white text-[10px] font-black tracking-wider">
          #${String(currentIndex + 1).padStart(2, "0")}
        </span>
      </div>

      <div class="sm:col-span-7 space-y-2.5 min-w-0">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-3 py-1 rounded-full bg-orange-600 text-white text-[10px] font-black uppercase tracking-widest">
              ${post.category}
            </span>
            <span class="text-xs font-bold text-zinc-500">
              ${post.date} &bull; <span class="text-orange-600 font-extrabold">${post.readTime}</span>
            </span>
          </div>

          <button type="button" data-copy-article="${post.id}"
            class="px-3 py-1 rounded-full bg-zinc-100 hover:bg-orange-600 text-zinc-700 hover:text-white text-[10px] font-black uppercase tracking-wider transition cursor-pointer">
            Copy Link
          </button>
        </div>

        <h2 id="article-modal-title" class="text-xl sm:text-2xl font-black text-zinc-950 tracking-tight leading-snug">
          ${post.title}
        </h2>
      </div>
    </div>

    <!-- Key Takeaway Box -->
    <div class="bg-gradient-to-r from-orange-50/80 via-[#FAFAFA] to-white border border-orange-200/70 border-l-4 border-l-orange-600 rounded-2xl p-4 sm:p-5">
      <span class="block text-[10px] font-black uppercase tracking-[0.2em] text-orange-600 mb-1">Key Takeaway</span>
      <p class="text-xs sm:text-sm font-bold text-zinc-800 leading-relaxed">${post.excerpt}</p>
    </div>

    <!-- Article Body -->
    <div class="article-prose-body space-y-4 text-sm sm:text-[15px] text-zinc-600 leading-[1.85]">
      ${post.paragraphs.map((p) => `<p>${p}</p>`).join("")}
    </div>

    <!-- Quick Checklist -->
    ${proTips.length ? `
      <div class="bg-[#FAFAFA] border border-zinc-200/80 rounded-2xl p-4 sm:p-5 space-y-2.5">
        <span class="block text-[10px] font-black uppercase tracking-[0.2em] text-zinc-950">Quick Checklist</span>
        <ul class="space-y-2">
          ${proTips.map((tip) => `
            <li class="flex items-start gap-2.5 text-xs sm:text-sm font-semibold text-zinc-700">
              <span class="w-4 h-4 rounded-full bg-orange-100 text-orange-600 text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">&#10003;</span>
              <span>${tip}</span>
            </li>
          `).join("")}
        </ul>
      </div>
    ` : ""}

    <!-- Prev / Next & Category Shop CTA -->
    <div class="pt-5 mt-2 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2">
        <button type="button" data-open-article="${prevPost.id}"
          class="px-3.5 py-2.5 rounded-xl bg-zinc-100 hover:bg-orange-600 text-zinc-800 hover:text-white text-xs font-black uppercase tracking-wider transition cursor-pointer">
          &larr; Prev
        </button>
        <button type="button" data-open-article="${nextPost.id}"
          class="px-3.5 py-2.5 rounded-xl bg-zinc-100 hover:bg-orange-600 text-zinc-800 hover:text-white text-xs font-black uppercase tracking-wider transition cursor-pointer">
          Next &rarr;
        </button>
      </div>

      <a href="${shopHref}"
        class="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black uppercase tracking-widest shadow-lg shadow-orange-600/25 transition">
        <span>Shop ${post.category}</span>
        <span>&rarr;</span>
      </a>
    </div>
  `;

  modalEl.classList.remove("hidden");
  modalEl.classList.add("flex");
  document.body.classList.add("overflow-hidden");
  modalBodyEl.scrollTop = 0;

  const progressBar = document.getElementById("article-read-progress");
  const percentBadge = document.getElementById("article-read-percent");
  if (progressBar) progressBar.style.width = "0%";
  if (percentBadge) percentBadge.textContent = "0%";

  modalBodyEl.onscroll = () => {
    const maxScroll = modalBodyEl.scrollHeight - modalBodyEl.clientHeight;
    const pct = maxScroll > 0 ? Math.min(100, Math.round((modalBodyEl.scrollTop / maxScroll) * 100)) : 100;
    if (progressBar) progressBar.style.width = `${pct}%`;
    if (percentBadge) percentBadge.textContent = `${pct}%`;
  };
}

function closeArticleModal() {
  if (!modalEl) return;
  modalEl.classList.add("hidden");
  modalEl.classList.remove("flex");
  document.body.classList.remove("overflow-hidden");
}

// EVENT LISTENERS & INITIALIZATION
gridEl?.addEventListener("click", (e) => {
  const card = e.target.closest("[data-open-article]");
  if (card) openArticleById(card.dataset.openArticle);
});

modalBodyEl?.addEventListener("click", (e) => {
  const copyBtn = e.target.closest("[data-copy-article]");
  if (copyBtn) {
    copyArticleLink(copyBtn.dataset.copyArticle, copyBtn);
    return;
  }

  const navBtn = e.target.closest("[data-open-article]");
  if (navBtn) {
    openArticleById(navBtn.dataset.openArticle);
  }
});

closeModalBtn?.addEventListener("click", closeArticleModal);
modalEl?.addEventListener("click", (e) => {
  if (e.target === modalEl) closeArticleModal();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && modalEl && !modalEl.classList.contains("hidden")) {
    closeArticleModal();
  }
});

filterBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    activeCategory = btn.dataset.blogCategory || "All";
    setActivePillStyle(btn);
    renderBlogPosts();
  });
});

searchEl?.addEventListener("input", renderBlogPosts);

renderBlogPosts();

const initialArticleId = new URLSearchParams(window.location.search).get("article");
if (initialArticleId) {
  openArticleById(initialArticleId);
}
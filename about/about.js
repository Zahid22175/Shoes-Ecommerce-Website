// SCROLL-INTO-VIEW REVEAL ANIMATIONS FOR ABOUT CARDS
function initAboutRevealCards() {
  const cards = document.querySelectorAll(".about-reveal-card");
  if (!cards.length) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const card = entry.target;
        card.classList.add(card.dataset.dir || "anim-left");
        observer.unobserve(card);
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -20px 0px" }
  );

  cards.forEach((card) => observer.observe(card));
}

initAboutRevealCards();
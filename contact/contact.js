import { db } from "../firebase-config.js";
import { collection, addDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const contactForm = document.getElementById("contact-form");
const submitBtn = document.getElementById("contact-submit-btn");
const statusBanner = document.getElementById("contact-status-banner");

function showContactStatus(type, message) {
    if (!statusBanner) return;
    statusBanner.classList.remove(
        "hidden",
        "bg-emerald-50",
        "border-emerald-200",
        "text-emerald-800",
        "bg-red-50",
        "border-red-200",
        "text-red-700"
    );

    if (type === "success") {
        statusBanner.classList.add("bg-emerald-50", "border-emerald-200", "text-emerald-800");
    } else {
        statusBanner.classList.add("bg-red-50", "border-red-200", "text-red-700");
    }

    statusBanner.textContent = message;
}

// Scroll Reveal for Contact Cards & Form
document.addEventListener("DOMContentLoaded", () => {
    const revealEls = document.querySelectorAll(".contact-anim-left, .contact-anim-right");
    if (!revealEls.length) return;

    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add("is-visible");
                observer.unobserve(entry.target);
            });
        },
        {
            threshold: 0.12,
            rootMargin: "0px 0px -20px 0px"
        }
    );

    revealEls.forEach((el) => observer.observe(el));
});

// Firestore Message Submission
contactForm?.addEventListener("submit", async (e) => {
    e.preventDefault();

    const nameVal = document.getElementById("contact-name")?.value.trim() || "";
    const emailVal = document.getElementById("contact-email")?.value.trim() || "";
    const subjectVal = document.getElementById("contact-subject")?.value.trim() || "";
    const msgVal = document.getElementById("contact-msg")?.value.trim() || "";

    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.classList.add("opacity-70", "cursor-not-allowed");
    }

    try {
        await addDoc(collection(db, "messages"), {
            name: nameVal,
            email: emailVal,
            subject: subjectVal,
            message: msgVal,
            createdAt: new Date().toISOString()
        });

        showContactStatus(
            "success",
            "Inquiry submitted successfully! Our support team will reach out soon."
        );
        contactForm.reset();
    } catch (error) {
        showContactStatus("error", "Error sending message: " + error.message);
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.classList.remove("opacity-70", "cursor-not-allowed");
        }
    }
});
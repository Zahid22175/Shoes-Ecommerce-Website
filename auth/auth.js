// FIREBASE IMPORTS & DOM REFERENCES
import { auth, db } from "../firebase-config.js";
import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
    doc,
    setDoc,
    getDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const authTabsWrapper = document.getElementById("auth-tabs-wrapper");
const modeBadge = document.getElementById("auth-mode-badge");

const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");
const resetPasswordForm = document.getElementById("reset-password-form");

const loginError = document.getElementById("login-error");
const signupError = document.getElementById("signup-error");
const resetError = document.getElementById("reset-error");
const resetFeedback = document.getElementById("reset-feedback");

const DESKTOP_ACTIVE_CLASS =
    "auth-desktop-tab w-36 py-3 px-6 rounded-l-full text-right text-xs font-black uppercase tracking-wider bg-white text-zinc-950 shadow-[0_10px_25px_rgba(0,0,0,0.25)] transition-all cursor-pointer";
const DESKTOP_INACTIVE_CLASS =
    "auth-desktop-tab w-32 py-3 px-6 rounded-l-full text-right text-xs font-black uppercase tracking-wider bg-zinc-950/65 text-white hover:bg-zinc-950/85 backdrop-blur-xs transition-all cursor-pointer";

const MOBILE_ACTIVE_CLASS =
    "auth-mobile-tab px-5 py-2.5 rounded-full text-xs font-black uppercase tracking-wider bg-white text-zinc-950 shadow-md transition cursor-pointer";
const MOBILE_INACTIVE_CLASS =
    "auth-mobile-tab px-5 py-2.5 rounded-full text-xs font-black uppercase tracking-wider bg-zinc-950/75 text-white hover:bg-zinc-950 backdrop-blur-xs transition cursor-pointer";

// UI HELPERS (ERRORS, LOADING BUTTONS & MODE SWITCHING)
function formatAuthError(error) {
    const code = error?.code || "";
    if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found")) {
        return "Invalid email or password. Please check your credentials and try again.";
    }
    if (code.includes("invalid-email")) {
        return "Please enter a valid email address.";
    }
    if (code.includes("email-already-in-use")) {
        return "An account with this email already exists. Try signing in instead.";
    }
    if (code.includes("weak-password")) {
        return "Password should be at least 6 characters long.";
    }
    if (code.includes("too-many-requests")) {
        return "Too many attempts. Please wait a moment and try again.";
    }
    return error?.message || "Something went wrong. Please try again.";
}

function setSubmittingState(form, isSubmitting, loadingText, defaultText) {
    const submitBtn = form?.querySelector('button[type="submit"]');
    if (!submitBtn) return;
    submitBtn.disabled = isSubmitting;
    submitBtn.classList.toggle("opacity-75", isSubmitting);
    submitBtn.classList.toggle("cursor-not-allowed", isSubmitting);
    submitBtn.innerHTML = isSubmitting
        ? `<span class="inline-flex items-center justify-center gap-2"><span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>${loadingText}</span></span>`
        : defaultText;
}

function clearAllMessages() {
    if (loginError) loginError.textContent = "";
    if (signupError) signupError.textContent = "";
    if (resetError) resetError.textContent = "";
    if (resetFeedback) {
        resetFeedback.textContent = "";
        resetFeedback.className = "hidden text-emerald-600 text-xs font-semibold text-center";
    }
}

function paintModeTabs(mode) {
    const isLogin = mode === "login";
    if (modeBadge) {
        modeBadge.textContent = isLogin ? "Member Login" : "Create Account";
    }

    document.querySelectorAll(".auth-desktop-tab").forEach((btn) => {
        btn.className = btn.dataset.authMode === mode ? DESKTOP_ACTIVE_CLASS : DESKTOP_INACTIVE_CLASS;
    });

    document.querySelectorAll(".auth-mobile-tab").forEach((btn) => {
        btn.className = btn.dataset.authMode === mode ? MOBILE_ACTIVE_CLASS : MOBILE_INACTIVE_CLASS;
    });
}

function switchAuthMode(mode) {
    clearAllMessages();
    authTabsWrapper?.classList.remove("hidden");
    resetPasswordForm?.classList.add("hidden");

    const isLogin = mode === "login";
    loginForm?.classList.toggle("hidden", !isLogin);
    signupForm?.classList.toggle("hidden", isLogin);
    paintModeTabs(mode);
}

function openForgotPasswordView() {
    clearAllMessages();
    authTabsWrapper?.classList.add("hidden");
    loginForm?.classList.add("hidden");
    signupForm?.classList.add("hidden");
    resetPasswordForm?.classList.remove("hidden");

    if (modeBadge) modeBadge.textContent = "Reset Password";

    const loginEmailVal = document.getElementById("login-email")?.value.trim() || "";
    const resetEmailInput = document.getElementById("reset-email");
    if (resetEmailInput && loginEmailVal) {
        resetEmailInput.value = loginEmailVal;
    }
}

// TAB, INPUT & PASSWORD TOGGLE LISTENERS
document.querySelectorAll("[data-auth-mode]").forEach((btn) => {
    btn.addEventListener("click", () => switchAuthMode(btn.dataset.authMode));
});

document.getElementById("open-forgot-password-btn")?.addEventListener("click", openForgotPasswordView);
document.getElementById("back-to-login-btn")?.addEventListener("click", () => switchAuthMode("login"));

["login-email", "login-password"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", () => {
        if (loginError) loginError.textContent = "";
    });
});

["signup-name", "signup-email", "signup-password"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", () => {
        if (signupError) signupError.textContent = "";
    });
});

document.getElementById("reset-email")?.addEventListener("input", () => {
    if (resetError) resetError.textContent = "";
    if (resetFeedback) resetFeedback.classList.add("hidden");
});

document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
    btn.addEventListener("click", () => {
        const input = document.getElementById(btn.dataset.togglePassword);
        if (!input) return;
        const isPassword = input.type === "password";
        input.type = isPassword ? "text" : "password";
        const icon = btn.querySelector("i");
        if (icon) {
            icon.classList.toggle("fa-eye", !isPassword);
            icon.classList.toggle("fa-eye-slash", isPassword);
        }
    });
});

// FIREBASE SIGN UP, SIGN IN & PASSWORD RESET HANDLERS
signupForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("signup-name")?.value.trim() || "";
    const email = document.getElementById("signup-email")?.value.trim() || "";
    const password = document.getElementById("signup-password")?.value || "";

    if (signupError) signupError.textContent = "";
    setSubmittingState(signupForm, true, "Creating Account...", "CREATE ACCOUNT");

    try {
        const { user } = await createUserWithEmailAndPassword(auth, email, password);
        await setDoc(doc(db, "users", user.uid), {
            uid: user.uid,
            fullName: name,
            email,
            role: "customer",
            status: "active",
            createdAt: new Date().toISOString()
        });
        window.location.href = "../index.html";
    } catch (error) {
        if (signupError) signupError.textContent = formatAuthError(error);
        setSubmittingState(signupForm, false, "Creating Account...", "CREATE ACCOUNT");
    }
});

loginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("login-email")?.value.trim() || "";
    const password = document.getElementById("login-password")?.value || "";

    if (loginError) loginError.textContent = "";
    setSubmittingState(loginForm, true, "Signing In...", "LOGIN");

    try {
        const { user } = await signInWithEmailAndPassword(auth, email, password);
        const userDoc = await getDoc(doc(db, "users", user.uid));

        if (userDoc.exists() && userDoc.data().role === "admin") {
            window.location.href = "../admin/admin.html";
        } else {
            window.location.href = "../index.html";
        }
    } catch (error) {
        if (loginError) loginError.textContent = formatAuthError(error);
        setSubmittingState(loginForm, false, "Signing In...", "LOGIN");
    }
});

resetPasswordForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("reset-email")?.value.trim() || "";
    if (!email) {
        if (resetError) resetError.textContent = "Please enter your email address.";
        return;
    }

    if (resetError) resetError.textContent = "";
    if (resetFeedback) resetFeedback.classList.add("hidden");
    setSubmittingState(resetPasswordForm, true, "Sending Link...", "SEND RESET LINK");

    try {
        await sendPasswordResetEmail(auth, email);
        if (resetFeedback) {
            resetFeedback.textContent = `Password reset link sent to ${email}. Check your inbox.`;
            resetFeedback.className =
                "rounded-xl px-3.5 py-2.5 text-xs font-semibold text-center bg-emerald-50 text-emerald-700 border border-emerald-200";
        }
    } catch (error) {
        if (resetError) resetError.textContent = formatAuthError(error);
    } finally {
        setSubmittingState(resetPasswordForm, false, "Sending Link...", "SEND RESET LINK");
    }
});

// IMAGE FALLBACK INITIALIZATION
const shoeImg = document.getElementById("auth-shoe-image");
const shoeFallback = document.getElementById("no-image-backdrop");
if (shoeImg && shoeFallback) {
    shoeImg.addEventListener("error", () => {
        shoeImg.classList.add("hidden");
        shoeFallback.classList.remove("hidden");
        shoeFallback.classList.add("flex");
    });
}
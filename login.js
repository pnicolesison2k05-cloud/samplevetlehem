document.addEventListener("DOMContentLoaded", () => {
  const loginForm = document.getElementById("loginForm");
  const usernameInput = document.getElementById("username");
  const togglePasswordBtn = document.getElementById("togglePassword");
  const passwordInput = document.getElementById("password");

  // 1. Toggle Password Visibility
  togglePasswordBtn.addEventListener("click", () => {
    const isPass = passwordInput.getAttribute("type") === "password";
    passwordInput.setAttribute("type", isPass ? "text" : "password");
    const eye = togglePasswordBtn.querySelector("i");
    eye.classList.toggle("fa-eye");
    eye.classList.toggle("fa-eye-slash");
  });

  // 2. Handle Login
  // The role is no longer picked manually; it comes from the account that matches
  // the username and password (accounts come from the shared database, see auth.js).
  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();

    const result = checkLogin(usernameInput.value, passwordInput.value);

    // Wrong username/password, or the account is archived / locked: show why and stop
    if (!result.ok) {
      const who = { user: usernameInput.value.trim() || "Unknown", role: "-" };
      if (result.reason === "archived") {
        DB.audit("Blocked login", "Archived account tried to sign in: " + who.user, "Authentication", who);
        notify("error", "This account has been archived. Please contact the administrator.", "Login Blocked");
      } else if (result.reason === "locked") {
        DB.audit("Blocked login", "Locked account tried to sign in: " + who.user, "Authentication", who);
        notify("error", "This account is locked. Please contact the administrator.", "Login Blocked");
      } else {
        DB.audit("Failed login", "Wrong password or unknown username: " + who.user, "Authentication", who);
        notify("error", "Incorrect username or password. Please try again.", "Login Failed");
      }
      passwordInput.value = "";
      passwordInput.focus();
      return;
    }
    const role = result.user.roleKey;

    // Correct credentials: save the session in localStorage via auth.js
    setSession(role, result.user.username);
    DB.audit("Login", "Signed in successfully", "Authentication");
    notifyNext("success", `Welcome back, ${localStorage.getItem("userName")}!`, "Login Successful");

    // Redirect to Portal for client, or Dashboard for staff
    if (role === "client") {
      window.location.href = "client-portal.html";
    } else {
      window.location.href = "dashboard.html";
    }
  });

  // 3. Authorized Personnel Only Modal
  const authModal = document.getElementById("authModal");
  const openAuthModalBtn = document.getElementById("openAuthModalBtn");
  const closeAuthModal = document.getElementById("closeAuthModal");
  const confirmAuthModalBtn = document.getElementById("confirmAuthModalBtn");

  if (openAuthModalBtn) {
    openAuthModalBtn.addEventListener("click", () => authModal.classList.add("active"));
  }
  if (closeAuthModal) {
    closeAuthModal.addEventListener("click", () => authModal.classList.remove("active"));
  }
  if (confirmAuthModalBtn) {
    confirmAuthModalBtn.addEventListener("click", () => authModal.classList.remove("active"));
  }

  // 4. Data Privacy Policy Modal
  const privacyModal = document.getElementById("privacyModal");
  const openPrivacyModalBtn = document.getElementById("openPrivacyModalBtn");
  const closePrivacyModal = document.getElementById("closePrivacyModal");
  const confirmPrivacyModalBtn = document.getElementById("confirmPrivacyModalBtn");

  if (openPrivacyModalBtn) {
    openPrivacyModalBtn.addEventListener("click", () => privacyModal.classList.add("active"));
  }
  if (closePrivacyModal) {
    closePrivacyModal.addEventListener("click", () => privacyModal.classList.remove("active"));
  }
  if (confirmPrivacyModalBtn) {
    confirmPrivacyModalBtn.addEventListener("click", () => privacyModal.classList.remove("active"));
  }

  // Close modals when clicking outside the dialog window
  window.addEventListener("click", (e) => {
    if (e.target === authModal) authModal.classList.remove("active");
    if (e.target === privacyModal) privacyModal.classList.remove("active");
  });
});
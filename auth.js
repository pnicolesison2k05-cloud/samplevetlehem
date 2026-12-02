// RBAC Definitions with "settings" and "backup"
const ROLE_PERMISSIONS = {
  "super-admin": [
    "dashboard", "patient-records", "appointments", "consultations",
    "confined", "history", "inventory", "pharmacy", "users", "reports", "logs", "settings", "backup"
  ],
  "admin": [
    "dashboard", "patient-records", "appointments", "consultations",
    "confined", "history", "inventory", "pharmacy", "users", "reports", "logs", "settings", "backup"
  ],
  "veterinarian": [
    "dashboard", "patient-records", "appointments", "consultations",
    "confined", "history", "inventory", "pharmacy", "reports"
  ],
  "vet-tech": [
    "dashboard", "confined", "inventory", "pharmacy", "appointments", "consultations", "history"
  ],
  "receptionist": [
    "dashboard", "patient-records", "appointments", "confined", "reports"
  ],
  "client": [
    "client-portal"
  ]
};

// What each role may DO inside a page (separate from which pages it can open).
//   archive  : archive / deactivate records (patients, products, batches)
//   register : register or edit patients and owners
//   products : add / edit / archive products in Product Management
//   stock    : receive (Stock In) or use (Stock Out) inventory batches
const ACTION_PERMISSIONS = {
  "super-admin":  { archive: true,  register: true,  products: true,  stock: true  },
  "admin":        { archive: true,  register: true,  products: true,  stock: true  },
  "veterinarian": { archive: true,  register: true,  products: false, stock: true  },
  "vet-tech":     { archive: false, register: false, products: false, stock: true  },
  "receptionist": { archive: false, register: true,  products: false, stock: false },
  "client":       { archive: false, register: false, products: false, stock: false }
};

// Returns true if the logged-in user may do the given action
function canDo(action) {
  const role = localStorage.getItem("userRole");
  return !!(ACTION_PERMISSIONS[role] && ACTION_PERMISSIONS[role][action]);
}

// One set of role names, used everywhere (top bar, audit trail, User Accounts page)
const ROLE_LABELS = {
  "super-admin": "Super Admin",
  "admin": "Clinic Admin",
  "veterinarian": "Veterinarian",
  "vet-tech": "Technician",
  "receptionist": "Receptionist",
  "client": "Pet Owner (Client)"
};
const ROLE_KEY_BY_LABEL = Object.keys(ROLE_LABELS).reduce(function (m, k) { m[ROLE_LABELS[k]] = k; return m; }, {});

// Accounts live in the shared database (store.js -> "users"), the same list the
// User Accounts page edits. So an account created there can log in here.
// NOTE: front-end demo only. Before going live, move this to a real backend
// and store hashed passwords, never plain text.
function allUsers() { return DB.load("users", []); }

function findUser(username) {
  const name = String(username || "").trim().toLowerCase();
  return allUsers().find(function (u) { return u.username.toLowerCase() === name; }) || null;
}

// Check typed credentials. Returns { ok, user } or { ok:false, reason: "invalid" | "archived" | "locked" }
function checkLogin(username, password) {
  const user = findUser(username);
  if (!user || user.password !== password) return { ok: false, reason: "invalid" };
  if (user.status === "Inactive") return { ok: false, reason: "archived" };
  if (user.status === "Locked") return { ok: false, reason: "locked" };
  return { ok: true, user: user };
}

// Kept for older callers: returns the role key if valid, otherwise null.
function authenticateUser(username, password) {
  const r = checkLogin(username, password);
  return r.ok ? r.user.roleKey : null;
}

// Change the password of the logged-in account. Returns { ok, msg }
function changePassword(username, current, next) {
  const users = allUsers();
  const user = users.find(function (u) { return u.username === username; });
  if (!user) return { ok: false, msg: "Account not found." };
  if (user.password !== current) return { ok: false, msg: "Current password is incorrect." };
  if (next.length < 6) return { ok: false, msg: "New password must be at least 6 characters." };
  user.password = next;
  DB.save("users", users);
  return { ok: true };
}

// Store session
function setSession(roleKey, username) {
  const users = allUsers();
  const user = users.find(function (u) { return u.username === username; });
  localStorage.setItem("userUsername", username || roleKey);
  localStorage.setItem("userRole", roleKey);
  localStorage.setItem("userName", user ? user.fullName : (ROLE_LABELS[roleKey] || roleKey));
  localStorage.setItem("userTitle", ROLE_LABELS[roleKey] || roleKey);
  localStorage.setItem("userPerms", JSON.stringify(ROLE_PERMISSIONS[roleKey] || []));
  if (user) { user.lastLogin = DB.nowStamp(); DB.save("users", users); }
}

// Retrieve session (may auto-sync para lumabas agad ang settings at backup)
function getSession() {
  const role = localStorage.getItem("userRole");
  if (!role) return null;

  // Auto-sync permissions para laging updated ang mga bagong dagdag na modules
  const currentPerms = ROLE_PERMISSIONS[role] || JSON.parse(localStorage.getItem("userPerms") || "[]");

  return {
    role,
    username: localStorage.getItem("userUsername"),
    name: localStorage.getItem("userName"),
    title: localStorage.getItem("userTitle"),
    perms: currentPerms
  };
}

// Clear session & log out.
// Only the login session is removed. The clinic data (patients, inventory,
// audit trail ...) stays saved in the shared database (store.js).
function logoutUser() {
  if (typeof DB !== "undefined") DB.audit("Logout", "Signed out", "Authentication");
  // Message is shown on the login page after the redirect
  if (typeof notifyNext === "function") notifyNext("info", "You have been logged out successfully.");
  ["userRole", "userName", "userTitle", "userPerms", "userUsername", "bacNotifHistory"].forEach(function (k) {
    localStorage.removeItem(k);
  });
  window.location.href = "index.html";
}

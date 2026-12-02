document.addEventListener("DOMContentLoaded", () => {
  const session = UI.initPage("users");
  if (!session) return;

  // 3. Staff accounts come from the shared database (same list the Login page uses)
  let allUsers = DB.load("users", []);
  const isStaff = (u) => u.roleKey !== "client";          // pet-owner (client) logins are not staff
  const roleLabel = (u) => ROLE_LABELS[u.roleKey] || u.roleKey;
  const persist = () => DB.save("users", allUsers);
  const hasLoggedIn = (u) => /^\d{4}-\d{2}-\d{2}/.test(u.lastLogin || "");

  // DOM Elements
  const tableBody = document.getElementById("userTableBody");
  const userCounter = document.getElementById("userCounter");
  const searchInput = document.getElementById("userSearchInput");
  const roleFilter = document.getElementById("roleFilter");
  const statusFilter = document.getElementById("statusFilter");
  const clearBtn = document.getElementById("clearUserFilterBtn");

  // Helpers for Badges
  function getRoleBadge(role) {
    switch (role) {
      case "Super Admin": return '<span class="role-badge badge-superadmin">Super Admin</span>';
      case "Clinic Admin": return '<span class="role-badge badge-admin">Clinic Admin</span>';
      case "Veterinarian": return '<span class="role-badge badge-vet">Veterinarian</span>';
      case "Technician": return '<span class="role-badge badge-tech">Technician</span>';
      case "Receptionist": return '<span class="role-badge badge-rec">Receptionist</span>';
      default: return `<span class="role-badge badge-admin">${role}</span>`;
    }
  }

  function getStatusBadge(status) {
    switch (status) {
      case "Active": return '<span class="status-badge usr-st-active">Active</span>';
      case "Inactive": return '<span class="status-badge usr-st-inactive">Inactive</span>';
      case "Locked": return '<span class="status-badge usr-st-locked">Locked</span>';
      default: return '<span class="status-badge usr-st-active">Active</span>';
    }
  }

  // 4. RENDER TABLE WITH CONTINUOUS NUMBERING (1, 2, 3...)
  function renderUsersTable() {
    tableBody.innerHTML = "";
    const q = searchInput.value.toLowerCase().trim();
    const selRole = roleFilter.value;
    const selStatus = statusFilter.value;

    const filtered = allUsers.filter(isStaff).filter(user => {
      const matchSearch = `${user.username} ${user.fullName} ${user.email} ${user.id} ${roleLabel(user)}`.toLowerCase().includes(q);
      const matchRole = (selRole === "ALL" || roleLabel(user) === selRole);
      const matchStatus = (selStatus === "ALL" || user.status === selStatus);
      return matchSearch && matchRole && matchStatus;
    });

    userCounter.textContent = filtered.length;

    if (filtered.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 24px; color:#64748b;">No matching personnel accounts found.</td></tr>`;
      return;
    }

    filtered.forEach((user, idx) => {
      const tr = document.createElement("tr");
      if (user.status === "Inactive") tr.classList.add("row-inactive");

      const initials = user.fullName.split(" ").map(w => w[0]).join("").substring(0, 2).toUpperCase();

      tr.innerHTML = `
        <td class="seq-num">${idx + 1}</td>
        <td>
          <div class="user-cell">
            <div class="user-avatar-initials ${user.initialsBg}">${initials}</div>
            <div>
              <strong class="user-name">${user.fullName}</strong>
              <div class="sub-text bold" style="color:#0284c7;">@${user.username} <span style="color:#64748b; font-weight:normal;">(${user.id})</span></div>
            </div>
          </div>
        </td>
        <td class="bold">${user.email}</td>
        <td>${getRoleBadge(roleLabel(user))}</td>
        <td>
          ${hasLoggedIn(user)
            ? `<span class="bold" style="color:#08244d;">${user.lastLogin.split(" ")[0]}</span>
               <span class="sub-text">${user.lastLogin.split(" ").slice(1).join(" ")}</span>`
            : `<span class="sub-text">Never logged in</span>`}
        </td>
        <td>${getStatusBadge(user.status)}</td>
        <td style="text-align: center;">
          <div class="boxed-actions-group">
            <button type="button" class="uact uact-view" data-id="${user.id}" title="View staff details">View</button>
            <button type="button" class="uact uact-edit" data-id="${user.id}" title="Edit account details">Edit</button>
            ${
              user.status === "Active" || user.status === "Locked"
                ? `<button type="button" class="uact uact-archive act-archive" data-id="${user.id}" title="Archive account (kept in records, login suspended)">Archive</button>`
                : `<button type="button" class="uact uact-restore act-archive" data-id="${user.id}" title="Restore account">Restore</button>`
            }
          </div>
        </td>
      `;

      tableBody.appendChild(tr);
    });

    attachButtonEvents();
  }

  // Filter Event Listeners
  searchInput.addEventListener("input", renderUsersTable);
  roleFilter.addEventListener("change", renderUsersTable);
  statusFilter.addEventListener("change", renderUsersTable);
  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    roleFilter.value = "ALL";
    statusFilter.value = "ALL";
    renderUsersTable();
  });

  // 5. ACTION 1: VIEW USER DOSSIER MODAL
  const viewModal = document.getElementById("viewUserModal");
  const closeViewModal = document.getElementById("closeViewModal");
  const closeViewBottomBtn = document.getElementById("closeViewBottomBtn");
  const btnSendResetFromView = document.getElementById("btnSendResetFromView");
  let activeUserInView = null;

  function openViewModal(id) {
    const user = allUsers.find(u => u.id === id);
    if (!user) return;
    activeUserInView = user;

    document.getElementById("viewStaffName").textContent = user.fullName;
    document.getElementById("viewStaffEmpUser").textContent = `Username: @${user.username} • Emp ID: ${user.id}`;

    const stBadge = document.getElementById("viewStatusPill");
    stBadge.textContent = user.status;
    stBadge.style.background = user.status === "Active" ? "rgba(34, 197, 94, 0.3)" : "rgba(100, 116, 139, 0.5)";

    document.getElementById("viewStatusMini").textContent = user.status;
    document.getElementById("viewRolePill").outerHTML = `<span id="viewRolePill">${getRoleBadge(roleLabel(user))}</span>`;

    document.getElementById("viewUsername").textContent = `@${user.username}`;
    document.getElementById("viewEmail").textContent = user.email;
    document.getElementById("viewLastLogin").textContent = hasLoggedIn(user) ? user.lastLogin : "Never logged in";
    document.getElementById("viewAccountState").textContent = user.status;

    viewModal.classList.add("active");
  }

  closeViewModal.addEventListener("click", () => viewModal.classList.remove("active"));
  closeViewBottomBtn.addEventListener("click", () => viewModal.classList.remove("active"));

  btnSendResetFromView.addEventListener("click", () => {
    if (!activeUserInView) return;
    notify("info", `Password reset instructions have been dispatched to ${activeUserInView.email}.`);
  });

  // 6. ACTION 2: ADD / EDIT USER ACCOUNT MODAL
  const addEditModal = document.getElementById("addEditUserModal");
  const closeAddEditModal = document.getElementById("closeAddEditModal");
  const cancelAddEditBtn = document.getElementById("cancelAddEditBtn");
  const userForm = document.getElementById("userForm");
  const modalUserTitle = document.getElementById("modalUserTitle");
  const formMode = document.getElementById("formMode");
  const formUserId = document.getElementById("formUserId");

  const formUsername = document.getElementById("formUsername");
  const formFullName = document.getElementById("formFullName");
  const formEmail = document.getElementById("formEmail");
  const formRole = document.getElementById("formRole");
  const formStatus = document.getElementById("formStatus");
  const formPassword = document.getElementById("formPassword");
  const formConfirmPassword = document.getElementById("formConfirmPassword");

  const addPasswordFieldsContainer = document.getElementById("addPasswordFieldsContainer");
  const editResetPasswordContainer = document.getElementById("editResetPasswordContainer");
  const passwordSecurityBanner = document.getElementById("passwordSecurityBanner");
  const usernameError = document.getElementById("usernameError");
  const passwordMatchError = document.getElementById("passwordMatchError");
  const btnSendResetLinkEdit = document.getElementById("btnSendResetLinkEdit");

  function openAddModal() {
    userForm.reset();
    formMode.value = "ADD";
    formUserId.value = "";
    usernameError.style.display = "none";
    passwordMatchError.style.display = "none";

    modalUserTitle.innerHTML = '<i class="fa-solid fa-user-plus"></i> Create Personnel Account';
    addPasswordFieldsContainer.style.display = "contents";
    editResetPasswordContainer.style.display = "none";
    passwordSecurityBanner.style.display = "none";

    formPassword.required = true;
    formConfirmPassword.required = true;
    formStatus.value = "Active";

    addEditModal.classList.add("active");
  }

  function openEditModal(id) {
    const user = allUsers.find(u => u.id === id);
    if (!user) return;

    userForm.reset();
    formMode.value = "EDIT";
    formUserId.value = user.id;
    usernameError.style.display = "none";
    passwordMatchError.style.display = "none";

    modalUserTitle.innerHTML = `<i class="fa-solid fa-pen-to-square"></i> Edit User Account (${user.id})`;

    formUsername.value = user.username;
    formFullName.value = user.fullName;
    formEmail.value = user.email;
    formRole.value = roleLabel(user);
    formStatus.value = user.status;

    // Do not show current password as editable text field!
    addPasswordFieldsContainer.style.display = "none";
    formPassword.required = false;
    formConfirmPassword.required = false;

    // Show secure reset link trigger instead
    editResetPasswordContainer.style.display = "block";
    passwordSecurityBanner.style.display = "flex";

    addEditModal.classList.add("active");
  }

  document.getElementById("openAddUserBtn").addEventListener("click", openAddModal);
  closeAddEditModal.addEventListener("click", () => addEditModal.classList.remove("active"));
  cancelAddEditBtn.addEventListener("click", () => addEditModal.classList.remove("active"));

  btnSendResetLinkEdit.addEventListener("click", () => {
    const targetEmail = formEmail.value.trim();
    notify("info", `A secure password reset link has been dispatched to ${targetEmail}.`);
  });

  // Duplicate Username Check on Input
  formUsername.addEventListener("input", () => {
    const curVal = formUsername.value.trim().toLowerCase();
    const curId = formUserId.value;
    const isDuplicate = allUsers.some(u => u.username.toLowerCase() === curVal && u.id !== curId);
    usernameError.style.display = isDuplicate ? "block" : "none";
  });

  userForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const mode = formMode.value;
    const currentId = formUserId.value;

    const uName = formUsername.value.trim().toLowerCase();
    const fName = formFullName.value.trim();
    const emailVal = formEmail.value.trim();
    const roleVal = formRole.value;
    const statusVal = formStatus.value;

    // 1. Prevent Duplicate Usernames
    const isDuplicate = allUsers.some(u => u.username.toLowerCase() === uName && u.id !== currentId);
    if (isDuplicate) {
      usernameError.style.display = "block";
      notify("error", `The username "@${uName}" is already registered. Please choose a unique username.`);
      return;
    }

    // 2. Validate Password & Confirm Password (ADD Mode)
    if (mode === "ADD") {
      const pass = formPassword.value;
      const confirmPass = formConfirmPassword.value;

      if (pass.length < 8) {
        notify("error", "Password must be at least 8 characters.");
        return;
      }
      if (pass !== confirmPass) {
        passwordMatchError.style.display = "block";
        notify("error", "Password and Confirm Password do not match!");
        return;
      }
      passwordMatchError.style.display = "none";

      const maxNo = allUsers.reduce((m, x) => {
        const n = /^EMP-(\d+)$/.test(x.id) ? parseInt(x.id.slice(4), 10) : 0;
        return n > m ? n : m;
      }, 0);
      const newId = `EMP-${String(maxNo + 1).padStart(3, "0")}`;

      const bgPool = ["bg-blue", "bg-green", "bg-orange", "bg-pink", "bg-darkblue"];
      const randomBg = bgPool[Math.floor(Math.random() * bgPool.length)];

      allUsers.unshift({
        id: newId,
        username: uName,
        password: pass,                      // demo only: see note in store.js
        fullName: fName,
        email: emailVal,
        roleKey: ROLE_KEY_BY_LABEL[roleVal],
        status: statusVal,
        lastLogin: "",
        dateCreated: new Date().toISOString().slice(0, 10),
        initialsBg: randomBg
      });
      persist();
      DB.audit("Created user account", `${fName} (@${uName})`, "User Accounts");
      notify("success", `Personnel account for "${fName}" (@${uName}) created. They can log in now.`);
    } else {
      const user = allUsers.find(u => u.id === currentId);
      if (user) {
        // Protect the account you are using and the root account from being locked out
        const protectedAcct = user.username === "superadmin" || user.username === session.username;
        if (protectedAcct && statusVal !== "Active") {
          notify("error", "SECURITY PROHIBITION: This account cannot be archived or locked while it is the root or currently signed-in account.");
          return;
        }
        if (user.username === "superadmin" && ROLE_KEY_BY_LABEL[roleVal] !== "super-admin") {
          notify("error", "SECURITY PROHIBITION: The root Super Admin account must stay a Super Admin.");
          return;
        }
        user.username = uName;
        user.fullName = fName;
        user.email = emailVal;
        user.roleKey = ROLE_KEY_BY_LABEL[roleVal];
        user.status = statusVal;
        persist();
        DB.audit("Edited user account", `${fName} updated`, "User Accounts");
        notify("success", `User account for "${fName}" updated successfully!`);
      }
    }

    addEditModal.classList.remove("active");
    renderUsersTable();
  });

  // 7. ACTION 3: ARCHIVE / RESTORE STAFF ACCOUNT (No Permanent Deletion)
  function toggleArchive(id) {
    const user = allUsers.find(u => u.id === id);
    if (!user) return;

    if (user.username === "superadmin" || user.username === session.username) {
      notify("error", "SECURITY PROHIBITION: The root Super Admin account and the account you are signed in with cannot be archived.");
      return;
    }

    if (user.status === "Active" || user.status === "Locked") {
      const confirmed = confirm(
        `Are you sure you want to ARCHIVE the account of "${user.fullName}" (@${user.username})?\n\nThis suspends their login, but all clinical records and audit logs stay intact. You can restore the account anytime.`
      );
      if (confirmed) {
        user.status = "Inactive";
        persist();
        renderUsersTable();
        DB.audit("Archived user account", `${user.fullName} was archived`, "User Accounts");
        notify("warning", `Account for "${user.fullName}" has been ARCHIVED.`);
      }
    } else {
      const confirmed = confirm(`Restore login access for "${user.fullName}"?`);
      if (confirmed) {
        user.status = "Active";
        persist();
        renderUsersTable();
        DB.audit("Restored user account", `${user.fullName} was restored`, "User Accounts");
        notify("success", `Account for "${user.fullName}" has been RESTORED.`);
      }
    }
  }

  // Attach Table Button Events
  function attachButtonEvents() {
    document.querySelectorAll(".uact-view").forEach(btn => {
      btn.onclick = () => openViewModal(btn.getAttribute("data-id"));
    });
    document.querySelectorAll(".uact-edit").forEach(btn => {
      btn.onclick = () => openEditModal(btn.getAttribute("data-id"));
    });
    document.querySelectorAll(".uact-archive, .uact-restore").forEach(btn => {
      btn.onclick = () => toggleArchive(btn.getAttribute("data-id"));
    });
  }

  // Initial Load
  renderUsersTable();
});
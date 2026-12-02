/* =====================================================================
   sidebar.js  -  Hamburger-style sidebar (shared by all staff pages)
   ---------------------------------------------------------------------
   - Adds a hamburger button at the left of the top bar.
   - The sidebar is hidden by default and slides in from the left when
     the hamburger is pressed (with a dark overlay behind it).
   - Closes when you: click the overlay, press Esc, click the X button
     inside the sidebar, or click a menu link.
   The menu itself is defined ONCE in NAV below. A page only needs an empty
   <aside class="sidebar" id="sidebar" data-shared-nav></aside>; to add or
   rename a menu item, edit NAV here (no other file).
   ===================================================================== */
(function () {
  "use strict";

  /* ---------- the one and only menu definition ---------- */
  var NAV = [
    { title: "Overview", icon: "fa-table-cells-large", items: [
      { href: "dashboard.html", label: "Dashboard", perm: "dashboard" } ] },
    { title: "Clinic Management", icon: "fa-stethoscope", items: [
      { href: "records.html",       label: "Patient Records",   perm: "patient-records" },
      { href: "appointments.html",  label: "Appointments",      perm: "appointments" },
      { href: "consultations.html", label: "Consultations",     perm: "consultations" },
      { href: "confined.html",      label: "Confined Patients", perm: "confined" },
      { href: "history.html",       label: "Medical History",   perm: "history" } ] },
    { title: "Stock & Pharmacy", icon: "fa-boxes-stacked", items: [
      { href: "inventory.html", label: "Inventory Control",   perm: "inventory" },
      { href: "pharmacy.html",  label: "Pharmacy Operations", perm: "pharmacy" } ] },
    { title: "Administration", icon: "fa-gear", items: [
      { href: "settings.html", label: "System Settings", perm: "settings" },
      { href: "users.html",    label: "User Accounts",   perm: "users" },
      { href: "reports.html",  label: "Reports",         perm: "reports" },
      { href: "logs.html",     label: "Audit Trail",     perm: "logs" },
      { href: "backup.html",   label: "Backup",          perm: "backup" } ] }
  ];

  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }

  // Fills the empty <aside data-shared-nav> with the brand, the menu and Log Out
  function renderSharedSidebar() {
    var aside = document.getElementById("sidebar");
    if (!aside || !aside.hasAttribute("data-shared-nav") || aside.children.length) return;

    var here = (location.pathname.split("/").pop() || "dashboard.html").toLowerCase();
    var groups = NAV.map(function (g) {
      var links = g.items.map(function (i) {
        var active = i.href === here ? " active" : "";
        return '<a href="' + i.href + '" class="nav-sub-item' + active + '" data-perm="' + i.perm + '">' +
               '<span class="bullet">&gt;</span><span>' + esc(i.label) + '</span></a>';
      }).join("");
      return '<div class="nav-group open">' +
        '<div class="nav-group-header"><div class="group-title"><i class="fa-solid ' + g.icon + '"></i><span>' + esc(g.title) + '</span></div>' +
        '<i class="fa-solid fa-chevron-down arrow-icon"></i></div>' +
        '<div class="nav-sub-menu">' + links + '</div></div>';
    }).join("");

    aside.innerHTML =
      '<div class="sidebar-header"><div class="brand-box">' +
        '<div class="brand-icon-badge"><i class="fa-solid fa-paw"></i></div>' +
        '<div class="brand-text"><h3>BETHLEHEM</h3><span>Animal Clinic</span></div></div></div>' +
      '<nav class="sidebar-nav" id="sidebarNav">' + groups + '</nav>' +
      '<div class="sidebar-footer"><button type="button" class="sidebar-logout-btn" id="logoutBtn" title="Log Out">' +
        '<i class="fa-solid fa-arrow-right-from-bracket"></i><span>Log Out</span></button></div>';
  }

  // Draw the menu right away (before any page script looks for it)
  if (document.getElementById("sidebar")) renderSharedSidebar();
  else document.addEventListener("DOMContentLoaded", renderSharedSidebar);

  document.addEventListener("DOMContentLoaded", function () {
    var sidebar = document.getElementById("sidebar");
    var topbar = document.querySelector(".topbar");
    if (!sidebar || !topbar) return;           // login / forgot-password pages

    document.body.classList.add("has-hamburger");

    /* 1) Dark overlay behind the open sidebar */
    var overlay = document.createElement("div");
    overlay.className = "sidebar-overlay";
    document.body.appendChild(overlay);

    /* 2) Hamburger button in the top bar.
          The title and the button are grouped so the top bar layout
          (left group / right actions) stays the same. */
    var burger = document.createElement("button");
    burger.type = "button";
    burger.className = "hamburger-btn";
    burger.title = "Menu";
    burger.setAttribute("aria-label", "Open menu");
    burger.setAttribute("aria-expanded", "false");
    burger.innerHTML = "<span></span><span></span><span></span>";

    var title = topbar.querySelector(".topbar-title");
    var left = document.createElement("div");
    left.className = "topbar-left";
    topbar.insertBefore(left, topbar.firstChild);
    left.appendChild(burger);
    if (title) left.appendChild(title);

    /* 3) Close (X) button inside the sidebar header */
    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sidebar-close-btn";
    closeBtn.title = "Close menu";
    closeBtn.setAttribute("aria-label", "Close menu");
    closeBtn.innerHTML = "&times;";
    var header = sidebar.querySelector(".sidebar-header");
    (header || sidebar).appendChild(closeBtn);

    /* 4) Open / close helpers */
    function openMenu() {
      document.body.classList.add("sidebar-open");
      burger.classList.add("is-open");
      burger.setAttribute("aria-expanded", "true");
    }
    function closeMenu() {
      document.body.classList.remove("sidebar-open");
      burger.classList.remove("is-open");
      burger.setAttribute("aria-expanded", "false");
    }

    burger.addEventListener("click", function () {
      document.body.classList.contains("sidebar-open") ? closeMenu() : openMenu();
    });
    closeBtn.addEventListener("click", closeMenu);
    overlay.addEventListener("click", closeMenu);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeMenu();
    });
    sidebar.querySelectorAll("a.nav-sub-item").forEach(function (a) {
      a.addEventListener("click", closeMenu);
    });
  });
})();

/* =====================================================================
   ui.js  -  Shared interface helpers for every staff page
   ---------------------------------------------------------------------
   1. Top-bar account chip + profile / change-password window
   2. Remembers the last pages the user opened (used by Dashboard)
   3. Pagination for registry tables (no long scrolling)
   4. Export / print toolbar for registry tables (CSV, Excel, Print)
   5. "More information below" arrow for scrollable areas
   6. Registered-patient dropdown that auto-fills forms
   7. Date-of-birth dropdowns (Month / Day / Year) with automatic age
   8. Role based action access (archive, register, ...)
   9. Notifications from other users + inventory alerts
   Load AFTER store.js / notify.js / auth.js and BEFORE the page script.
   ===================================================================== */
(function () {
  "use strict";

  /* ---------- sidebar pages (name, icon, permission) ---------- */
  var PAGES = {
    "dashboard.html":     { label: "Dashboard",          icon: "fa-gauge-high",                 perm: "dashboard" },
    "records.html":       { label: "Patient Records",    icon: "fa-folder-open",                perm: "patient-records" },
    "appointments.html":  { label: "Appointments",       icon: "fa-regular fa-calendar-check",  perm: "appointments" },
    "consultations.html": { label: "Consultations",      icon: "fa-stethoscope",                perm: "consultations" },
    "confined.html":      { label: "Confined Patients",  icon: "fa-bed-pulse",                  perm: "confined" },
    "history.html":       { label: "Medical History",    icon: "fa-notes-medical",              perm: "history" },
    "inventory.html":     { label: "Inventory Control",  icon: "fa-boxes-stacked",              perm: "inventory" },
    "pharmacy.html":      { label: "Pharmacy",           icon: "fa-prescription-bottle-medical", perm: "pharmacy" },
    "settings.html":      { label: "System Settings",    icon: "fa-sliders",                    perm: "settings" },
    "users.html":         { label: "User Accounts",      icon: "fa-users-gear",                 perm: "users" },
    "reports.html":       { label: "Reports",            icon: "fa-chart-line",                 perm: "reports" },
    "logs.html":          { label: "Audit Trail",        icon: "fa-clock-rotate-left",          perm: "logs" },
    "backup.html":        { label: "Backup",             icon: "fa-cloud-arrow-down",           perm: "backup" }
  };

  var CLINIC = "Bethlehem Animal Clinic";

  function esc(s) { var d = document.createElement("div"); d.textContent = String(s == null ? "" : s); return d.innerHTML; }
  function currentPage() { var p = location.pathname.split("/").pop(); return p || "index.html"; }
  function initials(name) {
    return String(name).replace(/^Dr\.\s*/i, "").replace(/,.*$/, "").split(/\s+/).filter(Boolean).slice(0, 2)
      .map(function (w) { return w[0].toUpperCase(); }).join("");
  }

  /* =================================================================
     1. TOP-BAR ACCOUNT CHIP + PROFILE WINDOW
     ================================================================= */
  function buildProfileModal(session) {
    if (document.getElementById("uiProfileModal")) return;
    var m = document.createElement("div");
    m.className = "modal-overlay";
    m.id = "uiProfileModal";
    m.innerHTML =
      '<div class="modal-window profile-window">' +
        '<div class="modal-header"><h2><i class="fa-regular fa-id-badge"></i> My Account</h2>' +
        '<button type="button" class="close-modal-btn" id="uiProfileClose">&times;</button></div>' +
        '<div class="profile-modal-grid">' +
          '<div class="establishment-card">' +
            '<div class="profile-avatar-lg">' + esc(initials(session.name)) + '</div>' +
            '<h3>' + esc(session.name) + '</h3>' +
            '<p class="sub-text">' + esc(session.title) + ' &bull; @' + esc(session.username || "") + '</p>' +
            '<div class="info-list">' +
              '<div><i class="fa-solid fa-hospital"></i> ' + CLINIC + '</div>' +
              '<div><i class="fa-solid fa-location-dot"></i> 025 Carlo St. Tatala, Binangonan, Rizal</div>' +
              '<div><i class="fa-solid fa-phone"></i> (02) 8654-2005 / 0923-899-6752</div>' +
            '</div>' +
          '</div>' +
          '<div class="change-password-box">' +
            '<h4>Change Password</h4>' +
            '<form id="uiPasswordForm">' +
              '<div class="form-group"><label>Current Password</label><input type="password" id="uiCurPass" required class="form-control" autocomplete="current-password" /></div>' +
              '<div class="form-group"><label>New Password</label><input type="password" id="uiNewPass" required minlength="6" class="form-control" autocomplete="new-password" /></div>' +
              '<div class="form-group"><label>Confirm New Password</label><input type="password" id="uiConfPass" required class="form-control" autocomplete="new-password" /></div>' +
              '<button type="submit" class="btn-primary"><i class="fa-solid fa-key"></i> Update Password</button>' +
            '</form>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(m);

    function close() { m.classList.remove("active"); }
    document.getElementById("uiProfileClose").addEventListener("click", close);
    m.addEventListener("click", function (e) { if (e.target === m) close(); });
    document.getElementById("uiPasswordForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var cur = document.getElementById("uiCurPass").value;
      var nw = document.getElementById("uiNewPass").value;
      var cf = document.getElementById("uiConfPass").value;
      if (nw !== cf) { notify("error", "New password and confirmation do not match."); return; }
      var res = changePassword(session.username, cur, nw);
      if (!res.ok) { notify("error", res.msg); return; }
      DB.audit("Changed password", "Own account password updated", "Account");
      notify("success", "Your password was updated.", "Password Updated", "fa-key");
      e.target.reset(); close();
    });
  }

  function buildAccountChip(session) {
    var pill = document.querySelector(".topbar-user-pill");
    if (!pill) return;
    pill.classList.add("account-chip", "trigger-profile-modal");
    pill.removeAttribute("style");
    pill.title = "Open my account";
    pill.setAttribute("role", "button");
    pill.setAttribute("tabindex", "0");
    pill.innerHTML =
      '<span class="chip-avatar">' + esc(initials(session.name)) + '</span>' +
      '<span class="chip-text"><strong>' + esc(session.name) + '</strong><small>' + esc(session.title) + '</small></span>' +
      '<i class="fa-solid fa-chevron-down chip-caret"></i>';
    function open() {
      buildProfileModal(session);
      document.getElementById("uiProfileModal").classList.add("active");
    }
    pill.addEventListener("click", open);
    pill.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
  }

  /* =================================================================
     2. RECENTLY OPENED PAGES (feeds the Dashboard quick actions)
     ================================================================= */
  function recentsKey(session) { return "bacRecents_" + (session.username || session.role); }
  function getRecents(session) {
    try { return JSON.parse(localStorage.getItem(recentsKey(session)) || "[]"); } catch (e) { return []; }
  }
  function trackVisit(session) {
    var page = currentPage();
    if (!PAGES[page] || page === "dashboard.html") return;
    var list = getRecents(session).filter(function (p) { return p !== page; });
    list.unshift(page);
    localStorage.setItem(recentsKey(session), JSON.stringify(list.slice(0, 5)));
  }

  /* =================================================================
     3. PAGINATION (works on any <tbody>, even when the page re-renders it)
     ================================================================= */
  function paginate(tbody, opts) {
    opts = opts || {};
    var size = opts.pageSize || parseInt(tbody.getAttribute("data-page-size"), 10) || 8;
    var page = 1;
    var host = tbody.closest(".table-container") || tbody.parentNode;
    var pager = document.createElement("div");
    pager.className = "pager";
    host.parentNode.insertBefore(pager, host.nextSibling);
    var busy = false;

    function rows() {
      // rows the page itself filtered out use style.display = "none"; those are skipped
      return Array.prototype.filter.call(tbody.children, function (r) { return r.tagName === "TR" && r.style.display !== "none"; });
    }

    function render() {
      if (busy) return;
      busy = true;
      var all = rows();
      var pages = Math.max(1, Math.ceil(all.length / size));
      if (page > pages) page = pages;
      var from = (page - 1) * size, to = from + size;
      all.forEach(function (r, i) { r.classList.toggle("pg-hide", i < from || i >= to); });

      if (all.length <= size) {
        pager.innerHTML = all.length ? '<span class="pager-info">Showing all ' + all.length + ' record' + (all.length === 1 ? "" : "s") + '</span>' : "";
        busy = false; return;
      }
      var html = '<span class="pager-info">Showing ' + (from + 1) + '-' + Math.min(to, all.length) + ' of ' + all.length + ' records</span><div class="pager-buttons">';
      html += '<button type="button" data-go="prev"' + (page === 1 ? " disabled" : "") + '><i class="fa-solid fa-chevron-left"></i></button>';
      for (var i = 1; i <= pages; i++) {
        if (pages > 7 && i !== 1 && i !== pages && Math.abs(i - page) > 1) { if (i === 2 || i === pages - 1) html += '<span class="pager-dots">...</span>'; continue; }
        html += '<button type="button" data-go="' + i + '"' + (i === page ? ' class="active"' : "") + '>' + i + '</button>';
      }
      html += '<button type="button" data-go="next"' + (page === pages ? " disabled" : "") + '><i class="fa-solid fa-chevron-right"></i></button></div>';
      pager.innerHTML = html;
      busy = false;
    }

    pager.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-go]"); if (!b || b.disabled) return;
      var g = b.getAttribute("data-go");
      page = g === "prev" ? page - 1 : g === "next" ? page + 1 : parseInt(g, 10);
      render();
    });

    var timer = null;
    new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(render, 0); })
      .observe(tbody, { childList: true, attributes: true, attributeFilter: ["style"], subtree: true });
    render();
    return { refresh: render, goFirst: function () { page = 1; render(); } };
  }

  function autoPaginate() {
    document.querySelectorAll("main .table-container tbody[id]").forEach(function (tb) {
      if (tb.hasAttribute("data-no-paginate") || tb.closest(".modal-overlay") || tb._paged) return;
      tb._paged = paginate(tb);
    });
  }

  /* =================================================================
     4. EXPORT / PRINT TOOLBAR  (CSV, Excel, Print)
     ================================================================= */
  function cellText(td) {
    var c = td.cloneNode(true);
    c.querySelectorAll("br").forEach(function (b) { b.replaceWith(" | "); });
    c.querySelectorAll("div,p").forEach(function (d) { d.insertAdjacentText("afterend", " | "); });
    c.querySelectorAll("button,i").forEach(function (x) { x.remove(); });
    return c.textContent.replace(/\s+/g, " ").replace(/(\s*\|\s*)+$/, "").trim();
  }

  function tableData(table) {
    var heads = Array.prototype.map.call(table.querySelectorAll("thead th"), function (th) { return th.textContent.trim(); });
    var skip = heads.map(function (h) { return /action/i.test(h); });
    var rows = [];
    Array.prototype.forEach.call(table.querySelectorAll("tbody tr"), function (tr) {
      if (tr.style.display === "none" || tr.children.length < heads.length) return;
      rows.push(Array.prototype.map.call(tr.children, function (td) { return cellText(td); }).filter(function (_, i) { return !skip[i]; }));
    });
    return { heads: heads.filter(function (_, i) { return !skip[i]; }), rows: rows };
  }

  function download(name, mime, content) {
    var blob = new Blob([content], { type: mime });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
  }

  function exportCSV(title, data) {
    var q = function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; };
    var lines = [data.heads.map(q).join(",")].concat(data.rows.map(function (r) { return r.map(q).join(","); }));
    download(title.replace(/\W+/g, "_") + "_" + DB.today() + ".csv", "text/csv;charset=utf-8", "\ufeff" + lines.join("\r\n"));
  }

  function tableHTML(data) {
    return '<table><thead><tr>' + data.heads.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      data.rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>";
  }

  function exportExcel(title, data) {
    var html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body>' +
      "<h3>" + esc(CLINIC) + " - " + esc(title) + "</h3>" + tableHTML(data) + "</body></html>";
    download(title.replace(/\W+/g, "_") + "_" + DB.today() + ".xls", "application/vnd.ms-excel", html);
  }

  // Ready-to-print page: clinic header, title, date printed, who printed it
  function printTable(title, data, opts) {
    opts = opts || {};
    var w = window.open("", "_blank");
    if (!w) { notify("warning", "Please allow pop-ups so the print page can open."); return; }
    var s = DB.who();
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' +
      'body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:28px}' +
      '.head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #08244d;padding-bottom:10px;margin-bottom:16px}' +
      'h1{font-size:20px;color:#08244d;margin:0}h2{font-size:14px;margin:4px 0 0;font-weight:600}.meta{font-size:11px;color:#475569;text-align:right;line-height:1.5}' +
      'table{width:100%;border-collapse:collapse;font-size:11px}th{background:#08244d;color:#fff;text-align:left;padding:7px 8px}' +
      'td{padding:6px 8px;border-bottom:1px solid #cbd5e1}tr:nth-child(even) td{background:#f1f5f9}' +
      '.sigs{display:flex;justify-content:space-around;margin-top:46px;font-size:11px;text-align:center}.sig{width:42%}.sig .line{border-top:1px solid #0f172a;margin-bottom:6px}.sig small{color:#64748b}' +
      '.foot{margin-top:18px;font-size:10px;color:#64748b;display:flex;justify-content:space-between}' +
      '@media print{body{margin:10mm}}</style></head><body>' +
      '<div class="head"><div><h1>' + esc(CLINIC) + '</h1><h2>' + esc(title) + '</h2></div>' +
      '<div class="meta">Printed: ' + new Date().toLocaleString("en-US") + '<br>Printed by: ' + esc(s.user) + ' (' + esc(s.role) + ')<br>Total records: ' + data.rows.length +
      (opts.meta || []).map(function (m) { return "<br>" + esc(m); }).join("") + '</div></div>' +
      tableHTML(data) +
      (opts.signatures ? '<div class="sigs">' + opts.signatures.map(function (s) {
        return '<div class="sig"><div class="line"></div>' + esc(s.label) + ': <strong>' + esc(s.name) + '</strong><br><small>' + esc(s.role) + '</small></div>';
      }).join("") + '</div>' : "") +
      '<div class="foot"><span>Confidential clinic record</span><span>' + esc(CLINIC) + '</span></div>' +
      '<script>window.onload=function(){setTimeout(function(){window.print();},300);}<\/script></body></html>');
    w.document.close();
  }

  function addExportToolbar(card) {
    var bar = card.querySelector(".records-header-bar");
    var table = card.querySelector("table");
    if (!bar || !table || bar.querySelector(".export-toolbar") || card.hasAttribute("data-no-export")) return;
    var h3 = bar.querySelector("h3");
    var firstTitle = (h3 ? h3.textContent.replace(/\(.*?\)/g, "") : document.title).trim() || "Records";
    var tb = document.createElement("div");
    tb.className = "export-toolbar";
    tb.innerHTML =
      '<button type="button" data-fmt="csv" title="Download as CSV"><i class="fa-solid fa-file-csv"></i> CSV</button>' +
      '<button type="button" data-fmt="xls" title="Download as Excel"><i class="fa-solid fa-file-excel"></i> Excel</button>' +
      '<button type="button" data-fmt="print" title="Print-ready format"><i class="fa-solid fa-print"></i> Print</button>';
    tb.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-fmt]"); if (!b) return;
      var title = card.getAttribute("data-export-title") || firstTitle;
      var data = tableData(table);
      if (!data.rows.length) { notify("warning", "There are no records to export."); return; }
      var f = b.getAttribute("data-fmt");
      if (f === "csv") exportCSV(title, data);
      if (f === "xls") exportExcel(title, data);
      if (f === "print") printTable(title, data, card._printOpts ? card._printOpts() : {});
      DB.audit("Exported records", title + " (" + data.rows.length + " rows, " + f.toUpperCase() + ")", "Reports");
      notify("success", title + " ready (" + data.rows.length + " records, " + (f === "print" ? "print preview" : f.toUpperCase()) + ").", "Export Ready", "fa-file-export");
    });
    bar.appendChild(tb);
  }

  /* =================================================================
     5. "MORE BELOW" ARROW
     ================================================================= */
  function attachScrollHint(el) {
    if (!el || el._hint) return;
    var wrap = document.createElement("div");
    wrap.className = "scroll-hint-wrap";
    wrap.innerHTML = '<button type="button" class="scroll-hint" title="More information below" aria-label="Scroll down"><i class="fa-solid fa-chevron-down"></i></button>';
    el.appendChild(wrap);
    el._hint = wrap;
    var btn = wrap.firstChild;
    function update() {
      var more = el.scrollHeight - el.scrollTop - el.clientHeight > 24 && el.clientHeight > 0;
      wrap.classList.toggle("show", more);
    }
    btn.addEventListener("click", function () { el.scrollBy({ top: el.clientHeight * 0.75, behavior: "smooth" }); });
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    new MutationObserver(function () { setTimeout(update, 50); }).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"] });
    update();
    setInterval(update, 1200);   // catches images / fonts finishing to load
  }

  function initScrollHints() {
    attachScrollHint(document.querySelector(".main-wrapper"));
    document.querySelectorAll(".modal-window, .profile-tab-content-body").forEach(function (m) {
      var st = getComputedStyle(m);
      if (/(auto|scroll)/.test(st.overflowY) || m.classList.contains("modal-window")) attachScrollHint(m);
    });
  }

  /* =================================================================
     6. REGISTERED-PATIENT DROPDOWN (auto-fill)
     ================================================================= */
  // cfg.anchor : id of the first field of the form (dropdown is added above it)
  // cfg.fields : { name, species, breed, speciesBreed, owner, contact, address, id } -> input ids
  // cfg.onPick : optional callback(patient)
  function patientPicker(cfg) {
    var anchor = document.getElementById(cfg.anchor);
    if (!anchor) return null;
    var group = anchor.closest(".form-group") || anchor.parentNode;
    var box = document.createElement("div");
    box.className = "form-group patient-picker";
    box.style.gridColumn = "1 / -1";
    box.innerHTML = '<label><i class="fa-solid fa-id-card-clip"></i> Select Registered Patient (Name or ID)</label>' +
      '<select class="form-control picker-select"></select>' +
      '<small class="picker-hint">Choosing a registered patient fills in the pet and owner details automatically.</small>';
    group.parentNode.insertBefore(box, group);
    var sel = box.querySelector("select");

    function titleCase(sp) { return sp.charAt(0) + sp.slice(1).toLowerCase(); }
    function fillOptions() {
      var keep = sel.value;
      sel.innerHTML = '<option value="">Walk-in / not yet registered (type details)</option>' +
        DB.patients.active().map(function (p) {
          return '<option value="' + p.id + '">' + p.id + " - " + esc(p.name) + " (" + titleCase(p.species) + ", " + esc(p.breed) + ") - " + esc(p.owner) + "</option>";
        }).join("");
      sel.value = keep;
    }
    function setField(id, val, lock) {
      var el = id && document.getElementById(id); if (!el) return;
      el.value = val;
      if (el.tagName === "INPUT") el.readOnly = lock; else el.style.pointerEvents = lock ? "none" : "";
      el.classList.toggle("autofilled", lock);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    function apply() {
      var p = DB.patients.get(sel.value), f = cfg.fields, lock = !!p;
      setField(f.name, p ? p.name : "", lock);
      setField(f.species, p ? titleCase(p.species) : "", lock);
      setField(f.breed, p ? p.breed : "", lock);
      setField(f.speciesBreed, p ? titleCase(p.species) + " (" + p.breed + ")" : "", lock);
      setField(f.owner, p ? p.owner : "", lock);
      setField(f.contact, p ? p.contact : "", lock);
      setField(f.address, p ? p.address : "", lock);
      setField(f.id, p ? p.id : "", lock);
      if (cfg.onPick) cfg.onPick(p);
    }
    sel.addEventListener("change", apply);
    sel.addEventListener("mousedown", fillOptions);
    fillOptions();

    // Each time the window opens again: start with "walk-in" and unlock the fields
    var modal = anchor.closest(".modal-overlay");
    if (modal) {
      new MutationObserver(function () {
        if (!modal.classList.contains("active")) return;
        sel.value = ""; fillOptions();
        Object.keys(cfg.fields).forEach(function (k) {
          var el = document.getElementById(cfg.fields[k]);
          if (el) { if (el.tagName === "INPUT") el.readOnly = false; else el.style.pointerEvents = ""; el.classList.remove("autofilled"); }
        });
      }).observe(modal, { attributes: true, attributeFilter: ["class"] });
    }
    return { select: sel, refresh: fillOptions, reset: function () { sel.value = ""; apply(); } };
  }

  /* =================================================================
     7. DATE OF BIRTH DROPDOWNS (+ automatic age)
     ================================================================= */
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  // Replaces <input type="date" id="X"> by Month / Day / Year dropdowns.
  // The original input stays (hidden) so existing code can still read .value
  function dobPicker(id, opts) {
    opts = opts || {};
    var input = document.getElementById(id);
    if (!input || input._dob) return null;
    input._dob = true;
    var wrap = document.createElement("div");
    wrap.className = "dob-picker";
    var yNow = new Date().getFullYear();
    var m = '<select class="form-control dob-m"><option value="">Month</option>' + MONTHS.map(function (n, i) { return '<option value="' + (i + 1) + '">' + n + "</option>"; }).join("") + "</select>";
    var d = '<select class="form-control dob-d"><option value="">Day</option>' + Array.apply(null, Array(31)).map(function (_, i) { return '<option value="' + (i + 1) + '">' + (i + 1) + "</option>"; }).join("") + "</select>";
    var y = '<select class="form-control dob-y"><option value="">Year</option>' + Array.apply(null, Array(36)).map(function (_, i) { return '<option value="' + (yNow - i) + '">' + (yNow - i) + "</option>"; }).join("") + "</select>";
    wrap.innerHTML = m + d + y;
    input.type = "hidden";
    input.parentNode.insertBefore(wrap, input);
    var sm = wrap.querySelector(".dob-m"), sd = wrap.querySelector(".dob-d"), sy = wrap.querySelector(".dob-y");
    var ageEl = opts.ageId ? document.getElementById(opts.ageId) : null;

    function compute() {
      var v = "";
      if (sm.value && sd.value && sy.value) {
        var dt = new Date(+sy.value, +sm.value - 1, +sd.value);
        var valid = dt.getMonth() === +sm.value - 1 && dt <= new Date();
        if (valid) v = sy.value + "-" + String(sm.value).padStart(2, "0") + "-" + String(sd.value).padStart(2, "0");
      }
      input.value = v;
      if (ageEl) ageEl.value = v ? DB.ageText(v) : "";
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
    function fromValue() {
      var v = input.value;
      if (v && /^\d{4}-\d{2}-\d{2}/.test(v)) { sy.value = +v.slice(0, 4); sm.value = +v.slice(5, 7); sd.value = +v.slice(8, 10); }
      else { sy.value = sm.value = sd.value = ""; }
      if (ageEl) ageEl.value = v ? DB.ageText(v) : "";
    }
    [sm, sd, sy].forEach(function (s) { s.addEventListener("change", compute); });
    input.addEventListener("dobset", fromValue);
    return { set: function (v) { input.value = v || ""; fromValue(); } };
  }

  /* =================================================================
     8. ROLE ACTION ACCESS  (classes on <body> -> CSS hides buttons)
     ================================================================= */
  function applyActionAccess() {
    ["archive", "register", "products", "stock"].forEach(function (a) {
      document.body.classList.toggle("cannot-" + a, !canDo(a));
    });
  }

  /* =================================================================
     9. NOTIFICATIONS FROM OTHER USERS + INVENTORY ALERTS
     ================================================================= */
  function runLiveNotifications(session) {
    setTimeout(function () {
      DB.feedUnseen(session).slice(-4).forEach(function (f) {
        notify(f.type || "info", f.msg + " (by " + f.by + ")", f.title, f.icon);
      });
      if (session.perms.indexOf("inventory") !== -1) {
        DB.inventoryAlerts().slice(0, 5).forEach(function (a) { notify(a.type, a.msg, a.title, a.icon); });
      }
    }, 900);
  }


  /* =================================================================
     SHARED PAGE START-UP (login check, access check, menu, date)
     Used by the pages that were rebuilt in v5.
     ================================================================= */
  function initPage(perm) {
    var session = getSession();
    if (!session) {
      notifyNext("warning", "Please log in to continue.");
      window.location.href = "index.html";
      return null;
    }
    if (perm && session.perms.indexOf(perm) === -1) {
      var name = "this page";
      Object.keys(PAGES).forEach(function (k) { if (PAGES[k].perm === perm) name = PAGES[k].label; });
      notifyNext("error", "Access Denied: You do not have permission to open " + name + ".");
      window.location.href = session.perms.indexOf("dashboard") !== -1 ? "dashboard.html" : "client-portal.html";
      return null;
    }
    var dateEl = document.getElementById("current-date-text");
    if (dateEl) {
      var paint = function () {
        dateEl.textContent = new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
      };
      paint(); setInterval(paint, 60000);       // always the real current date
    }
    document.querySelectorAll(".nav-sub-item").forEach(function (item) {
      var p = item.getAttribute("data-perm");
      if (p && session.perms.indexOf(p) === -1) item.style.display = "none";
    });
    document.querySelectorAll(".nav-group").forEach(function (g) {
      var vis = Array.prototype.filter.call(g.querySelectorAll(".nav-sub-item"), function (i) { return i.style.display !== "none"; });
      if (!vis.length) g.style.display = "none";
    });
    document.querySelectorAll(".nav-group-header").forEach(function (h) {
      h.addEventListener("click", function () { h.closest(".nav-group").classList.toggle("open"); });
    });
    var lo = document.getElementById("logoutBtn");
    if (lo) lo.addEventListener("click", function () { logoutUser(); });
    return session;
  }

  // Close a modal when its dark background is clicked
  function modalBackdropClose(modal) {
    modal.addEventListener("click", function (e) { if (e.target === modal) modal.classList.remove("active"); });
  }

  // Long date such as "June 12, 2025" from "2025-06-12"
  function fmtDate(iso) {
    if (!iso) return "Not recorded";
    return DB.parseISO(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  }


  /* =================================================================
     VETERINARIAN AVAILABILITY
     ================================================================= */
  // Every <select> whose id contains "vet" lists the vets with live availability
  function enhanceVetSelects() {
    document.querySelectorAll("select").forEach(function (sel) {
      if (!/vet/i.test(sel.id) || sel._vet || sel.closest("[data-no-vet-enhance]")) return;
      sel._vet = true;
      var first = sel.options.length && (sel.options[0].value === "" || sel.options[0].value === "ALL") ? sel.options[0].outerHTML : "";
      var keep = sel.value;
      sel.innerHTML = first + DB.vets.all().map(function (v) {
        var a = DB.vets.availability(v);
        return '<option value="' + esc(v.name) + '"' + (a.key === "leave" ? " disabled" : "") + ">" + esc(v.name) + " - " + a.label + "</option>";
      }).join("");
      if (keep) sel.value = keep;
    });
  }

  // Card showing who is available. Admins and vets can change the status.
  function renderVetPanel(host) {
    var role = localStorage.getItem("userRole");
    var canEdit = role === "super-admin" || role === "admin" || role === "veterinarian";
    host.className = "content-card vet-panel";
    function paint() {
      host.innerHTML = '<div class="card-header-bar"><h3><i class="fa-solid fa-user-doctor" style="color:var(--blue)"></i> Veterinarian Availability</h3>' +
        '<span class="subtitle-date">' + new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) + '</span></div>' +
        '<div class="vet-panel-grid">' + DB.vets.all().map(function (v) {
          var a = DB.vets.availability(v);
          return '<div class="vet-tile"><span class="chip-avatar">' + esc(initials(v.name)) + '</span>' +
            '<div class="vet-info"><strong>' + esc(v.name) + '</strong><small>' + esc(v.specialty) + '</small>' +
            '<small><i class="fa-regular fa-clock"></i> ' + esc(v.days.join(", ")) + ' &bull; ' + esc(v.hours) + '</small></div>' +
            '<div class="vet-status"><span class="avail-chip avail-' + a.key + '">' + a.label + '</span>' +
            (canEdit ? '<select data-vet="' + v.id + '" class="form-control vet-status-select" title="Change status">' +
              ["AVAILABLE", "IN CONSULTATION", "ON LEAVE"].map(function (s) { return '<option value="' + s + '"' + (v.status === s ? " selected" : "") + ">" + s.charAt(0) + s.slice(1).toLowerCase() + "</option>"; }).join("") + "</select>" : "") +
            "</div></div>";
        }).join("") + "</div>";
    }
    paint();
    host.addEventListener("change", function (e) {
      var s = e.target.closest("select[data-vet]"); if (!s) return;
      DB.vets.setStatus(s.getAttribute("data-vet"), s.value);
      notify("info", "Availability updated.", "Veterinarian Status", "fa-user-doctor");
      paint();
    });
  }

  /* =================================================================
     START UP
     ================================================================= */
  document.addEventListener("DOMContentLoaded", function () {
    var sidebar = document.getElementById("sidebar");
    var session = (typeof getSession === "function") ? getSession() : null;
    if (!sidebar || !session) return;

    document.body.setAttribute("data-role", session.role);
    applyActionAccess();
    buildAccountChip(session);
    trackVisit(session);
    runLiveNotifications(session);
    initScrollHints();
    enhanceVetSelects();
    var vp = document.querySelector("[data-vet-panel]");
    if (vp) renderVetPanel(vp);
    setTimeout(function () {
      autoPaginate();
      document.querySelectorAll("main .records-table-card").forEach(addExportToolbar);
    }, 0);
  });

  window.UI = {
    PAGES: PAGES, esc: esc, initials: initials, getRecents: getRecents,
    initPage: initPage, modalBackdropClose: modalBackdropClose, fmtDate: fmtDate,
    paginate: paginate, autoPaginate: autoPaginate,
    tableData: tableData, exportCSV: exportCSV, exportExcel: exportExcel, printTable: printTable, addExportToolbar: addExportToolbar,
    attachScrollHint: attachScrollHint, enhanceVetSelects: enhanceVetSelects, patientPicker: patientPicker, dobPicker: dobPicker,
    setDob: function (id, v) { var el = document.getElementById(id); if (el) { el.value = v || ""; el.dispatchEvent(new Event("dobset")); } },
    resizeImage: function (file, max, cb) {
      var r = new FileReader();
      r.onload = function () {
        var img = new Image();
        img.onload = function () {
          var k = Math.min(1, max / Math.max(img.width, img.height));
          var c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          cb(c.toDataURL("image/jpeg", 0.82));
        };
        img.src = r.result;
      };
      r.readAsDataURL(file);
    }
  };
})();

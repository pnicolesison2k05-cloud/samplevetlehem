/* =====================================================================
   dashboard.js - Overview dashboard
   - Quick Actions = the last 5 sidebar pages this user opened
   - 4 clickable summary boxes with live numbers
   - Today's appointments, recent ward admissions, vet availability,
     and recent activity (from the audit trail)
   All numbers come from the shared database (store.js).
   ===================================================================== */
document.addEventListener("DOMContentLoaded", () => {
  // 1. Verify login + menu (shared, see UI.initPage in ui.js)
  const session = UI.initPage("dashboard");
  if (!session) return;

  const can = (perm) => session.perms.includes(perm);
  const $ = (id) => document.getElementById(id);
  const esc = UI.esc;

  // 2. Live date: always the real current date
  function renderLiveDate() {
    const now = new Date();
    $("current-date-text").textContent = now.toLocaleDateString("en-US", {
      weekday: "long", year: "numeric", month: "long", day: "numeric"
    });
    $("todaySubtitleDate").textContent =
      now.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) +
      " - " + now.toLocaleDateString("en-US", { weekday: "long" });
    $("vetNow").textContent = now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }
  renderLiveDate();
  setInterval(renderLiveDate, 60000);   // keeps the clock/date correct if the page stays open


  // Helper: "09:30 AM" -> minutes (for sorting)
  function toMinutes(t) {
    const m = String(t).match(/(\d+):(\d+)\s*(AM|PM)/i);
    if (!m) return 0;
    let h = parseInt(m[1], 10) % 12;
    if (m[3].toUpperCase() === "PM") h += 12;
    return h * 60 + parseInt(m[2], 10);
  }
  function ago(stamp) {
    const t = new Date(String(stamp).replace(" ", "T"));
    const mins = Math.max(0, Math.round((Date.now() - t.getTime()) / 60000));
    if (mins < 1) return "Just now";
    if (mins < 60) return mins + " min ago";
    if (mins < 1440) return Math.floor(mins / 60) + " hr ago";
    const d = Math.floor(mins / 1440);
    return d + (d === 1 ? " day ago" : " days ago");
  }

  /* ---------- QUICK ACTIONS: last 5 opened pages ---------- */
  function renderQuickActions() {
    const grid = $("quickModulesGrid");
    const recents = UI.getRecents(session).filter(p => UI.PAGES[p] && can(UI.PAGES[p].perm)).slice(0, 5);
    if (!recents.length) {
      grid.innerHTML = '<p class="quick-empty"><i class="fa-regular fa-hand-pointer"></i> Open a page from the menu (the ☰ button) and it will appear here for one-click access next time.</p>';
      return;
    }
    grid.innerHTML = recents.map((p, i) => {
      const info = UI.PAGES[p];
      const icon = info.icon.indexOf("fa-regular") === 0 ? info.icon : "fa-solid " + info.icon;
      return '<a href="' + p + '" class="module-quick-btn">' +
        '<span class="qa-icon"><i class="' + icon + '"></i></span>' +
        '<span class="qa-text"><strong>' + esc(info.label) + '</strong><small>' + (i === 0 ? "Last opened" : "Recently opened") + '</small></span></a>';
    }).join("");
  }

  /* ---------- SUMMARY BOXES ---------- */
  function renderStats() {
    const today = DB.today();
    const appts = DB.load("appointments").filter(a => a.date === today && a.status !== "CANCELLED");
    $("statAppointments").textContent = appts.length;
    const waiting = appts.filter(a => a.status === "CHECKED-IN").length;
    $("statAppointmentsNote").textContent = waiting ? waiting + " already checked in" : "Scheduled for today";

    $("statPatients").textContent = DB.patients.active().length;

    const pending = DB.load("histories").filter(h => h.vaccineStatus === "DUE SOON" || h.vaccineStatus === "OVERDUE");
    $("statVaccines").textContent = pending.length;

    const inpatients = DB.load("inpatients");
    $("statConfined").textContent = inpatients.length;
    const iso = inpatients.filter(p => p.wardType === "ISOLATION").length;
    $("statConfinedNote").textContent = iso ? iso + " in isolation" : "Currently in the ward";

    // Boxes the role cannot open stay visible but locked (no link)
    document.querySelectorAll(".stat-card").forEach(card => {
      const perm = card.getAttribute("data-perm");
      if (perm && !can(perm)) {
        card.classList.add("is-locked");
        card.removeAttribute("href");
        card.title = "Your role does not have access to this page";
        const arrow = card.querySelector(".card-arrow-hint");
        if (arrow) arrow.className = "fa-solid fa-lock card-arrow-hint";
      }
    });
  }

  /* ---------- TODAY'S APPOINTMENTS ---------- */
  function renderAppointments() {
    const card = $("todayApptCard");
    if (!can("appointments")) { card.style.display = "none"; return; }
    const today = DB.today();
    const list = DB.load("appointments")
      .filter(a => a.date === today && a.status !== "CANCELLED")
      .sort((a, b) => toMinutes(a.time) - toMinutes(b.time));
    const body = $("todayApptBody");
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="6" class="empty-cell"><i class="fa-solid fa-paw"></i> No appointments scheduled for today.</td></tr>';
      $("todayApptMore").innerHTML = "";
      return;
    }
    body.innerHTML = list.slice(0, 5).map(a =>
      '<tr class="row-link" data-href="appointments.html"><td class="bold">' + esc(a.pet) + '</td>' +
      '<td>' + esc(a.species) + '</td><td>' + esc(a.owner) + '</td>' +
      '<td class="bold">' + esc(a.time) + '</td><td>' + esc(a.reason) + '</td>' +
      '<td><span class="status-badge confirmed">' + esc(a.status) + '</span></td></tr>'
    ).join("");
    $("todayApptMore").innerHTML = list.length > 5
      ? '<a href="appointments.html">+ ' + (list.length - 5) + ' more appointment(s) today &rarr;</a>'
      : '<a href="appointments.html">Open Appointments &rarr;</a>';
  }

  /* ---------- WARD IN-PATIENTS (recent admissions, clickable) ---------- */
  function renderWard() {
    const card = $("wardCard");
    if (!can("confined")) { card.style.display = "none"; return; }
    const list = DB.load("inpatients").slice()
      .sort((a, b) => String(b.admitDate).localeCompare(String(a.admitDate))).slice(0, 4);
    const host = $("wardList");
    if (!list.length) {
      host.innerHTML = '<p class="empty-cell"><i class="fa-solid fa-bed-pulse"></i> No patients are confined right now.</p>';
      return;
    }
    host.innerHTML = list.map(p =>
      '<div class="in-patient-item row-link" data-href="confined.html#chart=' + p.id + '">' +
        '<div class="patient-info">' +
          '<div class="patient-title"><strong>' + esc(p.pet) + '</strong> <span class="sub-text">(' + esc(p.species) + ')</span></div>' +
          '<div class="patient-sub">Cage ' + esc(p.cageNum) + ' <span>|</span> ' + esc(p.diagnosis) + '</div>' +
          '<div class="patient-sub"><i class="fa-regular fa-clock"></i> Admitted ' + esc(ago(p.admitDate)) + '</div>' +
        '</div>' +
        '<div class="ward-quick">' +
          '<span class="status-badge ' + (p.wardType === "ISOLATION" ? "iso" : "vitals") + '">' + esc(p.wardType) + '</span>' +
          '<a class="mini-action" href="confined.html#chart=' + p.id + '" title="Open patient chart"><i class="fa-solid fa-file-waveform"></i></a>' +
          '<a class="mini-action" href="confined.html#vitals=' + p.id + '" title="Record vital signs"><i class="fa-solid fa-heart-pulse"></i></a>' +
        '</div>' +
      '</div>'
    ).join("");
  }

  /* ---------- VETERINARIAN AVAILABILITY ---------- */
  function renderVets() {
    $("vetList").innerHTML = DB.vets.all().map(v => {
      const a = DB.vets.availability(v);
      return '<div class="vet-row">' +
        '<span class="chip-avatar">' + esc(UI.initials(v.name)) + '</span>' +
        '<div class="vet-info"><strong>' + esc(v.name) + '</strong><small>' + esc(v.specialty) + ' &bull; ' + esc(v.hours) + '</small></div>' +
        '<span class="avail-chip avail-' + a.key + '">' + a.label + '</span></div>';
    }).join("");
  }

  /* ---------- RECENT ACTIVITY (audit trail) ---------- */
  function renderActivity() {
    const card = $("activityCard");
    if (!can("logs")) { card.style.display = "none"; return; }
    const items = DB.auditLog().slice(0, 5);
    $("activityList").innerHTML = items.map(a =>
      '<div class="activity-item"><div class="activity-avatar">' + esc(UI.initials(a.user)) + '</div>' +
      '<div class="activity-details"><p><strong>' + esc(a.user) + '</strong> ' + esc(a.action.toLowerCase()) + '</p>' +
      '<span class="activity-time"><i class="fa-regular fa-clock"></i> ' + esc(ago(a.time)) + ' &bull; ' + esc(a.module) + '</span></div></div>'
    ).join("") || '<p class="empty-cell">No activity yet.</p>';
  }

  // Whole rows are clickable (appointments, ward patients)
  document.addEventListener("click", (e) => {
    const row = e.target.closest(".row-link");
    if (row && !e.target.closest("a")) window.location.href = row.getAttribute("data-href");
  });

  renderQuickActions();
  renderStats();
  renderAppointments();
  renderWard();
  renderVets();
  renderActivity();
});

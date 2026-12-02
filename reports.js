/* =====================================================================
   reports.js - Clinic Reports
   ---------------------------------------------------------------------
   Every report is built from the REAL data in the shared database
   (store.js), so numbers always match the other pages.
   - Pick a report and a period, press Generate.
   - Click a summary box to filter the table to that group.
   - One export bar (CSV, Excel, Print / PDF) comes from ui.js.
   Each report is described once in the REPORTS list below:
     label, who may open it, which date to filter by, the table columns,
     how each row looks, and the four summary boxes.
   ===================================================================== */
document.addEventListener("DOMContentLoaded", () => {
  const session = UI.initPage("reports");
  if (!session) return;

  const $ = (id) => document.getElementById(id);
  const esc = UI.esc;
  const today = DB.today();
  const ALL_STAFF = ["super-admin", "admin", "veterinarian", "receptionist"];
  const CLINICAL = ["super-admin", "admin", "veterinarian"];
  const ADMINS = ["super-admin", "admin"];
  const SP = (s) => s.charAt(0) + s.slice(1).toLowerCase();
  const badge = (cls, text) => `<span class="status-badge ${cls}">${esc(text)}</span>`;

  /* ---------- the reports ---------- */
  const REPORTS = {
    PATIENT: {
      label: "Patient Report", roles: ALL_STAFF,
      rows: () => DB.patients.all(), dateOf: (p) => p.registered,
      heads: ["Patient No. & Name", "Species & Breed", "Age / Sex", "Owner", "Contact Number", "Date Registered", "Status"],
      cells: (p) => [`<strong>${esc(p.name)}</strong><br><span class="sub-text">#${p.id}</span>`, `${SP(p.species)} (${esc(p.breed)})`,
        `${DB.ageText(p.dob)} &bull; ${esc(p.sex)} ${esc(p.repro)}`, `<strong>${esc(p.owner)}</strong>`, esc(p.contact), UI.fmtDate(p.registered),
        p.status === "ACTIVE" ? badge("st-ok", "Active") : badge("st-muted", "Archived")],
      cards: [
        { title: "Total Patients", icon: "fa-paw", test: () => true },
        { title: "Dogs", icon: "fa-dog", test: (p) => p.species === "DOG" },
        { title: "Cats", icon: "fa-cat", test: (p) => p.species === "CAT" },
        { title: "Reptiles & Exotics", icon: "fa-dragon", test: (p) => p.species !== "DOG" && p.species !== "CAT" }
      ]
    },
    APPOINTMENT: {
      label: "Appointment Report", roles: ALL_STAFF,
      rows: () => DB.load("appointments"), dateOf: (a) => a.date,
      heads: ["Reference No.", "Patient", "Owner", "Date & Time", "Veterinarian", "Reason", "Status"],
      cells: (a) => [`<strong>${esc(a.id)}</strong>`, `<strong>${esc(a.pet)}</strong><br><span class="sub-text">${esc(a.species)}</span>`, esc(a.owner),
        `${UI.fmtDate(a.date)}<br><span class="sub-text">${esc(a.time)}</span>`, esc(a.vet), esc(a.reason),
        badge(a.status === "CANCELLED" ? "st-bad" : a.status === "CONFIRMED" || a.status === "CHECKED-IN" ? "st-ok" : "st-warn", a.status)],
      cards: [
        { title: "Total Appointments", icon: "fa-calendar-days", test: () => true },
        { title: "Upcoming", icon: "fa-calendar-plus", test: (a) => a.date >= today && a.status !== "CANCELLED" },
        { title: "Walk-in Visits", icon: "fa-person-walking", test: (a) => a.type === "WALK-IN" },
        { title: "Cancelled", icon: "fa-calendar-xmark", test: (a) => a.status === "CANCELLED" }
      ]
    },
    CONSULTATION: {
      label: "Consultation Report", roles: CLINICAL,
      rows: () => DB.load("consultations"), dateOf: (c) => c.date,
      heads: ["Case No.", "Date", "Patient", "Owner", "Diagnosis", "Laboratory", "Prognosis", "Veterinarian"],
      cells: (c) => [`<strong>${esc(c.id)}</strong>`, UI.fmtDate(c.date), `<strong>${esc(c.pet)}</strong>`, esc(c.owner), esc(c.diagnosis), esc(c.lab || "None"), esc(c.prognosis), esc(c.vet)],
      cards: [
        { title: "Total Cases", icon: "fa-stethoscope", test: () => true },
        { title: "With Laboratory Work", icon: "fa-flask", test: (c) => c.lab && !/none/i.test(c.lab) },
        { title: "Good Prognosis", icon: "fa-face-smile", test: (c) => /favorable|good|excellent/i.test(c.prognosis) },
        { title: "Guarded or Poor", icon: "fa-triangle-exclamation", test: (c) => !/favorable|good|excellent/i.test(c.prognosis) }
      ]
    },
    VACCINATION: {
      label: "Vaccination Report", roles: CLINICAL,
      rows: () => { const out = []; DB.load("histories").forEach(h => (h.vaccinations || []).forEach(v => out.push(Object.assign({ pet: h.pet, owner: h.owner }, v)))); return out; },
      dateOf: (v) => v.dateGiven,
      heads: ["Date Given", "Patient", "Owner", "Vaccine", "Lot Number", "Next Due", "Veterinarian", "Status"],
      vaxState: (v) => !v.nextDue ? "OK" : v.nextDue < today ? "OVERDUE" : DB.daysBetween(today, v.nextDue) <= 30 ? "SOON" : "OK",
      cells: (v) => { const s = REPORTS.VACCINATION.vaxState(v);
        return [UI.fmtDate(v.dateGiven), `<strong>${esc(v.pet)}</strong>`, esc(v.owner), esc(v.name), esc(v.lot), v.nextDue ? UI.fmtDate(v.nextDue) : "-", esc(v.vet),
          s === "OVERDUE" ? badge("st-bad", "Overdue") : s === "SOON" ? badge("st-warn", "Due soon") : badge("st-ok", "Up to date")]; },
      cards: [
        { title: "Vaccines Given", icon: "fa-syringe", test: () => true },
        { title: "Overdue", icon: "fa-circle-exclamation", test: (v) => REPORTS.VACCINATION.vaxState(v) === "OVERDUE" },
        { title: "Due Within 30 Days", icon: "fa-hourglass-half", test: (v) => REPORTS.VACCINATION.vaxState(v) === "SOON" },
        { title: "Up to Date", icon: "fa-circle-check", test: (v) => REPORTS.VACCINATION.vaxState(v) === "OK" }
      ]
    },
    CONFINED: {
      label: "Confined Patient Report", roles: CLINICAL,
      rows: () => DB.load("inpatients"), dateOf: (p) => String(p.admitDate).slice(0, 10),
      heads: ["Patient", "Owner", "Cage", "Date Admitted", "Days Confined", "Diagnosis", "Veterinarian", "Ward Status"],
      days: (p) => DB.daysBetween(String(p.admitDate).slice(0, 10), today) + 1,
      cells: (p) => [`<strong>${esc(p.pet)}</strong><br><span class="sub-text">${esc(p.species)}</span>`, esc(p.owner), "Cage " + esc(p.cageNum), UI.fmtDate(String(p.admitDate).slice(0, 10)),
        `<strong>${REPORTS.CONFINED.days(p)}</strong>`, esc(p.diagnosis), esc(p.vet), p.wardType === "ISOLATION" ? badge("st-bad", "Isolation") : badge("st-ok", "Occupied")],
      cards: [
        { title: "Confined Patients", icon: "fa-bed-pulse", test: () => true },
        { title: "In Isolation", icon: "fa-biohazard", test: (p) => p.wardType === "ISOLATION" },
        { title: "Regular Ward", icon: "fa-hospital", test: (p) => p.wardType !== "ISOLATION" },
        { title: "Stay of 3+ Days", icon: "fa-clock", test: (p) => REPORTS.CONFINED.days(p) >= 3 }
      ]
    },
    INVENTORY: {
      label: "Inventory Report", roles: CLINICAL, noPeriod: true,
      rows: () => DB.inventory.products().filter(p => p.status === "ACTIVE"),
      heads: ["Item Code", "Product", "Category", "Form & Strength", "Usable Stock", "Reorder Level", "Next Lot to Use (FIFO)", "Status"],
      cells: (p) => { const s = DB.inventory.stockOf(p.id), f = DB.inventory.fifo(p.id)[0], st = DB.inventory.stockState(p);
        return [`<strong>${esc(p.code)}</strong>`, `<strong>${esc(p.name)}</strong>`, esc(p.category), `${esc(p.form)}<br><span class="sub-text">${esc(p.strength)}</span>`,
          `<strong>${s}</strong> ${esc(p.unit)}`, p.reorder, f ? `${esc(f.lot)}<br><span class="sub-text">received ${UI.fmtDate(f.received)}</span>` : "-",
          st === "OUT" ? badge("st-bad", "Out of stock") : st === "LOW" ? badge("st-warn", "Low stock") : badge("st-ok", "In stock")]; },
      cards: [
        { title: "Active Products", icon: "fa-boxes-stacked", test: () => true },
        { title: "In Stock", icon: "fa-circle-check", test: (p) => DB.inventory.stockState(p) === "OK" },
        { title: "Low Stock", icon: "fa-triangle-exclamation", test: (p) => DB.inventory.stockState(p) === "LOW" },
        { title: "Out of Stock", icon: "fa-box-open", test: (p) => DB.inventory.stockState(p) === "OUT" }
      ]
    },
    EXPIRATION: {
      label: "Expiry & Disposal Report", roles: CLINICAL, noPeriod: true,
      rows: () => DB.inventory.batches().filter(b => b.status === "DISPOSED" || (b.status === "ACTIVE" && b.qty > 0 && DB.daysBetween(today, b.expiry) <= 60)),
      heads: ["Product", "Lot Number", "Expiry Date", "Days Left / Expired", "Quantity", "Status"],
      state: (b) => b.status === "DISPOSED" ? "DISPOSED" : b.expiry < today ? "EXPIRED" : DB.daysBetween(today, b.expiry) <= 30 ? "SOON" : "LATER",
      cells: (b) => { const p = DB.inventory.product(b.productId), d = DB.daysBetween(today, b.expiry), s = REPORTS.EXPIRATION.state(b);
        return [`<strong>${esc(p.name)}</strong><br><span class="sub-text">${esc(p.form)} &bull; ${esc(p.strength)}</span>`, esc(b.lot), UI.fmtDate(b.expiry),
          d < 0 ? `<strong style="color:var(--bad)">${-d} days ago</strong>` : `${d} days left`, `${b.qty} ${esc(p.unit)}`,
          s === "DISPOSED" ? badge("st-muted", "Disposed") : s === "EXPIRED" ? badge("st-bad", "Expired - blocked") : s === "SOON" ? badge("st-warn", "Expiring soon") : badge("st-ok", "Within 60 days")]; },
      cards: [
        { title: "Items at Risk", icon: "fa-hourglass-half", test: () => true },
        { title: "Expired", icon: "fa-hourglass-end", test: (b) => REPORTS.EXPIRATION.state(b) === "EXPIRED" },
        { title: "Expiring in 30 Days", icon: "fa-triangle-exclamation", test: (b) => REPORTS.EXPIRATION.state(b) === "SOON" },
        { title: "Disposed", icon: "fa-trash-can", test: (b) => REPORTS.EXPIRATION.state(b) === "DISPOSED" }
      ]
    },
    PRESCRIPTION: {
      label: "Prescription Report", roles: CLINICAL,
      rows: () => DB.load("prescriptions").filter(r => r.status !== "ARCHIVED"), dateOf: (r) => r.prescribed,
      heads: ["Prescription No.", "Date", "Patient", "Owner", "Medicine", "Quantity", "Veterinarian", "Status"],
      cells: (r) => [`<strong>${esc(r.id)}</strong>`, UI.fmtDate(r.prescribed), `<strong>${esc(r.pet)}</strong>`, esc(r.owner), esc(r.medication), `${r.qty === 1 ? esc(r.unit).replace(/s$/, '') : esc(r.unit)}`.replace(/^/, r.qty + ' '), esc(r.vet),
        badge(r.status === "DISPENSED" ? "st-ok" : r.status === "PENDING" ? "st-warn" : "st-bad", SP(r.status))],
      cards: [
        { title: "Prescriptions", icon: "fa-file-prescription", test: () => true },
        { title: "Pending", icon: "fa-hourglass-half", test: (r) => r.status === "PENDING" },
        { title: "Dispensed", icon: "fa-hand-holding-medical", test: (r) => r.status === "DISPENSED" },
        { title: "Cancelled", icon: "fa-ban", test: (r) => r.status === "CANCELLED" }
      ]
    },
    ACTIVITY: {
      label: "User Activity (Audit) Report", roles: ADMINS,
      rows: () => DB.auditLog(), dateOf: (l) => l.time.slice(0, 10),
      heads: ["Date & Time", "User", "Role", "Module", "Action", "Details"],
      cells: (l) => [`<strong>${esc(l.time)}</strong>`, `<strong>${esc(l.user)}</strong>`, esc(l.role), esc(l.module), esc(l.action), esc(l.detail)],
      cards: [
        { title: "Total Entries", icon: "fa-shield-halved", test: () => true },
        { title: "Log in / Log out", icon: "fa-right-to-bracket", test: (l) => /^log(in|out)$/i.test(l.action) },
        { title: "Archived / Deactivated", icon: "fa-box-archive", test: (l) => /archiv|deactivat|cancel|dispos/i.test(l.action) },
        { title: "Stock Changes", icon: "fa-boxes-stacked", test: (l) => /stock|dispens/i.test(l.action) }
      ]
    }
  };

  /* ---------- period filter (real dates) ---------- */
  function periodRange(code) {
    const d = new Date();
    const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
    if (code === "TODAY") return [today, today, "Today"];
    if (code === "THIS_WEEK") { const s = new Date(d); s.setDate(d.getDate() - d.getDay()); const e = new Date(s); e.setDate(s.getDate() + 6); return [iso(s), iso(e), "This Week"]; }
    if (code === "THIS_MONTH") return [iso(new Date(d.getFullYear(), d.getMonth(), 1)), iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)), d.toLocaleDateString("en-US", { month: "long", year: "numeric" })];
    if (code === "THIS_YEAR") return [d.getFullYear() + "-01-01", d.getFullYear() + "-12-31", "Year " + d.getFullYear()];
    if (code === "CUSTOM") { const s = $("reportStartDate").value, e = $("reportEndDate").value; return [s || "0000-00-00", e || "9999-12-31", `${s ? UI.fmtDate(s) : "Start"} to ${e ? UI.fmtDate(e) : "Today"}`]; }
    return ["0000-00-00", "9999-12-31", "All Time"];
  }

  /* ---------- fill the report type list for this role ---------- */
  const allowed = Object.keys(REPORTS).filter(k => REPORTS[k].roles.includes(session.role));
  $("reportTypeSelect").innerHTML = allowed.map(k => `<option value="${k}">${REPORTS[k].label}</option>`).join("");
  $("reportGeneratedBy").textContent = `${session.name} (${session.title})`;

  let activeCard = 0;     // which summary box is selected (0 = everything)
  let currentRows = [];   // rows of the current report AFTER the period filter

  function generate(showToast) {
    const type = $("reportTypeSelect").value, rep = REPORTS[type];
    const periodSel = $("reportDatePeriod");
    periodSel.disabled = !!rep.noPeriod;
    $("customRangeInputs").style.display = periodSel.value === "CUSTOM" && !rep.noPeriod ? "flex" : "none";
    const [from, to, periodLabel] = rep.noPeriod ? ["", "", "Current status as of today"] : periodRange(periodSel.value);

    currentRows = rep.rows().filter(r => rep.noPeriod || (rep.dateOf(r) >= from && rep.dateOf(r) <= to));
    activeCard = 0;

    $("reportTitleDisplay").textContent = rep.label.toUpperCase();
    $("reportPeriodDisplay").textContent = periodLabel;
    $("reportTimestampDisplay").textContent = new Date().toLocaleString("en-US", { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    $("reportCard").setAttribute("data-export-title", rep.label);

    renderCards(rep);
    renderTable(rep);
    if (showToast) notify("success", `${rep.label} generated (${currentRows.length} record${currentRows.length === 1 ? "" : "s"}).`, "Report Ready", "fa-chart-line");
  }

  function renderCards(rep) {
    $("reportSummaryCardsRow").innerHTML = rep.cards.map((c, i) =>
      `<button type="button" class="stat-card clickable-stat-card report-card-btn${i === activeCard ? " selected" : ""}" data-i="${i}" title="Click to show only these records">
        <div class="stat-icon"><i class="fa-solid ${c.icon}"></i></div>
        <div class="stat-details"><h4>${esc(c.title)}</h4><span class="stat-value">${currentRows.filter(c.test).length}</span></div>
      </button>`).join("");
  }

  function renderTable(rep) {
    const card = rep.cards[activeCard];
    const rows = currentRows.filter(card.test);
    $("reportRowCount").textContent = rows.length;
    const chip = $("activeCardChip");
    chip.style.display = activeCard ? "inline-flex" : "none";
    chip.innerHTML = activeCard ? `Showing: ${esc(card.title)} <button type="button" id="clearCardFilter" title="Show everything">&times;</button>` : "";

    $("reportTableHead").innerHTML = "<tr><th class='th-seq'>No.</th>" + rep.heads.map(h => `<th>${esc(h)}</th>`).join("") + "</tr>";
    $("reportTableBody").innerHTML = rows.map((r, i) =>
      `<tr><td class="seq-num">${i + 1}</td>${rep.cells(r).map(c => `<td>${c}</td>`).join("")}</tr>`).join("")
      || `<tr><td colspan="${rep.heads.length + 1}" class="empty-cell"><i class="fa-solid fa-folder-open"></i> No records for this report and period.</td></tr>`;
    const tb = $("reportTableBody"); if (tb._paged) tb._paged.goFirst();
  }

  $("reportSummaryCardsRow").addEventListener("click", (e) => {
    const b = e.target.closest(".report-card-btn"); if (!b) return;
    const rep = REPORTS[$("reportTypeSelect").value], i = parseInt(b.dataset.i, 10);
    activeCard = activeCard === i ? 0 : i;
    renderCards(rep); renderTable(rep);
  });
  document.addEventListener("click", (e) => {
    if (e.target.id === "clearCardFilter") { const rep = REPORTS[$("reportTypeSelect").value]; activeCard = 0; renderCards(rep); renderTable(rep); }
  });

  $("reportTypeSelect").addEventListener("change", () => generate(false));
  $("reportDatePeriod").addEventListener("change", () => generate(false));
  $("reportStartDate").addEventListener("change", () => generate(false));
  $("reportEndDate").addEventListener("change", () => generate(false));
  $("btnGenerateReport").addEventListener("click", () => generate(true));

  // Print / PDF header lines and signature lines for the report
  $("reportCard")._printOpts = () => ({
    meta: ["Period: " + $("reportPeriodDisplay").textContent, activeCard ? "Filter: " + $("activeCardChip").textContent.replace("×", "").trim() : "Filter: none"],
    signatures: [{ label: "Prepared by", name: session.name, role: session.title }, { label: "Attested by", name: "Dr. Alexis Cruz, DVM", role: "Head Veterinarian" }]
  });

  generate(false);
});

document.addEventListener("DOMContentLoaded", () => {
  const session = UI.initPage("history");
  if (!session) return;

  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);

  // 3. Central Comprehensive Medical Histories Dataset
  let medicalHistoriesData = DB.load("histories");   // shared database (store.js)

  // Keep medical histories in step with Patient Records:
  // every registered patient gets a history, and basic details stay up to date.
  DB.patients.all().forEach(p => {
    let h = medicalHistoriesData.find(x => x.id === p.id);
    if (!h) {
      h = { id: p.id, allergies: "None Documented", currentCondition: "No active condition", status: "Active Out-patient",
            lastVisit: "No visit yet", vaccineStatus: "N/A", timeline: [], vaccinations: [], labs: [], audits: [] };
      medicalHistoriesData.push(h);
    }
    h.pet = p.name; h.species = p.species; h.breed = p.breed; h.dob = p.dob; h.age = DB.ageText(p.dob);
    h.sex = p.sex + " " + p.repro; h.owner = p.owner; h.contact = p.contact;
  });

  // DOM Elements
  const tableBody = document.getElementById("historyTableBody");
  const historyCounter = document.getElementById("historyCounter");
  const searchInput = document.getElementById("historySearchInput");
  const speciesFilter = document.getElementById("historySpeciesFilter");
  const vaxFilter = document.getElementById("vaxStatusFilter");
  const clearBtn = document.getElementById("clearHistoryFilterBtn");

  // Helper for Vaccine Status Badge
  function getVaxBadge(status) {
    switch (status) {
      case "COMPLETED": return '<span class="status-badge vax-st-completed">COMPLETED</span>';
      case "DUE SOON": return '<span class="status-badge vax-st-duesoon">DUE SOON</span>';
      case "DUE TODAY": return '<span class="status-badge vax-st-duetoday">DUE TODAY</span>';
      case "OVERDUE": return '<span class="status-badge vax-st-overdue">OVERDUE</span>';
      default: return '<span class="status-badge vax-st-completed">N/A</span>';
    }
  }

  // 4. RENDER PATIENTS TABLE WITH CONTINUOUS NUMBERING (1, 2, 3...)
  function renderHistoryTable() {
    DB.save("histories", medicalHistoriesData);   // keep the shared database in sync
    tableBody.innerHTML = "";
    const q = searchInput.value.toLowerCase().trim();
    const selSpecies = speciesFilter.value;
    const selVax = vaxFilter.value;

    const filtered = medicalHistoriesData.filter(item => {
      const matchSearch = `${item.id} ${item.pet} ${item.breed} ${item.owner} ${item.allergies}`.toLowerCase().includes(q);
      const matchSpecies = (selSpecies === "ALL" || item.species === selSpecies);
      const matchVax = (selVax === "ALL" || item.vaccineStatus === selVax);
      return matchSearch && matchSpecies && matchVax;
    });

    historyCounter.textContent = filtered.length;

    if (filtered.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:24px; color:#64748b;">No matching medical history records found.</td></tr>`;
      return;
    }

    filtered.forEach((item, idx) => {
      const tr = document.createElement("tr");

      const allergyTag = item.allergies !== "None Documented"
        ? `<span class="allergy-alert-pill"><i class="fa-solid fa-triangle-exclamation"></i> ${item.allergies}</span>`
        : `<span class="allergy-none-pill">None Reported</span>`;

      tr.innerHTML = `
        <td class="seq-num">${idx + 1}</td>
        <td>
          <div class="pet-title bold">${item.pet}</div>
          <span class="sub-id">#${item.id}</span>
        </td>
        <td>
          <span class="species-badge ${item.species === 'DOG' ? 'badge-dog' : item.species === 'CAT' ? 'badge-cat' : 'badge-reptile'}">${item.species}</span>
          <div class="breed-text">${item.breed}</div>
        </td>
        <td><span class="bold">${item.age}</span><br><span class="sub-text">${item.sex}</span></td>
        <td>
          <span class="bold">${item.owner}</span><br>
          <span class="sub-text">${item.contact}</span>
        </td>
        <td>${allergyTag}</td>
        <td><span class="bold">${item.lastVisit}</span></td>
        <td>${getVaxBadge(item.vaccineStatus)}</td>
        <td style="text-align: center;">
          <div class="boxed-actions-group">
            <button class="btn-box-action btn-box-timeline" data-id="${item.id}" title="View Chronological History">Timeline</button>
            <button class="btn-box-action btn-box-vax" data-id="${item.id}" title="Administer Vaccine">+ Vax</button>
            <button class="btn-box-action btn-box-print" data-id="${item.id}" title="Print Medical Referral Summary">Print</button>
          </div>
        </td>
      `;

      tableBody.appendChild(tr);
    });

    attachTableButtons();
  }

  searchInput.addEventListener("input", renderHistoryTable);
  speciesFilter.addEventListener("change", renderHistoryTable);
  vaxFilter.addEventListener("change", renderHistoryTable);
  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    speciesFilter.value = "ALL";
    vaxFilter.value = "ALL";
    renderHistoryTable();
  });

  // 5. ACTION 1: 360° CHRONOLOGICAL MEDICAL HISTORY MODAL
  const historyModal = document.getElementById("medicalHistoryModal");
  const closeHistoryModal = document.getElementById("closeHistoryModal");
  const closeHistoryBottomBtn = document.getElementById("closeHistoryBottomBtn");
  const btnPrintMedicalSummary = document.getElementById("btnPrintMedicalSummary");
  let activePatientForHistory = null;

  // Tab switching inside Medical History Modal
  document.querySelectorAll(".h-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".h-tab").forEach(t => t.classList.remove("active"));
      document.querySelectorAll(".h-tab-pane").forEach(p => p.classList.remove("active"));
      tab.classList.add("active");
      const target = document.getElementById(tab.getAttribute("data-tab"));
      if (target) target.classList.add("active");
    });
  });

  function openMedicalHistory(patientId) {
    const p = medicalHistoriesData.find(item => item.id === patientId);
    if (!p) return;
    activePatientForHistory = p;

    // Header Summary Information
    document.getElementById("sumPetName").textContent = p.pet;
    document.getElementById("sumPetDetails").textContent = `${p.breed} (${p.species}) • #${p.id} | Owner: ${p.owner} (${p.contact})`;
    document.getElementById("sumAge").textContent = p.age;
    document.getElementById("sumSex").textContent = p.sex;
    document.getElementById("sumDob").textContent = p.dob;

    const allergyBadge = document.getElementById("sumAllergyBadge");
    if (p.allergies !== "None Documented") {
      allergyBadge.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Allergy Alert: ${p.allergies}`;
      allergyBadge.className = "allergy-alert-pill";
    } else {
      allergyBadge.innerHTML = `No Known Drug Allergies`;
      allergyBadge.className = "allergy-none-pill";
    }

    document.getElementById("sumStatusBadge").textContent = `${p.status} • ${p.currentCondition}`;

    // Render Tab 1: Chronological Timeline
    renderChronologicalTimeline(p);

    // Render Tab 2: Detailed Vaccines & Deworming
    renderDetailedVaccines(p);

    // Render Tab 3: Clickable Diagnostic Labs & Imaging
    renderLabsGrid(p);

    // Render Tab 4: Revision Audits
    renderAuditsTable(p);

    // Reset to Tab 1
    document.querySelectorAll(".h-tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".h-tab-pane").forEach(pane => pane.classList.remove("active"));
    document.querySelector('.h-tab[data-tab="tab-timeline"]').classList.add("active");
    document.getElementById("tab-timeline").classList.add("active");

    historyModal.classList.add("active");
  }

  // Render Chronological Timeline Feed
  function renderChronologicalTimeline(p) {
    const container = document.getElementById("timelineContainer");
    container.innerHTML = "";

    if (!p.timeline || p.timeline.length === 0) {
      container.innerHTML = `<p style="color:#64748b; font-size:12px; padding:12px;">No historical events recorded yet.</p>`;
      return;
    }

    p.timeline.forEach(item => {
      const tItem = document.createElement("div");
      tItem.className = "timeline-item";

      let labButton = "";
      if (item.labKey) {
        labButton = `<button class="btn-box-action btn-box-timeline btn-inspect-lab" data-patient="${p.id}" data-labkey="${item.labKey}" style="margin-top:6px;">Inspect Lab Report</button>`;
      }

      tItem.innerHTML = `
        <div class="timeline-dot ${item.dotClass}"><i class="fa-solid ${item.icon}"></i></div>
        <div class="timeline-card">
          <div class="timeline-card-header">
            <span class="timeline-title">${item.title}</span>
            <span class="timeline-date-badge">${item.date}</span>
          </div>
          <div class="timeline-body">${item.details}</div>
          ${labButton}
          <div class="timeline-footer">
            <span><i class="fa-solid fa-user-doctor"></i> ${item.vet}</span>
            <span class="sub-text bold">${item.type}</span>
          </div>
        </div>
      `;

      container.appendChild(tItem);
    });

    container.querySelectorAll(".btn-inspect-lab").forEach(btn => {
      btn.addEventListener("click", () => {
        openLabModal(btn.getAttribute("data-patient"), btn.getAttribute("data-labkey"));
      });
    });
  }

  // Render Detailed Vaccines Table
  function renderDetailedVaccines(p) {
    const tbody = document.getElementById("vaxDetailedTableBody");
    tbody.innerHTML = "";

    if (!p.vaccinations || p.vaccinations.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:#64748b; padding:12px;">No vaccinations recorded for this patient.</td></tr>`;
      return;
    }

    p.vaccinations.forEach(v => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td class="bold">${v.dateGiven}</td>
        <td><strong>${v.name}</strong><br><span class="sub-text">${v.remarks || ''}</span></td>
        <td>${v.dose}</td>
        <td><code>${v.lot}</code></td>
        <td>${v.mfg}<br><span class="sub-text">Exp: ${v.exp}</span></td>
        <td>${v.vet}</td>
        <td><strong style="color:#0284c7;">${v.nextDue}</strong></td>
        <td>${getVaxBadge(v.status)}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  // Render Clickable Labs Grid
  function renderLabsGrid(p) {
    const grid = document.getElementById("labsCardsGrid");
    grid.innerHTML = "";

    if (!p.labs || p.labs.length === 0) {
      grid.innerHTML = `<p style="grid-column: span 2; color:#64748b; font-size:12px; padding:12px;">No laboratory or imaging studies on file.</p>`;
      return;
    }

    p.labs.forEach(l => {
      const card = document.createElement("div");
      card.className = "lab-clickable-card";
      card.setAttribute("data-patient", p.id);
      card.setAttribute("data-labkey", l.key);

      card.innerHTML = `
        <div>
          <div class="lab-card-title">
            <span><i class="fa-solid fa-microscope" style="color:#0284c7;"></i> ${l.name}</span>
            <i class="fa-solid fa-arrow-up-right-from-square" style="font-size:11px; color:#0284c7;"></i>
          </div>
          <div class="lab-card-sub">Date: ${l.date} • ${l.vet}</div>
          <div class="lab-card-preview"><strong>Findings:</strong> ${l.summary}</div>
        </div>
        <div style="font-size:11px; font-weight:700; color:#0284c7; text-align:right;">Click to view complete data &rarr;</div>
      `;

      card.addEventListener("click", () => {
        openLabModal(p.id, l.key);
      });

      grid.appendChild(card);
    });
  }

  // Render Revision Audits
  function renderAuditsTable(p) {
    const tbody = document.getElementById("auditsTableBody");
    tbody.innerHTML = "";

    if (!p.audits || p.audits.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#64748b; padding:12px;">Original record intact. No modifications or corrections made.</td></tr>`;
      return;
    }

    p.audits.forEach(a => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td class="bold">${a.timestamp}</td>
        <td><strong>${a.staff}</strong></td>
        <td><span class="pill-category cat-med">${a.section}</span></td>
        <td style="color:#991b1b; text-decoration:line-through;">${a.original}</td>
        <td style="color:#16a34a; font-weight:700;">${a.corrected}</td>
        <td class="sub-text">${a.reason}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  closeHistoryModal.addEventListener("click", () => historyModal.classList.remove("active"));
  closeHistoryBottomBtn.addEventListener("click", () => historyModal.classList.remove("active"));

  // Print Summary Trigger
  btnPrintMedicalSummary.addEventListener("click", () => {
    notify("info", "Opening the print dialog for the medical summary...");
    window.print();
  });

  // 6. ACTION 2: CLICKABLE LAB REPORT MODAL
  const labModal = document.getElementById("labResultModal");
  const closeLabModal = document.getElementById("closeLabModal");
  const closeLabBottomBtn = document.getElementById("closeLabBottomBtn");

  function openLabModal(patientId, labKey) {
    const p = medicalHistoriesData.find(item => item.id === patientId);
    if (!p) return;
    const labItem = p.labs.find(l => l.key === labKey);
    if (!labItem) return;

    document.getElementById("labTestName").textContent = labItem.name;
    document.getElementById("labTestPatient").textContent = `${p.pet} (#${p.id}) • Performed on ${labItem.date} by ${labItem.vet}`;
    document.getElementById("labVetInterpretation").textContent = labItem.interpretation;

    const paramTbody = document.getElementById("labParametersBody");
    paramTbody.innerHTML = "";

    labItem.parameters.forEach(param => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td class="bold">${param.param}</td>
        <td><strong style="color:#08244d;">${param.result}</strong></td>
        <td>${param.ref}</td>
        <td><span class="pill-category ${param.interp.includes('Normal') ? 'cat-med' : 'cat-vac'}">${param.interp}</span></td>
      `;
      paramTbody.appendChild(tr);
    });

    labModal.classList.add("active");
  }

  closeLabModal.addEventListener("click", () => labModal.classList.remove("active"));
  closeLabBottomBtn.addEventListener("click", () => labModal.classList.remove("active"));

  // 7. ACTION 3: RECORD VACCINE (CONNECTED TO INVENTORY AUTO-DEDUCTION)
  const addVaxModal = document.getElementById("addVaccineModal");
  const closeAddVaxModal = document.getElementById("closeAddVaxModal");
  const cancelAddVaxBtn = document.getElementById("cancelAddVaxBtn");
  const newVaccineForm = document.getElementById("newVaccineForm");
  const vaxInventorySelect = document.getElementById("vaxInventorySelect");

  function openAddVaccineModal(patientId) {
    newVaccineForm.reset();
    const p = medicalHistoriesData.find(item => item.id === patientId);
    if (!p) return;

    document.getElementById("vaxPatientId").value = p.id;
    document.getElementById("vaxPetDisplay").value = `${p.pet} (#${p.id}) - ${p.breed} (${p.species})`;
    document.getElementById("vaxDateGiven").value = todayStr;

    // Default next due 1 year from today
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    document.getElementById("vaxNextDueDate").value = nextYear.toISOString().slice(0, 10);

    fillVaccineStock();
    syncVaccineFieldsFromSelect();
    addVaxModal.classList.add("active");
  }

  // Vaccines come from Inventory; lot and expiry are those of the OLDEST usable batch (FIFO)
  function fillVaccineStock() {
    const vaccines = DB.inventory.products().filter(p => p.status === "ACTIVE" && p.category === "Vaccine" && DB.inventory.stockOf(p.id) > 0);
    vaxInventorySelect.innerHTML = vaccines.map(p => {
      const b = DB.inventory.fifo(p.id)[0];
      return `<option value="${p.id}" data-name="${p.name}" data-mfg="${p.supplier || ""}" data-lot="${b.lot}" data-exp="${b.expiry}">${p.name} - ${DB.inventory.stockOf(p.id)} ${p.unit} left (use lot ${b.lot} first)</option>`;
    }).join("") || '<option value="">No vaccine in stock</option>';
  }

  function syncVaccineFieldsFromSelect() {
    if (!vaxInventorySelect.options.length || !vaxInventorySelect.value) return;
    const opt = vaxInventorySelect.options[vaxInventorySelect.selectedIndex];
    document.getElementById("vaxMfg").value = opt.getAttribute("data-mfg");
    document.getElementById("vaxLot").value = opt.getAttribute("data-lot");
    document.getElementById("vaxExpDate").value = opt.getAttribute("data-exp");
  }

  vaxInventorySelect.addEventListener("change", syncVaccineFieldsFromSelect);

  closeAddVaxModal.addEventListener("click", () => addVaxModal.classList.remove("active"));
  cancelAddVaxBtn.addEventListener("click", () => addVaxModal.classList.remove("active"));

  document.getElementById("btnOpenAddVaccineFromModal").addEventListener("click", () => {
    if (activePatientForHistory) openAddVaccineModal(activePatientForHistory.id);
  });

  newVaccineForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const pid = document.getElementById("vaxPatientId").value;
    const p = medicalHistoriesData.find(item => item.id === pid);
    if (!p) return;

    if (!vaxInventorySelect.value || DB.inventory.stockOf(vaxInventorySelect.value) < 1) {
      notify("error", "This vaccine is out of stock. Please receive stock in Inventory first.", "Out of Stock");
      return;
    }
    const opt = vaxInventorySelect.options[vaxInventorySelect.selectedIndex];
    const vaxSku = opt.value;
    const vaxName = opt.getAttribute("data-name");

    const dose = document.getElementById("vaxDose").value.trim();
    const lot = document.getElementById("vaxLot").value.trim();
    const mfg = document.getElementById("vaxMfg").value.trim();
    const exp = document.getElementById("vaxExpDate").value;
    const dateGiven = document.getElementById("vaxDateGiven").value;
    const nextDue = document.getElementById("vaxNextDueDate").value;
    const vet = document.getElementById("vaxVet").value;
    const remarks = document.getElementById("vaxRemarks").value.trim() || "Routine administration";

    // 1. Calculate status (Completed, Due Soon, Due Today, Overdue)
    let vaxStatus = "COMPLETED";
    const dueDate = new Date(nextDue);
    const diffDays = Math.ceil((dueDate - today) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) vaxStatus = "OVERDUE";
    else if (diffDays === 0) vaxStatus = "DUE TODAY";
    else if (diffDays <= 14) vaxStatus = "DUE SOON";

    const newRecord = {
      name: vaxName,
      dose,
      lot,
      mfg,
      exp,
      dateGiven,
      nextDue,
      vet,
      remarks,
      status: vaxStatus
    };

    // Push into patient vaccinations array
    p.vaccinations.unshift(newRecord);
    p.vaccineStatus = vaxStatus;

    // Add to chronological timeline
    p.timeline.unshift({
      type: "VACCINE",
      date: `${dateGiven} 10:00 AM`,
      vet,
      title: `${vaxName} Administered`,
      details: `${dose} administered (Batch #${lot}, Exp: ${exp}). Remarks: ${remarks}. Next due date: ${nextDue}.`,
      icon: "fa-syringe",
      dotClass: "dot-vaccine"
    });

    // 2. INVENTORY MODULE INTEGRATION: Auto-deduct 1 Unit
    // If inventory data exists in localStorage, deduct 1 unit from this SKU
    const used = DB.inventory.deduct(vaxSku, 1, `Vaccine given to ${p.pet} (#${p.id})`);
    DB.audit("Recorded vaccination", `${vaxName} given to ${p.pet} (#${p.id}), lot ${used.used[0] ? used.used[0].lot : lot}`, "Medical History");

    addVaxModal.classList.remove("active");
    renderHistoryTable();

    if (activePatientForHistory && activePatientForHistory.id === pid) {
      renderChronologicalTimeline(p);
      renderDetailedVaccines(p);
    }

    notify("success", 
      `Vaccine "${vaxName}" recorded for ${p.pet}.\n1 vial was taken from the oldest batch (lot ${used.used[0] ? used.used[0].lot : lot}).`
    );
  });

  // Attach Table Button Events
  function attachTableButtons() {
    document.querySelectorAll(".btn-box-timeline").forEach(btn => {
      btn.onclick = () => openMedicalHistory(btn.getAttribute("data-id"));
    });
    document.querySelectorAll(".btn-box-vax").forEach(btn => {
      btn.onclick = () => openAddVaccineModal(btn.getAttribute("data-id"));
    });
    document.querySelectorAll(".btn-box-print").forEach(btn => {
      btn.onclick = () => {
        openMedicalHistory(btn.getAttribute("data-id"));
        notify("info", "Preparing medical summary for printing...");
        setTimeout(() => window.print(), 300);
      };
    });
  }

  // Initial Table Load
  renderHistoryTable();
});
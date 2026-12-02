document.addEventListener("DOMContentLoaded", () => {
  const session = UI.initPage("confined");
  if (!session) return;

  // 3. Central Datasets: 12 Ward Cages & Confined Inpatients
  let wardCages = DB.load("cages");   // shared database (store.js)

  let inpatientsData = DB.load("inpatients");   // shared database (store.js)

  // DOM Elements
  const cagesGrid = document.getElementById("cagesGrid");

  // 4. RENDER THE 12 CAGES (colour-coded cards: cages only, no patient table)
  function renderCagesGrid() {
    DB.save("cages", wardCages); DB.save("inpatients", inpatientsData);   // keep the shared database in sync
    cagesGrid.innerHTML = "";

    const counts = { AVAILABLE: 0, OCCUPIED: 0, ISOLATION: 0, RESERVED: 0, CLEANING: 0 };

    wardCages.forEach(cage => {
      const patient = inpatientsData.find(p => p.id === cage.patientId);

      let styleClass = "cage-style-available";
      let statusLabel = "Available";
      let petTitle = "Available";
      let speciesSub = "Clean & Ready";
      let conditionFooter = "Ready for Admission";
      let key = "AVAILABLE";

      if (cage.status === "OCCUPIED" && patient) {
        styleClass = "cage-style-occupied"; statusLabel = "Occupied"; key = "OCCUPIED";
        petTitle = patient.pet; speciesSub = patient.species; conditionFooter = patient.diagnosis;
      } else if (cage.status === "ISOLATION" && patient) {
        styleClass = "cage-style-isolation"; statusLabel = "Isolation"; key = "ISOLATION";
        petTitle = patient.pet; speciesSub = patient.species; conditionFooter = `⚠️ ${patient.diagnosis}`;
      } else if (cage.status === "RESERVED") {
        styleClass = "cage-style-reserved"; statusLabel = "Reserved"; key = "RESERVED";
        petTitle = "Reserved"; speciesSub = "Pre-Op / Booking"; conditionFooter = "Holding Slot";
      } else if (cage.status === "CLEANING") {
        styleClass = "cage-style-cleaning"; statusLabel = "Cleaning"; key = "CLEANING";
        petTitle = "Sanitizing"; speciesSub = "Disinfection Cycle"; conditionFooter = "Under Maintenance";
      }
      counts[key]++;

      const cageEl = document.createElement("div");
      cageEl.className = `cage-box ${styleClass}`;
      cageEl.setAttribute("data-cagenum", cage.cageNum);
      cageEl.innerHTML = `
        <div class="cage-top-bar">
          <span class="cage-num-title">CAGE ${cage.cageNum}</span>
          <span class="cage-status-tag">${statusLabel}</span>
        </div>
        <div class="cage-patient-body">
          <span class="cage-patient-name">${petTitle}</span>
          <span class="cage-patient-species">${speciesSub}</span>
        </div>
        <div class="cage-condition-footer" title="${conditionFooter}">${conditionFooter}</div>
      `;

      cageEl.addEventListener("click", () => {
        if (patient) {
          openInpatientChart(patient.id);
        } else if (cage.status === "CLEANING") {
          if (confirm(`Cage ${cage.cageNum} is currently sanitizing. Mark as AVAILABLE now?`)) {
            cage.status = "AVAILABLE";
            renderCagesGrid();
            notify("success", `Cage ${cage.cageNum} is now AVAILABLE.`, "Cage Ready", "fa-circle-check");
          }
        } else if (cage.status === "RESERVED") {
          if (confirm(`Cage ${cage.cageNum} is RESERVED. Free up to AVAILABLE?`)) {
            cage.status = "AVAILABLE";
            renderCagesGrid();
            notify("success", `Cage ${cage.cageNum} reservation released. It is now AVAILABLE.`, "Cage Ready", "fa-circle-check");
          }
        } else {
          openAdmitModal(cage.cageNum);
        }
      });

      cagesGrid.appendChild(cageEl);
    });

    document.getElementById("countAvail").textContent = counts.AVAILABLE;
    document.getElementById("countOcc").textContent = counts.OCCUPIED;
    document.getElementById("countIso").textContent = counts.ISOLATION;
    document.getElementById("countRes").textContent = counts.RESERVED;
    document.getElementById("countClean").textContent = counts.CLEANING;
  }

  // Kept so older code paths (admit / transfer / discharge) can still refresh the page
  function renderInpatientTable() { renderCagesGrid(); }

  // 6. ACTION 1: ADMIT NEW PATIENT MODAL
  const admitModal = document.getElementById("admitModal");
  const openAdmitModalBtn = document.getElementById("openAdmitModalBtn");
  const closeAdmitModal = document.getElementById("closeAdmitModal");
  const cancelAdmitBtn = document.getElementById("cancelAdmitBtn");
  const admitForm = document.getElementById("admitForm");
  const admitCageSelect = document.getElementById("admitCageSelect");

  function openAdmitModal(preselectedCage = null) {
    admitForm.reset();
    admitCageSelect.innerHTML = "";

    const _n = new Date(); const nowIso = DB.today() + "T" + String(_n.getHours()).padStart(2, "0") + ":" + String(_n.getMinutes()).padStart(2, "0");
    document.getElementById("admitDateTime").value = nowIso;

    // Populate with currently available cages
    const availableCages = wardCages.filter(c => c.status === "AVAILABLE" || c.cageNum === preselectedCage);
    if (availableCages.length === 0) {
      notify("warning", "All ward cages are currently occupied or under maintenance!");
      return;
    }

    availableCages.forEach(c => {
      const opt = document.createElement("option");
      opt.value = c.cageNum;
      opt.textContent = `Cage ${c.cageNum}`;
      if (preselectedCage && c.cageNum === preselectedCage) opt.selected = true;
      admitCageSelect.appendChild(opt);
    });

    admitModal.classList.add("active");
  }

  openAdmitModalBtn.addEventListener("click", () => openAdmitModal());
  closeAdmitModal.addEventListener("click", () => admitModal.classList.remove("active"));
  cancelAdmitBtn.addEventListener("click", () => admitModal.classList.remove("active"));

  admitForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const cageNum = admitCageSelect.value;
    const wardType = document.getElementById("admitWardType").value;
    const pet = document.getElementById("admitPet").value.trim();
    const species = document.getElementById("admitSpecies").value.trim();
    const owner = document.getElementById("admitOwner").value.trim();
    const contact = document.getElementById("admitContact").value.trim();
    const admitDate = document.getElementById("admitDateTime").value.replace("T", " ");
    const vet = document.getElementById("admitVet").value;
    const diagnosis = document.getElementById("admitDiagnosis").value.trim();
    const treatment = document.getElementById("admitTreatment").value.trim();

    const maxNum = inpatientsData.reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, ""), 10) || 0), 0);
    const newId = `INP-${String(maxNum + 1).padStart(3, "0")}`;
    DB.audit("Admitted inpatient", `${pet} admitted to Cage ${cageNum} (${diagnosis})`, "Confined Patients");

    const newInpatient = {
      id: newId,
      pet,
      species,
      owner,
      contact,
      admitDate,
      cageNum,
      wardType,
      diagnosis,
      vet,
      treatment,
      vitalsLog: [],
      medsLog: [],
      progressNotes: []
    };

    inpatientsData.unshift(newInpatient);

    // Update Cage in Grid
    const targetCage = wardCages.find(c => c.cageNum === cageNum);
    if (targetCage) {
      targetCage.status = wardType;
      targetCage.patientId = newId;
    }

    admitModal.classList.remove("active");
    renderCagesGrid();
    renderInpatientTable();
    notify("success", `Patient "${pet}" successfully admitted to Cage ${cageNum}!`);
  });

  // 7. ACTION 2: 360° INPATIENT CLINICAL CHART MODAL
  const chartModal = document.getElementById("inpatientChartModal");
  const closeChartModal = document.getElementById("closeChartModal");
  const closeChartBottomBtn = document.getElementById("closeChartBottomBtn");

  let activeChartPatient = null;

  // Tab switching inside Inpatient Chart
  document.querySelectorAll(".ip-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".ip-tab").forEach(t => t.classList.remove("active"));
      document.querySelectorAll(".ip-tab-pane").forEach(p => p.classList.remove("active"));
      tab.classList.add("active");
      const target = document.getElementById(tab.getAttribute("data-tab"));
      if (target) target.classList.add("active");
    });
  });

  function openInpatientChart(patientId) {
    const p = inpatientsData.find(item => item.id === patientId);
    if (!p) return;
    activeChartPatient = p;

    document.getElementById("chartPetName").textContent = p.pet;
    document.getElementById("chartSubDetails").textContent = `${p.species} • Owner: ${p.owner} (${p.contact})`;
    document.getElementById("chartCagePill").textContent = `Cage ${p.cageNum} (${p.wardType})`;
    document.getElementById("chartAdmitDate").textContent = p.admitDate.split(" ")[0];
    document.getElementById("chartVetShort").textContent = p.vet.split(" ")[1] || "Vet";

    document.getElementById("chartDiagnosis").textContent = p.diagnosis;
    document.getElementById("chartAttendingVet").textContent = p.vet;
    document.getElementById("chartCageFull").textContent = `CAGE ${p.cageNum} (${p.wardType})`;
    document.getElementById("chartAdmitFull").textContent = p.admitDate;
    document.getElementById("chartTreatmentText").textContent = p.treatment;

    // Render Vitals Tab
    renderChartVitals(p);

    // Render Meds Tab
    renderChartMeds(p);

    // Render Notes Tab
    renderChartNotes(p);

    // Reset to Tab 1
    document.querySelectorAll(".ip-tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".ip-tab-pane").forEach(pane => pane.classList.remove("active"));
    document.querySelector('.ip-tab[data-tab="tab-ip-overview"]').classList.add("active");
    document.getElementById("tab-ip-overview").classList.add("active");

    chartModal.classList.add("active");
  }

  function renderChartVitals(p) {
    const tbody = document.getElementById("chartVitalsTableBody");
    tbody.innerHTML = "";
    document.getElementById("vitalsCount").textContent = p.vitalsLog.length;

    if (p.vitalsLog.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#64748b; padding:12px;">No vitals recorded yet.</td></tr>`;
      return;
    }

    p.vitalsLog.forEach(v => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td class="bold">${v.time}</td>
        <td><strong style="color:#0284c7;">${v.temp} °C</strong></td>
        <td>${v.hr} bpm</td>
        <td>${v.rr} cpm</td>
        <td>${v.weight} kg</td>
        <td>${v.crt}</td>
        <td>${v.staff}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  function renderChartMeds(p) {
    const tbody = document.getElementById("chartMedsTableBody");
    tbody.innerHTML = "";
    document.getElementById("medsCount").textContent = p.medsLog.length;

    if (p.medsLog.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#64748b; padding:12px;">No medication administrations logged.</td></tr>`;
      return;
    }

    p.medsLog.forEach(m => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td class="bold">${m.time}</td>
        <td class="bold" style="color:#08244d;">${m.name}</td>
        <td><span class="pill-category cat-med">${m.dose}</span></td>
        <td><strong>${m.staff}</strong></td>
        <td class="sub-text">${m.remarks || "--"}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  function renderChartNotes(p) {
    const container = document.getElementById("chartNotesList");
    container.innerHTML = "";
    document.getElementById("notesCount").textContent = p.progressNotes.length;

    if (p.progressNotes.length === 0) {
      container.innerHTML = `<p style="text-align:center; color:#64748b; font-size:12px; padding:12px;">No veterinary progress notes entered.</p>`;
      return;
    }

    p.progressNotes.forEach(n => {
      const box = document.createElement("div");
      box.className = "treatment-notes-box";
      box.innerHTML = `
        <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
          <strong style="color:#08244d; font-size:12.5px;"><i class="fa-solid fa-user-doctor"></i> ${n.vet}</strong>
          <span class="sub-text bold">${n.time}</span>
        </div>
        <p style="font-size:12px; color:#334155; line-height:1.4;">${n.note}</p>
      `;
      container.appendChild(box);
    });
  }

  closeChartModal.addEventListener("click", () => chartModal.classList.remove("active"));
  closeChartBottomBtn.addEventListener("click", () => chartModal.classList.remove("active"));

  // 8. QUICK VITALS MODAL
  const vitalsModal = document.getElementById("recordVitalsModal");
  const closeVitalsModal = document.getElementById("closeVitalsModal");
  const cancelVitalsBtn = document.getElementById("cancelVitalsBtn");
  const vitalsForm = document.getElementById("recordVitalsForm");

  function openVitalsModal(patientId) {
    vitalsForm.reset();
    document.getElementById("vitalsPatientId").value = patientId;
    document.getElementById("vitStaff").value = session.name;
    vitalsModal.classList.add("active");
  }

  closeVitalsModal.addEventListener("click", () => vitalsModal.classList.remove("active"));
  cancelVitalsBtn.addEventListener("click", () => vitalsModal.classList.remove("active"));

  vitalsForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const pid = document.getElementById("vitalsPatientId").value;
    const p = inpatientsData.find(item => item.id === pid);
    if (!p) return;

    const nowStr = new Date().toISOString().slice(0, 16).replace("T", " ");
    const newVital = {
      time: nowStr,
      temp: document.getElementById("vitTemp").value.trim(),
      hr: document.getElementById("vitHr").value.trim(),
      rr: document.getElementById("vitRr").value.trim(),
      weight: document.getElementById("vitWeight").value.trim() || "--",
      crt: document.getElementById("vitCrt").value.trim() || "Pink, refill under 2 seconds",
      staff: document.getElementById("vitStaff").value.trim()
    };

    p.vitalsLog.unshift(newVital);
    vitalsModal.classList.remove("active");

    if (activeChartPatient && activeChartPatient.id === pid) {
      renderChartVitals(p);
    }
    notify("success", `Vital signs recorded successfully for ${p.pet}!`);
  });

  document.getElementById("btnQuickAddVitals").addEventListener("click", () => {
    if (activeChartPatient) openVitalsModal(activeChartPatient.id);
  });

  // 9. QUICK MEDICATION LOG MODAL
  const medModal = document.getElementById("recordMedModal");
  const closeMedModal = document.getElementById("closeMedModal");
  const cancelMedBtn = document.getElementById("cancelMedBtn");
  const medForm = document.getElementById("recordMedForm");

  function openMedModal(patientId) {
    medForm.reset();
    document.getElementById("medPatientId").value = patientId;
    document.getElementById("medStaff").value = session.name;
    medModal.classList.add("active");
  }

  closeMedModal.addEventListener("click", () => medModal.classList.remove("active"));
  cancelMedBtn.addEventListener("click", () => medModal.classList.remove("active"));

  medForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const pid = document.getElementById("medPatientId").value;
    const p = inpatientsData.find(item => item.id === pid);
    if (!p) return;

    const nowStr = new Date().toISOString().slice(0, 16).replace("T", " ");
    const newMed = {
      time: nowStr,
      name: document.getElementById("medName").value.trim(),
      dose: document.getElementById("medRoute").value.trim(),
      staff: document.getElementById("medStaff").value.trim(),
      remarks: document.getElementById("medRemarks").value.trim()
    };

    p.medsLog.unshift(newMed);
    medModal.classList.remove("active");

    if (activeChartPatient && activeChartPatient.id === pid) {
      renderChartMeds(p);
    }
    notify("success", `Medication administration logged for ${p.pet}!`);
  });

  document.getElementById("btnQuickAddMed").addEventListener("click", () => {
    if (activeChartPatient) openMedModal(activeChartPatient.id);
  });

  // 10. QUICK PROGRESS NOTE MODAL
  const noteModal = document.getElementById("addNoteModal");
  const closeNoteModal = document.getElementById("closeNoteModal");
  const cancelNoteBtn = document.getElementById("cancelNoteBtn");
  const noteForm = document.getElementById("addNoteForm");

  function openNoteModal(patientId) {
    noteForm.reset();
    document.getElementById("notePatientId").value = patientId;
    document.getElementById("noteVet").value = session.name;
    noteModal.classList.add("active");
  }

  closeNoteModal.addEventListener("click", () => noteModal.classList.remove("active"));
  cancelNoteBtn.addEventListener("click", () => noteModal.classList.remove("active"));

  noteForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const pid = document.getElementById("notePatientId").value;
    const p = inpatientsData.find(item => item.id === pid);
    if (!p) return;

    const nowStr = new Date().toISOString().slice(0, 16).replace("T", " ");
    const newNote = {
      time: nowStr,
      vet: document.getElementById("noteVet").value.trim(),
      note: document.getElementById("noteContent").value.trim()
    };

    p.progressNotes.unshift(newNote);
    noteModal.classList.remove("active");

    if (activeChartPatient && activeChartPatient.id === pid) {
      renderChartNotes(p);
    }
    notify("success", `Clinical progress note added for ${p.pet}!`);
  });

  document.getElementById("btnQuickAddNote").addEventListener("click", () => {
    if (activeChartPatient) openNoteModal(activeChartPatient.id);
  });

  // 11. ACTION 3: TRANSFER CAGE MODAL
  const transferModal = document.getElementById("transferCageModal");
  const closeTransferModal = document.getElementById("closeTransferModal");
  const cancelTransferBtn = document.getElementById("cancelTransferBtn");
  const transferForm = document.getElementById("transferCageForm");
  const transferNewCageSelect = document.getElementById("transferNewCageSelect");

  function openTransferModal(patientId) {
    transferForm.reset();
    transferNewCageSelect.innerHTML = "";
    const p = inpatientsData.find(item => item.id === patientId);
    if (!p) return;

    document.getElementById("transferPatientId").value = p.id;
    document.getElementById("transferCurrentInfo").value = `${p.pet} (Currently in Cage ${p.cageNum})`;

    // Populate Available cages
    const availableCages = wardCages.filter(c => c.status === "AVAILABLE");
    if (availableCages.length === 0) {
      notify("warning", "No available cages to transfer to!");
      return;
    }

    availableCages.forEach(c => {
      const opt = document.createElement("option");
      opt.value = c.cageNum;
      opt.textContent = `Cage ${c.cageNum}`;
      transferNewCageSelect.appendChild(opt);
    });

    transferModal.classList.add("active");
  }

  closeTransferModal.addEventListener("click", () => transferModal.classList.remove("active"));
  cancelTransferBtn.addEventListener("click", () => transferModal.classList.remove("active"));

  transferForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const pid = document.getElementById("transferPatientId").value;
    const newCageNum = transferNewCageSelect.value;
    const newWardType = document.getElementById("transferWardType").value;
    const reason = document.getElementById("transferReason").value.trim();

    const p = inpatientsData.find(item => item.id === pid);
    if (!p) return;

    const oldCageNum = p.cageNum;

    // 1. Mark Old Cage as UNDER CLEANING
    const oldCage = wardCages.find(c => c.cageNum === oldCageNum);
    if (oldCage) {
      oldCage.status = "CLEANING";
      oldCage.patientId = null;
    }

    // 2. Mark New Cage as OCCUPIED / ISOLATION
    const newCage = wardCages.find(c => c.cageNum === newCageNum);
    if (newCage) {
      newCage.status = newWardType;
      newCage.patientId = p.id;
    }

    // 3. Update Patient record
    p.cageNum = newCageNum;
    p.wardType = newWardType;

    // Add note of transfer
    p.progressNotes.unshift({
      time: new Date().toISOString().slice(0, 16).replace("T", " "),
      vet: session.name,
      note: `Transferred from Cage ${oldCageNum} to Cage ${newCageNum}. Reason: ${reason}. Old Cage marked for sanitizing.`
    });

    transferModal.classList.remove("active");
    renderCagesGrid();
    renderInpatientTable();
    notify("success", `Patient "${p.pet}" transferred to Cage ${newCageNum}. Cage ${oldCageNum} is now Under Cleaning.`);
  });

  // 12. ACTION 4: PROPER DISCHARGE PATIENT MODAL
  const dischargeModal = document.getElementById("dischargeModal");
  const closeDischargeModal = document.getElementById("closeDischargeModal");
  const cancelDischargeBtn = document.getElementById("cancelDischargeBtn");
  const dischargeForm = document.getElementById("dischargeForm");

  function openDischargeModal(patientId) {
    dischargeForm.reset();
    const p = inpatientsData.find(item => item.id === patientId);
    if (!p) return;

    document.getElementById("dischargePatientId").value = p.id;
    document.getElementById("dischargePetInfo").value = `${p.pet} (Owner: ${p.owner}) • Cage ${p.cageNum}`;
    document.getElementById("dischargeDateTime").value = new Date().toISOString().slice(0, 16);
    document.getElementById("dischargeFinalDiag").value = p.diagnosis;

    dischargeModal.classList.add("active");
  }

  closeDischargeModal.addEventListener("click", () => dischargeModal.classList.remove("active"));
  cancelDischargeBtn.addEventListener("click", () => dischargeModal.classList.remove("active"));

  dischargeForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const pid = document.getElementById("dischargePatientId").value;
    const p = inpatientsData.find(item => item.id === pid);
    if (!p) return;

    const condition = document.getElementById("dischargeCondition").value;
    const finalDiag = document.getElementById("dischargeFinalDiag").value.trim();

    // 1. Mark Cage as UNDER CLEANING (Disinfection cycle)
    const cage = wardCages.find(c => c.cageNum === p.cageNum);
    if (cage) {
      cage.status = "CLEANING";
      cage.patientId = null;
    }

    // 2. Remove patient from active inpatient array
    inpatientsData = inpatientsData.filter(item => item.id !== pid);

    dischargeModal.classList.remove("active");
    if (chartModal.classList.contains("active")) chartModal.classList.remove("active");

    renderCagesGrid();
    renderInpatientTable();

    notify("success", `Patient "${p.pet}" has been officially DISCHARGED (${condition}).\nFinal Diagnosis: ${finalDiag}.\n\nCage ${p.cageNum} is now Under Cleaning & Sanitizing.`);
  });

  // Transfer / Discharge are done from inside the patient's file (click an occupied cage)
  document.getElementById("btnChartTransfer").addEventListener("click", () => {
    if (activeChartPatient) openTransferModal(activeChartPatient.id);
  });
  document.getElementById("btnChartDischarge").addEventListener("click", () => {
    if (activeChartPatient) openDischargeModal(activeChartPatient.id);
  });

  // Registered patient dropdown fills pet + owner details automatically
  UI.patientPicker({ anchor: "admitPet", fields: { name: "admitPet", speciesBreed: "admitSpecies", owner: "admitOwner", contact: "admitContact" } });

  // Initial Load
  renderCagesGrid();
  renderInpatientTable();

  // Opened from the Dashboard: confined.html#chart=INP-001 or #vitals=INP-001
  const hashMatch = location.hash.match(/(chart|vitals)=(INP-\d+)/);
  if (hashMatch && inpatientsData.find(x => x.id === hashMatch[2])) {
    if (hashMatch[1] === "chart") openInpatientChart(hashMatch[2]); else openVitalsModal(hashMatch[2]);
  }
});

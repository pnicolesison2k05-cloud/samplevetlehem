document.addEventListener("DOMContentLoaded", () => {
  const session = UI.initPage("consultations");
  if (!session) return;

  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);

  // 3. Central Consultations Dataset (with Draft, Completed, and Finalized statuses)
  let consultationsData = DB.load("consultations");   // shared database (store.js)

  // Registered patient dropdown: fills pet and owner details automatically
  let pickedPatientId = "";   // patient chosen from the dropdown
  UI.patientPicker({ anchor: "formPet", fields: { name: "formPet", speciesBreed: "formSpecies", owner: "formOwner" },
    onPick: function (pt) { pickedPatientId = pt ? pt.id : ""; } });

  // DOM Elements
  const tableBody = document.getElementById("consultationTableBody");
  const consultCounter = document.getElementById("consultCounter");
  const searchInput = document.getElementById("consultSearchInput");
  const dateFilter = document.getElementById("dateFilter");
  const customDateRangeBox = document.getElementById("customDateRangeBox");
  const customStartDate = document.getElementById("customStartDate");
  const customEndDate = document.getElementById("customEndDate");
  const statusFilter = document.getElementById("statusFilter");
  const vetFilter = document.getElementById("vetFilter");
  const clearBtn = document.getElementById("clearConsultFilterBtn");

  // Helper for Status Badge Class
  function getStatusBadgeClass(status) {
    switch (status) {
      case "Draft": return "st-draft";
      case "Completed": return "st-completed";
      case "Finalized": return "st-finalized";
      default: return "st-draft";
    }
  }

  // 4. DATE FILTER COMPARISON HELPER
  function matchesDatePeriod(itemDateStr, filterType) {
    if (filterType === "ALL") return true;

    const itemDate = new Date(itemDateStr);
    const curr = new Date();

    if (filterType === "TODAY") {
      return itemDateStr === todayStr;
    }

    if (filterType === "THIS_WEEK") {
      const firstDayOfWeek = new Date(curr);
      firstDayOfWeek.setDate(curr.getDate() - curr.getDay());
      firstDayOfWeek.setHours(0, 0, 0, 0);

      const lastDayOfWeek = new Date(firstDayOfWeek);
      lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);
      lastDayOfWeek.setHours(23, 59, 59, 999);

      return itemDate >= firstDayOfWeek && itemDate <= lastDayOfWeek;
    }

    if (filterType === "THIS_MONTH") {
      return itemDate.getFullYear() === curr.getFullYear() && itemDate.getMonth() === curr.getMonth();
    }

    if (filterType === "CUSTOM") {
      const s = customStartDate.value;
      const e = customEndDate.value;
      if (!s && !e) return true;
      if (s && !e) return itemDateStr >= s;
      if (!s && e) return itemDateStr <= e;
      return itemDateStr >= s && itemDateStr <= e;
    }

    return true;
  }

  // 5. RENDER TABLE WITH CONTINUOUS NUMBERING (1, 2, 3...)
  function renderTable() {
    DB.save("consultations", consultationsData);   // keep the shared database in sync
    tableBody.innerHTML = "";
    const q = searchInput.value.toLowerCase().trim();
    const selDate = dateFilter.value;
    const selStatus = statusFilter.value;
    const selVet = vetFilter.value;

    const filtered = consultationsData.filter(item => {
      const matchSearch = `${item.id} ${item.pet} ${item.owner} ${item.diagnosis} ${item.lab}`.toLowerCase().includes(q);
      const matchDate = matchesDatePeriod(item.date, selDate);
      const matchStatus = (selStatus === "ALL" || item.status === selStatus);
      const matchVet = (selVet === "ALL" || item.vet === selVet);
      return matchSearch && matchDate && matchStatus && matchVet;
    });

    consultCounter.textContent = filtered.length;

    if (filtered.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:24px; color:#64748b;">No matching consultation records found.</td></tr>`;
      return;
    }

    filtered.forEach((item, idx) => {
      const tr = document.createElement("tr");
      const badgeClass = getStatusBadgeClass(item.status);

      tr.innerHTML = `
        <td class="seq-num">${idx + 1}</td>
        <td>
          <div class="bold">${item.id}</div>
          <span class="sub-text">${item.date}</span>
        </td>
        <td>
          <strong class="pet-title">${item.pet}</strong><br>
          <span class="sub-text">${item.species} • Owner: ${item.owner}</span>
        </td>
        <td>
          <div class="bold" style="color:#08244d;">${item.diagnosis}</div>
          <span class="sub-text">Prognosis: <strong style="color:#16a34a;">${item.prognosis}</strong></span>
        </td>
        <td><span class="pill-blue-tag">${item.lab}</span></td>
        <td class="bold" style="font-size:11.5px; color:#08244d;">${item.vet}</td>
        <td><span class="status-badge ${badgeClass}">${item.status}</span></td>
        <td style="text-align: center;">
          <div class="boxed-actions-group">
            <button class="btn-box-action btn-box-view" data-id="${item.id}" title="Read-only View Case File">View</button>
            <button class="btn-box-action btn-box-edit" data-id="${item.id}" title="Edit Consultation Details">Edit</button>
          </div>
        </td>
      `;

      tableBody.appendChild(tr);
    });

    attachButtonEvents();
  }

  // Filter Listeners
  searchInput.addEventListener("input", renderTable);
  statusFilter.addEventListener("change", renderTable);
  vetFilter.addEventListener("change", renderTable);

  dateFilter.addEventListener("change", () => {
    if (dateFilter.value === "CUSTOM") {
      customDateRangeBox.style.display = "flex";
    } else {
      customDateRangeBox.style.display = "none";
    }
    renderTable();
  });

  customStartDate.addEventListener("change", renderTable);
  customEndDate.addEventListener("change", renderTable);

  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    dateFilter.value = "ALL";
    customDateRangeBox.style.display = "none";
    customStartDate.value = "";
    customEndDate.value = "";
    statusFilter.value = "ALL";
    vetFilter.value = "ALL";
    renderTable();
  });

  // 6. ACTION 1: READ-ONLY VIEW MODAL (Does not enter edit mode)
  const viewModal = document.getElementById("viewConsultModal");
  const closeViewModal = document.getElementById("closeViewModal");
  const closeViewBottomBtn = document.getElementById("closeViewBottomBtn");

  function openViewModal(id) {
    const item = consultationsData.find(c => c.id === id);
    if (!item) return;

    document.getElementById("viewCaseId").textContent = item.id;
    document.getElementById("viewPatientHeader").textContent = `${item.pet} • ${item.species} | Owner: ${item.owner}`;
    
    const badge = document.getElementById("viewStatusBadge");
    badge.textContent = item.status;
    badge.className = `status-badge ${getStatusBadgeClass(item.status)}`;

    document.getElementById("viewDate").textContent = item.date;
    document.getElementById("viewVetShort").textContent = item.vet.split(" ")[1] || "Vet";

    document.getElementById("viewWeight").textContent = item.weight || "--";
    document.getElementById("viewTemp").textContent = item.temp || "--";
    document.getElementById("viewHr").textContent = item.hr || "--";
    document.getElementById("viewComplaint").textContent = item.complaint || "--";

    document.getElementById("viewDiagnosis").textContent = item.diagnosis;
    document.getElementById("viewPrognosis").textContent = item.prognosis;
    document.getElementById("viewVet").textContent = item.vet;

    const labsBox = document.getElementById("viewLabsContainer");
    labsBox.innerHTML = `<span class="pill-blue-tag">${item.lab}</span>`;

    document.getElementById("viewTreatmentNotes").textContent = item.treatment || "--";

    viewModal.classList.add("active");
  }

  closeViewModal.addEventListener("click", () => viewModal.classList.remove("active"));
  closeViewBottomBtn.addEventListener("click", () => viewModal.classList.remove("active"));

  // 7. ACTION 2: ADD / EDIT MODAL (WITH 2 TABS & DRAG-DOWN LAB TEST)
  const addEditModal = document.getElementById("addEditConsultModal");
  const closeAddEditModal = document.getElementById("closeAddEditModal");
  const cancelAddEditBtn = document.getElementById("cancelAddEditBtn");
  const consultForm = document.getElementById("consultForm");
  const modalFormTitle = document.getElementById("modalFormTitle");
  const formMode = document.getElementById("formMode");
  const formCaseId = document.getElementById("formCaseId");

  // Tab switching inside Add/Edit modal
  document.querySelectorAll(".c-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".c-tab").forEach(t => t.classList.remove("active"));
      document.querySelectorAll(".consult-tab-pane").forEach(p => p.classList.remove("active"));
      tab.classList.add("active");
      const targetPane = document.getElementById(tab.getAttribute("data-tab"));
      if (targetPane) targetPane.classList.add("active");
    });
  });

  function resetFormTabs() {
    document.querySelectorAll(".c-tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".consult-tab-pane").forEach(p => p.classList.remove("active"));
    document.querySelector('.c-tab[data-tab="tab-vitals"]').classList.add("active");
    document.getElementById("tab-vitals").classList.add("active");
  }

  function openAddModal() {
    consultForm.reset();
    formMode.value = "ADD";
    formCaseId.value = "";
    document.getElementById("formDate").value = todayStr;
    document.getElementById("formStatus").value = "Completed";
    modalFormTitle.innerHTML = '<i class="fa-solid fa-notes-medical"></i> Add New Consultation';
    resetFormTabs();
    addEditModal.classList.add("active");
  }

  function openEditModal(id) {
    const item = consultationsData.find(c => c.id === id);
    if (!item) return;

    consultForm.reset();
    formMode.value = "EDIT";
    formCaseId.value = item.id;
    modalFormTitle.innerHTML = `<i class="fa-solid fa-pen-to-square"></i> Edit Consultation (${item.id})`;

    // Tab 1 Vitals
    document.getElementById("formPet").value = item.pet;
    document.getElementById("formSpecies").value = item.species;
    document.getElementById("formOwner").value = item.owner;
    document.getElementById("formDate").value = item.date;
    document.getElementById("formWeight").value = item.weight || "";
    document.getElementById("formTemp").value = item.temp || "";
    document.getElementById("formHr").value = item.hr || "";
    document.getElementById("formComplaint").value = item.complaint || "";

    // Tab 2 Diagnosis, Labs & Treatment
    document.getElementById("formDiagnosis").value = item.diagnosis;
    document.getElementById("formPrognosis").value = item.prognosis;
    document.getElementById("formLabSelect").value = item.lab;
    document.getElementById("formVet").value = item.vet;
    document.getElementById("formStatus").value = item.status;
    document.getElementById("formTreatment").value = item.treatment;

    resetFormTabs();
    addEditModal.classList.add("active");
  }

  document.getElementById("openAddConsultBtn").addEventListener("click", openAddModal);
  closeAddEditModal.addEventListener("click", () => addEditModal.classList.remove("active"));
  cancelAddEditBtn.addEventListener("click", () => addEditModal.classList.remove("active"));

  consultForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const mode = formMode.value;
    const currentId = formCaseId.value;

    const petVal = document.getElementById("formPet").value.trim();
    const speciesVal = document.getElementById("formSpecies").value.trim();
    const ownerVal = document.getElementById("formOwner").value.trim();
    const dateVal = document.getElementById("formDate").value;
    const weightVal = document.getElementById("formWeight").value.trim() || "--";
    const tempVal = document.getElementById("formTemp").value.trim() || "--";
    const hrVal = document.getElementById("formHr").value.trim() || "--";
    const complaintVal = document.getElementById("formComplaint").value.trim();

    const diagVal = document.getElementById("formDiagnosis").value.trim();
    const progVal = document.getElementById("formPrognosis").value;
    const labVal = document.getElementById("formLabSelect").value;
    const vetVal = document.getElementById("formVet").value;
    const statusVal = document.getElementById("formStatus").value;
    const treatVal = document.getElementById("formTreatment").value.trim();

    // Link to the patient (by ID) and to the patient's open Visit
    const existing = mode === "EDIT" ? consultationsData.find(x => x.id === currentId) : null;
    const pt = pickedPatientId ? DB.patients.get(pickedPatientId)
      : (existing && existing.patientId ? DB.patients.get(existing.patientId) : DB.patients.match(petVal, ownerVal));
    const pid = pt ? pt.id : "";
    let visit = (existing && existing.visitId) ? DB.visits.get(existing.visitId) : DB.visits.openFor(pid);
    if (!visit) visit = DB.visits.start({ patientId: pid, pet: petVal, owner: ownerVal, reason: complaintVal, vet: vetVal, type: "WALK-IN", status: "WITH VET" });
    let savedCase = null;

    if (mode === "ADD") {
      const nextNum = consultationsData.length + 1;
      const newId = `CAS-${String(nextNum).padStart(3, "0")}`;

      const newRecord = {
        id: newId,
        date: dateVal,
        patientId: pid,
        visitId: visit.id,
        pet: petVal,
        species: speciesVal,
        owner: ownerVal,
        weight: weightVal,
        temp: tempVal,
        hr: hrVal,
        complaint: complaintVal,
        diagnosis: diagVal,
        prognosis: progVal,
        lab: labVal,
        vet: vetVal,
        status: statusVal,
        treatment: treatVal
      };

      consultationsData.unshift(newRecord);
      savedCase = newRecord;
      DB.audit("Recorded consultation", `Case ${newId}`, "Consultations");
      notify("success", `Consultation Case ${newId} recorded successfully!`);
    } else {
      const item = consultationsData.find(c => c.id === currentId);
      if (item) {
        item.pet = petVal;
        item.species = speciesVal;
        item.owner = ownerVal;
        item.date = dateVal;
        item.weight = weightVal;
        item.temp = tempVal;
        item.hr = hrVal;
        item.complaint = complaintVal;
        item.diagnosis = diagVal;
        item.prognosis = progVal;
        item.lab = labVal;
        item.vet = vetVal;
        item.status = statusVal;
        item.treatment = treatVal;
        item.patientId = pid;
        item.visitId = visit.id;
        savedCase = item;
        DB.audit("Edited consultation", `Case ${item.id} updated`, "Consultations");
        notify("success", `Consultation Case ${item.id} updated successfully!`);
      }
    }

    // Visit follows the consultation; the patient's medical history updates by itself
    if (savedCase) {
      DB.visits.attachConsultation(visit.id, savedCase.id);
      DB.visits.setStatus(visit.id, savedCase.status === "Draft" ? "WITH VET" : "DONE");
      const clock = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
      DB.records.logTimeline(pid, {
        type: "CONSULTATION", caseId: savedCase.id, date: savedCase.date + " " + clock, vet: savedCase.vet,
        title: savedCase.diagnosis || savedCase.complaint || "Consultation",
        details: "Complaint: " + (savedCase.complaint || "--") + ". Treatment: " + (savedCase.treatment || "--"),
        icon: "fa-stethoscope", dotClass: "dot-consult"
      }, { lastVisit: savedCase.date, currentCondition: savedCase.diagnosis || "Under evaluation" });
    }

    addEditModal.classList.remove("active");
    renderTable();
  });

  // Attach button click events
  function attachButtonEvents() {
    document.querySelectorAll(".btn-box-view").forEach(btn => {
      btn.onclick = () => openViewModal(btn.getAttribute("data-id"));
    });
    document.querySelectorAll(".btn-box-edit").forEach(btn => {
      btn.onclick = () => openEditModal(btn.getAttribute("data-id"));
    });
  }

  // Initial Render
  renderTable();
});
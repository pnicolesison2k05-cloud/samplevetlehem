document.addEventListener("DOMContentLoaded", () => {
  const session = UI.initPage("appointments");
  if (!session) return;

  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);

  // 3. Central In-Memory Appointments State
  let appointmentsData = DB.load("appointments");   // shared database (store.js)

  // Registered patient dropdown: fills pet and owner details automatically
  let pickedPatientId = "";   // patient chosen from the dropdown (saved as patientId, not just the name)
  UI.patientPicker({ anchor: "formPet", fields: { name: "formPet", speciesBreed: "formSpecies", owner: "formOwner", contact: "formContact" },
    onPick: function (pt) { pickedPatientId = pt ? pt.id : ""; } });

  // DOM Elements
  const tableBody = document.getElementById("appointmentTableBody");
  const apptCounter = document.getElementById("apptCounter");
  const countAll = document.getElementById("countAll");
  const countSched = document.getElementById("countSched");
  const countWalk = document.getElementById("countWalk");
  const searchInput = document.getElementById("appointmentSearchInput");
  const statusFilter = document.getElementById("statusFilter");
  const vetFilter = document.getElementById("vetFilter");
  const clearFilterBtn = document.getElementById("clearApptFilterBtn");

  let activeCategoryType = "ALL"; // ALL, SCHEDULED, WALK-IN

  // Helper for Status Badge Styling
  function getStatusBadgeClass(status) {
    switch (status) {
      case "SCHEDULED": return "st-scheduled";
      case "CONFIRMED": return "st-confirmed";
      case "CHECKED-IN": return "st-checkedin";
      case "IN CONSULTATION": return "st-inconsult";
      case "COMPLETED": return "st-completed";
      case "CANCELLED": return "st-cancelled";
      case "NO SHOW": return "st-noshow";
      default: return "st-scheduled";
    }
  }

  // 4. COLLISION / DOUBLE-BOOKING CHECKER
  function isSlotOccupied(date, time, vet, excludeId = null) {
    return appointmentsData.some(appt => {
      if (excludeId && appt.id === excludeId) return false;
      if (appt.status === "CANCELLED") return false; // Cancelled slots are freed up
      return appt.date === date && appt.time === time && appt.vet === vet;
    });
  }

  // 5. RENDER APPOINTMENTS TABLE WITH CONTINUOUS NUMBERING
  function renderTable() {
    DB.save("appointments", appointmentsData);   // keep the shared database in sync
    tableBody.innerHTML = "";
    const q = searchInput.value.toLowerCase().trim();
    const selStatus = statusFilter.value;
    const selVet = vetFilter.value;

    let filtered = appointmentsData.filter(appt => {
      const matchType = activeCategoryType === "ALL" || appt.type === activeCategoryType;
      const matchStatus = selStatus === "ALL" || appt.status === selStatus;
      const matchVet = selVet === "ALL" || appt.vet === selVet;
      const fullSearch = `${appt.id} ${appt.pet} ${appt.owner} ${appt.contact} ${appt.vet} ${appt.reason}`.toLowerCase();
      const matchSearch = fullSearch.includes(q);
      return matchType && matchStatus && matchVet && matchSearch;
    });

    // Update Counts
    const schedTotal = appointmentsData.filter(a => a.type === "SCHEDULED").length;
    const walkTotal = appointmentsData.filter(a => a.type === "WALK-IN").length;
    countAll.textContent = appointmentsData.length;
    countSched.textContent = schedTotal;
    countWalk.textContent = walkTotal;
    apptCounter.textContent = filtered.length;

    if (filtered.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding: 24px; color:#64748b;">No matching appointments found.</td></tr>`;
      return;
    }

    filtered.forEach((appt, idx) => {
      const tr = document.createElement("tr");
      if (appt.status === "CANCELLED") tr.classList.add("row-cancelled");

      const badgeClass = getStatusBadgeClass(appt.status);
      const isSched = appt.type === "SCHEDULED";
      const typeTag = `<span class="visit-type-tag ${isSched ? 'type-scheduled' : 'type-walkin'}">${appt.type}</span>`;

      tr.innerHTML = `
        <td class="seq-num">${idx + 1}</td>
        <td>
          <div class="bold">${appt.id}</div>
          ${typeTag}
        </td>
        <td>
          <div class="bold">${appt.pet}</div>
          <span class="sub-text">${appt.species}</span>
        </td>
        <td>
          ${appt.owner}<br>
          <span class="sub-text">${appt.contact}</span>
        </td>
        <td>
          <span class="bold">${appt.date}</span><br>
          <span class="sub-text" style="color:#0284c7; font-weight:700;">${appt.time}</span>
        </td>
        <td class="bold" style="font-size:11.5px; color:#08244d;">${appt.vet}</td>
        <td>${appt.reason}</td>
        <td><span class="status-badge ${badgeClass}">${appt.status}</span></td>
        <td style="text-align: center;">
          <div class="boxed-actions-group">
            <button class="btn-box-action btn-box-view" data-id="${appt.id}" title="View Complete Details">View</button>
            <button class="btn-box-action btn-box-edit" data-id="${appt.id}" title="Edit Appointment Details & Status">Edit</button>
            <button class="btn-box-action btn-box-resched" data-id="${appt.id}" title="Change Date/Time">Reschedule</button>
            ${
              appt.status !== "CANCELLED"
                ? `<button class="btn-box-action btn-box-cancel" data-id="${appt.id}" title="Cancel Appointment">Cancel</button>`
                : `<span style="font-size:10px; color:#991b1b; font-weight:700;">CANCELLED</span>`
            }
          </div>
        </td>
      `;

      tableBody.appendChild(tr);
    });

    attachActionEvents();
  }

  // 6. CATEGORY TAB SWITCHER
  document.querySelectorAll(".cat-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".cat-tab").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      activeCategoryType = tab.getAttribute("data-type");
      renderTable();
    });
  });

  // Filter Listeners
  searchInput.addEventListener("input", renderTable);
  statusFilter.addEventListener("change", renderTable);
  vetFilter.addEventListener("change", renderTable);
  clearFilterBtn.addEventListener("click", () => {
    searchInput.value = "";
    statusFilter.value = "ALL";
    vetFilter.value = "ALL";
    renderTable();
  });

  // 7. VIEW MODE SWITCHER: LIST VIEW vs CALENDAR VIEW
  const btnShowList = document.getElementById("btnShowList");
  const btnShowCalendar = document.getElementById("btnShowCalendar");
  const listViewContainer = document.getElementById("listViewContainer");
  const calendarViewContainer = document.getElementById("calendarViewContainer");

  btnShowList.addEventListener("click", () => {
    btnShowList.classList.add("active");
    btnShowCalendar.classList.remove("active");
    listViewContainer.style.display = "block";
    calendarViewContainer.style.display = "none";
  });

  btnShowCalendar.addEventListener("click", () => {
    btnShowCalendar.classList.add("active");
    btnShowList.classList.remove("active");
    listViewContainer.style.display = "none";
    calendarViewContainer.style.display = "block";
    renderCalendar();
  });

  // 8. ACTION 1: VIEW DETAILS MODAL
  const viewDetailsModal = document.getElementById("viewDetailsModal");
  const closeViewModal = document.getElementById("closeViewModal");
  const closeViewBottomBtn = document.getElementById("closeViewBottomBtn");

  function openViewModal(id) {
    const item = appointmentsData.find(a => a.id === id);
    if (!item) return;

    document.getElementById("viewPetName").textContent = item.pet;
    document.getElementById("viewSpeciesBreed").textContent = item.species;
    document.getElementById("viewRefId").textContent = item.id;

    const badge = document.getElementById("viewStatusBadge");
    badge.textContent = item.status;
    badge.className = `status-badge ${getStatusBadgeClass(item.status)}`;

    document.getElementById("viewOwner").textContent = item.owner;
    document.getElementById("viewContact").textContent = item.contact;
    document.getElementById("viewType").textContent = item.type;
    document.getElementById("viewDateTime").textContent = `${item.date} @ ${item.time}`;
    document.getElementById("viewVet").textContent = item.vet;
    document.getElementById("viewReason").textContent = item.reason;

    viewDetailsModal.classList.add("active");
  }

  closeViewModal.addEventListener("click", () => viewDetailsModal.classList.remove("active"));
  closeViewBottomBtn.addEventListener("click", () => viewDetailsModal.classList.remove("active"));

  // 9. ACTION 2: ADD & EDIT MODAL (WITH CONFLICT PREVENTION)
  const addEditModal = document.getElementById("addEditModal");
  const closeAddEditModal = document.getElementById("closeAddEditModal");
  const cancelAddEditBtn = document.getElementById("cancelAddEditBtn");
  const apptForm = document.getElementById("apptForm");
  const modalApptTitle = document.getElementById("modalApptTitle");
  const formMode = document.getElementById("formMode");
  const formApptId = document.getElementById("formApptId");
  const conflictBanner = document.getElementById("conflictAlertBanner");

  function openAddModal(isWalkIn = false) {
    apptForm.reset();
    conflictBanner.style.display = "none";
    formMode.value = "ADD";
    formApptId.value = "";

    const todayStr = new Date().toISOString().slice(0, 10);
    document.getElementById("formDate").value = todayStr;

    if (isWalkIn) {
      modalApptTitle.innerHTML = '<i class="fa-solid fa-person-walking"></i> Record Walk-In Patient Intake';
      document.getElementById("formType").value = "WALK-IN";
      document.getElementById("formStatus").value = "CHECKED-IN";
    } else {
      modalApptTitle.innerHTML = '<i class="fa-regular fa-calendar-plus"></i> Schedule New Appointment';
      document.getElementById("formType").value = "SCHEDULED";
      document.getElementById("formStatus").value = "CONFIRMED";
    }

    addEditModal.classList.add("active");
  }

  function openEditModal(id) {
    const item = appointmentsData.find(a => a.id === id);
    if (!item) return;

    apptForm.reset();
    conflictBanner.style.display = "none";
    formMode.value = "EDIT";
    formApptId.value = item.id;

    modalApptTitle.innerHTML = `<i class="fa-solid fa-pen-to-square"></i> Edit Appointment (${item.id})`;
    document.getElementById("formType").value = item.type;
    document.getElementById("formStatus").value = item.status;
    document.getElementById("formPet").value = item.pet;
    document.getElementById("formSpecies").value = item.species;
    document.getElementById("formOwner").value = item.owner;
    document.getElementById("formContact").value = item.contact;
    document.getElementById("formDate").value = item.date;
    document.getElementById("formTime").value = item.time;
    document.getElementById("formVet").value = item.vet;
    document.getElementById("formReason").value = item.reason;

    addEditModal.classList.add("active");
  }

  document.getElementById("openAddScheduledBtn").addEventListener("click", () => openAddModal(false));
  document.getElementById("openAddWalkInBtn").addEventListener("click", () => openAddModal(true));
  closeAddEditModal.addEventListener("click", () => addEditModal.classList.remove("active"));
  cancelAddEditBtn.addEventListener("click", () => addEditModal.classList.remove("active"));

  apptForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const mode = formMode.value;
    const currentId = formApptId.value;

    const dateVal = document.getElementById("formDate").value;
    const timeVal = document.getElementById("formTime").value;
    const vetVal = document.getElementById("formVet").value;
    const statusVal = document.getElementById("formStatus").value;

    // Check conflict (skip conflict check if status is cancelled)
    if (statusVal !== "CANCELLED" && isSlotOccupied(dateVal, timeVal, vetVal, mode === "EDIT" ? currentId : null)) {
      conflictBanner.style.display = "flex";
      document.getElementById("conflictAlertMsg").textContent =
        `Conflict! ${vetVal} is already occupied on ${dateVal} at ${timeVal}. Please choose another time slot.`;
      return;
    }

    if (mode === "ADD") {
      const typeVal = document.getElementById("formType").value;
      const prefix = typeVal === "WALK-IN" ? "WLK" : "APT";
      const count = appointmentsData.filter(a => a.type === typeVal).length + 1;
      const newId = `${prefix}-${String(count).padStart(3, "0")}`;

      const newRecord = {
        id: newId,
        type: typeVal,
        pet: document.getElementById("formPet").value.trim(),
        species: document.getElementById("formSpecies").value.trim() || "Pet",
        owner: document.getElementById("formOwner").value.trim(),
        contact: document.getElementById("formContact").value.trim(),
        date: dateVal,
        time: timeVal,
        vet: vetVal,
        reason: document.getElementById("formReason").value.trim(),
        status: statusVal
      };
      const pt = pickedPatientId ? DB.patients.get(pickedPatientId) : DB.patients.match(newRecord.pet, newRecord.owner);
      newRecord.patientId = pt ? pt.id : "";

      appointmentsData.unshift(newRecord);
      DB.visits.fromAppointment(newRecord);   // checked-in / walk-in -> opens a Visit
      DB.audit("Scheduled appointment", `${newId} for ${pet} (${owner})`, "Appointments");
      notify("success", `Appointment ${newId} saved successfully!`);
    } else {
      const item = appointmentsData.find(a => a.id === currentId);
      if (item) {
        item.type = document.getElementById("formType").value;
        item.status = statusVal;
        item.pet = document.getElementById("formPet").value.trim();
        item.species = document.getElementById("formSpecies").value.trim();
        item.owner = document.getElementById("formOwner").value.trim();
        item.contact = document.getElementById("formContact").value.trim();
        item.date = dateVal;
        item.time = timeVal;
        item.vet = vetVal;
        item.reason = document.getElementById("formReason").value.trim();
        const pt2 = pickedPatientId ? DB.patients.get(pickedPatientId) : (item.patientId ? DB.patients.get(item.patientId) : DB.patients.match(item.pet, item.owner));
        item.patientId = pt2 ? pt2.id : "";
        DB.visits.fromAppointment(item);
        DB.audit("Edited appointment", `${item.id} for ${item.pet} updated`, "Appointments");
        notify("success", `Appointment ${item.id} updated successfully!`);
      }
    }

    addEditModal.classList.remove("active");
    renderTable();
    if (calendarViewContainer.style.display !== "none") renderCalendar();
  });

  // 10. ACTION 3: QUICK RESCHEDULE (WITH CONFLICT PREVENTION)
  const rescheduleModal = document.getElementById("rescheduleModal");
  const closeReschedModal = document.getElementById("closeReschedModal");
  const cancelReschedBtn = document.getElementById("cancelReschedBtn");
  const reschedForm = document.getElementById("reschedForm");
  const reschedConflict = document.getElementById("reschedConflictAlert");

  function openRescheduleModal(id) {
    const item = appointmentsData.find(a => a.id === id);
    if (!item) return;

    reschedConflict.style.display = "none";
    document.getElementById("reschedApptId").value = item.id;
    document.getElementById("reschedPetOwner").textContent = `${item.pet} (Owner: ${item.owner})`;
    document.getElementById("reschedCurrentSlot").textContent = `Current Slot: ${item.date} @ ${item.time}`;
    document.getElementById("reschedNewDate").value = item.date;
    document.getElementById("reschedNewTime").value = item.time;
    document.getElementById("reschedVetDisplay").value = item.vet;

    rescheduleModal.classList.add("active");
  }

  closeReschedModal.addEventListener("click", () => rescheduleModal.classList.remove("active"));
  cancelReschedBtn.addEventListener("click", () => rescheduleModal.classList.remove("active"));

  reschedForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const id = document.getElementById("reschedApptId").value;
    const newDate = document.getElementById("reschedNewDate").value;
    const newTime = document.getElementById("reschedNewTime").value;

    const item = appointmentsData.find(a => a.id === id);
    if (!item) return;

    if (isSlotOccupied(newDate, newTime, item.vet, item.id)) {
      reschedConflict.style.display = "flex";
      return;
    }

    item.date = newDate;
    item.time = newTime;
    if (item.status === "SCHEDULED" || item.status === "NO SHOW") {
      item.status = "CONFIRMED";
    }

    rescheduleModal.classList.remove("active");
    renderTable();
    if (calendarViewContainer.style.display !== "none") renderCalendar();
    DB.audit("Rescheduled appointment", `${item.id} for ${item.pet} moved to ${newDate} ${newTime}`, "Appointments");
    notify("success", `Appointment ${item.id} rescheduled to ${newDate} @ ${newTime}!`);
  });

  // 11. ACTION 4: CANCEL APPOINTMENT (NOT DELETED, PRESERVED FOR AUDITING)
  function cancelAppointment(id) {
    const item = appointmentsData.find(a => a.id === id);
    if (!item) return;

    const confirmCancel = confirm(
      `Are you sure you want to CANCEL appointment ${item.id} for "${item.pet}"?\n\nNote: The record will remain in the system for auditing and history.`
    );

    if (confirmCancel) {
      item.status = "CANCELLED";
      DB.visits.fromAppointment(item);
      renderTable();
      if (calendarViewContainer.style.display !== "none") renderCalendar();
      DB.audit("Cancelled appointment", `${item.id} for ${item.pet} cancelled`, "Appointments");
      notify("warning", `Appointment ${item.id} marked as CANCELLED.`);
    }
  }

  // Attach Action Button Events
  function attachActionEvents() {
    document.querySelectorAll(".btn-box-view").forEach(btn => {
      btn.onclick = () => openViewModal(btn.getAttribute("data-id"));
    });
    document.querySelectorAll(".btn-box-edit").forEach(btn => {
      btn.onclick = () => openEditModal(btn.getAttribute("data-id"));
    });
    document.querySelectorAll(".btn-box-resched").forEach(btn => {
      btn.onclick = () => openRescheduleModal(btn.getAttribute("data-id"));
    });
    document.querySelectorAll(".btn-box-cancel").forEach(btn => {
      btn.onclick = () => cancelAppointment(btn.getAttribute("data-id"));
    });
  }

  // 12. DYNAMIC CALENDAR GENERATION (DAY, WEEK, MONTH)
  let calCurrentDate = new Date();
  let calCurrentScale = "MONTH"; // DAY, WEEK, MONTH

  const calendarDaysGrid = document.getElementById("calendarDaysGrid");
  const calendarCurrentLabel = document.getElementById("calendarCurrentLabel");

  document.querySelectorAll(".cal-scale-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".cal-scale-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      calCurrentScale = btn.getAttribute("data-scale");
      renderCalendar();
    });
  });

  document.getElementById("prevCalPeriod").addEventListener("click", () => {
    if (calCurrentScale === "MONTH") calCurrentDate.setMonth(calCurrentDate.getMonth() - 1);
    else if (calCurrentScale === "WEEK") calCurrentDate.setDate(calCurrentDate.getDate() - 7);
    else calCurrentDate.setDate(calCurrentDate.getDate() - 1);
    renderCalendar();
  });

  document.getElementById("nextCalPeriod").addEventListener("click", () => {
    if (calCurrentScale === "MONTH") calCurrentDate.setMonth(calCurrentDate.getMonth() + 1);
    else if (calCurrentScale === "WEEK") calCurrentDate.setDate(calCurrentDate.getDate() + 7);
    else calCurrentDate.setDate(calCurrentDate.getDate() + 1);
    renderCalendar();
  });

  document.getElementById("btnTodayCal").addEventListener("click", () => {
    calCurrentDate = new Date();
    renderCalendar();
  });

  function renderCalendar() {
    calendarDaysGrid.innerHTML = "";
    const year = calCurrentDate.getFullYear();
    const month = calCurrentDate.getMonth();

    calendarCurrentLabel.textContent = calCurrentDate.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric"
    });

    const firstDayIndex = new Date(year, month, 1).getDay();
    const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    // 1. Previous month padded days
    for (let x = firstDayIndex; x > 0; x--) {
      const dayNum = prevMonthDays - x + 1;
      const cell = document.createElement("div");
      cell.className = "cal-cell cal-cell-muted";
      cell.innerHTML = `<div class="cal-cell-header">${dayNum}</div>`;
      calendarDaysGrid.appendChild(cell);
    }

    // 2. Current Month Days
    const todayStr = new Date().toISOString().slice(0, 10);

    for (let d = 1; d <= lastDayOfMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const cell = document.createElement("div");
      cell.className = "cal-cell";
      if (dateStr === todayStr) cell.classList.add("cal-cell-today");

      const dayEvents = appointmentsData.filter(a => a.date === dateStr);

      let eventsHtml = "";
      dayEvents.forEach(evt => {
        const bg = evt.status === "CANCELLED" ? "#fee2e2" : "#e0f2fe";
        const color = evt.status === "CANCELLED" ? "#991b1b" : "#0369a1";
        eventsHtml += `
          <div class="cal-entry-pill" data-id="${evt.id}" style="background:${bg}; color:${color};" title="${evt.pet} (${evt.time})">
            ● ${evt.time.split(" ")[0]} ${evt.pet}
          </div>
        `;
      });

      cell.innerHTML = `
        <div class="cal-cell-header">${d}</div>
        <div style="display:flex; flex-direction:column; gap:2px; overflow-y:auto;">${eventsHtml}</div>
      `;

      calendarDaysGrid.appendChild(cell);
    }

    // Attach click events on calendar pills
    calendarDaysGrid.querySelectorAll(".cal-entry-pill").forEach(pill => {
      pill.addEventListener("click", () => {
        openViewModal(pill.getAttribute("data-id"));
      });
    });
  }

  // Initial Table Render
  renderTable();
});
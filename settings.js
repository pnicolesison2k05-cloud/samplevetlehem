document.addEventListener("DOMContentLoaded", () => {
  const session = UI.initPage("settings");
  if (!session) return;

  // 3. Tab Switching Logic
  const navBtns = document.querySelectorAll(".s-nav-btn");
  const sections = document.querySelectorAll(".settings-section");

  navBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      navBtns.forEach(b => b.classList.remove("active"));
      sections.forEach(s => s.classList.remove("active"));

      btn.classList.add("active");
      const targetSec = document.getElementById(btn.getAttribute("data-target"));
      if (targetSec) targetSec.classList.add("active");
    });
  });

  // Feedback Toast Helper
  const toast = document.getElementById("saveFeedbackToast");
  const toastMsg = document.getElementById("saveFeedbackMsg");

  // Now uses the shared notification system (notify.js) instead of the old toast
  function showToast(message) {
    notify("success", message);
  }

  // 4. TAB 1: CLINIC INFORMATION (Save & Load)
  const clinicInfoForm = document.getElementById("clinicInfoForm");
  function loadClinicInfo() {
    const saved = JSON.parse(localStorage.getItem("bac_clinic_info") || "{}");
    if (saved.name) document.getElementById("setClinicName").value = saved.name;
    if (saved.tagline) document.getElementById("setClinicTagline").value = saved.tagline;
    if (saved.address) document.getElementById("setClinicAddress").value = saved.address;
    if (saved.phone) document.getElementById("setClinicPhone").value = saved.phone;
    if (saved.mobile) document.getElementById("setClinicMobile").value = saved.mobile;
    if (saved.email) document.getElementById("setClinicEmail").value = saved.email;
  }

  clinicInfoForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const info = {
      name: document.getElementById("setClinicName").value.trim(),
      tagline: document.getElementById("setClinicTagline").value.trim(),
      address: document.getElementById("setClinicAddress").value.trim(),
      phone: document.getElementById("setClinicPhone").value.trim(),
      mobile: document.getElementById("setClinicMobile").value.trim(),
      email: document.getElementById("setClinicEmail").value.trim()
    };
    localStorage.setItem("bac_clinic_info", JSON.stringify(info));
    showToast("Clinic Profile and Branding details updated successfully!");
  });

  // 5. TAB 2: CLINIC SCHEDULE
  const clinicScheduleForm = document.getElementById("clinicScheduleForm");
  clinicScheduleForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const schedule = {
      open: document.getElementById("setOpeningHours").value,
      close: document.getElementById("setClosingHours").value,
      mon: document.getElementById("dayMon").checked,
      tue: document.getElementById("dayTue").checked,
      wed: document.getElementById("dayWed").checked,
      thu: document.getElementById("dayThu").checked,
      fri: document.getElementById("dayFri").checked,
      sat: document.getElementById("daySat").checked,
      sun: document.getElementById("daySun").checked
    };
    localStorage.setItem("bac_clinic_schedule", JSON.stringify(schedule));
    showToast("Clinic Operating Hours & Working Days saved!");
  });

  // 6. TAB 3: APPOINTMENT RULES
  const appointmentSettingsForm = document.getElementById("appointmentSettingsForm");
  appointmentSettingsForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const apptRules = {
      duration: document.getElementById("setApptDuration").value,
      maxPerSlot: document.getElementById("setMaxBookingsPerSlot").value,
      leadDays: document.getElementById("setLeadTimeDays").value,
      cancelBuffer: document.getElementById("setCancelBufferHours").value
    };
    localStorage.setItem("bac_appt_rules", JSON.stringify(apptRules));
    showToast("Appointment booking duration and collision rules updated!");
  });

  // 7. TAB 4: PATIENT LIFECYCLE
  const patientLifecycleForm = document.getElementById("patientLifecycleForm");
  patientLifecycleForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const lifecycle = {
      inactiveYears: document.getElementById("setInactiveYears").value,
      autoArchive: document.getElementById("setAutoArchive").value
    };
    localStorage.setItem("bac_patient_lifecycle", JSON.stringify(lifecycle));
    showToast(`Patient inactivity threshold configured to ${lifecycle.inactiveYears} year(s).`);
  });

  // 8. TAB 5: INVENTORY & STOCK SETTINGS (Tags & Par Levels)
  const inventorySettingsForm = document.getElementById("inventorySettingsForm");
  const categoryTagsContainer = document.getElementById("categoryTagsContainer");
  const uomTagsContainer = document.getElementById("uomTagsContainer");
  const btnAddCategory = document.getElementById("btnAddCategory");
  const btnAddUom = document.getElementById("btnAddUom");
  const newCategoryInput = document.getElementById("newCategoryInput");
  const newUomInput = document.getElementById("newUomInput");

  // Remove tag chip
  document.addEventListener("click", (e) => {
    if (e.target.classList.contains("remove-tag")) {
      e.target.closest(".tag-chip").remove();
    }
  });

  btnAddCategory.addEventListener("click", () => {
    const val = newCategoryInput.value.trim();
    if (!val) return;
    const chip = document.createElement("span");
    chip.className = "tag-chip";
    chip.innerHTML = `${val} <i class="fa-solid fa-xmark remove-tag"></i>`;
    categoryTagsContainer.appendChild(chip);
    newCategoryInput.value = "";
  });

  btnAddUom.addEventListener("click", () => {
    const val = newUomInput.value.trim();
    if (!val) return;
    const chip = document.createElement("span");
    chip.className = "tag-chip";
    chip.innerHTML = `${val} <i class="fa-solid fa-xmark remove-tag"></i>`;
    uomTagsContainer.appendChild(chip);
    newUomInput.value = "";
  });

  inventorySettingsForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const invRules = {
      defaultPar: document.getElementById("setDefaultParLevel").value,
      expiryWarningDays: document.getElementById("setExpiryDaysWarning").value
    };
    localStorage.setItem("bac_inventory_rules", JSON.stringify(invRules));
    showToast("Inventory low-stock thresholds & category definitions saved!");
  });

  // 9. TAB 6: WARD & CAGES CONFIGURATION
  const wardSettingsTableBody = document.getElementById("wardSettingsTableBody");
  const btnSaveWardSettings = document.getElementById("btnSaveWardSettings");

  let cagesConfig = [
    { num: "01", name: "Cage 01 (General Ward)", type: "Regular Ward", ready: true },
    { num: "02", name: "Cage 02 (General Ward)", type: "Regular Ward", ready: true },
    { num: "03", name: "Cage 03 (Isolation Negative Air)", type: "Isolation Ward", ready: true },
    { num: "04", name: "Cage 04 (General Ward)", type: "Regular Ward", ready: true },
    { num: "05", name: "Cage 05 (Post-Surgery Oxygen)", type: "Intensive / Pre-Op", ready: true },
    { num: "06", name: "Cage 06 (General Ward)", type: "Regular Ward", ready: true },
    { num: "07", name: "Cage 07 (General Ward)", type: "Regular Ward", ready: true },
    { num: "08", name: "Cage 08 (General Ward)", type: "Regular Ward", ready: true },
    { num: "09", name: "Cage 09 (Sanitizing Cycle)", type: "Regular Ward", ready: false },
    { num: "10", name: "Cage 10 (Large Kennel)", type: "Regular Ward", ready: true },
    { num: "11", name: "Cage 11 (General Ward)", type: "Regular Ward", ready: true },
    { num: "12", name: "Cage 12 (General Ward)", type: "Regular Ward", ready: true }
  ];

  function renderWardSettingsTable() {
    wardSettingsTableBody.innerHTML = "";
    cagesConfig.forEach((cage, idx) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td class="bold">CAGE ${cage.num}</td>
        <td>
          <input type="text" class="form-control cage-name-input" value="${cage.name}" style="padding:4px 8px; font-size:12px;" />
        </td>
        <td>
          <select class="form-control cage-type-select" style="padding:4px 8px; font-size:12px;">
            <option value="Regular Ward" ${cage.type === "Regular Ward" ? "selected" : ""}>Regular Ward</option>
            <option value="Isolation Ward" ${cage.type === "Isolation Ward" ? "selected" : ""}>Isolation Ward</option>
            <option value="Intensive / Pre-Op" ${cage.type === "Intensive / Pre-Op" ? "selected" : ""}>Intensive / Pre-Op</option>
          </select>
        </td>
        <td>
          <label style="display:flex; align-items:center; gap:6px; font-size:12px; cursor:pointer;">
            <input type="checkbox" class="cage-ready-check" ${cage.ready ? "checked" : ""} />
            <span>${cage.ready ? "Operational / Ready" : "Under Maintenance"}</span>
          </label>
        </td>
        <td style="text-align:center;">
          <span class="status-badge ${cage.ready ? 'inv-st-instock' : 'inv-st-lowstock'}">
            ${cage.ready ? 'AVAILABLE' : 'OFFLINE'}
          </span>
        </td>
      `;
      wardSettingsTableBody.appendChild(tr);
    });
  }

  renderWardSettingsTable();

  btnSaveWardSettings.addEventListener("click", () => {
    showToast("Ward capacity and cage availability configurations updated!");
  });

  // 10. TAB 7: BACKUP AUTOMATION & MANUAL BACKUP TRIGGER
  const backupSettingsForm = document.getElementById("backupSettingsForm");
  const btnTriggerManualBackup = document.getElementById("btnTriggerManualBackup");

  backupSettingsForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const backupRules = {
      freq: document.getElementById("setBackupFrequency").value,
      time: document.getElementById("setBackupTime").value,
      retention: document.getElementById("setBackupRetention").value
    };
    localStorage.setItem("bac_backup_rules", JSON.stringify(backupRules));
    showToast(`Automated backup frequency scheduled for ${backupRules.freq} at ${backupRules.time}.`);
  });

  btnTriggerManualBackup.addEventListener("click", () => {
    btnTriggerManualBackup.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Compiling Tables...';
    btnTriggerManualBackup.disabled = true;

    setTimeout(() => {
      const dump = {
        clinic: "Bethlehem Animal Clinic",
        timestamp: new Date().toISOString(),
        version: "2.0.26-RELEASE",
        systemConfig: {
          info: JSON.parse(localStorage.getItem("bac_clinic_info") || "{}"),
          schedule: JSON.parse(localStorage.getItem("bac_clinic_schedule") || "{}"),
          inventoryRules: JSON.parse(localStorage.getItem("bac_inventory_rules") || "{}")
        }
      };

      const blob = new Blob([JSON.stringify(dump, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `BAC_System_Master_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);

      btnTriggerManualBackup.innerHTML = '<i class="fa-solid fa-download"></i> Backup Database Now';
      btnTriggerManualBackup.disabled = false;
      showToast("Master database archive downloaded successfully!");
    }, 1000);
  });

  // Initial Data Load
  loadClinicInfo();
});
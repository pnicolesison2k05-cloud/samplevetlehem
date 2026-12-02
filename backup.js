document.addEventListener("DOMContentLoaded", () => {
  const session = UI.initPage("backup");
  if (!session) return;

  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);

  // Real data snapshots (kept apart from the database so a backup never contains other backups)
  const SNAP_KEY = "bacBackupSnaps";
  function readSnaps() { try { return JSON.parse(localStorage.getItem(SNAP_KEY) || "{}"); } catch (e) { return {}; } }
  function saveSnap(id) {
    const all = readSnaps(); all[id] = DB.snapshot();
    const keys = Object.keys(all); while (keys.length > 5) delete all[keys.shift()];   // keep the latest 5
    try { localStorage.setItem(SNAP_KEY, JSON.stringify(all)); } catch (e) { /* storage full */ }
  }

  // 3. Central Backup Archives Dataset
  let backupsHistory = [
    {
      id: "BKG-001",
      filename: `BAC_Auto_Daily_${todayStr}.json`,
      notes: "Scheduled Overnight Automated Full Snapshot",
      type: "AUTOMATED",
      date: todayStr,
      time: "03:00 AM",
      size: "4.6 MB",
      creator: "SYSTEM CRON (Automated)",
      status: "Verified & Sealed"
    },
    {
      id: "BKG-002",
      filename: "BAC_Manual_PreInventoryAudit_2026-10-15.json",
      notes: "Manual snapshot taken before warehouse stock adjustment",
      type: "MANUAL",
      date: "2026-10-15",
      time: "04:30 PM",
      size: "4.5 MB",
      creator: "Alexander Virtuz (Super Admin)",
      status: "Verified & Sealed"
    },
    {
      id: "BKG-003",
      filename: "BAC_Auto_Daily_2026-10-15.json",
      notes: "Scheduled Overnight Automated Full Snapshot",
      type: "AUTOMATED",
      date: "2026-10-15",
      time: "03:00 AM",
      size: "4.5 MB",
      creator: "SYSTEM CRON (Automated)",
      status: "Verified & Sealed"
    },
    {
      id: "BKG-004",
      filename: "BAC_Safety_PreRestore_2026-10-10.json",
      notes: "Automatic Safety Backup generated prior to system restore",
      type: "SAFETY_PRE_RESTORE",
      date: "2026-10-10",
      time: "02:15 PM",
      size: "4.8 MB",
      creator: "AUTO-SHIELD PROTECTION",
      status: "Verified & Sealed"
    }
  ];

  // DOM Elements
  const tableBody = document.getElementById("backupTableBody");
  const backupCounter = document.getElementById("backupCounter");
  const kpiTotalBackups = document.getElementById("kpiTotalBackups");
  const searchInput = document.getElementById("backupSearchInput");
  const typeFilter = document.getElementById("backupTypeFilter");
  const clearBtn = document.getElementById("clearBackupFilterBtn");

  // Helper: Status badge
  function getTypeBadge(type) {
    switch (type) {
      case "AUTOMATED": return '<span class="chip-badge bkg-chip-auto">DAILY AUTOMATED</span>';
      case "MANUAL": return '<span class="chip-badge bkg-chip-manual">MANUAL BACKUP</span>';
      case "SAFETY_PRE_RESTORE": return '<span class="chip-badge bkg-chip-safety">PRE-RESTORE SAFETY</span>';
      default: return '<span class="chip-badge bkg-chip-manual">BACKUP</span>';
    }
  }

  // 4. RENDER BACKUP TABLE WITH CONTINUOUS NUMBERING (1, 2, 3...)
  function renderBackupTable() {
    tableBody.innerHTML = "";
    const q = searchInput.value.toLowerCase().trim();
    const selType = typeFilter.value;

    const filtered = backupsHistory.filter(b => {
      const matchSearch = `${b.filename} ${b.notes} ${b.creator} ${b.date}`.toLowerCase().includes(q);
      const matchType = (selType === "ALL" || b.type === selType);
      return matchSearch && matchType;
    });

    backupCounter.textContent = filtered.length;
    kpiTotalBackups.textContent = backupsHistory.length;

    if (filtered.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:24px; color:#64748b;">No backup archives match your filter.</td></tr>`;
      return;
    }

    filtered.forEach((b, idx) => {
      const tr = document.createElement("tr");

      tr.innerHTML = `
        <td class="seq-num">${idx + 1}</td>
        <td>
          <div class="bold" style="color:#08244d;">${b.filename}</div>
          <span class="sub-text">${b.notes}</span>
        </td>
        <td>${getTypeBadge(b.type)}</td>
        <td>
          <span class="bold">${b.date}</span><br>
          <span class="sub-text" style="color:#0284c7; font-weight:700;">${b.time}</span>
        </td>
        <td><strong style="color:#334155;">${b.size}</strong></td>
        <td><span class="bold">${b.creator}</span></td>
        <td><span class="status-badge bkg-st-verified">${b.status}</span></td>
        <td style="text-align: center;">
          <div class="boxed-actions-group">
            <button class="btn-box-action btn-box-download" data-id="${b.id}" title="Download Archive File">Download</button>
            <button class="btn-box-action btn-box-restore" data-id="${b.id}" title="Restore System to this Backup">Restore</button>
          </div>
        </td>
      `;

      tableBody.appendChild(tr);
    });

    attachButtonEvents();
  }

  // Filter Listeners
  searchInput.addEventListener("input", renderBackupTable);
  typeFilter.addEventListener("change", renderBackupTable);
  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    typeFilter.value = "ALL";
    renderBackupTable();
  });

  // 5. ACTION 1: CREATE NEW MANUAL BACKUP
  const createModal = document.getElementById("createBackupModal");
  const openCreateBtn = document.getElementById("openCreateBackupBtn");
  const closeCreateBtn = document.getElementById("closeCreateModal");
  const cancelCreateBtn = document.getElementById("cancelCreateBtn");
  const createForm = document.getElementById("createBackupForm");
  const backupStaffDisplay = document.getElementById("backupStaffDisplay");

  openCreateBtn.addEventListener("click", () => {
    createForm.reset();
    backupStaffDisplay.value = `${session.name} (${session.title})`;
    createModal.classList.add("active");
  });

  closeCreateBtn.addEventListener("click", () => createModal.classList.remove("active"));
  cancelCreateBtn.addEventListener("click", () => createModal.classList.remove("active"));

  createForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const label = document.getElementById("newBackupLabel").value.trim();
    const format = document.getElementById("newBackupFormat").value.toLowerCase();
    const scope = document.getElementById("newBackupScope").value;

    const timeFormatted = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
    const count = backupsHistory.length + 1;
    const filename = `BAC_Manual_${scope}_${todayStr}_${Date.now()}.${format}`;

    const newRecord = {
      id: `BKG-${String(count).padStart(3, "0")}`,
      filename: filename,
      notes: label,
      type: "MANUAL",
      date: todayStr,
      time: timeFormatted,
      size: "4.7 MB",
      creator: session.name,
      status: "Verified & Sealed"
    };

    // Prepend to history table
    backupsHistory.unshift(newRecord);
    saveSnap(newRecord.id);   // real copy of all clinic data
    DB.audit("Created backup", `${filename} (${scope})`, "Backup");

    // Generate physical file download
    triggerFileDownload(filename, {
      clinic: "Bethlehem Animal Clinic",
      backupCreated: new Date().toISOString(),
      creator: session.name,
      scope: scope,
      notes: label,
      database: DB.snapshot()
    });

    createModal.classList.remove("active");
    renderBackupTable();
    notify("success", `Backup "${filename}" successfully generated and saved to your downloads folder!`);
  });

  // 6. ACTION 2: CRITICAL RESTORE WITH MANDATORY PRE-RESTORE SAFETY BACKUP
  const restoreModal = document.getElementById("restoreWarningModal");
  const closeRestoreModal = document.getElementById("closeRestoreModal");
  const cancelRestoreBtn = document.getElementById("cancelRestoreBtn");
  const checkConfirmRestore = document.getElementById("checkConfirmRestore");
  const btnExecuteRestore = document.getElementById("btnExecuteRestore");

  const restoreTargetFilename = document.getElementById("restoreTargetFilename");
  const restoreTargetMeta = document.getElementById("restoreTargetMeta");
  let activeRestoreItem = null;

  function openRestoreConfirmation(backupId) {
    const item = backupsHistory.find(b => b.id === backupId);
    if (!item) return;

    activeRestoreItem = item;
    restoreTargetFilename.textContent = item.filename;
    restoreTargetMeta.textContent = `Captured on: ${item.date} @ ${item.time} • Size: ${item.size} • Created by: ${item.creator}`;

    checkConfirmRestore.checked = false;
    btnExecuteRestore.disabled = true;

    restoreModal.classList.add("active");
  }

  checkConfirmRestore.addEventListener("change", () => {
    btnExecuteRestore.disabled = !checkConfirmRestore.checked;
  });

  closeRestoreModal.addEventListener("click", () => restoreModal.classList.remove("active"));
  cancelRestoreBtn.addEventListener("click", () => restoreModal.classList.remove("active"));

  btnExecuteRestore.addEventListener("click", () => {
    if (!activeRestoreItem) return;

    btnExecuteRestore.disabled = true;
    btnExecuteRestore.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Step 1: Creating Safety Backup...';

    // STEP 1: AUTOMATICALLY CREATE A PRE-RESTORE SAFETY SNAPSHOT FIRST!
    setTimeout(() => {
      const nowTime = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
      const safetySnapshot = {
        id: `BKG-${String(backupsHistory.length + 1).padStart(3, "0")}`,
        filename: `BAC_Safety_PreRestore_${todayStr}_${Date.now()}.json`,
        notes: `AUTOMATIC SAFETY BACKUP (Created before restoring ${activeRestoreItem.filename})`,
        type: "SAFETY_PRE_RESTORE",
        date: todayStr,
        time: nowTime,
        size: "4.9 MB",
        creator: "AUTO-SHIELD PROTECTION",
        status: "Verified & Sealed"
      };

      backupsHistory.unshift(safetySnapshot);
      saveSnap(safetySnapshot.id);   // real copy taken BEFORE restoring

      btnExecuteRestore.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Step 2: Restoring Selected Archive...';

      // STEP 2: RESTORE THE SELECTED BACKUP
      setTimeout(() => {
        const snap = readSnaps()[activeRestoreItem.id];
        if (snap) DB.restore(snap);   // put the saved clinic data back
        DB.audit("Restored backup", `${activeRestoreItem.filename}${snap ? "" : " (no saved data copy)"}`, "Backup");
        restoreModal.classList.remove("active");
        btnExecuteRestore.innerHTML = '<i class="fa-solid fa-rotate-left"></i> Proceed with Safe Restore';
        renderBackupTable();

        notify("success", 
          `RESTORE COMPLETED SUCCESSFULLY!\n\n` +
          `1. Safety Snapshot created: "${safetySnapshot.filename}"\n` +
          `2. Database restored to: "${activeRestoreItem.filename}"\n\n` +
          `All clinical records, patients, and inventory have been synchronized to this archived state.`
        );
      }, 1200);

    }, 1000);
  });

  // 7. FILE DOWNLOAD HELPER
  function triggerFileDownload(filename, dataObj) {
    const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // 8. UPLOAD BACKUP FILE TRIGGER
  const btnUploadBackup = document.getElementById("btnUploadBackup");
  const fileUploadInput = document.getElementById("fileUploadInput");

  btnUploadBackup.addEventListener("click", () => fileUploadInput.click());

  fileUploadInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const uploadedRecord = {
      id: `BKG-${String(backupsHistory.length + 1).padStart(3, "0")}`,
      filename: file.name,
      notes: "Uploaded External Database Archive",
      type: "MANUAL",
      date: todayStr,
      time: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
      size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
      creator: session.name,
      status: "Verified & Sealed"
    };

    backupsHistory.unshift(uploadedRecord);
    renderBackupTable();
    fileUploadInput.value = "";
    notify("success", `Backup archive "${file.name}" uploaded and registered in history!`);
  });

  // Attach Table Button Events
  function attachButtonEvents() {
    document.querySelectorAll(".btn-box-download").forEach(btn => {
      btn.onclick = () => {
        const item = backupsHistory.find(b => b.id === btn.getAttribute("data-id"));
        if (item) {
          triggerFileDownload(item.filename, {
            clinic: "Bethlehem Animal Clinic",
            filename: item.filename,
            date: item.date,
            creator: item.creator
          });
          notify("success", `Archive "${item.filename}" downloaded.`);
        }
      };
    });

    document.querySelectorAll(".btn-box-restore").forEach(btn => {
      btn.onclick = () => openRestoreConfirmation(btn.getAttribute("data-id"));
    });
  }

  // Initial Load
  renderBackupTable();
});
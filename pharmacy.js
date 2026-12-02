/* =====================================================================
   pharmacy.js - Pharmacy Operations & Prescriptions
   ---------------------------------------------------------------------
   Flow:  New Prescription (PENDING)  ->  Dispense (stock is taken from the
          oldest batch first, FIFO)   ->  Print Label.
   Patients and medicines come from the shared database (store.js), so
   everything stays in step with Patient Records and Inventory.
   ===================================================================== */
document.addEventListener("DOMContentLoaded", () => {
  const session = UI.initPage("pharmacy");
  if (!session) return;

  const $ = (id) => document.getElementById(id);
  const esc = UI.esc;
  const inv = DB.inventory;
  const body = $("rxTableBody");

  let rxList = DB.load("prescriptions");
  const saveRx = () => DB.save("prescriptions", rxList);
  // "1 Bottles" -> "1 Bottle"
  const qtyText = (n, unit) => `${n} ${n === 1 ? unit.replace(/s$/, "") : unit}`;
  const prodLabel = (p) => `${p.name} ${p.strength && p.strength !== "N/A" ? p.strength : ""} ${p.form}`.replace(/\s+/g, " ").trim();
  const open = (id) => $(id).classList.add("active");
  const close = (id) => $(id).classList.remove("active");
  document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => close(b.dataset.close)));
  document.querySelectorAll(".modal-overlay").forEach(UI.modalBackdropClose);

  /* ---------- summary boxes ---------- */
  function renderKpis() {
    const open_ = rxList.filter(r => r.status !== "ARCHIVED");
    $("kpiPending").textContent = rxList.filter(r => r.status === "PENDING").length;
    $("kpiToday").textContent = rxList.filter(r => r.status === "DISPENSED" && r.dispensedAt === DB.today()).length;
    $("kpiTotal").textContent = open_.length;
    const meds = inv.products().filter(p => p.status === "ACTIVE" && p.category === "Medicine");
    const out = meds.filter(p => inv.stockState(p) === "OUT").length, low = meds.filter(p => inv.stockState(p) === "LOW").length;
    $("kpiLow").textContent = out + low;
    $("kpiLowNote").textContent = out + " out of stock, " + low + " low";
  }

  /* ---------- table ---------- */
  const STATUS_CLASS = { PENDING: "st-warn", DISPENSED: "st-ok", CANCELLED: "st-bad", ARCHIVED: "st-muted" };

  function renderTable() {
    const q = $("rxSearchInput").value.toLowerCase().trim();
    const st = $("rxStatusFilter").value;
    const list = rxList.filter(r =>
      (st === "OPEN" ? r.status !== "ARCHIVED" : r.status === st) &&
      `${r.id} ${r.pet} ${r.owner} ${r.medication} ${r.vet}`.toLowerCase().includes(q));
    $("rxCounter").textContent = list.length;
    body.innerHTML = list.map((r, i) => {
      const pending = r.status === "PENDING";
      return `<tr data-id="${r.id}">
        <td class="seq-num">${i + 1}</td>
        <td class="bold">${esc(r.id)}<div class="sub-text">${UI.fmtDate(r.prescribed)}</div></td>
        <td><span class="bold">${esc(r.pet)}</span> <span class="sub-text">(${esc(r.species)})</span><div class="sub-text">${esc(r.owner)}</div></td>
        <td><span class="bold">${esc(r.medication)}</span><div class="sub-text">${qtyText(r.qty, r.unit)}</div></td>
        <td>${esc(r.dosage)}</td>
        <td>${esc(r.vet)}</td>
        <td><span class="status-badge ${STATUS_CLASS[r.status]}">${r.status.charAt(0) + r.status.slice(1).toLowerCase()}</span>
            ${r.status === "DISPENSED" ? `<div class="sub-text">${UI.fmtDate(r.dispensedAt)}</div>` : ""}</td>
        <td><div class="action-buttons-group">
          <button type="button" class="btn-action btn-view" data-act="view" title="View prescription">View</button>
          ${pending ? '<button type="button" class="btn-action btn-dispense act-stock" data-act="dispense" title="Dispense (takes stock, oldest first)">Dispense</button>' : ""}
          ${r.status === "DISPENSED" ? '<button type="button" class="btn-action btn-label" data-act="label" title="Print medicine label">Label</button>' : ""}
          ${pending ? '<button type="button" class="btn-action btn-edit" data-act="edit" title="Edit prescription">Edit</button>' : ""}
          ${r.status !== "ARCHIVED"
            ? `<button type="button" class="btn-action btn-archive" data-act="archive" title="${pending ? "Cancel and archive" : "Archive"}">Archive</button>`
            : '<button type="button" class="btn-action btn-archive btn-reactivate" data-act="restore" title="Restore">Restore</button>'}
        </div></td></tr>`;
    }).join("") || '<tr><td colspan="8" class="empty-cell"><i class="fa-solid fa-file-prescription"></i> No prescriptions match.</td></tr>';
  }

  ["rxSearchInput"].forEach(id => $(id).addEventListener("input", renderTable));
  $("rxStatusFilter").addEventListener("change", renderTable);
  $("rxClearBtn").addEventListener("click", () => { $("rxSearchInput").value = ""; $("rxStatusFilter").value = "OPEN"; renderTable(); });

  /* ---------- row actions ---------- */
  body.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]"); if (!btn) return;
    const rx = rxList.find(r => r.id === btn.closest("tr").dataset.id); if (!rx) return;
    const act = btn.dataset.act;
    if (act === "view") viewRx(rx);
    if (act === "edit") openForm(rx);
    if (act === "label") printLabel(rx);
    if (act === "dispense") dispense(rx);
    if (act === "archive") {
      if (!confirm(rx.status === "PENDING" ? `Cancel and archive ${rx.id}? Nothing will be taken from stock.` : `Archive ${rx.id}?`)) return;
      if (rx.status === "PENDING") rx.status = "CANCELLED";
      rx.prevStatus = rx.status; rx.status = "ARCHIVED"; saveRx();
      DB.audit("Archived prescription", `${rx.id} for ${rx.pet}`, "Pharmacy");
      notify("warning", `${rx.id} was archived.`, "Prescription Archived", "fa-box-archive"); refresh();
    }
    if (act === "restore") {
      rx.status = rx.prevStatus && rx.prevStatus !== "ARCHIVED" ? rx.prevStatus : "CANCELLED"; saveRx();
      DB.audit("Restored prescription", `${rx.id} for ${rx.pet}`, "Pharmacy");
      notify("success", `${rx.id} was restored.`, "Prescription Restored", "fa-rotate-right"); refresh();
    }
  });

  function dispense(rx) {
    const prod = inv.product(rx.productId);
    if (!prod) { notify("error", "This medicine is no longer in Inventory.", "Cannot Dispense"); return; }
    const have = inv.stockOf(prod.id);
    if (have < rx.qty) {
      notify("error", `Only ${have} ${prod.unit} of ${prod.name} are in stock (need ${rx.qty}). Receive stock in Inventory first.`, "Not Enough Stock", "fa-box-open");
      return;
    }
    if (!confirm(`Dispense ${rx.qty} ${prod.unit} of ${prod.name} for ${rx.pet}?\n\nStock is taken from the oldest batch first.`)) return;
    const res = inv.deduct(prod.id, rx.qty, `Prescription ${rx.id} for ${rx.pet}`);
    rx.status = "DISPENSED"; rx.dispensedAt = DB.today(); rx.dispensedBy = session.name; saveRx();
    DB.audit("Dispensed prescription", `${rx.id}: ${rx.medication} x${rx.qty} for ${rx.pet} (lot ${res.used.map(u => u.lot).join(", ")})`, "Pharmacy");
    notify("success", `${rx.qty} ${prod.unit} of ${prod.name} dispensed for ${rx.pet}. Lot used: ${res.used.map(u => u.lot).join(", ")}.`, "Prescription Dispensed", "fa-hand-holding-medical");
    const state = inv.stockState(prod);
    if (state === "OUT") notify("error", `${prod.name} is now OUT OF STOCK.`, "Out of Stock", "fa-box-open");
    else if (state === "LOW") notify("warning", `${prod.name} is running low.`, "Low Stock", "fa-triangle-exclamation");
    refresh();
  }

  /* ---------- view + label ---------- */
  let viewing = null;
  function viewRx(rx) {
    viewing = rx;
    $("rxViewTitle").innerHTML = '<i class="fa-solid fa-file-prescription"></i> ' + esc(rx.id);
    $("rxViewInfo").innerHTML = [
      ["Patient", `${rx.pet} (${rx.species})`], ["Owner", rx.owner], ["Medicine", rx.medication],
      ["Quantity", qtyText(rx.qty, rx.unit)], ["Dosage & Instructions", rx.dosage], ["Veterinarian", rx.vet],
      ["Date Prescribed", UI.fmtDate(rx.prescribed)], ["Status", rx.status.charAt(0) + rx.status.slice(1).toLowerCase()],
      ["Dispensed", rx.dispensedAt ? UI.fmtDate(rx.dispensedAt) + " by " + rx.dispensedBy : "Not yet"]
    ].map(([k, v]) => `<div class="detail-row"><span>${k}</span><strong>${esc(v)}</strong></div>`).join("");
    $("rxViewPrintBtn").style.display = rx.status === "DISPENSED" ? "" : "none";
    open("rxViewModal");
  }
  $("rxViewPrintBtn").addEventListener("click", () => viewing && printLabel(viewing));

  // Medicine label that is ready to print and stick on the package
  function printLabel(rx) {
    const w = window.open("", "_blank");
    if (!w) { notify("warning", "Please allow pop-ups so the label can open."); return; }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Label ${esc(rx.id)}</title><style>
      body{font-family:Arial,Helvetica,sans-serif;margin:0;padding:20px;color:#0f172a}
      .label{width:380px;border:2px solid #08244d;border-radius:12px;padding:16px}
      .top{display:flex;justify-content:space-between;border-bottom:2px solid #08244d;padding-bottom:8px;margin-bottom:10px}
      h1{font-size:15px;color:#08244d;margin:0}.sm{font-size:10px;color:#475569}
      .row{font-size:12px;margin:5px 0}.row b{display:inline-block;width:92px;color:#475569;font-weight:600}
      .med{font-size:15px;font-weight:700;margin:8px 0}.dose{background:#eaf2fb;padding:8px 10px;border-radius:8px;font-size:12.5px;margin:8px 0}
      .warn{font-size:10px;color:#b91c1c;margin-top:8px;text-align:center}
    </style></head><body><div class="label">
      <div class="top"><div><h1>BETHLEHEM ANIMAL CLINIC</h1><span class="sm">025 Carlo St. Tatala, Binangonan, Rizal</span></div><div class="sm">${esc(rx.id)}</div></div>
      <div class="row"><b>Patient:</b> ${esc(rx.pet)} (${esc(rx.species)})</div>
      <div class="row"><b>Owner:</b> ${esc(rx.owner)}</div>
      <div class="med">${esc(rx.medication)}</div>
      <div class="row"><b>Quantity:</b> ${rx.qty} ${esc(rx.unit)}</div>
      <div class="dose"><strong>Directions:</strong> ${esc(rx.dosage)}</div>
      <div class="row"><b>Veterinarian:</b> ${esc(rx.vet)}</div>
      <div class="row"><b>Date dispensed:</b> ${esc(UI.fmtDate(rx.dispensedAt || DB.today()))}</div>
      <div class="warn">For animal use only. Keep out of reach of children.</div>
    </div><script>window.onload=function(){setTimeout(function(){window.print();},300);}<\/script></body></html>`);
    w.document.close();
    DB.audit("Printed medicine label", `${rx.id} for ${rx.pet}`, "Pharmacy");
    notify("info", `Opening the label for ${rx.id}...`, "Print Label", "fa-print");
  }

  /* ---------- new / edit prescription ---------- */
  function fillSelects() {
    $("rxPatient").innerHTML = '<option value="">Choose a registered patient</option>' + DB.patients.active()
      .map(p => `<option value="${p.id}">${p.id} - ${esc(p.name)} (${p.species.charAt(0) + p.species.slice(1).toLowerCase()}, ${esc(p.breed)}) - ${esc(p.owner)}</option>`).join("");
    $("rxMed").innerHTML = '<option value="">Choose a medicine</option>' + inv.products().filter(p => p.status === "ACTIVE" && p.category === "Medicine")
      .map(p => { const s = inv.stockOf(p.id); return `<option value="${p.id}">${esc(prodLabel(p))} - ${s > 0 ? s + " " + esc(p.unit) + " in stock" : "OUT OF STOCK"}</option>`; }).join("");
  }
  $("rxPatient").addEventListener("change", () => { const p = DB.patients.get($("rxPatient").value); $("rxOwner").value = p ? p.owner : ""; });
  $("rxMed").addEventListener("change", () => {
    const p = inv.product($("rxMed").value);
    $("rxStockHint").textContent = p ? `${inv.stockOf(p.id)} ${p.unit} available. Stock is taken when you dispense (oldest batch first).` : "Stock is taken from the oldest batch first (First In, First Out) when you dispense.";
  });

  function openForm(rx) {
    $("rxForm").reset(); fillSelects();
    $("rxEditId").value = rx ? rx.id : "";
    $("rxFormTitle").innerHTML = rx ? '<i class="fa-solid fa-pen-to-square"></i> Edit Prescription' : '<i class="fa-solid fa-file-circle-plus"></i> New Prescription';
    $("rxFormSubmit").textContent = rx ? "Update Prescription" : "Save Prescription";
    $("rxOwner").value = "";
    if (rx) {
      $("rxPatient").value = rx.patientId; $("rxOwner").value = rx.owner; $("rxVet").value = rx.vet; $("rxMed").value = rx.productId; $("rxQty").value = rx.qty;
      const d = rx.parts || {}; ["Duration:duration", "Amount:amount", "Freq:freq", "Instr:instr"].forEach(x => { const [el, k] = x.split(":"); if (d[k] !== undefined) $("rx" + el).value = d[k]; });
    }
    open("rxFormModal");
  }
  $("openNewRxBtn").addEventListener("click", () => openForm(null));

  $("rxForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const p = DB.patients.get($("rxPatient").value), prod = inv.product($("rxMed").value);
    if (!p || !prod) { notify("warning", "Please choose a patient and a medicine."); return; }
    const parts = { duration: $("rxDuration").value, amount: $("rxAmount").value, freq: $("rxFreq").value, instr: $("rxInstr").value };
    const dosage = `${parts.amount}, ${parts.freq}${parts.instr ? ", " + parts.instr : ""} for ${parts.duration}`.replace(/^./, c => c.toUpperCase());
    const data = { patientId: p.id, pet: p.name, species: p.species.charAt(0) + p.species.slice(1).toLowerCase(), owner: p.owner,
      productId: prod.id, medication: prodLabel(prod), qty: parseInt($("rxQty").value, 10), unit: prod.unit, dosage, parts, vet: $("rxVet").value };
    const editId = $("rxEditId").value;
    if (editId) {
      Object.assign(rxList.find(r => r.id === editId), data); saveRx();
      DB.audit("Edited prescription", `${editId} for ${p.name}`, "Pharmacy");
      notify("success", `${editId} was updated.`, "Prescription Updated", "fa-pen-to-square");
    } else {
      const max = rxList.reduce((m, r) => Math.max(m, parseInt(r.id.replace(/\D/g, "").slice(-3), 10) || 0), 0);
      const id = `RX-${new Date().getFullYear()}-${String(max + 1).padStart(3, "0")}`;
      rxList.unshift(Object.assign({ id, prescribed: DB.today(), status: "PENDING", dispensedAt: "", dispensedBy: "" }, data)); saveRx();
      DB.audit("Created prescription", `${id}: ${data.medication} for ${p.name}`, "Pharmacy");
      notify("success", `${id} was saved. Open it and press Dispense when the owner collects it.`, "Prescription Created", "fa-file-prescription");
    }
    close("rxFormModal"); refresh();
  });

  function refresh() { renderKpis(); renderTable(); }
  refresh();
});

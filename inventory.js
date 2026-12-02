/* =====================================================================
   inventory.js - Inventory Control
   ---------------------------------------------------------------------
   Three separate areas (tabs):
     1. Stock Management   - batches of stock, used First-In First-Out
     2. Product Management - the product catalogue (name, form, strength)
     3. Expired Items      - expired batches in their own table
   All data lives in the shared database (DB.inventory in store.js).
   ===================================================================== */
document.addEventListener("DOMContentLoaded", () => {
  const session = UI.initPage("inventory");
  if (!session) return;

  const $ = (id) => document.getElementById(id);
  const esc = UI.esc;
  const inv = DB.inventory;

  /* ---------- dropdown lists (so staff only pick, not type) ---------- */
  const CATEGORIES = ["Medicine", "Vaccine", "Medical Supply", "Laboratory Supply", "Other"];
  const FORMS = ["Tablet", "Capsule", "Syrup / Suspension", "Injectable", "Ointment / Cream", "Eye / Ear Drops", "Gel", "Powder", "Spray", "Vial", "Box", "Kit", "Pack", "Piece"];
  const STRENGTHS = ["N/A", "50 mg", "100 mg", "250 mg", "500 mg", "1 g", "1 mL", "5 mL", "10 mL", "50 mL", "100 mL", "Size 6.5", "Size 7.0", "Size 7.5"];
  const UNITS = ["Tablets", "Capsules", "Bottles", "Vials", "Boxes", "Kits", "Packs", "Pieces", "Tubes"];

  const opts = (list, first) => (first ? `<option value="">${first}</option>` : "") + list.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join("");
  $("pCategory").innerHTML = opts(CATEGORIES);
  $("pForm").innerHTML = opts(FORMS);
  $("pStrength").innerHTML = opts(STRENGTHS) + '<option value="__other">Other (type it)</option>';
  $("pUnit").innerHTML = opts(UNITS);
  $("stockCategory").innerHTML = opts(CATEGORIES, "All Categories");
  $("productCategory").innerHTML = opts(CATEGORIES, "All Categories");

  const fmtDate = UI.fmtDate;
  const name = (p) => `${p.name} ${p.strength && p.strength !== "N/A" ? p.strength : ""} (${p.form})`.replace(/\s+/g, " ");

  /* ---------- tabs ---------- */
  document.querySelectorAll(".inv-tab").forEach(tab => tab.addEventListener("click", () => {
    document.querySelectorAll(".inv-tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".inv-pane").forEach(p => p.classList.remove("active"));
    tab.classList.add("active");
    $(tab.dataset.pane).classList.add("active");
  }));

  /* ---------- modal open / close ---------- */
  const open = (id) => $(id).classList.add("active");
  const close = (id) => $(id).classList.remove("active");
  document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => close(b.dataset.close)));
  document.querySelectorAll(".modal-overlay").forEach(UI.modalBackdropClose);

  /* ---------- summary boxes ---------- */
  function renderKpis() {
    const prods = inv.products().filter(p => p.status === "ACTIVE");
    $("kpiProducts").textContent = prods.length;
    $("kpiLow").textContent = prods.filter(p => inv.stockState(p) === "LOW").length;
    $("kpiOut").textContent = prods.filter(p => inv.stockState(p) === "OUT").length;
    const expired = inv.batches().filter(b => b.status === "ACTIVE" && b.qty > 0 && inv.isExpired(b));
    $("kpiExpired").textContent = expired.length;
    $("tabExpiredCount").textContent = expired.length;
    const soon = inv.batches().filter(b => b.status === "ACTIVE" && b.qty > 0 && !inv.isExpired(b) && DB.daysBetween(DB.today(), b.expiry) <= 30).length;
    $("kpiExpiring").textContent = soon + " expiring within 30 days";
  }

  /* =================================================================
     1. STOCK MANAGEMENT (batches, FIFO)
     ================================================================= */
  function renderStock() {
    const q = $("stockSearch").value.toLowerCase().trim();
    const cat = $("stockCategory").value, st = $("stockState").value;
    const today = DB.today();

    // FIFO rank of each batch inside its product (1 = use first)
    const rank = {};
    inv.products().forEach(p => inv.fifo(p.id).forEach((b, i) => { rank[b.id] = i + 1; }));

    let list = inv.batches().filter(b => !inv.isExpired(b) || b.status !== "ACTIVE" || b.qty === 0);
    list = list.filter(b => b.status === "ACTIVE" ? !inv.isExpired(b) : st === "ARCHIVED");
    list = list.filter(b => {
      const p = inv.product(b.productId); if (!p) return false;
      const days = DB.daysBetween(today, b.expiry);
      if (st === "ARCHIVED" && b.status === "ACTIVE") return false;
      if (st === "LOW" && inv.stockState(p) === "OK") return false;
      if (st === "SOON" && !(days <= 30 && b.qty > 0)) return false;
      if (st === "EMPTY" && b.qty > 0) return false;
      if (cat && p.category !== cat) return false;
      return (name(p) + " " + b.lot + " " + p.supplier + " " + b.po).toLowerCase().includes(q);
    });
    // FIFO order: oldest received first
    list.sort((a, b) => a.received.localeCompare(b.received) || a.expiry.localeCompare(b.expiry));

    $("stockCounter").textContent = list.length;
    $("stockTableBody").innerHTML = list.map((b, i) => {
      const p = inv.product(b.productId);
      const days = DB.daysBetween(today, b.expiry);
      let status = '<span class="status-badge st-ok">Good</span>';
      if (b.status !== "ACTIVE") status = '<span class="status-badge st-muted">Archived</span>';
      else if (b.qty === 0) status = '<span class="status-badge st-muted">Empty</span>';
      else if (days <= 30) status = `<span class="status-badge st-warn">Expires in ${days} day${days === 1 ? "" : "s"}</span>`;
      else if (inv.stockState(p) === "LOW") status = '<span class="status-badge st-warn">Low stock</span>';
      const order = b.status === "ACTIVE" && rank[b.id]
        ? (rank[b.id] === 1 ? '<span class="fifo-badge first"><i class="fa-solid fa-1"></i> Use first</span>' : `<span class="fifo-badge">Next #${rank[b.id]}</span>`)
        : "-";
      return `<tr data-id="${b.id}">
        <td class="seq-num">${i + 1}</td>
        <td><div class="bold">${esc(p.name)}</div><div class="sub-text">${esc(p.form)} &bull; ${esc(p.strength)} &bull; ${esc(p.category)}</div></td>
        <td><span class="bold">${esc(b.lot)}</span><div class="sub-text">${esc(b.po || "No PO")}</div></td>
        <td>${fmtDate(b.received)}</td>
        <td>${fmtDate(b.expiry)}</td>
        <td><span class="bold">${b.qty}</span> <span class="sub-text">${esc(p.unit)}</span></td>
        <td>${order}</td>
        <td>${status}</td>
        <td><div class="action-buttons-group">
          <button type="button" class="btn-action btn-view" data-act="view" title="View stock movement">View</button>
          <button type="button" class="btn-action btn-edit act-stock" data-act="edit" title="Edit batch">Edit</button>
          ${b.status === "ACTIVE"
            ? '<button type="button" class="btn-action btn-archive" data-act="archive" title="Archive batch">Archive</button>'
            : '<button type="button" class="btn-action btn-archive btn-reactivate" data-act="restore" title="Restore batch">Restore</button>'}
        </div></td></tr>`;
    }).join("") || '<tr><td colspan="9" class="empty-cell"><i class="fa-solid fa-box-open"></i> No stock batches match.</td></tr>';
  }

  $("stockTableBody").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]"); if (!btn) return;
    const b = inv.batches().find(x => x.id === btn.closest("tr").dataset.id); if (!b) return;
    const p = inv.product(b.productId);
    if (btn.dataset.act === "view") viewBatch(b, p);
    if (btn.dataset.act === "edit") {
      $("bId").value = b.id; $("bTitle").textContent = name(p) + " - lot " + b.lot;
      $("bLot").value = b.lot; $("bQty").value = b.qty; $("bExpiry").value = b.expiry;
      open("batchModal");
    }
    if (btn.dataset.act === "archive") {
      if (!confirm(`Archive batch ${b.lot} of ${p.name}? It will no longer be used for stock out.`)) return;
      inv.setBatchStatus(b.id, "ARCHIVED", "Archived by staff");
      notify("warning", `Batch ${b.lot} was archived.`, "Batch Archived", "fa-box-archive");
      refresh();
    }
    if (btn.dataset.act === "restore") {
      inv.setBatchStatus(b.id, "ACTIVE", "Restored by staff");
      notify("success", `Batch ${b.lot} is active again.`, "Batch Restored", "fa-rotate-right");
      refresh();
    }
  });

  function viewBatch(b, p) {
    $("viewTitle").innerHTML = '<i class="fa-solid fa-eye"></i> ' + esc(p.name) + " - lot " + esc(b.lot);
    $("viewInfo").innerHTML =
      `<div class="detail-row"><span>Product</span><strong>${esc(name(p))}</strong></div>
       <div class="detail-row"><span>Supplier</span><strong>${esc(p.supplier || "-")}</strong></div>
       <div class="detail-row"><span>Date Received</span><strong>${fmtDate(b.received)}</strong></div>
       <div class="detail-row"><span>Expiry Date</span><strong>${fmtDate(b.expiry)}</strong></div>
       <div class="detail-row"><span>Quantity On Hand</span><strong>${b.qty} of ${b.qtyIn} ${esc(p.unit)}</strong></div>
       <div class="detail-row"><span>Purchase Order</span><strong>${esc(b.po || "-")}</strong></div>`;
    $("viewLedger").innerHTML = b.ledger.map(l =>
      `<tr><td>${esc(l.time)}</td><td>${esc(l.type)}</td><td class="bold">${l.change > 0 ? "+" : ""}${l.change}</td><td>${esc(l.reason)}</td><td>${esc(l.staff)}</td></tr>`).join("");
    open("viewModal");
  }

  ["stockSearch", "stockCategory", "stockState"].forEach(id => $(id).addEventListener(id === "stockSearch" ? "input" : "change", renderStock));
  $("stockClear").addEventListener("click", () => { $("stockSearch").value = ""; $("stockCategory").value = ""; $("stockState").value = "ALL"; renderStock(); });

  $("batchForm").addEventListener("submit", (e) => {
    e.preventDefault();
    inv.adjustBatch($("bId").value, { lot: $("bLot").value.trim(), qty: parseInt($("bQty").value, 10), expiry: $("bExpiry").value }, $("bReason").value);
    close("batchModal");
    notify("success", "Stock batch updated.", "Batch Updated", "fa-pen-to-square");
    refresh();
  });

  /* ----- Stock In ----- */
  function activeProductOptions() {
    return inv.products().filter(p => p.status === "ACTIVE")
      .map(p => `<option value="${p.id}">${esc(name(p))} - ${esc(p.code)}</option>`).join("");
  }
  $("openStockInBtn").addEventListener("click", () => {
    $("stockInForm").reset();
    $("siProduct").innerHTML = '<option value="">Choose a product</option>' + activeProductOptions();
    $("siReceived").value = DB.today(); $("siReceived").max = DB.today(); $("siExpiry").min = DB.today();
    open("stockInModal");
  });
  $("stockInForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if ($("siExpiry").value <= $("siReceived").value) { notify("error", "The expiry date must be after the date received."); return; }
    const p = inv.product($("siProduct").value);
    inv.stockIn({ productId: p.id, lot: $("siLot").value.trim(), qty: parseInt($("siQty").value, 10),
      received: $("siReceived").value, expiry: $("siExpiry").value, po: $("siPo").value.trim(), price: parseFloat($("siPrice").value) || 0 });
    close("stockInModal");
    notify("success", `${$("siQty").value} ${p.unit} of ${p.name} were added to stock.`, "Stock Received", "fa-arrow-right-to-bracket");
    refresh();
  });

  /* ----- Stock Out (FIFO) ----- */
  function previewFifo() {
    const p = inv.product($("soProduct").value), qty = parseInt($("soQty").value, 10);
    const box = $("soPreview");
    if (!p) { box.textContent = "Choose a product and quantity to see which batches will be used."; return; }
    const have = inv.stockOf(p.id);
    if (!qty) { box.innerHTML = `Available (not expired): <strong>${have} ${esc(p.unit)}</strong>.`; return; }
    let left = qty; const lines = [];
    inv.fifo(p.id).forEach(b => { if (left <= 0) return; const t = Math.min(left, b.qty); left -= t; lines.push(`<li><strong>${t}</strong> from lot <strong>${esc(b.lot)}</strong> (received ${fmtDate(b.received)})</li>`); });
    box.innerHTML = (left > 0 ? `<span class="warn-text">Only ${have} ${esc(p.unit)} available. ${left} short.</span>` : "First-In, First-Out will use:") + `<ul>${lines.join("")}</ul>`;
  }
  $("openStockOutBtn").addEventListener("click", () => {
    $("stockOutForm").reset();
    $("soProduct").innerHTML = '<option value="">Choose a product</option>' +
      inv.products().filter(p => p.status === "ACTIVE" && inv.stockOf(p.id) > 0)
        .map(p => `<option value="${p.id}">${esc(name(p))} - ${inv.stockOf(p.id)} ${esc(p.unit)} available</option>`).join("");
    previewFifo(); open("stockOutModal");
  });
  $("soProduct").addEventListener("change", previewFifo);
  $("soQty").addEventListener("input", previewFifo);
  $("stockOutForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const p = inv.product($("soProduct").value), qty = parseInt($("soQty").value, 10);
    if (qty > inv.stockOf(p.id)) { notify("error", `Only ${inv.stockOf(p.id)} ${p.unit} are available.`, "Not Enough Stock"); return; }
    inv.deduct(p.id, qty, $("soReason").value);
    close("stockOutModal");
    notify("success", `${qty} ${p.unit} of ${p.name} were taken from the oldest batches first.`, "Stock Out Saved", "fa-arrow-right-from-bracket");
    const state = inv.stockState(p);
    if (state === "OUT") notify("error", `${p.name} ${p.strength} is now OUT OF STOCK.`, "Out of Stock", "fa-box-open");
    else if (state === "LOW") notify("warning", `${p.name} ${p.strength} is running low.`, "Low Stock", "fa-triangle-exclamation");
    refresh();
  });

  /* =================================================================
     2. PRODUCT MANAGEMENT (catalogue)
     ================================================================= */
  function renderProducts() {
    const q = $("productSearch").value.toLowerCase().trim();
    const cat = $("productCategory").value, st = $("productStatus").value;
    const list = inv.products().filter(p =>
      (st === "ALL" || p.status === st) && (!cat || p.category === cat) &&
      (name(p) + " " + p.code + " " + p.supplier).toLowerCase().includes(q));
    $("productCounter").textContent = list.length;
    $("productTableBody").innerHTML = list.map((p, i) => {
      const state = inv.stockState(p);
      const stock = inv.stockOf(p.id);
      const badge = p.status !== "ACTIVE" ? '<span class="status-badge st-muted">Archived</span>'
        : state === "OUT" ? '<span class="status-badge st-bad">Out of stock</span>'
        : state === "LOW" ? '<span class="status-badge st-warn">Low stock</span>' : '<span class="status-badge st-ok">In stock</span>';
      return `<tr data-id="${p.id}">
        <td class="seq-num">${i + 1}</td><td class="bold">${esc(p.code)}</td>
        <td class="bold">${esc(p.name)}</td><td>${esc(p.category)}</td>
        <td>${esc(p.form)}<div class="sub-text">${esc(p.strength)}</div></td>
        <td><span class="bold">${stock}</span> <span class="sub-text">${esc(p.unit)}</span></td>
        <td>${p.reorder}</td><td>${esc(p.supplier || "-")}</td><td>${badge}</td>
        <td><div class="action-buttons-group">
          <button type="button" class="btn-action btn-view" data-act="view" title="View product">View</button>
          <button type="button" class="btn-action btn-edit act-products" data-act="edit" title="Edit product">Edit</button>
          ${p.status === "ACTIVE"
            ? '<button type="button" class="btn-action btn-archive act-products" data-act="archive" title="Archive product">Archive</button>'
            : '<button type="button" class="btn-action btn-archive btn-reactivate act-products" data-act="restore" title="Restore product">Restore</button>'}
        </div></td></tr>`;
    }).join("") || '<tr><td colspan="10" class="empty-cell"><i class="fa-solid fa-tags"></i> No products match.</td></tr>';
  }

  function openProductForm(p) {
    $("productForm").reset();
    $("pId").value = p ? p.id : "";
    $("productModalTitle").innerHTML = p ? '<i class="fa-solid fa-pen-to-square"></i> Edit Product' : '<i class="fa-solid fa-tags"></i> Add New Product';
    $("productSubmit").textContent = p ? "Update Product" : "Save Product";
    $("pStrengthOtherBox").style.display = "none"; $("pStrengthOther").required = false;
    if (p) {
      $("pName").value = p.name; $("pCategory").value = p.category; $("pForm").value = p.form;
      if (STRENGTHS.includes(p.strength)) $("pStrength").value = p.strength;
      else { $("pStrength").value = "__other"; $("pStrengthOtherBox").style.display = ""; $("pStrengthOther").value = p.strength; $("pStrengthOther").required = true; }
      $("pUnit").value = p.unit; $("pReorder").value = p.reorder; $("pSupplier").value = p.supplier || "";
    }
    open("productModal");
  }
  $("pStrength").addEventListener("change", () => {
    const other = $("pStrength").value === "__other";
    $("pStrengthOtherBox").style.display = other ? "" : "none"; $("pStrengthOther").required = other;
  });
  $("openProductBtn").addEventListener("click", () => openProductForm(null));

  $("productForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const strength = $("pStrength").value === "__other" ? $("pStrengthOther").value.trim() : $("pStrength").value;
    const data = { name: $("pName").value.trim(), category: $("pCategory").value, form: $("pForm").value, strength,
      unit: $("pUnit").value, reorder: parseInt($("pReorder").value, 10) || 0, supplier: $("pSupplier").value.trim() };
    const dup = inv.products().find(x => x.id !== $("pId").value && x.name.toLowerCase() === data.name.toLowerCase() && x.strength === data.strength && x.form === data.form);
    if (dup) { notify("error", `${data.name} ${data.strength} (${data.form}) already exists in Product Management.`, "Duplicate Product"); return; }
    if ($("pId").value) {
      inv.updateProduct($("pId").value, data);
      notify("success", `${data.name} was updated.`, "Product Updated", "fa-pen-to-square");
    } else {
      inv.addProduct(data);
      notify("success", `${data.name} ${data.strength} was added. You can now receive stock for it.`, "New Product Added", "fa-box");
    }
    close("productModal"); refresh();
  });

  $("productTableBody").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]"); if (!btn) return;
    const p = inv.product(btn.closest("tr").dataset.id); if (!p) return;
    if (btn.dataset.act === "edit") openProductForm(p);
    if (btn.dataset.act === "view") {
      $("viewTitle").innerHTML = '<i class="fa-solid fa-eye"></i> ' + esc(p.name);
      $("viewInfo").innerHTML =
        `<div class="detail-row"><span>Item Code</span><strong>${esc(p.code)}</strong></div>
         <div class="detail-row"><span>Category</span><strong>${esc(p.category)}</strong></div>
         <div class="detail-row"><span>Form &amp; Strength</span><strong>${esc(p.form)} - ${esc(p.strength)}</strong></div>
         <div class="detail-row"><span>Usable Stock (not expired)</span><strong>${inv.stockOf(p.id)} ${esc(p.unit)}</strong></div>
         <div class="detail-row"><span>Reorder Level</span><strong>${p.reorder} ${esc(p.unit)}</strong></div>
         <div class="detail-row"><span>Supplier</span><strong>${esc(p.supplier || "-")}</strong></div>`;
      const rows = []; inv.batches().filter(b => b.productId === p.id).forEach(b => b.ledger.forEach(l => rows.push(l)));
      rows.sort((a, b) => String(b.time).localeCompare(String(a.time)));
      $("viewLedger").innerHTML = rows.map(l => `<tr><td>${esc(l.time)}</td><td>${esc(l.type)}</td><td class="bold">${l.change > 0 ? "+" : ""}${l.change}</td><td>${esc(l.reason)}</td><td>${esc(l.staff)}</td></tr>`).join("")
        || '<tr><td colspan="5" class="empty-cell">No stock movement yet.</td></tr>';
      open("viewModal");
    }
    if (btn.dataset.act === "archive") {
      if (!confirm(`Archive "${p.name}"? It will be hidden from Stock In and Stock Out.`)) return;
      inv.setProductStatus(p.id, "ARCHIVED");
      notify("warning", `${p.name} was archived.`, "Product Archived", "fa-box-archive"); refresh();
    }
    if (btn.dataset.act === "restore") {
      inv.setProductStatus(p.id, "ACTIVE");
      notify("success", `${p.name} is active again.`, "Product Restored", "fa-rotate-right"); refresh();
    }
  });
  ["productSearch", "productCategory", "productStatus"].forEach(id => $(id).addEventListener(id === "productSearch" ? "input" : "change", renderProducts));
  $("productClear").addEventListener("click", () => { $("productSearch").value = ""; $("productCategory").value = ""; $("productStatus").value = "ACTIVE"; renderProducts(); });

  /* =================================================================
     3. EXPIRED ITEMS (separate table)
     ================================================================= */
  function renderExpired() {
    const today = DB.today();
    const list = inv.batches().filter(b => inv.isExpired(b) && (b.qty > 0 || b.status === "DISPOSED"))
      .sort((a, b) => a.expiry.localeCompare(b.expiry));
    $("expiredCounter").textContent = list.length;
    $("expiredTableBody").innerHTML = list.map((b, i) => {
      const p = inv.product(b.productId);
      const disposed = b.status === "DISPOSED";
      return `<tr data-id="${b.id}">
        <td class="seq-num">${i + 1}</td>
        <td><div class="bold">${esc(p.name)}</div><div class="sub-text">${esc(p.form)} &bull; ${esc(p.strength)}</div></td>
        <td><span class="bold">${esc(b.lot)}</span><div class="sub-text">${esc(b.po || "No PO")}</div></td>
        <td>${fmtDate(b.received)}</td><td>${fmtDate(b.expiry)}</td>
        <td class="bold" style="color:var(--bad)">${-DB.daysBetween(today, b.expiry)} days</td>
        <td><span class="bold">${b.qty}</span> <span class="sub-text">${esc(p.unit)}</span></td>
        <td>${disposed ? '<span class="status-badge st-muted">Disposed</span>' : '<span class="status-badge st-bad">Blocked - expired</span>'}</td>
        <td><div class="action-buttons-group">
          <button type="button" class="btn-action btn-view" data-act="view" title="View history">View</button>
          ${disposed ? "" : '<button type="button" class="btn-action btn-archive act-stock" data-act="dispose" title="Record disposal">Dispose</button>'}
        </div></td></tr>`;
    }).join("") || '<tr><td colspan="9" class="empty-cell"><i class="fa-solid fa-circle-check"></i> No expired items. Great!</td></tr>';
  }
  $("expiredTableBody").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]"); if (!btn) return;
    const b = inv.batches().find(x => x.id === btn.closest("tr").dataset.id); const p = inv.product(b.productId);
    if (btn.dataset.act === "view") viewBatch(b, p);
    if (btn.dataset.act === "dispose") {
      if (!confirm(`Record safe disposal of ${b.qty} ${p.unit} of ${p.name} (lot ${b.lot})?`)) return;
      inv.adjustBatch(b.id, { qty: 0 }, "Disposed (expired)");
      inv.setBatchStatus(b.id, "DISPOSED", "Expired stock disposed");
      notify("success", `Expired lot ${b.lot} of ${p.name} was recorded as disposed.`, "Disposal Recorded", "fa-trash-can"); refresh();
    }
  });

  function refresh() { renderKpis(); renderStock(); renderProducts(); renderExpired(); }
  refresh();
});

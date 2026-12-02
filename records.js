/* =====================================================================
   records.js - Patient & Owner Records
   - Data comes from the shared database (DB.patients in store.js)
   - Register / edit with dropdowns (breed, sex, date of birth, owner)
   - Pet photo upload, 360-degree profile, archive / reactivate
   - Pagination + CSV / Excel / Print come from ui.js automatically
   ===================================================================== */
document.addEventListener("DOMContentLoaded", () => {
  const session = UI.initPage("patient-records");
  if (!session) return;

  const $ = (id) => document.getElementById(id);
  const esc = UI.esc;

  /* ---------- reference lists for the dropdowns ---------- */
  const BREEDS = {
    DOG: ["Aspin", "Shih Tzu", "Golden Retriever", "Labrador Retriever", "Poodle", "Pomeranian", "Siberian Husky", "Beagle", "Doberman", "German Shepherd", "Chihuahua", "Pug", "Mixed Breed"],
    CAT: ["Puspin", "Persian", "Siamese", "Maine Coon", "British Shorthair", "Bengal", "Ragdoll", "Mixed Breed"],
    REPTILE: ["Turtle", "Tortoise", "Bearded Dragon", "Iguana", "Gecko", "Snake"]
  };
  const COLORS = ["Black", "White", "Brown", "Golden", "Cream", "Gray", "Orange", "Black & Tan", "White & Gold", "Green & Tan", "Tricolor", "Spotted / Patched", "Green"];
  const REPRO_BY_SEX = { Male: ["Intact", "Neutered", "Castrated"], Female: ["Intact", "Spayed"] };

  /* ---------- elements ---------- */
  const tableBody = $("patientTableBody");
  const searchInput = $("recordSearchInput");
  const speciesFilter = $("speciesFilter");
  const statusFilter = $("patientStatusFilter");
  const counter = $("recordsCounter");
  const formModal = $("patientFormModal");
  const profileModal = $("patientProfileModal");
  const form = $("patientForm");

  // Date of birth -> three dropdowns + automatic age
  UI.dobPicker("fDob", { ageId: "fAge" });
  UI.modalBackdropClose(formModal);
  UI.modalBackdropClose(profileModal);

  const badgeFor = (sp) => sp === "DOG" ? "badge-dog" : sp === "CAT" ? "badge-cat" : "badge-reptile";
  const isConfined = (p) => DB.load("inpatients").some(i => i.pet === p.name && i.owner === p.owner);
  const photoHTML = (p, cls) => p.photo
    ? `<div class="${cls}"><img src="${p.photo}" alt="${esc(p.name)}" /></div>`
    : `<div class="${cls}"><i class="fa-solid fa-paw"></i></div>`;

  /* ---------- table ---------- */
  function statusBadge(p) {
    if (p.status !== "ACTIVE") return '<span class="status-badge status-archived">Archived</span>';
    if (isConfined(p)) return '<span class="status-badge status-confined">Confined</span>';
    return '<span class="status-badge status-outpatient">Active</span>';
  }

  function renderTable() {
    const list = DB.patients.all();
    tableBody.innerHTML = list.map(p => `
      <tr data-id="${p.id}" data-species="${p.species}" data-status="${p.status}" class="${p.status !== "ACTIVE" ? "row-archived" : ""}">
        <td class="seq-num">1</td>
        <td><div class="pet-cell">${photoHTML(p, "pet-photo")}<div><div class="pet-title bold">${esc(p.name)}</div><div class="sub-id">#${p.id}</div></div></div></td>
        <td><span class="species-badge ${badgeFor(p.species)}">${p.species}</span><div class="breed-text">${esc(p.breed)}</div></td>
        <td><span class="bold">${DB.ageText(p.dob)}</span><br><span class="sub-text">${esc(p.sex)} ${esc(p.repro)} | ${esc(p.color)}</span></td>
        <td>${UI.fmtDate(p.dob)}</td>
        <td class="bold">${esc(p.owner)}</td>
        <td><span class="bold">${esc(p.contact)}</span><br><span class="sub-text">${esc(p.address || "No address")}</span></td>
        <td>${statusBadge(p)}</td>
        <td>
          <div class="action-buttons-group">
            <button type="button" class="btn-action btn-view" title="View complete profile">View</button>
            <button type="button" class="btn-action btn-edit act-register" title="Edit patient details">Edit</button>
            ${p.status === "ACTIVE"
              ? '<button type="button" class="btn-action btn-archive" title="Archive (mark inactive)">Archive</button>'
              : '<button type="button" class="btn-action btn-archive btn-reactivate" title="Restore patient">Restore</button>'}
          </div>
        </td>
      </tr>`).join("");
    filterRecords();
  }

  function filterRecords() {
    const q = searchInput.value.toLowerCase().trim();
    const sp = speciesFilter.value, st = statusFilter.value;
    let n = 0;
    tableBody.querySelectorAll("tr").forEach(row => {
      const show = row.textContent.toLowerCase().includes(q) &&
        (sp === "ALL" || row.dataset.species === sp) && (st === "ALL" || row.dataset.status === st);
      row.style.display = show ? "" : "none";
      if (show) row.querySelector(".seq-num").textContent = ++n;   // continuous numbering 1, 2, 3 ...
    });
    counter.textContent = n;
    if (!n) {
      tableBody.insertAdjacentHTML("beforeend", '<tr class="empty-row"><td colspan="9" class="empty-cell"><i class="fa-solid fa-paw"></i> No patients match your search.</td></tr>');
    }
  }
  [searchInput, speciesFilter, statusFilter].forEach(el => el.addEventListener(el === searchInput ? "input" : "change", () => {
    tableBody.querySelectorAll(".empty-row").forEach(r => r.remove());
    filterRecords();
  }));
  $("clearFiltersBtn").addEventListener("click", () => {
    searchInput.value = ""; speciesFilter.value = "ALL"; statusFilter.value = "ALL";
    tableBody.querySelectorAll(".empty-row").forEach(r => r.remove());
    filterRecords();
  });

  /* ---------- form helpers ---------- */
  let formPhoto = "";

  function fillBreedList() {
    $("breedList").innerHTML = (BREEDS[$("fSpecies").value] || []).map(b => `<option value="${b}">`).join("");
  }
  function fillRepro(keep) {
    const opts = REPRO_BY_SEX[$("fSex").value] || [];
    $("fRepro").innerHTML = opts.map(o => `<option value="${o}">${o}</option>`).join("");
    if (keep && opts.includes(keep)) $("fRepro").value = keep;
  }
  function fillColors(selected) {
    const list = COLORS.includes(selected) || !selected ? COLORS : [selected].concat(COLORS);
    $("fColor").innerHTML = list.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    if (selected) $("fColor").value = selected;
  }
  function fillOwnerPick() {
    const seen = {};
    DB.patients.all().forEach(p => { if (!seen[p.owner]) seen[p.owner] = p; });
    $("fOwnerPick").innerHTML = '<option value="">New owner (type the details below)</option>' +
      Object.keys(seen).sort().map(o => `<option value="${esc(o)}">${esc(o)} - ${esc(seen[o].contact)}</option>`).join("");
  }
  function setPhoto(url) {
    formPhoto = url || "";
    $("fPhotoPreview").innerHTML = formPhoto ? `<img src="${formPhoto}" alt="Pet photo" />` : '<i class="fa-solid fa-paw"></i>';
    $("fPhotoRemove").style.display = formPhoto ? "" : "none";
  }

  $("fSpecies").addEventListener("change", () => { fillBreedList(); $("fBreed").value = ""; });
  $("fSex").addEventListener("change", () => fillRepro());
  $("fOwnerPick").addEventListener("change", () => {
    const o = $("fOwnerPick").value;
    const p = DB.patients.all().find(x => x.owner === o);
    const lock = !!p;
    [["fOwnerName", p && p.owner], ["fContact", p && p.contact], ["fAddress", p && p.address]].forEach(([id, v]) => {
      const el = $(id); el.value = p ? v : ""; el.readOnly = lock; el.classList.toggle("autofilled", lock);
    });
  });
  $("fPhotoInput").addEventListener("change", (e) => {
    const f = e.target.files[0]; if (!f) return;
    UI.resizeImage(f, 360, setPhoto);
  });
  $("fPhotoRemove").addEventListener("click", () => setPhoto(""));

  function openForm(patient) {
    form.reset();
    fillBreedList(); fillColors(patient && patient.color); fillOwnerPick(); setPhoto(patient ? patient.photo : "");
    ["fOwnerName", "fContact", "fAddress"].forEach(id => { $(id).readOnly = false; $(id).classList.remove("autofilled"); });
    $("fId").value = patient ? patient.id : "";
    $("patientFormTitle").innerHTML = patient ? '<i class="fa-solid fa-pen-to-square"></i> Edit Patient Record' : '<i class="fa-solid fa-paw"></i> Register New Patient';
    $("patientFormSubmit").textContent = patient ? "Update Record" : "Save Record";
    if (patient) {
      $("fPetName").value = patient.name; $("fSpecies").value = patient.species; fillBreedList();
      $("fBreed").value = patient.breed; $("fSex").value = patient.sex; fillRepro(patient.repro);
      UI.setDob("fDob", patient.dob);
      $("fOwnerName").value = patient.owner; $("fContact").value = patient.contact; $("fAddress").value = patient.address || "";
    } else {
      fillRepro(); UI.setDob("fDob", "");
    }
    formModal.classList.add("active");
  }
  function closeForm() { formModal.classList.remove("active"); }

  $("openAddPatientBtn").addEventListener("click", () => openForm(null));
  $("closePatientFormBtn").addEventListener("click", closeForm);
  $("cancelPatientFormBtn").addEventListener("click", closeForm);

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = {
      name: $("fPetName").value.trim(), species: $("fSpecies").value, breed: $("fBreed").value.trim(),
      sex: $("fSex").value, repro: $("fRepro").value, color: $("fColor").value,
      dob: $("fDob").value, owner: $("fOwnerName").value.trim(),
      contact: $("fContact").value.trim(), address: $("fAddress").value.trim(), photo: formPhoto
    };
    if (!data.dob) { notify("warning", "Please choose the pet's date of birth (month, day and year)."); return; }
    const id = $("fId").value;
    if (id) {
      DB.patients.update(id, data);
      notify("success", `Patient "${data.name}" was updated.`, "Record Updated", "fa-pen-to-square");
    } else {
      const p = DB.patients.add(data);
      notify("success", `${p.name} was registered with ID #${p.id}.`, "Patient Registered", "fa-paw");
    }
    closeForm();
    renderTable();
  });

  /* ---------- row actions ---------- */
  tableBody.addEventListener("click", (e) => {
    const btn = e.target.closest("button"); if (!btn) return;
    const row = btn.closest("tr"); const p = DB.patients.get(row.dataset.id); if (!p) return;
    if (btn.classList.contains("btn-view")) openProfile(p);
    else if (btn.classList.contains("btn-edit")) openForm(p);
    else if (btn.classList.contains("btn-archive")) toggleArchive(p);
  });

  function toggleArchive(p) {
    if (p.status === "ACTIVE") {
      if (!confirm(`Archive "${p.name}" as INACTIVE?\n\nMedical history, consultations and previous records are preserved.`)) return;
      DB.patients.setStatus(p.id, "INACTIVE");
      notify("warning", `${p.name} was archived. Medical records are preserved.`, "Patient Archived", "fa-box-archive");
    } else {
      if (!confirm(`Reactivate "${p.name}" and move back to the ACTIVE list?`)) return;
      DB.patients.setStatus(p.id, "ACTIVE");
      notify("success", `${p.name} is active again.`, "Patient Reactivated", "fa-rotate-right");
    }
    renderTable();
  }

  /* ---------- complete profile ---------- */
  let openedId = null;

  function rowsOrEmpty(rows, cols, msg) {
    return rows.length ? rows.join("") : `<tr><td colspan="${cols}" class="empty-cell">${msg}</td></tr>`;
  }

  function openProfile(p) {
    openedId = p.id;
    $("viewPhoto").innerHTML = p.photo ? `<img src="${p.photo}" alt="${esc(p.name)}" />` : '<i class="fa-solid fa-paw"></i>';
    $("viewPetName").textContent = p.name;
    $("viewSubHeader").textContent = `${p.breed} (${p.species}) • #${p.id}`;
    $("viewSpecies").textContent = p.species;
    $("viewAge").textContent = DB.ageText(p.dob);
    $("viewDob").textContent = UI.fmtDate(p.dob);
    const badge = $("viewStatusBadge");
    badge.textContent = p.status === "ACTIVE" ? (isConfined(p) ? "Confined Patient" : "Active Patient") : "Inactive / Archived Patient";
    badge.className = "profile-status-pill " + (p.status === "ACTIVE" ? "is-active" : "is-archived");

    $("viewOwnerName").textContent = p.owner;
    $("viewOwnerPhone").textContent = p.contact;
    $("viewOwnerAddress").textContent = p.address || "Not recorded";
    $("viewRegistered").textContent = UI.fmtDate(p.registered);
    $("viewBreed").textContent = p.breed;
    $("viewSex").textContent = `${p.sex} (${p.repro})`;
    $("viewColor").textContent = p.color;
    const others = DB.patients.all().filter(x => x.owner === p.owner && x.id !== p.id).map(x => x.name);
    $("viewSiblings").textContent = others.length ? others.join(", ") : "None";

    // Related records come from the other modules (matched by pet name + owner)
    const consults = DB.load("consultations").filter(c => c.pet === p.name && c.owner === p.owner);
    $("pfConsults").innerHTML = rowsOrEmpty(consults.map(c =>
      `<tr><td class="bold">${esc(c.id)}</td><td>${esc(c.date)}</td><td>${esc(c.diagnosis)}</td><td>${esc(c.lab || "None")}</td><td>${esc(c.prognosis)}</td><td>${esc(c.vet)}</td></tr>`), 6, "No consultations recorded yet.");

    const appts = DB.load("appointments").filter(a => a.pet === p.name && a.owner === p.owner);
    $("pfAppts").innerHTML = rowsOrEmpty(appts.map(a =>
      `<tr><td class="bold">${esc(a.id)}</td><td>${esc(a.date)} @ ${esc(a.time)}</td><td>${esc(a.reason)}</td><td>${esc(a.vet)}</td><td>${esc(a.status)}</td></tr>`), 5, "No appointments yet.");

    const hist = DB.load("histories").find(h => h.id === p.id);
    const vax = hist && hist.vaccinations ? hist.vaccinations : [];
    $("pfVax").innerHTML = rowsOrEmpty(vax.map(v =>
      `<tr><td class="bold">${esc(v.dateGiven)}</td><td>${esc(v.name)}</td><td>${esc(v.lot)}</td><td>${esc(v.nextDue)}</td><td>${esc(v.vet)}</td></tr>`), 5, "No vaccinations recorded yet.");

    const ward = DB.load("inpatients").filter(i => i.pet === p.name && i.owner === p.owner);
    $("pfWard").innerHTML = rowsOrEmpty(ward.map(i =>
      `<tr><td class="bold">${esc(i.admitDate)}</td><td>Cage ${esc(i.cageNum)}</td><td>${esc(i.diagnosis)}</td><td>${esc(i.vet)}</td><td>${esc(i.wardType)}</td></tr>`), 5, "No confinement history.");

    document.querySelectorAll(".p-tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".profile-tab-pane").forEach(t => t.classList.remove("active"));
    document.querySelector('.p-tab[data-tab="tab-overview"]').classList.add("active");
    $("tab-overview").classList.add("active");
    profileModal.classList.add("active");
  }

  document.querySelectorAll(".p-tab").forEach(tab => tab.addEventListener("click", () => {
    document.querySelectorAll(".p-tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".profile-tab-pane").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    $(tab.dataset.tab).classList.add("active");
  }));
  $("closeProfileModalBtn").addEventListener("click", () => profileModal.classList.remove("active"));
  $("closeProfileBottomBtn").addEventListener("click", () => profileModal.classList.remove("active"));

  // Change the photo straight from the profile
  $("viewPhotoInput").addEventListener("change", (e) => {
    const f = e.target.files[0]; if (!f || !openedId) return;
    UI.resizeImage(f, 360, (url) => {
      DB.patients.update(openedId, { photo: url });
      $("viewPhoto").innerHTML = `<img src="${url}" alt="Pet photo" />`;
      renderTable();
      notify("success", "Pet photo updated.", "Photo Saved", "fa-camera");
    });
  });

  $("printProfileBtn").addEventListener("click", () => {
    const p = DB.patients.get(openedId); if (!p) return;
    UI.printTable("Patient Profile - " + p.name, {
      heads: ["Field", "Details"],
      rows: [["Patient ID", "#" + p.id], ["Pet Name", p.name], ["Species", p.species], ["Breed", p.breed],
        ["Sex / Reproductive Status", p.sex + " (" + p.repro + ")"], ["Coat Color", p.color],
        ["Date of Birth", UI.fmtDate(p.dob)], ["Age", DB.ageText(p.dob)],
        ["Owner", p.owner], ["Contact Number", p.contact], ["Address", p.address || "Not recorded"],
        ["Status", p.status === "ACTIVE" ? "Active" : "Inactive / Archived"], ["Date Registered", UI.fmtDate(p.registered)]]
    });
  });

  renderTable();

  // Opened from another page, e.g. records.html#view=PT-001
  const m = location.hash.match(/view=(PT-\d+)/);
  if (m && DB.patients.get(m[1])) openProfile(DB.patients.get(m[1]));
});

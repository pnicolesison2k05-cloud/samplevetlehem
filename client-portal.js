/* =====================================================================
   client-portal.js - Pet Owner Portal (client role only)
   - Shows the owner's own pets, appointments and clinic promos
   - Owner can register a new pet and request an appointment
   - Staff are notified automatically (shared database + notifications)
   ===================================================================== */
document.addEventListener("DOMContentLoaded", () => {
  const session = UI.initPage("client-portal");
  if (!session) return;

  const $ = (id) => document.getElementById(id);
  const esc = UI.esc;
  const ownerName = session.name;

  /* ---------- greeting + promo validity (real dates) ---------- */
  $("clientFirstName").textContent = ownerName.split(" ")[0];
  const endOfMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0);
  $("promoValid").textContent = "Valid until " + endOfMonth.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  const ownerPets = () => DB.patients.all().filter(p => p.owner === ownerName && p.status === "ACTIVE");
  const ownerContact = () => (DB.patients.all().find(p => p.owner === ownerName) || {}).contact || "";
  const ownerAddress = () => (DB.patients.all().find(p => p.owner === ownerName) || {}).address || "";

  /* ---------- my pets ---------- */
  function renderPets() {
    const pets = ownerPets();
    const histories = DB.load("histories");
    const appts = DB.load("appointments").filter(a => a.owner === ownerName && a.status !== "CANCELLED" && a.date >= DB.today());
    $("petsListContainer").innerHTML = pets.map(p => {
      const h = histories.find(x => x.id === p.id);
      const next = appts.filter(a => a.pet === p.name).sort((a, b) => a.date.localeCompare(b.date))[0];
      const vax = h ? h.vaccineStatus : "N/A";
      let reminder = '<i class="fa-solid fa-circle-check"></i> Everything looks good!';
      let cls = "ok";
      if (vax === "OVERDUE") { reminder = '<i class="fa-solid fa-syringe"></i> Vaccine is overdue. Please book a visit.'; cls = "bad"; }
      else if (vax === "DUE SOON" || vax === "DUE TODAY") { reminder = '<i class="fa-solid fa-syringe"></i> Vaccine is due soon.'; cls = "warn"; }
      else if (vax === "N/A") { reminder = '<i class="fa-solid fa-syringe"></i> No vaccines recorded yet.'; cls = "warn"; }
      return `<article class="my-pet-card">
        <div class="my-pet-photo">${p.photo ? `<img src="${p.photo}" alt="${esc(p.name)}">` : (p.species === "CAT" ? "🐱" : p.species === "DOG" ? "🐶" : "🐢")}</div>
        <h4>${esc(p.name)}</h4>
        <p class="sub-text">${esc(p.breed)} &bull; ${esc(p.sex)} &bull; ${DB.ageText(p.dob)}</p>
        <div class="pet-reminder ${cls}">${reminder}</div>
        <div class="pet-next"><i class="fa-regular fa-calendar"></i> ${next ? "Next visit: <strong>" + UI.fmtDate(next.date) + " " + esc(next.time) + "</strong>" : "No upcoming visit"}</div>
      </article>`;
    }).join("") || '<p class="empty-cell"><i class="fa-solid fa-paw"></i> No pets yet. Use “Register a New Pet” below.</p>';
  }

  /* ---------- my appointments ---------- */
  function renderAppointments() {
    const list = DB.load("appointments").filter(a => a.owner === ownerName)
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    $("myApptBody").innerHTML = list.map(a =>
      `<tr><td class="bold">${UI.fmtDate(a.date)}<br><span class="sub-text">${esc(a.time)}</span></td><td>${esc(a.pet)}</td><td>${esc(a.reason)}</td><td>${esc(a.vet)}</td>
       <td><span class="status-badge ${a.status === "CANCELLED" ? "st-bad" : "st-ok"}">${esc(a.status)}</span></td></tr>`).join("")
      || '<tr><td colspan="5" class="empty-cell"><i class="fa-regular fa-calendar"></i> No appointments yet.</td></tr>';
    const up = list.filter(a => a.date >= DB.today() && a.status !== "CANCELLED").sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
    $("nextApptChip").innerHTML = up
      ? `<i class="fa-regular fa-calendar-check"></i> Next: ${esc(up.pet)} on ${UI.fmtDate(up.date)} at ${esc(up.time)}`
      : '<i class="fa-regular fa-calendar-check"></i> No upcoming visit';
  }

  /* ---------- clinic vets ---------- */
  function renderVets() {
    $("clientVets").innerHTML = DB.vets.all().map(v => {
      const a = DB.vets.availability(v);
      return `<div class="vet-row"><span class="chip-avatar">${esc(UI.initials(v.name))}</span>
        <div class="vet-info"><strong>${esc(v.name)}</strong><small>${esc(v.specialty)}</small></div>
        <span class="avail-chip avail-${a.key}">${a.label}</span></div>`;
    }).join("");
  }

  /* ---------- register a new pet ---------- */
  const BREEDS = {
    DOG: ["Aspin", "Shih Tzu", "Golden Retriever", "Labrador Retriever", "Poodle", "Pomeranian", "Siberian Husky", "Beagle", "Doberman", "German Shepherd", "Chihuahua", "Pug", "Mixed Breed"],
    CAT: ["Puspin", "Persian", "Siamese", "Maine Coon", "British Shorthair", "Bengal", "Ragdoll", "Mixed Breed"],
    REPTILE: ["Turtle", "Tortoise", "Bearded Dragon", "Iguana", "Gecko", "Snake"]
  };
  function fillBreeds() { $("clientBreeds").innerHTML = BREEDS[$("petSpecies").value].map(b => `<option value="${b}">`).join(""); }
  $("petSpecies").addEventListener("change", () => { fillBreeds(); $("petBreed").value = ""; });
  fillBreeds();
  UI.dobPicker("petDob", { ageId: "petAge" });
  $("ownerFullName").value = ownerName;
  $("ownerPhone").value = ownerContact();

  let petPhoto = "";
  $("petPhotoInput").addEventListener("change", (e) => {
    const f = e.target.files[0]; if (!f) return;
    UI.resizeImage(f, 360, (url) => { petPhoto = url; $("petPhotoPreview").innerHTML = `<img src="${url}" alt="Pet photo" />`; });
  });

  $("clientPetForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!$("petDob").value) { notify("warning", "Please choose your pet's date of birth (month, day and year)."); return; }
    const p = DB.patients.add({
      name: $("petName").value.trim(), species: $("petSpecies").value, breed: $("petBreed").value.trim(),
      sex: $("petSex").value, repro: "Intact", color: "Not specified", dob: $("petDob").value,
      owner: ownerName, contact: $("ownerPhone").value.trim(), address: ownerAddress(), photo: petPhoto
    });
    e.target.reset(); UI.setDob("petDob", ""); $("petAge").value = ""; $("ownerFullName").value = ownerName; $("ownerPhone").value = p.contact;
    petPhoto = ""; $("petPhotoPreview").innerHTML = '<i class="fa-solid fa-paw"></i>'; fillBreeds();
    notify("success", `${p.name} is now registered with Bethlehem Animal Clinic! 🐾`, "Pet Registered", "fa-paw");
    renderPets();
  });

  /* ---------- request an appointment ---------- */
  const reqModal = $("apptRequestModal");
  UI.modalBackdropClose(reqModal);
  $("openApptRequestBtn").addEventListener("click", () => {
    const pets = ownerPets();
    if (!pets.length) { notify("warning", "Please register a pet first.", "No Pets Yet"); return; }
    $("apptRequestForm").reset();
    $("reqPet").innerHTML = pets.map(p => `<option value="${p.id}">${esc(p.name)} (${esc(p.breed)})</option>`).join("");
    $("reqVet").innerHTML = DB.vets.all().map(v => {
      const a = DB.vets.availability(v);
      return `<option value="${esc(v.name)}"${a.key === "leave" ? " disabled" : ""}>${esc(v.name)} - ${a.label}</option>`;
    }).join("");
    $("reqDate").min = DB.today();
    reqModal.classList.add("active");
  });
  $("closeApptRequest").addEventListener("click", () => reqModal.classList.remove("active"));
  $("cancelApptRequest").addEventListener("click", () => reqModal.classList.remove("active"));

  $("apptRequestForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const p = DB.patients.get($("reqPet").value);
    const appts = DB.load("appointments");
    const date = $("reqDate").value, time = $("reqTime").value, vet = $("reqVet").value;
    if (appts.some(a => a.date === date && a.time === time && a.vet === vet && a.status !== "CANCELLED")) {
      notify("error", "That time slot is already taken for this veterinarian. Please choose another time.", "Slot Not Available");
      return;
    }
    const max = appts.reduce((m, a) => Math.max(m, /^APT-/.test(a.id) ? parseInt(a.id.replace(/\D/g, ""), 10) : 0), 0);
    const id = "APT-" + String(max + 1).padStart(3, "0");
    appts.unshift({ id, type: "SCHEDULED", pet: p.name, species: `${p.species.charAt(0)}${p.species.slice(1).toLowerCase()} (${p.breed})`,
      owner: ownerName, contact: p.contact, date, time, vet, reason: $("reqReason").value, status: "SCHEDULED" });
    DB.save("appointments", appts);
    DB.audit("Requested appointment", `${id} for ${p.name} on ${date} ${time}`, "Appointments");
    DB.feedPush({ type: "info", icon: "fa-calendar-plus", perm: "appointments", title: "New appointment request",
      msg: `${ownerName} booked ${p.name} on ${UI.fmtDate(date)} at ${time}.` });
    reqModal.classList.remove("active");
    notify("success", `Your request for ${p.name} on ${UI.fmtDate(date)} at ${time} was sent. See you soon! 🐶`, "Appointment Requested", "fa-calendar-check");
    renderAppointments(); renderPets();
  });

  /* ---------- smooth scroll for the side menu ---------- */
  document.querySelectorAll('.sidebar-nav a[href^="#"]').forEach(a => a.addEventListener("click", (e) => {
    e.preventDefault();
    const t = document.querySelector(a.getAttribute("href")); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
  }));

  renderPets(); renderAppointments(); renderVets();
});

/* =====================================================================
   store.js  -  Shared clinic database (browser localStorage)
   ---------------------------------------------------------------------
   One place for the data that more than one page needs, so a patient
   registered in "Patient Records" shows up in Appointments, Consultations,
   Confined Patients, the Dashboard, etc.

   What is stored here:
     patients      - pets + owner details (photo, date of birth, status)
     vets          - veterinarians and their availability
     products      - inventory catalogue (Product Management)
     batches       - stock batches (Stock Management, used First-In First-Out)
     appointments  - appointment registry (used by Dashboard + Appointments)
     cages / inpatients - ward data (used by Dashboard + Confined Patients)
     users         - staff + client login accounts (used by Login and User Accounts)
     audit         - audit trail (who logged in, archived, edited ...)
     feed          - events that other users get notified about

   Load this file BEFORE auth.js and every page script.
   NOTE: browser storage is for demo/testing. For real use, replace the
   read/write functions below with calls to a backend database.
   ===================================================================== */
(function () {
  "use strict";

  var KEY = "bacDB_v5";   // name of the storage slot
  var VERSION = 6;
  var cache = null;

  /* ---------- date helpers (everything uses the REAL current date) ---------- */
  function pad(n) { return String(n).padStart(2, "0"); }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function today() { return iso(new Date()); }
  function dayOffset(n) { var d = new Date(); d.setDate(d.getDate() + n); return iso(d); }
  function nowStamp() { var d = new Date(); return iso(d) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function parseISO(s) { var p = String(s).slice(0, 10).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function daysBetween(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 86400000); }

  // Age text from a date of birth, e.g. "1 yr 4 mos"
  function ageText(dob) {
    if (!dob) return "Not recorded";
    var b = parseISO(dob), n = new Date();
    var months = (n.getFullYear() - b.getFullYear()) * 12 + (n.getMonth() - b.getMonth());
    if (n.getDate() < b.getDate()) months--;
    if (months < 0) return "Not recorded";
    var y = Math.floor(months / 12), m = months % 12;
    var parts = [];
    if (y) parts.push(y + (y === 1 ? " yr" : " yrs"));
    if (m || !y) parts.push(m + (m === 1 ? " mo" : " mos"));
    return parts.join(" ");
  }

  /* ---------- seed (first-run sample data) ---------- */
  // The sample appointments/ward data were written for 16 Oct 2026.
  // We shift every date so "16 Oct" becomes the real today.
  var SEED_BASE = "2026-10-16";
  function shiftDates(obj, delta) {
    if (typeof obj === "string") {
      var m = obj.match(/^(\d{4}-\d{2}-\d{2})(.*)$/);
      if (!m) return obj;
      var d = parseISO(m[1]); d.setDate(d.getDate() + delta);
      return iso(d) + m[2];
    }
    if (Array.isArray(obj)) return obj.map(function (x) { return shiftDates(x, delta); });
    if (obj && typeof obj === "object") {
      var o = {}; Object.keys(obj).forEach(function (k) { o[k] = shiftDates(obj[k], delta); });
      return o;
    }
    return obj;
  }

  var RAW = {"appointments": [{"id": "APT-001", "type": "SCHEDULED", "pet": "Mochi", "species": "Dog (Shih Tzu)", "owner": "Patricia Garcia", "contact": "09238996752", "date": "2026-10-16", "time": "09:30 AM", "vet": "Dr. Alexis Cruz, DVM", "reason": "Annual 5-in-1 Booster", "status": "CONFIRMED"}, {"id": "APT-002", "type": "SCHEDULED", "pet": "Max", "species": "Dog (Golden Retriever)", "owner": "Juan Carlos", "contact": "09238996752", "date": "2026-10-16", "time": "10:30 AM", "vet": "Dr. Alexander Virtuz, DVM", "reason": "Ear Infection Follow-up", "status": "SCHEDULED"}, {"id": "APT-003", "type": "SCHEDULED", "pet": "Blacky", "species": "Cat (Aspin)", "owner": "Sophia Tieves", "contact": "09463692985", "date": "2026-10-16", "time": "01:30 PM", "vet": "Dr. Alexis Cruz, DVM", "reason": "Rabies Vaccination & Deworming", "status": "CHECKED-IN"}, {"id": "WLK-001", "type": "WALK-IN", "pet": "Veerus", "species": "Dog (Doberman)", "owner": "Nicole Sison", "contact": "09357046343", "date": "2026-10-15", "time": "02:30 PM", "vet": "Dr. Alexis Cruz, DVM", "reason": "Emergency Vomiting & Lethargy Check", "status": "IN CONSULTATION"}], "cages": [{"cageNum": "01", "status": "AVAILABLE", "patientId": null}, {"cageNum": "02", "status": "AVAILABLE", "patientId": null}, {"cageNum": "03", "status": "ISOLATION", "patientId": "INP-001"}, {"cageNum": "04", "status": "AVAILABLE", "patientId": null}, {"cageNum": "05", "status": "RESERVED", "patientId": null}, {"cageNum": "06", "status": "OCCUPIED", "patientId": "INP-002"}, {"cageNum": "07", "status": "AVAILABLE", "patientId": null}, {"cageNum": "08", "status": "OCCUPIED", "patientId": "INP-003"}, {"cageNum": "09", "status": "CLEANING", "patientId": null}, {"cageNum": "10", "status": "OCCUPIED", "patientId": "INP-004"}, {"cageNum": "11", "status": "AVAILABLE", "patientId": null}, {"cageNum": "12", "status": "AVAILABLE", "patientId": null}], "inpatients": [{"id": "INP-001", "pet": "Veerus", "species": "Dog (Doberman)", "owner": "Nicole Sison", "contact": "09357046343", "admitDate": "2026-10-14 08:30", "cageNum": "03", "wardType": "ISOLATION", "diagnosis": "Parvovirus Gastroenteritis (Severe)", "vet": "Dr. Alexis Cruz, DVM", "treatment": "IV Fluid Therapy with 0.9% NaCl + KCl CRI @ 25ml/hr. Ondansetron IV BID. Strict barrier nursing.", "vitalsLog": [{"time": "2026-10-14 09:00", "temp": "39.4", "hr": "135", "rr": "28", "weight": "22.0", "crt": "Pale, CRT 2.5s", "staff": "Mark Santos"}, {"time": "2026-10-15 08:00", "temp": "38.8", "hr": "115", "rr": "22", "weight": "21.8", "crt": "Pink, CRT 2.0s", "staff": "Mark Santos"}], "medsLog": [{"time": "2026-10-14 09:15", "name": "Ondansetron 4mg", "dose": "2mL IV Push", "staff": "Dr. Alexis Cruz", "remarks": "Nausea subsided"}, {"time": "2026-10-14 18:00", "name": "Metronidazole 250mg", "dose": "10mL IV Infusion", "staff": "Mark Santos", "remarks": "Completed in 30 mins"}, {"time": "2026-10-15 08:30", "name": "Ondansetron 4mg", "dose": "2mL IV Push", "staff": "Mark Santos", "remarks": "Tolerating well"}], "progressNotes": [{"time": "2026-10-15 09:30", "vet": "Dr. Alexis Cruz, DVM", "note": "Patient is brighter today. No vomiting for the last 14 hours. Stool still loose but frequency reduced. Continuing IV hydration."}]}, {"id": "INP-002", "pet": "Luna", "species": "Cat (Persian)", "owner": "Sophia Tieves", "contact": "09463692985", "admitDate": "2026-10-15 09:00", "cageNum": "06", "wardType": "OCCUPIED", "diagnosis": "Post-Surgical Ovariohysterectomy Recovery", "vet": "Dr. Alexis Cruz, DVM", "treatment": "Meloxicam analgesia. Wound inspection BID. E-collar maintenance.", "vitalsLog": [{"time": "2026-10-15 10:00", "temp": "38.3", "hr": "140", "rr": "26", "weight": "3.5", "crt": "Pink, CRT 1.5s", "staff": "Sarah Jenkins"}], "medsLog": [{"time": "2026-10-15 10:30", "name": "Meloxicam 0.5%", "dose": "0.2mL SC", "staff": "Dr. Alexis Cruz", "remarks": "Pain management"}], "progressNotes": [{"time": "2026-10-15 11:00", "vet": "Dr. Alexis Cruz, DVM", "note": "Recovering smoothly from anesthesia. Incision clean and dry. No active bleeding."}]}, {"id": "INP-003", "pet": "Moli", "species": "Turtle (Reptile)", "owner": "Jon Jon San Jose", "contact": "09238996752", "admitDate": "2026-10-14 14:00", "cageNum": "08", "wardType": "OCCUPIED", "diagnosis": "Severe Metabolic Calcium Depletion", "vet": "Dr. Alexander Virtuz, DVM", "treatment": "Calcium Glubionate oral + 12-hour UVB heating schedule.", "vitalsLog": [{"time": "2026-10-14 15:00", "temp": "25.5", "hr": "42", "rr": "12", "weight": "1.2", "crt": "N/A", "staff": "Mark Santos"}], "medsLog": [{"time": "2026-10-15 09:00", "name": "Calcium Glubionate", "dose": "0.5mL Oral", "staff": "Mark Santos", "remarks": "Given with small feed"}], "progressNotes": [{"time": "2026-10-15 10:00", "vet": "Dr. Alexander Virtuz, DVM", "note": "Shell integrity remains fragile but patient is more active under UVB lamp."}]}, {"id": "INP-004", "pet": "Buddy", "species": "Dog (Golden Retriever)", "owner": "Juan Carlos", "contact": "09238996752", "admitDate": "2026-10-15 11:00", "cageNum": "10", "wardType": "OCCUPIED", "diagnosis": "Post-Dental Prophylaxis Monitoring", "vet": "Dr. Alexander Virtuz, DVM", "treatment": "Post-extubation monitoring. Soft diet for 3 days.", "vitalsLog": [{"time": "2026-10-15 11:30", "temp": "38.2", "hr": "105", "rr": "20", "weight": "29.0", "crt": "Pink, CRT 1.5s", "staff": "Mark Santos"}], "medsLog": [{"time": "2026-10-15 11:45", "name": "Amoxicillin-Clav", "dose": "1 tab oral", "staff": "Mark Santos", "remarks": "Post-dental antibiotic"}], "progressNotes": [{"time": "2026-10-15 12:30", "vet": "Dr. Alexander Virtuz, DVM", "note": "Awake and stable in kennel. Oral bleeding stopped."}]}], "histories": [{"id": "PT-001", "pet": "Max", "species": "DOG", "breed": "Golden Retriever", "age": "1 yr", "sex": "Male Neutered", "dob": "2025-06-12", "owner": "Juan Carlos", "contact": "09238996752", "allergies": "Beef Protein", "currentCondition": "Otitis Externa (Improving)", "status": "Active Out-patient", "lastVisit": "2026-10-15", "vaccineStatus": "DUE SOON", "timeline": [{"type": "CONSULTATION", "date": "2026-10-15 10:45 AM", "vet": "Dr. Alexis Cruz, DVM", "title": "Otitis Externa Follow-up Examination", "details": "Both ear canals examined. Mild erythema in right canal, swelling significantly resolved. Prescribed continuation of Otic Drops for 5 more days.", "icon": "fa-stethoscope", "dotClass": "dot-consult"}, {"type": "LAB", "date": "2026-10-15 10:55 AM", "vet": "Dr. Alexis Cruz, DVM", "title": "Ear Cytology Re-check", "details": "Microscopic analysis revealed 1+ Malassezia yeast (reduced from 3+ on initial consult). Intact squamous cells observed.", "labKey": "LAB-001", "icon": "fa-microscope", "dotClass": "dot-lab"}, {"type": "VACCINE", "date": "2026-09-13 09:30 AM", "vet": "Dr. Alexis Cruz, DVM", "title": "Vanguard 5-in-1 Annual Booster", "details": "1.0 mL SubQ administered (Batch #VG-9945). No immediate hypersensitivity reaction.", "icon": "fa-syringe", "dotClass": "dot-vaccine"}, {"type": "CONFINEMENT", "date": "2026-04-10 to 2026-04-12", "vet": "Dr. Alexander Virtuz, DVM", "title": "Post-Castration Surgical Ward Confinement", "details": "Routine neutering recovery in Cage 04. Fluid hydration and analgesia administered. Discharged healthy.", "icon": "fa-hospital", "dotClass": "dot-confinement"}], "vaccinations": [{"name": "Vanguard 5-in-1 Annual Booster", "dose": "1.0 mL SubQ", "lot": "VG-9945", "mfg": "Zoetis", "exp": "2027-08-15", "dateGiven": "2026-09-13", "nextDue": "2026-10-28", "vet": "Dr. Alexis Cruz, DVM", "remarks": "Annual core booster", "status": "DUE SOON"}, {"name": "Rabisin 1mL Rabies Vaccine", "dose": "1.0 mL SubQ", "lot": "RB-3321", "mfg": "Boehringer Ingelheim", "exp": "2027-11-20", "dateGiven": "2026-03-01", "nextDue": "2027-03-01", "vet": "Dr. Alexis Cruz, DVM", "remarks": "Annual rabies compliance", "status": "COMPLETED"}, {"name": "Drontal Plus Deworming", "dose": "3 Tablets Oral", "lot": "DP-7721", "mfg": "Elanco", "exp": "2028-01-10", "dateGiven": "2026-07-15", "nextDue": "2026-10-15", "vet": "Mark Santos (Tech)", "remarks": "Quarterly broad-spectrum deworming", "status": "DUE TODAY"}], "labs": [{"key": "LAB-001", "name": "Ear Cytology (Bilateral)", "date": "2026-10-15", "vet": "Dr. Alexis Cruz, DVM", "summary": "1+ Malassezia yeast, Intact epithelial cells", "parameters": [{"param": "Malassezia Yeast", "result": "1+ (Few)", "ref": "Negative / Occasional", "interp": "Markedly Improved"}, {"param": "Cocci Bacteria", "result": "None Detected", "ref": "Negative", "interp": "Normal"}, {"param": "Rod Bacteria", "result": "None Detected", "ref": "Negative", "interp": "Normal"}, {"param": "Inflammatory Cells", "result": "Rare Neutrophils", "ref": "Negative", "interp": "Normal"}], "interpretation": "Significant clinical response to topical antifungal treatment. Ear canal inflammation has subsided."}, {"key": "LAB-002", "name": "Pre-Operative CBC Blood Chemistry", "date": "2026-04-10", "vet": "Dr. Alexander Virtuz, DVM", "summary": "WBC: 10.2, HCT: 44.5%, ALT: 35 U/L", "parameters": [{"param": "WBC", "result": "10.2 x10^9/L", "ref": "6.0 - 17.0", "interp": "Normal"}, {"param": "RBC", "result": "7.1 x10^12/L", "ref": "5.5 - 8.5", "interp": "Normal"}, {"param": "Platelets", "result": "320 x10^9/L", "ref": "200 - 500", "interp": "Normal"}, {"param": "ALT (Liver)", "result": "35 U/L", "ref": "10 - 100", "interp": "Normal"}, {"param": "Creatinine (Kidney)", "result": "1.1 mg/dL", "ref": "0.5 - 1.5", "interp": "Normal"}], "interpretation": "Organ function and hematology within normal clinical limits. Cleared for general anesthesia."}], "audits": [{"timestamp": "2026-10-15 11:10 AM", "staff": "Dr. Alexis Cruz, DVM", "section": "Diagnosis & Plan", "original": "Prescribed 14 days drops", "corrected": "Updated to 5 more days follow-up", "reason": "Patient ear showed rapid resolution of yeast colonies on re-check."}]}, {"id": "PT-002", "pet": "Blacky", "species": "CAT", "breed": "Aspin", "age": "3 yrs", "sex": "Male Castrated", "dob": "2023-04-10", "owner": "Sophia Tieves", "contact": "09463692985", "allergies": "None Documented", "currentCondition": "Feline Viral Rhinotracheitis (Resolved)", "status": "Active Out-patient", "lastVisit": "2026-09-14", "vaccineStatus": "OVERDUE", "timeline": [{"type": "VACCINE", "date": "2025-08-10 02:00 PM", "vet": "Dr. Alexis Cruz, DVM", "title": "Felocell 4 Feline Core Vaccine", "details": "1.0 mL SubQ administered (Batch #FC-1102).", "icon": "fa-syringe", "dotClass": "dot-vaccine"}], "vaccinations": [{"name": "Felocell 4 Feline Core", "dose": "1.0 mL SubQ", "lot": "FC-1102", "mfg": "Zoetis", "exp": "2026-08-10", "dateGiven": "2025-08-10", "nextDue": "2026-08-10", "vet": "Dr. Alexis Cruz, DVM", "remarks": "Feline distemper/calici/herpes", "status": "OVERDUE"}], "labs": [], "audits": []}, {"id": "PT-003", "pet": "Veerus", "species": "DOG", "breed": "Doberman", "age": "2 yrs", "sex": "Female Spayed", "dob": "2024-02-18", "owner": "Nicole Sison", "contact": "09357046343", "allergies": "Penicillin Antibiotics", "currentCondition": "Parvovirus Enteritis (Confined)", "status": "Confined In-Patient", "lastVisit": "2026-10-15", "vaccineStatus": "OVERDUE", "timeline": [{"type": "CONFINEMENT", "date": "2026-10-14 08:30 AM", "vet": "Dr. Alexis Cruz, DVM", "title": "Admitted to Isolation Ward Cage 03", "details": "Severe vomiting, bloody diarrhea. Started on continuous LRS IV rehydration and antiemetics.", "icon": "fa-hospital", "dotClass": "dot-confinement"}, {"type": "LAB", "date": "2026-10-14 08:45 AM", "vet": "Dr. Alexis Cruz, DVM", "title": "Canine Parvovirus Antigen Rapid Test", "details": "Fecal swab yielded strong positive test line (CPV Antigen Positive).", "labKey": "LAB-003", "icon": "fa-microscope", "dotClass": "dot-lab"}], "vaccinations": [{"name": "Vanguard 5-in-1 Dose 1", "dose": "1.0 mL SubQ", "lot": "VG-8812", "mfg": "Zoetis", "exp": "2025-05-10", "dateGiven": "2024-05-10", "nextDue": "2024-06-01", "vet": "Dr. Alexis Cruz, DVM", "remarks": "Course lapsed / uncompleted puppy series", "status": "OVERDUE"}], "labs": [{"key": "LAB-003", "name": "Canine Parvovirus Antigen Rapid Test", "date": "2026-10-14", "vet": "Dr. Alexis Cruz, DVM", "summary": "CPV Antigen Positive (+)", "parameters": [{"param": "CPV Antigen", "result": "POSITIVE (+)", "ref": "Negative", "interp": "Critical Viral Enteritis"}], "interpretation": "Immediate isolation and aggressive supportive fluid therapy required."}], "audits": []}, {"id": "PT-004", "pet": "Moli", "species": "REPTILE", "breed": "Turtle", "age": "2 yrs", "sex": "Male Intact", "dob": "2024-08-01", "owner": "Jon Jon San Jose", "contact": "09238996752", "allergies": "None Documented", "currentCondition": "Metabolic Bone Disease", "status": "Active Out-patient", "lastVisit": "2026-10-15", "vaccineStatus": "COMPLETED", "timeline": [{"type": "CONSULTATION", "date": "2026-10-15 09:00 AM", "vet": "Dr. Alexander Virtuz, DVM", "title": "Carapace Softness Evaluation", "details": "Shell texture improved compared to initial presentation. Continued oral calcium protocol.", "icon": "fa-stethoscope", "dotClass": "dot-consult"}], "vaccinations": [], "labs": [], "audits": []}], "consultations": [{"id": "CAS-001", "date": "2026-10-15", "pet": "Max", "species": "Dog (Golden Retriever)", "owner": "Juan Carlos", "weight": "28.5 kg", "temp": "38.7 °C", "hr": "110 bpm", "complaint": "Frequent head shaking, scratching ears.", "diagnosis": "Otitis Externa secondary to Malassezia", "prognosis": "Favorable", "lab": "Ear Cytology", "vet": "Dr. Alexis Cruz, DVM", "status": "Finalized", "treatment": "Cleaned both ears with antiseptic flush. Prescribed Otic Suspension drops 4 drops BID for 14 days. Follow-up cleaning after 2 weeks."}, {"id": "CAS-002", "date": "2026-10-15", "pet": "Moli", "species": "Turtle (Reptile)", "owner": "Jon Jon San Jose", "weight": "1.2 kg", "temp": "25.2 °C", "hr": "45 bpm", "complaint": "Softening of carapace shell and reduced appetite.", "diagnosis": "Metabolic Bone Disease (Mild)", "prognosis": "Favorable", "lab": "CBC Blood Chemistry", "vet": "Dr. Alexander Virtuz, DVM", "status": "Completed", "treatment": "Administered oral Calcium Glubionate 0.5mL daily. Advised increasing UVB photoperiod to 12 hours daily."}, {"id": "CAS-003", "date": "2026-10-14", "pet": "Veerus", "species": "Dog (Doberman)", "owner": "Nicole Sison", "weight": "22.0 kg", "temp": "39.4 °C", "hr": "135 bpm", "complaint": "Lethargy, persistent vomiting for 24 hours.", "diagnosis": "Acute Gastroenteritis / Suspected Parvo", "prognosis": "Guarded", "lab": "Rapid Test Kit (Parvo / Distemper)", "vet": "Dr. Alexis Cruz, DVM", "status": "Draft", "treatment": "Placed on IV Fluid Therapy (LRS 50ml/hr). Administered Ondansetron IV. Awaiting full blood panel results."}]};

  function seed() {
    var delta = daysBetween(SEED_BASE, today());
    var patients = [
      { id: "PT-001", name: "Max",    species: "DOG",     breed: "Golden Retriever", sex: "Male",   repro: "Neutered", color: "Golden",     dob: "2025-06-12", owner: "Juan Carlos",      contact: "09238996752", address: "025 Carlo St. Tatala, Rizal",   status: "ACTIVE", photo: "", registered: "2025-06-12" },
      { id: "PT-002", name: "Blacky", species: "CAT",     breed: "Aspin",            sex: "Male",   repro: "Castrated", color: "Black",      dob: "2023-04-10", owner: "Sophia Tieves",    contact: "09463692985", address: "111 Ojeda St. Calvon",          status: "ACTIVE", photo: "", registered: "2023-05-02" },
      { id: "PT-003", name: "Veerus", species: "DOG",     breed: "Doberman",         sex: "Female", repro: "Spayed",   color: "Black & Tan", dob: "2024-02-18", owner: "Nicole Sison",     contact: "09357046343", address: "Don St. Batingan, Rizal",       status: "ACTIVE", photo: "", registered: "2024-03-01" },
      { id: "PT-004", name: "Moli",   species: "REPTILE", breed: "Turtle",           sex: "Male",   repro: "Intact",   color: "Green & Tan", dob: "2024-08-01", owner: "Jon Jon San Jose", contact: "09238996752", address: "143 Mahal St. Macamot",         status: "ACTIVE", photo: "", registered: "2024-08-15" },
      { id: "PT-005", name: "Mochi",  species: "DOG",     breed: "Shih Tzu",         sex: "Female", repro: "Spayed",   color: "White & Gold", dob: "2024-11-05", owner: "Patricia Garcia", contact: "09238996752", address: "12 Rosal St. Binangonan",       status: "ACTIVE", photo: "", registered: "2024-12-01" },
      { id: "PT-006", name: "Luna",   species: "CAT",     breed: "Persian",          sex: "Female", repro: "Spayed",   color: "White",      dob: "2023-09-20", owner: "Sophia Tieves",    contact: "09463692985", address: "111 Ojeda St. Calvon",          status: "ACTIVE", photo: "", registered: "2023-10-10" },
      { id: "PT-007", name: "Buddy",  species: "DOG",     breed: "Golden Retriever", sex: "Male",   repro: "Intact",   color: "Cream",      dob: "2022-01-15", owner: "Juan Carlos",      contact: "09238996752", address: "025 Carlo St. Tatala, Rizal",   status: "ACTIVE", photo: "", registered: "2022-02-20" }
    ];

    var vets = [
      { id: "VET-001", name: "Dr. Alexis Cruz, DVM",      specialty: "General Practice & Surgery", days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], hours: "9:00 AM - 5:00 PM", status: "AVAILABLE" },
      { id: "VET-002", name: "Dr. Alexander Virtuz, DVM", specialty: "Internal Medicine",          days: ["Mon", "Tue", "Wed", "Fri", "Sat"],         hours: "10:00 AM - 6:00 PM", status: "IN CONSULTATION" },
      { id: "VET-003", name: "Dr. Juan Cruz, DVM",        specialty: "Dentistry & Exotics",        days: ["Tue", "Thu", "Sat"],                       hours: "9:00 AM - 3:00 PM", status: "ON LEAVE" }
    ];

    // Product Management (catalogue). Stock lives in "batches".
    var products = [
      { id: "PRD-001", code: "INV-MED-001", name: "Amoxicillin",                         category: "Medicine",          form: "Tablet",     strength: "250 mg",  unit: "Tablets", reorder: 30, supplier: "VetPharma Logistics Phils.",   status: "ACTIVE" },
      { id: "PRD-002", code: "INV-MED-004", name: "Cefalexin",                           category: "Medicine",          form: "Capsule",    strength: "500 mg",  unit: "Capsules", reorder: 20, supplier: "VetPharma Logistics Phils.",  status: "ACTIVE" },
      { id: "PRD-003", code: "INV-MED-005", name: "Metronidazole",                       category: "Medicine",          form: "Tablet",     strength: "500 mg",  unit: "Tablets", reorder: 20, supplier: "VetPharma Logistics Phils.",   status: "ACTIVE" },
      { id: "PRD-004", code: "INV-VAC-001", name: "Vanguard 5-in-1 Canine Core Vaccine", category: "Vaccine",           form: "Injectable", strength: "1 mL",    unit: "Vials",   reorder: 10, supplier: "Zoetis Animal Health Phils.",  status: "ACTIVE" },
      { id: "PRD-005", code: "INV-VAC-002", name: "Rabisin Rabies Vaccine",              category: "Vaccine",           form: "Injectable", strength: "1 mL",    unit: "Vials",   reorder: 5,  supplier: "Boehringer Ingelheim Phils.",  status: "ACTIVE" },
      { id: "PRD-006", code: "INV-SUP-001", name: "Sterile Surgical Gloves",             category: "Medical Supply",    form: "Box",        strength: "Size 7.0", unit: "Boxes",  reorder: 10, supplier: "MedLine Hospital Supplies",    status: "ACTIVE" },
      { id: "PRD-008", code: "INV-MED-006", name: "Otic Yeast Cleanser & Drops",        category: "Medicine",          form: "Eye / Ear Drops", strength: "15 mL", unit: "Bottles", reorder: 5,  supplier: "Biovet Diagnostics Inc.",      status: "ACTIVE" },
      { id: "PRD-009", code: "INV-MED-007", name: "L-Lysine Supplement",                 category: "Medicine",          form: "Gel",        strength: "100 g",   unit: "Tubes",   reorder: 5,  supplier: "VetPharma Logistics Phils.",   status: "ACTIVE" },
      { id: "PRD-007", code: "INV-LAB-001", name: "Canine Parvovirus Antigen Rapid Test Kit", category: "Laboratory Supply", form: "Kit",   strength: "N/A",     unit: "Kits",    reorder: 5,  supplier: "Biovet Diagnostics Inc.",      status: "ACTIVE" }
    ];

    function B(id, pid, lot, qty, recvOff, expOff, po, price) {
      return { id: id, productId: pid, lot: lot, qty: qty, qtyIn: qty, received: dayOffset(recvOff), expiry: dayOffset(expOff), po: po, price: price, status: "ACTIVE",
               ledger: [{ time: dayOffset(recvOff) + " 09:00", type: "STOCK IN", change: qty, reason: "Received " + po, staff: "Alexander Virtuz" }] };
    }
    var batches = [
      B("BCH-001", "PRD-001", "AMX-2026-01", 40,  -120, 300, "PO-2026-0841", 18),
      B("BCH-002", "PRD-001", "AMX-2026-09", 80,  -20,  420, "PO-2026-1021", 18),
      B("BCH-003", "PRD-002", "CEF-2026-02", 14,  -200, 12,  "PO-2026-0412", 25),   // expires in 12 days -> "expiring soon"
      B("BCH-004", "PRD-004", "VG-9945",     28,  -45,  300, "PO-2026-1102", 450),
      B("BCH-005", "PRD-005", "RB-0101-OLD", 8,   -400, -20, "PO-2025-7712", 250),  // already expired
      B("BCH-006", "PRD-005", "RB-2026-07",  12,  -15,  500, "PO-2026-1150", 250),
      B("BCH-007", "PRD-006", "GLV-2026-03", 6,   -60,  600, "PO-2026-0019", 280),  // low stock (6 <= 10)
      B("BCH-009", "PRD-008", "OTC-2026-11", 10, -40, 400, "PO-2026-1033", 320),
      B("BCH-010", "PRD-009", "LYS-2026-05", 12, -35, 380, "PO-2026-1040", 410),
      B("BCH-008", "PRD-007", "CPV-2026-44", 15,  -30,  330, "PO-2026-0980", 380)
      // Metronidazole has no batch -> OUT OF STOCK example
    ];

    function RX(id, off, pid, pet, species, owner, prod, med, qty, unit, dosage, vet, status) {
      return { id: id, patientId: pid, pet: pet, species: species, owner: owner, productId: prod, medication: med, qty: qty, unit: unit,
               dosage: dosage, vet: vet, prescribed: dayOffset(off), status: status, dispensedAt: status === "DISPENSED" ? dayOffset(off) : "", dispensedBy: status === "DISPENSED" ? "Alexander Virtuz" : "" };
    }
    var prescriptions = [
      RX("RX-2026-001", -2, "PT-001", "Max",    "Dog", "Juan Carlos",   "PRD-001", "Amoxicillin 250 mg Tablet",        14, "Tablets", "1 tablet, twice daily, after meals for 7 days",     "Dr. Alexis Cruz, DVM", "DISPENSED"),
      RX("RX-2026-002", -2, "PT-003", "Veerus", "Dog", "Nicole Sison",  "PRD-003", "Metronidazole 500 mg Tablet", 10, "Tablets", "1/2 tablet twice daily for 5 days", "Dr. Alexis Cruz, DVM", "DISPENSED"),
      RX("RX-2026-003", 0,  "PT-002", "Blacky", "Cat", "Sophia Tieves", "PRD-009", "L-Lysine Supplement Gel 100 g",     1, "Tubes",   "1/2 teaspoon once daily, mixed in wet food for 30 days", "Dr. Alexander Virtuz, DVM", "PENDING")
    ];

    var audit = [
      { id: 1, time: dayOffset(-2) + " 08:30:12", user: "Alexander Virtuz", role: "Super Admin", module: "Authentication", action: "Login",              detail: "Signed in successfully" },
      { id: 2, time: dayOffset(-2) + " 09:05:41", user: "Sarah Jenkins",    role: "Receptionist", module: "Patient Records", action: "Registered patient", detail: "Mochi (#PT-005) registered" },
      { id: 3, time: dayOffset(-1) + " 10:12:07", user: "Dr. Alexis Cruz, DVM", role: "Veterinarian", module: "Consultations", action: "Recorded consultation", detail: "Case CAS-001 for Max (#PT-001)" },
      { id: 4, time: dayOffset(-1) + " 15:40:55", user: "Alexis Virtuz",    role: "Clinic Admin", module: "Patient Records", action: "Archived patient",   detail: "Tobi (#PT-000) marked inactive" },
      { id: 5, time: dayOffset(0)  + " 08:01:30", user: "Mark Santos",      role: "Technician", module: "Authentication", action: "Login",            detail: "Signed in successfully" }
    ];

    return {
      v: VERSION,
      patients: patients, vets: vets, products: products, batches: batches,
      appointments: shiftDates(RAW.appointments, delta),
      cages: RAW.cages,
      inpatients: shiftDates(RAW.inpatients, delta),
      histories: RAW.histories,
      consultations: RAW.consultations,
      prescriptions: prescriptions,
      users: seedUsers(),
      audit: audit, feed: [], feedSeen: {}, alertState: {}, misc: {}
    };
  }

  /* ---------- user accounts ----------
     ONE list used by both the Login page and the User Accounts page.
     roleKey is the permission role (see ROLE_PERMISSIONS in auth.js).
     NOTE (demo only): passwords are plain text here. Before going live,
     move accounts to a real backend and store hashed passwords. */
  function seedUsers() {
    function U(id, username, password, fullName, email, roleKey, bg, created, loginOffset) {
      return { id: id, username: username, password: password, fullName: fullName, email: email, roleKey: roleKey,
               status: "Active", lastLogin: loginOffset === null ? "" : dayOffset(loginOffset) + " 08:30",
               dateCreated: created, initialsBg: bg };
    }
    var list = [
      U("EMP-001", "superadmin", "password123",  "Alexander Virtuz",     "alexander@bethlehem.com",     "super-admin",  "bg-darkblue", "2024-01-01", 0),
      U("EMP-002", "admin",      "admin123",     "Alexis Virtuz",        "alexis.admin@bethlehem.com",  "admin",        "bg-blue",     "2024-02-15", -1),
      U("EMP-003", "vet",        "vet123",       "Dr. Alexis Cruz, DVM", "alexis.cruz@bethlehem.com",   "veterinarian", "bg-green",    "2024-03-01", -1),
      U("EMP-004", "vettech",    "tech123",      "Mark Santos",          "mark.santos@bethlehem.com",   "vet-tech",     "bg-orange",   "2024-05-10", 0),
      U("EMP-005", "reception",  "reception123", "Sarah Jenkins",        "sarah.jenkins@bethlehem.com", "receptionist", "bg-pink",     "2024-06-01", -2),
      U("CLT-001", "client",     "client123",    "Patricia Garcia",      "",                            "client",       "bg-blue",     "2024-06-01", null)
    ];
    // Keep passwords that were changed from "My Account" before accounts moved into the database
    try {
      var old = JSON.parse(localStorage.getItem("bacPasswords") || "{}");
      list.forEach(function (u) { if (old[u.username]) u.password = old[u.username]; });
    } catch (e) { /* ignore */ }
    return list;
  }

  // Adds data that older saved databases do not have yet (without wiping anything)
  function ensure(db) {
    var changed = false;
    if (!Array.isArray(db.users)) { db.users = seedUsers(); changed = true; }
    // v7 (non-destructive): Visits + patientId on every record
    if (!Array.isArray(db.visits)) {
      db.visits = [];
      ["appointments", "consultations", "inpatients"].forEach(function (k) {
        (db[k] || []).forEach(function (r) {
          if (!r.patientId) { var p = matchPatient(db, r.pet, r.owner); r.patientId = p ? p.id : ""; }
        });
      });
      (db.appointments || []).forEach(function (a) { syncAppt(db, a); });
      changed = true;
    }
    return changed;
  }

  /* ---------- load / save ---------- */
  function read() {
    if (cache) return cache;
    try { cache = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { cache = null; }
    if (!cache || cache.v !== VERSION) { cache = seed(); ensure(cache); write(); }
    else if (ensure(cache)) write();
    return cache;
  }
  function write() {
    try { localStorage.setItem(KEY, JSON.stringify(cache)); }
    catch (e) { /* storage full: keep working in memory */ }
  }

  function nextId(list, prefix, width) {
    var max = 0;
    list.forEach(function (x) {
      var n = parseInt(String(x.id).replace(/[^0-9]/g, ""), 10);
      if (!isNaN(n) && n > max) max = n;
    });
    return prefix + String(max + 1).padStart(width || 3, "0");
  }

  // Who is doing this action (from the logged-in session)
  function who() {
    var role = localStorage.getItem("userRole") || "";
    return { user: localStorage.getItem("userName") || "System", role: localStorage.getItem("userTitle") || role, key: role };
  }

  /* ---------- audit trail ---------- */
  function audit(action, detail, module, override) {
    var db = read(), w = who();
    var d = new Date();
    db.audit.unshift({
      id: (db.audit.length ? Math.max.apply(null, db.audit.map(function (a) { return a.id; })) : 0) + 1,
      time: iso(d) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds()),
      user: (override && override.user) || w.user, role: (override && override.role) || w.role,
      module: module || "System", action: action, detail: detail || ""
    });
    if (db.audit.length > 500) db.audit.length = 500;
    write();
  }

  /* ---------- notification feed (events other users should be told about) ---------- */
  function feedPush(item) {
    var db = read(), w = who();
    item.id = (db.feed.length ? db.feed[0].id : 0) + 1;
    item.time = Date.now();
    item.by = w.user;
    db.feed.unshift(item);
    if (db.feed.length > 50) db.feed.length = 50;
    write();
  }

  // Events created by OTHER users since this user last looked
  function feedUnseen(session) {
    var db = read(), name = session.name;
    var latest = db.feed.length ? db.feed[0].id : 0;
    if (db.feedSeen[name] === undefined) { db.feedSeen[name] = latest; write(); return []; }
    var last = db.feedSeen[name];
    db.feedSeen[name] = latest; write();
    return db.feed.filter(function (f) {
      return f.id > last && f.by !== name && (!f.perm || session.perms.indexOf(f.perm) !== -1);
    }).reverse();
  }

  /* ---------- patients ---------- */
  var patients = {
    all: function () { return read().patients; },
    match: function (pet, owner) { return matchPatient(read(), pet, owner); },
    active: function () { return read().patients.filter(function (p) { return p.status === "ACTIVE"; }); },
    get: function (id) { return read().patients.filter(function (p) { return p.id === id; })[0] || null; },
    byName: function (n) { return read().patients.filter(function (p) { return p.name.toLowerCase() === String(n).toLowerCase(); })[0] || null; },
    add: function (p) {
      var db = read();
      p.id = nextId(db.patients, "PT-", 3);
      p.status = "ACTIVE"; p.registered = today(); p.photo = p.photo || "";
      db.patients.push(p); write();
      audit("Registered patient", p.name + " (#" + p.id + ") registered for owner " + p.owner, "Patient Records");
      feedPush({ type: "info", icon: "fa-paw", perm: "patient-records", title: "New patient registered",
                 msg: p.name + " (#" + p.id + ") - owner " + p.owner + "." });
      return p;
    },
    update: function (id, patch) {
      var p = patients.get(id); if (!p) return null;
      Object.keys(patch).forEach(function (k) { p[k] = patch[k]; }); write();
      audit("Edited patient", p.name + " (#" + p.id + ") record updated", "Patient Records");
      return p;
    },
    setStatus: function (id, status) {
      var p = patients.get(id); if (!p) return null;
      p.status = status; write();
      audit(status === "ACTIVE" ? "Reactivated patient" : "Archived patient",
            p.name + " (#" + p.id + ") marked " + (status === "ACTIVE" ? "active" : "inactive / archived"), "Patient Records");
      return p;
    }
  };

  /* ---------- veterinarians ---------- */
  var DAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var vets = {
    all: function () { return read().vets; },
    // Live availability: manual status first, then the weekly schedule
    availability: function (v) {
      if (v.status === "ON LEAVE") return { key: "leave", label: "On Leave" };
      if (DAY_ABBR[new Date().getDay()] && v.days.indexOf(DAY_ABBR[new Date().getDay()]) === -1) return { key: "off", label: "Off Duty Today" };
      if (v.status === "IN CONSULTATION") return { key: "busy", label: "In Consultation" };
      return { key: "free", label: "Available" };
    },
    setStatus: function (id, status) {
      var v = read().vets.filter(function (x) { return x.id === id; })[0]; if (!v) return;
      v.status = status; write();
      audit("Changed availability", v.name + " set to " + status, "Veterinarians");
    },
    byName: function (n) { return read().vets.filter(function (v) { return v.name === n; })[0] || null; }
  };

  /* ---------- inventory: products + FIFO batches ---------- */
  var inventory = {
    products: function () { return read().products; },
    batches: function () { return read().batches; },
    product: function (id) { return read().products.filter(function (p) { return p.id === id; })[0] || null; },
    isExpired: function (b) { return b.expiry < today(); },
    // Total usable stock = active batches that are NOT expired
    stockOf: function (pid) {
      return read().batches.filter(function (b) { return b.productId === pid && b.status === "ACTIVE" && !inventory.isExpired(b); })
        .reduce(function (s, b) { return s + b.qty; }, 0);
    },
    // FIFO order: oldest received first (ties: earlier expiry first)
    fifo: function (pid) {
      return read().batches.filter(function (b) { return (!pid || b.productId === pid) && b.status === "ACTIVE" && !inventory.isExpired(b) && b.qty > 0; })
        .sort(function (a, b) { return a.received.localeCompare(b.received) || a.expiry.localeCompare(b.expiry); });
    },
    stockState: function (p) {
      var s = inventory.stockOf(p.id);
      if (s <= 0) return "OUT";
      if (s <= p.reorder) return "LOW";
      return "OK";
    },
    addProduct: function (p) {
      var db = read();
      p.id = nextId(db.products, "PRD-", 3);
      if (!p.code) p.code = "INV-" + p.category.slice(0, 3).toUpperCase() + "-" + String(db.products.length + 1).padStart(3, "0");
      p.status = "ACTIVE";
      db.products.push(p); write();
      audit("Added product", p.name + " " + p.strength + " (" + p.code + ") added to Product Management", "Inventory");
      feedPush({ type: "info", icon: "fa-box", perm: "inventory", title: "New product added",
                 msg: p.name + " " + (p.strength || "") + " (" + p.form + ") was added to inventory." });
      return p;
    },
    updateProduct: function (id, patch) {
      var p = inventory.product(id); if (!p) return;
      Object.keys(patch).forEach(function (k) { p[k] = patch[k]; }); write();
      audit("Edited product", p.name + " (" + p.code + ") details updated", "Inventory");
    },
    setProductStatus: function (id, status) {
      var p = inventory.product(id); if (!p) return;
      p.status = status; write();
      audit(status === "ACTIVE" ? "Restored product" : "Archived product", p.name + " (" + p.code + ")", "Inventory");
    },
    // Receive a new batch (Stock In)
    stockIn: function (b) {
      var db = read(), w = who();
      b.id = nextId(db.batches, "BCH-", 3); b.qtyIn = b.qty; b.status = "ACTIVE";
      b.ledger = [{ time: nowStamp(), type: "STOCK IN", change: b.qty, reason: "Received " + (b.po || "stock"), staff: w.user }];
      db.batches.push(b); write();
      var p = inventory.product(b.productId);
      audit("Stock in", b.qty + " x " + p.name + " " + p.strength + " (lot " + b.lot + ") received", "Inventory");
      return b;
    },
    // Use stock First-In First-Out. Returns { ok, used[], short }
    deduct: function (pid, qty, reason) {
      var w = who(), left = qty, used = [];
      inventory.fifo(pid).forEach(function (b) {
        if (left <= 0) return;
        var take = Math.min(b.qty, left);
        b.qty -= take; left -= take;
        b.ledger.unshift({ time: nowStamp(), type: "STOCK OUT (FIFO)", change: -take, reason: reason || "Used", staff: w.user });
        used.push({ batchId: b.id, lot: b.lot, qty: take });
      });
      write();
      var p = inventory.product(pid);
      if (used.length) audit("Stock out", qty - left + " x " + p.name + " " + p.strength + " used (" + (reason || "no reason given") + ")", "Inventory");
      var state = inventory.stockState(p);
      if (state === "OUT") feedPush({ type: "error", icon: "fa-box-open", perm: "inventory", title: "Out of stock", msg: p.name + " " + p.strength + " has run out of stock." });
      else if (state === "LOW") feedPush({ type: "warning", icon: "fa-triangle-exclamation", perm: "inventory", title: "Low stock", msg: p.name + " " + p.strength + " is low (" + inventory.stockOf(pid) + " " + p.unit + " left)." });
      return { ok: left === 0, used: used, short: left };
    },
    adjustBatch: function (id, patch, reason) {
      var b = read().batches.filter(function (x) { return x.id === id; })[0]; if (!b) return;
      var w = who();
      if (patch.qty !== undefined && patch.qty !== b.qty) {
        b.ledger.unshift({ time: nowStamp(), type: "ADJUSTMENT", change: patch.qty - b.qty, reason: reason || "Manual adjustment", staff: w.user });
      }
      Object.keys(patch).forEach(function (k) { b[k] = patch[k]; }); write();
      audit("Adjusted stock", "Batch " + b.lot + " updated (" + (reason || "manual adjustment") + ")", "Inventory");
    },
    setBatchStatus: function (id, status, why) {
      var b = read().batches.filter(function (x) { return x.id === id; })[0]; if (!b) return;
      b.status = status;
      b.ledger.unshift({ time: nowStamp(), type: status, change: 0, reason: why || status, staff: who().user });
      write();
      audit(status === "DISPOSED" ? "Disposed expired stock" : "Archived batch", "Batch " + b.lot + " - " + (why || status), "Inventory");
    },
    // Find a product by a typed name (used by Pharmacy / Vaccination)
    find: function (q) {
      q = String(q).toLowerCase();
      return read().products.filter(function (p) { return p.status === "ACTIVE" && (p.name + " " + p.strength).toLowerCase().indexOf(q.split(" ")[0]) !== -1; })[0] || null;
    }
  };

  /* ---------- inventory alerts (shown as notifications) ---------- */
  // Returns alerts that have NOT been shown yet today.
  function inventoryAlerts() {
    var db = read(), t = today(), out = [];
    function once(key) { if (db.alertState[key] === t) return false; db.alertState[key] = t; return true; }
    db.products.filter(function (p) { return p.status === "ACTIVE"; }).forEach(function (p) {
      if (inventory.stockOf(p.id) <= 0 && once("out:" + p.id)) {
        out.push({ type: "error", icon: "fa-box-open", title: "Out of stock", msg: p.name + " " + p.strength + " is OUT OF STOCK. Please reorder." });
      }
    });
    db.batches.filter(function (b) { return b.status === "ACTIVE" && b.qty > 0; }).forEach(function (b) {
      var p = inventory.product(b.productId); if (!p) return;
      var left = daysBetween(t, b.expiry);
      if (left < 0 && once("exp:" + b.id)) {
        out.push({ type: "error", icon: "fa-hourglass-end", title: "Expired item", msg: p.name + " " + p.strength + " (lot " + b.lot + ") expired " + (-left) + " day(s) ago. Do not use." });
      } else if (left >= 0 && left <= 30 && once("soon:" + b.id)) {
        out.push({ type: "warning", icon: "fa-hourglass-half", title: "Expiring soon", msg: p.name + " " + p.strength + " (lot " + b.lot + ") expires in " + left + " day(s)." });
      }
    });
    write();
    return out;
  }

  /* ---------- generic page-level storage (appointments, wards, ...) ---------- */
  function load(key, fallback) {
    var db = read();
    if (db[key] !== undefined) return db[key];
    if (db.misc[key] !== undefined) return db.misc[key];
    db.misc[key] = fallback; write();
    return db.misc[key];
  }
  function save(key, value) {
    var db = read();
    if (db[key] !== undefined) db[key] = value; else db.misc[key] = value;
    write();
  }

  /* ---------- visits: ONE record that follows a patient from arrival to release ----------
     status: ARRIVED > WAITING > WITH VET > DONE  (or CONFINED / CANCELLED) */
  function matchPatient(db, pet, owner) {
    var n = String(pet || "").trim().toLowerCase(), o = String(owner || "").trim().toLowerCase();
    return db.patients.filter(function (p) { return p.name.toLowerCase() === n && p.owner.toLowerCase() === o; })[0] || null;
  }
  function newVisit(db, d) {
    var t = today();
    var v = { id: nextId(db.visits, "VIS-", 3), patientId: d.patientId || "", pet: d.pet || "", owner: d.owner || "",
              reason: d.reason || "", vet: d.vet || "", type: d.type || "WALK-IN", appointmentId: d.appointmentId || "",
              status: d.status || "WAITING", date: t, arrivedAt: nowStamp(), consultationId: "", queueNo: 0 };
    v.queueNo = db.visits.filter(function (x) { return x.date === t; }).length + 1;
    db.visits.push(v);
    return v;
  }
  var APPT_TO_VISIT = { "CHECKED-IN": "WAITING", "IN CONSULTATION": "WITH VET", "COMPLETED": "DONE", "CANCELLED": "CANCELLED" };
  function syncAppt(db, a) {
    var st = APPT_TO_VISIT[a.status]; if (!st) return null;
    var v = db.visits.filter(function (x) { return x.appointmentId === a.id; })[0];
    if (!v) {
      if (st === "DONE" || st === "CANCELLED") return null;
      return newVisit(db, { patientId: a.patientId, pet: a.pet, owner: a.owner, reason: a.reason, vet: a.vet,
                            type: a.type === "WALK-IN" ? "WALK-IN" : "SCHEDULED", appointmentId: a.id, status: st });
    }
    v.status = st; v.vet = a.vet; v.reason = a.reason;
    if (!v.patientId && a.patientId) v.patientId = a.patientId;
    return v;
  }
  var visits = {
    all: function () { return read().visits; },
    get: function (id) { return read().visits.filter(function (v) { return v.id === id; })[0] || null; },
    forPatient: function (pid) { return read().visits.filter(function (v) { return v.patientId === pid; }).reverse(); },
    // newest visit of this patient that is still open (not DONE / CANCELLED)
    openFor: function (pid) {
      if (!pid) return null;
      var l = read().visits.filter(function (v) { return v.patientId === pid && v.status !== "DONE" && v.status !== "CANCELLED"; });
      return l[l.length - 1] || null;
    },
    // today's waiting line, in order of arrival
    queue: function () {
      var t = today();
      return read().visits.filter(function (v) { return v.date === t && (v.status === "ARRIVED" || v.status === "WAITING"); })
        .sort(function (a, b) { return a.queueNo - b.queueNo; });
    },
    start: function (d) {
      var v = newVisit(read(), d); write();
      audit("Visit opened", v.id + " for " + v.pet + " (" + v.owner + ")", "Visits");
      return v;
    },
    fromAppointment: function (a) { var v = syncAppt(read(), a); write(); return v; },
    setStatus: function (id, status) { var v = visits.get(id); if (v) { v.status = status; write(); } return v; },
    attachConsultation: function (id, caseId) { var v = visits.get(id); if (v) { v.consultationId = caseId; write(); } return v; }
  };

  /* ---------- medical history: add/replace one timeline entry (no more manual copying) ---------- */
  var records = {
    logTimeline: function (pid, entry, patch) {
      if (!pid) return null;
      var db = read();
      var h = db.histories.filter(function (x) { return x.id === pid; })[0];
      if (!h) {
        h = { id: pid, allergies: "None Documented", currentCondition: "No active condition", status: "Active Out-patient",
              lastVisit: "No visit yet", vaccineStatus: "N/A", timeline: [], vaccinations: [], labs: [], audits: [] };
        db.histories.push(h);
      }
      var at = -1;
      if (entry.caseId) h.timeline.forEach(function (t, i) { if (t.caseId === entry.caseId) at = i; });
      if (at >= 0) h.timeline[at] = entry; else h.timeline.unshift(entry);
      Object.keys(patch || {}).forEach(function (k) { h[k] = patch[k]; });
      write();
      return h;
    }
  };

  window.DB = {
    today: today, dayOffset: dayOffset, nowStamp: nowStamp, parseISO: parseISO, daysBetween: daysBetween, ageText: ageText,
    load: load, save: save, audit: audit, who: who,
    auditLog: function () { return read().audit; },
    patients: patients, vets: vets, inventory: inventory, visits: visits, records: records,
    feedPush: feedPush, feedUnseen: feedUnseen, inventoryAlerts: inventoryAlerts,
    snapshot: function () { return JSON.parse(JSON.stringify(read())); },
    restore: function (snap) { cache = snap; ensure(cache); write(); }
  };
})();

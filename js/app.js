// CMMC Atlas — app logic (no dependencies, state in localStorage)
(() => {
"use strict";

const STORE_KEY = "cmmc-atlas-v1";
const STATUSES = [
  ["implemented", "Implemented"],
  ["partial", "Partially implemented"],
  ["not-implemented", "Not implemented"],
  ["not-assessed", "Not assessed"],
];
const params = new URLSearchParams(location.search);
const DEMO = params.get("demo") === "1";

// ── state ────────────────────────────────────────────────────────────
// state = { statuses: {id: status}, notes: {id: text} }
let state = load();

function load() {
  if (DEMO) return demoState();
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || blank(); }
  catch { return blank(); }
}
function blank() { return { statuses: {}, notes: {} }; }
function save() {
  if (DEMO) return; // demo mode never touches saved data
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
}
function demoState() {
  // A realistic mid-implementation snapshot for exploring the app.
  const s = blank();
  const impl = ["3.1.1","3.1.2","3.1.5","3.1.6","3.1.8","3.1.10","3.1.11","3.1.12","3.1.13",
    "3.1.16","3.1.17","3.1.18","3.1.19","3.1.20","3.1.22","3.2.1","3.2.3","3.3.1","3.3.2",
    "3.3.5","3.3.8","3.3.9","3.4.1","3.4.2","3.4.6","3.4.7","3.5.1","3.5.2","3.5.4","3.5.5",
    "3.5.7","3.5.9","3.5.10","3.5.11","3.6.1","3.6.2","3.7.1","3.7.5","3.8.6","3.8.7","3.8.8",
    "3.9.2","3.10.1","3.10.6","3.11.2","3.11.3","3.12.1","3.12.4","3.13.1","3.13.3","3.13.6",
    "3.13.8","3.13.9","3.13.10","3.13.12","3.13.15","3.13.16","3.14.1","3.14.2","3.14.3",
    "3.14.4","3.14.5","3.14.6","3.14.7"];
  const partial = ["3.5.3","3.13.11","3.3.3","3.4.8","3.12.3"];
  const notimpl = ["3.1.3","3.1.4","3.1.7","3.4.3","3.4.4","3.8.4","3.12.2","3.13.7"];
  impl.forEach(id => s.statuses[id] = "implemented");
  partial.forEach(id => s.statuses[id] = "partial");
  notimpl.forEach(id => s.statuses[id] = "not-implemented");
  s.notes["3.5.3"] = "CA policy enforcing MFA for admins + remote access live. Rolling out FIDO2 keys to remaining 40% of GA staff — target end of quarter.";
  s.notes["3.13.11"] = "BitLocker everywhere, but FIPS mode GPO not yet pushed. Intune settings-catalog policy drafted, in pilot ring.";
  return s;
}

const byId = Object.fromEntries(CONTROLS.map(c => [c.id, c]));
const statusOf = id => state.statuses[id] || "not-assessed";

// ── scoring (DoD Assessment Methodology v1.2.1) ──────────────────────
function deduction(c) {
  const st = statusOf(c.id);
  if (st === "implemented") return 0;
  if (c.special === "ssp") return 0;                 // no point value; handled as warning
  if (c.special && st === "partial") return 3;      // 3.5.3 / 3.13.11 partial credit
  return c.w;
}
function computeScore() {
  let ded = 0;
  for (const c of CONTROLS) ded += deduction(c);
  return { score: MAX_SCORE - ded, ded };
}

// ── score panel ──────────────────────────────────────────────────────
function renderScore() {
  const { score, ded } = computeScore();
  const el = document.getElementById("scoreValue");
  el.textContent = score;
  el.className = "score-value " + (score >= 88 ? "ok" : score >= 0 ? "warn" : "bad");
  // gauge: map [-203, 110] → [0, 100%]
  const pct = ((score + 203) / 313) * 100;
  document.getElementById("gaugeFill").style.width = pct + "%";

  const counts = { implemented: 0, partial: 0, "not-implemented": 0, "not-assessed": 0 };
  CONTROLS.forEach(c => counts[statusOf(c.id)]++);
  document.getElementById("stImpl").textContent = counts.implemented;
  document.getElementById("stPartial").textContent = counts.partial;
  document.getElementById("stNot").textContent = counts["not-implemented"];
  document.getElementById("stNa").textContent = counts["not-assessed"];
  document.getElementById("stDeduct").textContent = "−" + ded;

  document.getElementById("sspWarning").classList.toggle("hidden", statusOf("3.12.4") === "implemented");
}

// ── family grid ──────────────────────────────────────────────────────
function renderFamilies() {
  const grid = document.getElementById("familyGrid");
  grid.innerHTML = "";
  for (const [key, fam] of Object.entries(FAMILIES)) {
    const ctls = CONTROLS.filter(c => c.f === key);
    const done = ctls.filter(c => statusOf(c.id) === "implemented").length;
    const card = document.createElement("div");
    card.className = "family-card" + (filters.family === key ? " active" : "");
    card.innerHTML = `
      <div class="fam-id">${fam.num} ${key}</div>
      <div class="fam-name">${fam.name}</div>
      <div class="fam-bar"><div class="fam-bar-fill" style="width:${(done / ctls.length) * 100}%"></div></div>
      <div class="fam-count">${done}/${ctls.length} implemented</div>`;
    card.onclick = () => {
      filters.family = filters.family === key ? "" : key;
      document.getElementById("fFamily").value = filters.family;
      renderAll();
    };
    grid.appendChild(card);
  }
}

// ── filters + control list ───────────────────────────────────────────
const filters = { search: "", family: "", weight: "", status: "", product: "" };

function weightBadge(c) {
  if (c.special === "ssp") return `<span class="weight-badge weight-ssp" title="No point value — required for assessment">SSP</span>`;
  const star = c.special ? "*" : "";
  return `<span class="weight-badge weight-${c.w}" title="${c.special ? "Partial credit possible: 3 points" : ""}">${c.w} pt${star}</span>`;
}

function matches(c) {
  if (filters.family && c.f !== filters.family) return false;
  if (filters.weight && String(c.w) !== filters.weight) return false;
  if (filters.status && statusOf(c.id) !== filters.status) return false;
  if (filters.product && !c.products.includes(filters.product)) return false;
  if (filters.search) {
    const q = filters.search.toLowerCase();
    const hay = `${c.id} ${c.title} ${c.req} ${c.ms} ${c.products.join(" ")}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function renderList() {
  const list = document.getElementById("controlList");
  list.innerHTML = "";
  const shown = CONTROLS.filter(matches);
  document.getElementById("filterCount").textContent = `${shown.length} of ${CONTROLS.length} controls`;
  for (const c of shown) {
    const st = statusOf(c.id);
    const row = document.createElement("div");
    row.className = "control-row";
    row.innerHTML = `
      <span class="ctl-id">${c.id}</span>
      <div class="ctl-main">
        <div class="ctl-title">${c.title}</div>
        <div class="ctl-products">${c.products.join(" · ")}</div>
      </div>
      ${weightBadge(c)}
      <select class="status-select s-${st}" aria-label="Status for ${c.id}">
        ${STATUSES.map(([v, l]) => `<option value="${v}" ${v === st ? "selected" : ""}>${l}</option>`).join("")}
      </select>`;
    row.querySelector(".status-select").onchange = e => {
      e.stopPropagation();
      setStatus(c.id, e.target.value);
    };
    row.querySelector(".status-select").onclick = e => e.stopPropagation();
    row.onclick = () => openModal(c.id);
    list.appendChild(row);
  }
}

function setStatus(id, status) {
  state.statuses[id] = status;
  save();
  renderAll();
}

// ── modal ────────────────────────────────────────────────────────────
function openModal(id) {
  const c = byId[id];
  if (!c) return;
  const fam = FAMILIES[c.f];
  const st = statusOf(id);
  const body = document.getElementById("modalBody");
  body.innerHTML = `
    <h2>${c.id} — ${c.title}</h2>
    <div class="ctl-meta">
      <span class="chip">${fam.num} ${fam.name}</span>
      ${weightBadge(c)}
      ${c.basic ? `<span class="chip">Basic requirement</span>` : `<span class="chip">Derived requirement</span>`}
      ${c.products.map(p => `<span class="chip product">${p}</span>`).join("")}
    </div>
    <h3>Requirement (NIST SP 800-171)</h3>
    <div class="req-text">${c.req}</div>
    <h3>Microsoft implementation</h3>
    <div class="ms-text">${c.ms}</div>
    ${c.audit ? `
      <h3>Audit with PowerShell</h3>
      <div class="audit-block">
        <button class="copy-btn">Copy</button>
        <pre>${c.audit.replace(/</g, "&lt;")}</pre>
      </div>` : ""}
    <h3>Assessment status</h3>
    <div class="status-radios">
      ${STATUSES.map(([v, l]) => `
        <label class="${v === st ? "sel-" + v : ""}" data-v="${v}">
          <input type="radio" name="mstatus" value="${v}" ${v === st ? "checked" : ""}>${l}
        </label>`).join("")}
    </div>
    <h3>Notes / evidence</h3>
    <textarea class="notes-area" placeholder="Implementation notes, evidence links, POA&M milestones…">${(state.notes[id] || "").replace(/</g, "&lt;")}</textarea>`;

  body.querySelectorAll(".status-radios label").forEach(lab => {
    lab.onclick = () => { setStatus(id, lab.dataset.v); openModal(id); };
  });
  const notes = body.querySelector(".notes-area");
  notes.onchange = () => { state.notes[id] = notes.value; save(); };
  const copy = body.querySelector(".copy-btn");
  if (copy) copy.onclick = () => {
    navigator.clipboard.writeText(c.audit);
    copy.textContent = "Copied ✓";
    setTimeout(() => (copy.textContent = "Copy"), 1500);
  };
  document.getElementById("modalBackdrop").classList.remove("hidden");
}
function closeModal() { document.getElementById("modalBackdrop").classList.add("hidden"); }

// ── import / export ──────────────────────────────────────────────────
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
function exportJson() {
  const { score } = computeScore();
  download(`cmmc-atlas-assessment-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify({ exported: new Date().toISOString(), sprsScore: score, ...state }, null, 2),
    "application/json");
}
function exportPoam() {
  const rows = [["Control", "Title", "Family", "Points", "Status", "Notes"]];
  for (const c of CONTROLS) {
    const st = statusOf(c.id);
    if (st === "implemented") continue;
    rows.push([c.id, c.title, FAMILIES[c.f].name, c.special === "ssp" ? "N/A" : c.w,
      STATUSES.find(([v]) => v === st)[1], (state.notes[c.id] || "").replace(/\r?\n/g, " ")]);
  }
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  download(`cmmc-atlas-poam-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv");
}
function importJson(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data.statuses) throw new Error("not an assessment file");
      state = { statuses: data.statuses || {}, notes: data.notes || {} };
      save();
      renderAll();
    } catch (e) { alert("Could not import: " + e.message); }
  };
  reader.readAsText(file);
}

// ── wiring ───────────────────────────────────────────────────────────
function renderAll() { renderScore(); renderFamilies(); renderList(); }

function init() {
  // filter selects
  const famSel = document.getElementById("fFamily");
  for (const [key, fam] of Object.entries(FAMILIES))
    famSel.add(new Option(`${fam.num} ${fam.name}`, key));
  const prodSel = document.getElementById("fProduct");
  [...new Set(CONTROLS.flatMap(c => c.products))].sort()
    .forEach(p => prodSel.add(new Option(p, p)));

  const bind = (id, key) => {
    const el = document.getElementById(id);
    el.oninput = () => { filters[key] = el.value; renderAll(); };
  };
  bind("fSearch", "search"); bind("fFamily", "family");
  bind("fWeight", "weight"); bind("fStatus", "status"); bind("fProduct", "product");

  document.getElementById("btnExport").onclick = exportJson;
  document.getElementById("btnPoam").onclick = exportPoam;
  document.getElementById("btnImport").onclick = () => document.getElementById("importFile").click();
  document.getElementById("importFile").onchange = e => e.target.files[0] && importJson(e.target.files[0]);
  document.getElementById("btnReset").onclick = () => {
    if (confirm("Clear all assessment statuses and notes?")) { state = blank(); save(); renderAll(); }
  };
  document.getElementById("modalClose").onclick = closeModal;
  document.getElementById("modalBackdrop").onclick = e => { if (e.target.id === "modalBackdrop") closeModal(); };
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });

  if (DEMO) document.getElementById("demoBadge").classList.remove("hidden");

  renderAll();

  // deep link: ?control=3.5.3 opens that control's detail
  const target = params.get("control");
  if (target && byId[target]) openModal(target);
  // deep link: ?family=IA pre-filters
  const fam = params.get("family");
  if (fam && FAMILIES[fam]) { filters.family = fam; famSel.value = fam; renderAll(); }
}

init();
})();

/* =====================================================================
   logs.js - Audit Trail (admin only)
   Shows every logged event from the shared database: who logged in,
   who archived / edited / registered something, stock changes, etc.
   Pagination and CSV / Excel / Print come from ui.js automatically.
   ===================================================================== */
document.addEventListener("DOMContentLoaded", () => {
  const session = UI.initPage("logs");
  if (!session) return;

  const $ = (id) => document.getElementById(id);
  const esc = UI.esc;
  const body = $("logsTableBody");

  // Fill the user and module dropdowns from the real log
  function fillFilters() {
    const log = DB.auditLog();
    const users = [...new Set(log.map(l => l.user))].sort();
    const mods = [...new Set(log.map(l => l.module))].sort();
    const keepU = $("userFilter").value, keepM = $("moduleFilter").value;
    $("userFilter").innerHTML = '<option value="ALL">All Users</option>' + users.map(u => `<option value="${esc(u)}">${esc(u)}</option>`).join("");
    $("moduleFilter").innerHTML = '<option value="ALL">All Modules</option>' + mods.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join("");
    $("userFilter").value = keepU || "ALL"; $("moduleFilter").value = keepM || "ALL";
  }

  // Colour of the action pill (uses the shared palette only)
  function pillClass(action) {
    const a = action.toLowerCase();
    if (a.includes("failed")) return "audit-bad";
    if (a.includes("archiv") || a.includes("deactivat") || a.includes("cancel") || a.includes("dispos")) return "audit-warn";
    if (a.includes("login") || a.includes("logout")) return "audit-info";
    return "audit-ok";
  }

  function render() {
    const q = $("searchTmp") ? "" : $("logSearchInput").value.toLowerCase().trim();
    const user = $("userFilter").value, mod = $("moduleFilter").value, act = $("actionFilter").value;
    const rows = DB.auditLog().filter(l => {
      const text = `${l.user} ${l.role} ${l.module} ${l.action} ${l.detail}`.toLowerCase();
      const a = l.action.toLowerCase();
      const actOk = act === "ALL" || (act === "login" ? (a === "login" || a === "logout") :
                    act === "stock" ? a.includes("stock") : a.includes(act));
      return text.includes(q) && (user === "ALL" || l.user === user) && (mod === "ALL" || l.module === mod) && actOk;
    });
    $("logCounter").textContent = rows.length;
    body.innerHTML = rows.map((l, i) => `
      <tr>
        <td class="seq-num">${i + 1}</td>
        <td class="bold">${esc(l.time)}</td>
        <td><strong>${esc(l.user)}</strong><br><span class="sub-text">${esc(l.role)}</span></td>
        <td>${esc(l.module)}</td>
        <td><span class="audit-pill ${pillClass(l.action)}">${esc(l.action)}</span></td>
        <td>${esc(l.detail)}</td>
      </tr>`).join("") || '<tr><td colspan="6" class="empty-cell">No audit entries match.</td></tr>';
  }

  ["userFilter", "moduleFilter", "actionFilter"].forEach(id => $(id).addEventListener("change", render));
  $("logSearchInput").addEventListener("input", render);
  $("clearLogFilterBtn").addEventListener("click", () => {
    $("logSearchInput").value = ""; $("userFilter").value = "ALL"; $("moduleFilter").value = "ALL"; $("actionFilter").value = "ALL"; render();
  });

  fillFilters();
  render();
});

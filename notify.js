/* =====================================================================
   notify.js  -  Central notification system for the whole MIS
   ---------------------------------------------------------------------
   What it gives every page:
   1. notify(type, message, title)  -> pop-up toast (top-right corner)
   2. notifyNext(type, message)     -> toast that shows on the NEXT page
                                       (use this right before a redirect)
   3. Bell button (.icon-notification-btn) -> dropdown with notification
      history, unread badge, "Mark all read" and "Clear".

   Types: "success" | "error" | "warning" | "info"
   Load this file BEFORE auth.js and the page's own .js file.
   ===================================================================== */
(function () {
  "use strict";

  var HISTORY_KEY = "bacNotifHistory";   // saved in localStorage (cleared on logout)
  var PENDING_KEY = "bacNotifPending";   // saved in sessionStorage (shown after redirect)
  var MAX_HISTORY = 30;                  // keep only the latest 30 notifications
  var TOAST_MS = 10000;                  // how long a toast stays on screen (10 seconds)

  // Icon + default title for each notification type
  var TYPES = {
    success: { icon: "fa-circle-check",        title: "Success" },
    error:   { icon: "fa-circle-xmark",        title: "Error" },
    warning: { icon: "fa-triangle-exclamation", title: "Warning" },
    info:    { icon: "fa-circle-info",         title: "Notice" }
  };

  /* ---------- small helpers ---------- */

  // Escape text so messages can never inject HTML into the page
  function esc(str) {
    var d = document.createElement("div");
    d.textContent = String(str);
    return d.innerHTML;
  }

  function readHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); }
    catch (e) { return []; }
  }

  function writeHistory(list) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX_HISTORY))); }
    catch (e) { /* storage full or blocked: ignore, toast still works */ }
  }

  function timeAgo(ts) {
    var s = Math.floor((Date.now() - ts) / 1000);
    if (s < 60) return "Just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " hr ago";
    return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  /* ---------- toast container ---------- */

  function getContainer() {
    var c = document.getElementById("notifyContainer");
    if (!c) {
      c = document.createElement("div");
      c.id = "notifyContainer";
      c.className = "notify-container";
      c.setAttribute("aria-live", "polite");
      document.body.appendChild(c);
    }
    return c;
  }

  function removeToast(el) {
    if (!el || !el.parentNode) return;
    el.classList.add("notify-leaving");
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 250);
  }

  /* ---------- PUBLIC: notify() ---------- */
  // type    : "success" | "error" | "warning" | "info"
  // message : text to display (new lines are kept)
  // title   : optional heading (defaults to the type name)
  // icon    : optional Font Awesome icon class, e.g. "fa-paw" (defaults to the type icon)
  function notify(type, message, title, icon) {
    if (!TYPES[type]) type = "info";
    var cfg = TYPES[type];
    var heading = title || cfg.title;
    var iconClass = icon || cfg.icon;

    // 1) Show the toast
    var toast = document.createElement("div");
    toast.className = "notify-toast notify-" + type;
    toast.setAttribute("role", type === "error" ? "alert" : "status");
    toast.innerHTML =
      '<span class="notify-icon-wrap"><i class="fa-solid ' + iconClass + ' notify-icon"></i></span>' +
      '<div class="notify-body"><strong>' + esc(heading) + "</strong><p>" + esc(message) + "</p></div>" +
      '<button type="button" class="notify-close" aria-label="Close">&times;</button>' +
      '<span class="notify-progress" style="animation-duration:' + TOAST_MS + 'ms"></span>';

    toast.querySelector(".notify-close").addEventListener("click", function () { removeToast(toast); });
    getContainer().appendChild(toast);
    setTimeout(function () { removeToast(toast); }, TOAST_MS);

    // 2) Save it in the bell history
    var list = readHistory();
    list.unshift({ type: type, title: heading, message: String(message), icon: iconClass, time: Date.now(), read: false });
    writeHistory(list);
    refreshBell();
  }

  /* ---------- PUBLIC: notifyNext() ---------- */
  // Use right before window.location.href = ... so the message is not lost.
  function notifyNext(type, message, title, icon) {
    try {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify({ type: type, message: message, title: title || null, icon: icon || null }));
    } catch (e) { /* ignore */ }
  }

  // Show a pending notification (if any) once the new page has loaded
  function showPending() {
    try {
      var raw = sessionStorage.getItem(PENDING_KEY);
      if (!raw) return;
      sessionStorage.removeItem(PENDING_KEY);
      var p = JSON.parse(raw);
      notify(p.type, p.message, p.title || undefined, p.icon || undefined);
    } catch (e) { /* ignore */ }
  }

  /* ---------- Bell button + dropdown ---------- */

  var bellBtn = null, panel = null, badge = null;

  function unreadCount() {
    return readHistory().filter(function (n) { return !n.read; }).length;
  }

  function refreshBell() {
    if (!bellBtn) return;
    var count = unreadCount();
    badge.textContent = count > 9 ? "9+" : count;
    badge.style.display = count ? "grid" : "none";
    bellBtn.classList.toggle("has-unread", count > 0);
    if (panel.classList.contains("open")) renderPanel();
  }

  function renderPanel() {
    var list = readHistory();
    var html =
      '<div class="notify-panel-head"><strong>Notifications</strong>' +
      '<span><button type="button" data-act="read">Mark all read</button>' +
      '<button type="button" data-act="clear">Clear</button></span></div>';

    if (!list.length) {
      html += '<div class="notify-empty"><i class="fa-regular fa-bell-slash"></i><p>No notifications yet</p></div>';
    } else {
      html += '<div class="notify-list">' + list.map(function (n) {
        var cfg = TYPES[n.type] || TYPES.info;
        return '<div class="notify-item' + (n.read ? "" : " unread") + '">' +
          '<span class="notify-item-icon notify-' + n.type + '"><i class="fa-solid ' + (n.icon || cfg.icon) + '"></i></span>' +
          '<div><strong>' + esc(n.title) + "</strong><p>" + esc(n.message) + "</p>" +
          "<small>" + timeAgo(n.time) + "</small></div></div>";
      }).join("") + "</div>";
    }
    panel.innerHTML = html;
  }

  function initBell() {
    bellBtn = document.querySelector(".icon-notification-btn");
    if (!bellBtn) return;               // pages without a bell (login, etc.)

    bellBtn.style.position = "relative";
    badge = document.createElement("span");
    badge.className = "notify-badge";
    bellBtn.appendChild(badge);

    panel = document.createElement("div");
    panel.className = "notify-panel";
    bellBtn.parentNode.style.position = "relative";
    bellBtn.parentNode.appendChild(panel);

    // Open / close the dropdown
    bellBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      var opening = !panel.classList.contains("open");
      panel.classList.toggle("open");
      if (opening) renderPanel();
    });

    // Buttons inside the dropdown
    panel.addEventListener("click", function (e) {
      e.stopPropagation();
      var act = e.target.getAttribute("data-act");
      if (act === "read") {
        writeHistory(readHistory().map(function (n) { n.read = true; return n; }));
      } else if (act === "clear") {
        writeHistory([]);
      }
      if (act) { refreshBell(); renderPanel(); }
    });

    // Click anywhere else closes it
    document.addEventListener("click", function () { panel.classList.remove("open"); });

    refreshBell();
  }

  /* ---------- start up ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    initBell();
    showPending();
  });

  // Make the functions available to every page script
  window.notify = notify;
  window.notifyNext = notifyNext;
})();

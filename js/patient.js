/* ============================================================
   patient.js — Patient portal logic
   ============================================================ */
(function () {
  "use strict";
  const { fmtTime, fmtDateLong, toDateStr, addDays } = Store.util;
  const esc = UI.escapeHtml;

  // --- auth guard ---
  const sess = Store.session.get();
  if (!sess || sess.role !== "patient") { location.href = "index.html"; }
  let user = Store.getUser(sess.userId);
  if (!user) { Store.session.clear(); location.href = "index.html"; }

  // --- header ---
  function initials(name) { return (name || "?").split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase(); }
  document.getElementById("uName").textContent = user.name;
  document.getElementById("uEmail").textContent = user.email;
  const av = document.getElementById("avatar");
  av.textContent = initials(user.name);
  av.style.background = "linear-gradient(135deg,#2563eb,#0891b2)";
  document.getElementById("logout").onclick = () => { Store.log("logout", `Patient signed out: ${user.name}`); Store.session.clear(); location.href = "index.html"; };

  // --- nav ---
  const nav = document.getElementById("nav");
  nav.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-view]");
    if (!btn) return;
    showView(btn.dataset.view);
  });
  function showView(v) {
    [...nav.children].forEach(b => b.classList.toggle("active", b.dataset.view === v));
    ["book", "appts", "profile"].forEach(x => document.getElementById("view-" + x).classList.toggle("hide", x !== v));
    if (v === "appts") renderAppts();
    if (v === "profile") fillProfile();
  }

  /* ===================== BOOKING WIZARD ===================== */
  const booking = { providerId: null, serviceId: null, date: null, time: null, editingId: null };

  function goStep(n) {
    [1, 2, 3, 4].forEach(i => document.getElementById("s" + i).classList.toggle("hide", i !== n));
    document.querySelectorAll("#steps .step").forEach(st => {
      const s = +st.dataset.s;
      st.classList.toggle("active", s === n);
      st.classList.toggle("done", s < n);
    });
  }

  // step 1: providers
  function renderProviders() {
    const grid = document.getElementById("providerGrid");
    grid.innerHTML = Store.getProviders().map(p => `
      <div class="pick ${booking.providerId === p.id ? "selected" : ""}" data-prov="${p.id}">
        <div class="avatar" style="background:${p.avatarColor}">${esc(initials(p.name))}</div>
        <div class="meta"><b>${esc(p.name)}</b><span>${esc(p.specialty)}</span></div>
      </div>`).join("");
  }
  document.getElementById("providerGrid").addEventListener("click", (e) => {
    const el = e.target.closest("[data-prov]");
    if (!el) return;
    booking.providerId = el.dataset.prov;
    booking.serviceId = null; booking.time = null;
    renderProviders();
    renderServices();
    goStep(2);
  });

  // step 2: services (filtered by provider)
  function renderServices() {
    const prov = Store.getProvider(booking.providerId);
    const grid = document.getElementById("serviceGrid");
    const services = Store.getServices().filter(s => prov.serviceIds.includes(s.id));
    grid.innerHTML = services.map(s => `
      <div class="pick ${booking.serviceId === s.id ? "selected" : ""}" data-svc="${s.id}">
        <div class="avatar" style="background:${s.color};border-radius:12px">${esc(s.name[0])}</div>
        <div class="meta"><b>${esc(s.name)}</b><span>${s.duration} min</span></div>
      </div>`).join("");
  }
  document.getElementById("serviceGrid").addEventListener("click", (e) => {
    const el = e.target.closest("[data-svc]");
    if (!el) return;
    booking.serviceId = el.dataset.svc;
    booking.time = null;
    renderServices();
    setupDate();
    goStep(3);
  });

  // step 3: date + slots
  const dateInput = document.getElementById("dateInput");
  function setupDate() {
    const today = toDateStr(new Date());
    dateInput.min = today;
    dateInput.max = addDays(today, 60);
    if (!booking.date || booking.date < today) booking.date = today;
    dateInput.value = booking.date;
    renderSlots();
  }
  dateInput.addEventListener("change", () => { booking.date = dateInput.value; booking.time = null; renderSlots(); });

  function renderSlots() {
    const area = document.getElementById("slotArea");
    const slots = Store.getAvailableSlots(booking.providerId, booking.date, booking.editingId);
    const prov = Store.getProvider(booking.providerId);
    if (!slots.length) {
      area.innerHTML = `<div class="empty"><div class="big">🗓️</div>${esc(prov.name)} isn't available on ${esc(fmtDateLong(booking.date))}.<br><span class="small">Try another date.</span></div>`;
      return;
    }
    area.innerHTML = `<p class="soft small" style="margin:14px 0 10px;">Available times for <b>${esc(fmtDateLong(booking.date))}</b></p>
      <div class="slot-grid">${slots.map(s => `
        <div class="slot ${s.taken ? "taken" : ""} ${booking.time === s.time ? "selected" : ""}" ${s.taken ? "" : `data-time="${s.time}"`}>${fmtTime(s.time)}</div>`).join("")}</div>`;
  }
  document.getElementById("slotArea").addEventListener("click", (e) => {
    const el = e.target.closest("[data-time]");
    if (!el) return;
    booking.time = el.dataset.time;
    renderSlots();
    buildSummary();
    goStep(4);
  });

  // back buttons
  document.getElementById("view-book").addEventListener("click", (e) => {
    const b = e.target.closest("[data-back]");
    if (b) goStep(+b.dataset.back);
  });

  // step 4: summary + confirm
  function buildSummary() {
    const prov = Store.getProvider(booking.providerId);
    const svc = Store.getService(booking.serviceId);
    document.getElementById("summary").innerHTML = `
      <div class="grid" style="grid-template-columns:1fr 1fr;gap:12px;">
        ${sumRow("Provider", prov.name, prov.specialty)}
        ${sumRow("Service", svc.name, svc.duration + " min")}
        ${sumRow("Date", fmtDateLong(booking.date))}
        ${sumRow("Time", fmtTime(booking.time))}
      </div>`;
  }
  function sumRow(label, val, sub) {
    return `<div class="card" style="padding:14px 16px;box-shadow:none;background:var(--surface-2);">
      <div class="muted small">${esc(label)}</div><b>${esc(val)}</b>${sub ? `<div class="soft small">${esc(sub)}</div>` : ""}</div>`;
  }

  document.getElementById("confirmBtn").addEventListener("click", () => {
    const notes = document.getElementById("notes").value.trim();
    if (booking.editingId) {
      const apt = Store.getAppointment(booking.editingId);
      apt.providerId = booking.providerId; apt.serviceId = booking.serviceId;
      apt.date = booking.date; apt.time = booking.time; apt.notes = notes; apt.status = "pending";
      Store.saveAppointment(apt);
      Store.log("reschedule", `${user.name} rescheduled to ${fmtDateLong(booking.date)} ${fmtTime(booking.time)}`, { apptId: apt.id });
      UI.toast("Appointment rescheduled ✓", "good");
    } else {
      const apt = Store.saveAppointment({
        userId: user.id, patientName: user.name, patientPhone: user.phone || "",
        providerId: booking.providerId, serviceId: booking.serviceId,
        date: booking.date, time: booking.time, status: "pending", notes,
      });
      const prov = Store.getProvider(booking.providerId);
      Store.log("book", `${user.name} booked with ${prov.name} on ${fmtDateLong(booking.date)} ${fmtTime(booking.time)}`, { apptId: apt.id });
      UI.toast("Appointment booked! Awaiting confirmation.", "good");
    }
    resetBooking();
    showView("appts");
  });

  function resetBooking() {
    booking.providerId = booking.serviceId = booking.date = booking.time = booking.editingId = null;
    document.getElementById("notes").value = "";
    renderProviders();
    goStep(1);
  }

  /* ===================== MY APPOINTMENTS ===================== */
  function renderAppts() {
    const list = document.getElementById("apptList");
    const items = Store.getAppointmentsByUser(user.id);
    if (!items.length) {
      list.innerHTML = `<div class="empty"><div class="big">📭</div>No appointments yet.<br><button class="btn primary" style="margin-top:14px;" onclick="document.querySelector('[data-view=book]').click()">Book your first visit</button></div>`;
      return;
    }
    const now = toDateStr(new Date());
    list.innerHTML = items.map(a => {
      const prov = Store.getProvider(a.providerId) || { name: "—", avatarColor: "#888", specialty: "" };
      const svc = Store.getService(a.serviceId) || { name: "—", color: "#888" };
      const upcoming = a.date >= now && a.status !== "cancelled" && a.status !== "completed";
      const [y, m, d] = a.date.split("-");
      const mon = new Date(a.date + "T00:00:00").toLocaleDateString(undefined, { month: "short" });
      return `<div class="appt-card">
        <div class="bar" style="background:${svc.color}"></div>
        <div class="when"><b>${d}</b><span>${mon}</span></div>
        <div class="grow">
          <div class="row center" style="gap:8px;"><b>${esc(svc.name)}</b> <span class="badge ${a.status === "no-show" ? "noshow" : a.status}">${esc(a.status)}</span></div>
          <div class="soft small">${esc(prov.name)} · ${esc(prov.specialty)}</div>
          <div class="muted small">${esc(fmtTime(a.time))} · ${esc(fmtDateLong(a.date))}</div>
          ${a.notes ? `<div class="muted small" style="margin-top:4px;">📝 ${esc(a.notes)}</div>` : ""}
        </div>
        ${upcoming ? `<div class="row" style="gap:8px;">
          <button class="btn ghost sm" data-resched="${a.id}">Reschedule</button>
          <button class="btn danger sm" data-cancel="${a.id}">Cancel</button>
        </div>` : ""}
      </div>`;
    }).join("");
  }

  document.getElementById("apptList").addEventListener("click", async (e) => {
    const c = e.target.closest("[data-cancel]");
    const r = e.target.closest("[data-resched]");
    if (c) {
      const ok = await UI.confirmModal({ title: "Cancel appointment?", message: "This will free up the time slot for others.", okText: "Yes, cancel", danger: true });
      if (!ok) return;
      Store.setAppointmentStatus(c.dataset.cancel, "cancelled");
      Store.log("cancel", `${user.name} cancelled an appointment`, { apptId: c.dataset.cancel });
      UI.toast("Appointment cancelled", "good");
      renderAppts();
    }
    if (r) {
      const apt = Store.getAppointment(r.dataset.resched);
      booking.editingId = apt.id;
      booking.providerId = apt.providerId; booking.serviceId = apt.serviceId;
      booking.date = apt.date; booking.time = null;
      document.getElementById("notes").value = apt.notes || "";
      renderProviders(); renderServices(); setupDate();
      showView("book"); goStep(3);
      UI.toast("Pick a new time to reschedule", null);
    }
  });

  /* ===================== PROFILE ===================== */
  function fillProfile() {
    user = Store.getUser(user.id);
    document.getElementById("prfName").value = user.name || "";
    document.getElementById("prfEmail").value = user.email || "";
    document.getElementById("prfPhone").value = user.phone || "";
    document.getElementById("prfDob").value = user.dob || "";
  }
  document.getElementById("saveProfile").onclick = () => {
    user.name = document.getElementById("prfName").value.trim();
    user.email = document.getElementById("prfEmail").value.trim();
    user.phone = document.getElementById("prfPhone").value.trim();
    user.dob = document.getElementById("prfDob").value;
    Store.saveUser(user);
    // reflect name onto their appointments
    Store.getAppointmentsByUser(user.id).forEach(a => { a.patientName = user.name; a.patientPhone = user.phone; Store.saveAppointment(a); });
    Store.session.set({ role: "patient", userId: user.id, name: user.name });
    document.getElementById("uName").textContent = user.name;
    av.textContent = initials(user.name);
    Store.log("profile", `${user.name} updated their profile`);
    UI.toast("Profile saved ✓", "good");
  };

  // init
  renderProviders();
  goStep(1);
})();

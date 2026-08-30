/* ============================================================
   admin.js — Staff console: dashboard, schedule, appointments,
   analytics charts, providers, patients, audit log.
   ============================================================ */
(function () {
  "use strict";
  const { fmtTime, fmtDateLong, toDateStr, addDays, weekdayOf } = Store.util;
  const esc = UI.escapeHtml;

  // --- auth guard ---
  const sess = Store.session.get();
  if (!sess || sess.role !== "staff") { location.href = "index.html"; }
  document.getElementById("who").textContent = "👤 " + (sess.name || "Staff");
  document.getElementById("logout").onclick = () => { Store.log("logout", `Staff signed out: ${sess.name}`); Store.session.clear(); location.href = "index.html"; };

  const main = document.getElementById("main");
  const nav = document.getElementById("nav");
  let current = "dashboard";
  let scheduleDate = toDateStr(new Date());

  // --- mobile sidebar drawer ---
  const side = document.getElementById("side");
  const menuBtn = document.getElementById("menuBtn");
  const sideBackdrop = document.getElementById("sideBackdrop");
  function openSide() { side.classList.add("open"); sideBackdrop.classList.add("open"); }
  function closeSide() { side.classList.remove("open"); sideBackdrop.classList.remove("open"); }
  if (menuBtn) menuBtn.onclick = openSide;
  if (sideBackdrop) sideBackdrop.onclick = closeSide;

  nav.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-view]");
    if (!b) return;
    current = b.dataset.view;
    [...nav.children].forEach(x => x.classList.toggle("active", x === b));
    closeSide();
    render();
  });

  // Re-render if data changes in another tab
  Store.onChange(() => { if (current === "dashboard" || current === "schedule" || current === "appointments" || current === "analytics" || current === "logs") render(); });

  const STATUSES = ["pending", "confirmed", "completed", "cancelled", "no-show"];
  const statusClass = s => s === "no-show" ? "noshow" : s;

  /* ===================== ROUTER ===================== */
  function render() {
    ({
      dashboard: renderDashboard,
      schedule: renderSchedule,
      appointments: renderAppointments,
      analytics: renderAnalytics,
      providers: renderProviders,
      patients: renderPatients,
      logs: renderLogs,
    }[current] || renderDashboard)();
  }

  /* ===================== DASHBOARD ===================== */
  function renderDashboard() {
    const all = Store.getAppointments();
    const today = toDateStr(new Date());
    const todays = all.filter(a => a.date === today && a.status !== "cancelled")
      .sort((a, b) => a.time.localeCompare(b.time));
    const pending = all.filter(a => a.status === "pending");
    const upcoming = all.filter(a => a.date >= today && a.status !== "cancelled" && a.status !== "completed");

    main.innerHTML = `
      <div class="page-head"><div><h1>Dashboard</h1><p>Overview for ${esc(fmtDateLong(today))}</p></div>
        <button class="btn ghost" id="resetDemo">↻ Reset demo data</button></div>
      <div class="kpis">
        ${kpi("Today's visits", todays.length, "🗓️", "#e8f0ff", "#2563eb")}
        ${kpi("Pending approval", pending.length, "⏳", "#fff6e6", "#b45309")}
        ${kpi("Upcoming", upcoming.length, "📈", "#e9f8ef", "#15803d")}
        ${kpi("Providers", Store.getProviders().length, "🩺", "#f3eef9", "#7e22ce")}
      </div>
      <div class="cols">
        <div class="card">
          <h3 class="card-title">Today's schedule</h3>
          <div style="margin-top:8px;">
            ${todays.length ? todays.map(dashRow).join("") : `<div class="empty"><div class="big">☕</div>No appointments today.</div>`}
          </div>
        </div>
        <div class="card">
          <h3 class="card-title">Pending approvals ${pending.length ? `<span class="badge pending">${pending.length}</span>` : ""}</h3>
          <div style="margin-top:8px;">
            ${pending.length ? pending.slice(0, 6).map(dashRow).join("") : `<div class="empty"><div class="big">✅</div>All caught up!</div>`}
          </div>
        </div>
      </div>`;
    document.getElementById("resetDemo").onclick = async () => {
      const ok = await UI.confirmModal({ title: "Reset demo data?", message: "This wipes all appointments, patients and logs, then restores the seed data.", okText: "Reset", danger: true });
      if (!ok) return;
      Store.reset();
      UI.toast("Demo data reset", "good");
      render();
    };
    wireRowActions();
  }

  function kpi(lbl, val, ico, bg, fg) {
    return `<div class="kpi"><div class="lbl"><span class="ico" style="background:${bg};color:${fg}">${ico}</span>${esc(lbl)}</div><div class="val">${val}</div></div>`;
  }
  function dashRow(a) {
    const prov = Store.getProvider(a.providerId) || { name: "—", avatarColor: "#888" };
    const svc = Store.getService(a.serviceId) || { name: "—", color: "#888" };
    return `<div class="list-row">
      <div class="time-chip" style="color:${svc.color}">${esc(fmtTime(a.time))}</div>
      <div class="avatar" style="width:34px;height:34px;border-radius:10px;font-size:12px;background:${prov.avatarColor}">${esc(inits(prov.name))}</div>
      <div class="grow"><b>${esc(a.patientName)}</b><div class="soft small">${esc(svc.name)} · ${esc(prov.name)}</div></div>
      <span class="badge ${statusClass(a.status)}">${esc(a.status)}</span>
      ${a.status === "pending" ? `<button class="btn success sm" data-act="confirm" data-id="${a.id}">Approve</button>` : ""}
    </div>`;
  }

  /* ===================== SCHEDULE (day view) ===================== */
  function renderSchedule() {
    const providers = Store.getProviders();
    const day = Store.getAppointments()
      .filter(a => a.date === scheduleDate && a.status !== "cancelled");

    main.innerHTML = `
      <div class="page-head">
        <div><h1>Schedule</h1><p>Day view across all providers</p></div>
        <div class="day-nav">
          <button class="btn ghost sm" id="prevDay">←</button>
          <div class="cur">${esc(fmtDateLong(scheduleDate))}</div>
          <button class="btn ghost sm" id="nextDay">→</button>
          <button class="btn ghost sm" id="todayBtn">Today</button>
        </div>
      </div>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr));">
        ${providers.map(p => providerColumn(p, day)).join("")}
      </div>`;

    document.getElementById("prevDay").onclick = () => { scheduleDate = addDays(scheduleDate, -1); renderSchedule(); };
    document.getElementById("nextDay").onclick = () => { scheduleDate = addDays(scheduleDate, 1); renderSchedule(); };
    document.getElementById("todayBtn").onclick = () => { scheduleDate = toDateStr(new Date()); renderSchedule(); };
    wireRowActions();
  }

  function providerColumn(p, day) {
    const hrs = p.hours && p.hours[weekdayOf(scheduleDate)];
    const appts = day.filter(a => a.providerId === p.id).sort((a, b) => a.time.localeCompare(b.time));
    return `<div class="card" style="padding:14px;">
      <div class="row center" style="gap:10px;margin-bottom:10px;">
        <div class="avatar" style="width:34px;height:34px;border-radius:10px;font-size:12px;background:${p.avatarColor}">${esc(inits(p.name))}</div>
        <div><b style="font-size:14px;">${esc(p.name)}</b><div class="muted small">${hrs ? fmtTime(hrs.start) + "–" + fmtTime(hrs.end) : "Off today"}</div></div>
      </div>
      ${appts.length ? appts.map(a => {
        const svc = Store.getService(a.serviceId) || { name: "—", color: "#888" };
        return `<div class="list-row" style="padding:9px 4px;">
          <div class="time-chip" style="min-width:60px;color:${svc.color}">${esc(fmtTime(a.time))}</div>
          <div class="grow"><b class="small">${esc(a.patientName)}</b><div class="muted small">${esc(svc.name)}</div></div>
          <span class="badge ${statusClass(a.status)}" style="font-size:10.5px;">${esc(a.status)}</span>
        </div>`;
      }).join("") : `<div class="muted small" style="padding:8px 4px;">${hrs ? "No bookings" : "Not scheduled"}</div>`}
    </div>`;
  }

  /* ===================== APPOINTMENTS (manage) ===================== */
  let apFilter = { q: "", status: "", provider: "" };
  function renderAppointments() {
    const providers = Store.getProviders();
    main.innerHTML = `
      <div class="page-head"><div><h1>Appointments</h1><p>Search, filter and manage every booking</p></div></div>
      <div class="toolbar">
        <input id="q" placeholder="🔍 Search patient or service…" value="${esc(apFilter.q)}" />
        <select id="fStatus"><option value="">All statuses</option>${STATUSES.map(s => `<option value="${s}" ${apFilter.status === s ? "selected" : ""}>${s}</option>`).join("")}</select>
        <select id="fProv"><option value="">All providers</option>${providers.map(p => `<option value="${p.id}" ${apFilter.provider === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>
      </div>
      <div class="card" style="padding:6px 16px;"><div class="table-scroll"><table id="apTable"></table></div></div>`;

    const q = document.getElementById("q");
    q.oninput = () => { apFilter.q = q.value; drawTable(); };
    document.getElementById("fStatus").onchange = e => { apFilter.status = e.target.value; drawTable(); };
    document.getElementById("fProv").onchange = e => { apFilter.provider = e.target.value; drawTable(); };
    drawTable();
  }

  function drawTable() {
    const rows = Store.getAppointments()
      .filter(a => {
        const svc = Store.getService(a.serviceId);
        const text = (a.patientName + " " + (svc ? svc.name : "")).toLowerCase();
        if (apFilter.q && !text.includes(apFilter.q.toLowerCase())) return false;
        if (apFilter.status && a.status !== apFilter.status) return false;
        if (apFilter.provider && a.providerId !== apFilter.provider) return false;
        return true;
      })
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));

    const t = document.getElementById("apTable");
    if (!rows.length) { t.innerHTML = `<tr><td><div class="empty"><div class="big">🔍</div>No matching appointments.</div></td></tr>`; return; }
    t.innerHTML = `
      <thead><tr><th>Patient</th><th>Service</th><th>Provider</th><th>Date &amp; time</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>${rows.map(a => {
        const prov = Store.getProvider(a.providerId) || { name: "—" };
        const svc = Store.getService(a.serviceId) || { name: "—", color: "#888" };
        return `<tr>
          <td><b>${esc(a.patientName)}</b>${a.notes ? `<div class="muted small">📝 ${esc(a.notes)}</div>` : ""}</td>
          <td><span style="color:${svc.color};font-weight:600;">${esc(svc.name)}</span></td>
          <td>${esc(prov.name)}</td>
          <td>${esc(fmtDateLong(a.date))}<div class="muted small">${esc(fmtTime(a.time))}</div></td>
          <td><span class="badge ${statusClass(a.status)}">${esc(a.status)}</span></td>
          <td><div class="row" style="gap:6px;">
            ${a.status === "pending" ? `<button class="btn success sm" data-act="confirm" data-id="${a.id}">Approve</button>` : ""}
            ${(a.status === "pending" || a.status === "confirmed") ? `<button class="btn ghost sm" data-act="completed" data-id="${a.id}">Complete</button>` : ""}
            ${(a.status === "pending" || a.status === "confirmed") ? `<button class="btn ghost sm" data-act="no-show" data-id="${a.id}">No-show</button>` : ""}
            ${a.status !== "cancelled" ? `<button class="btn danger sm" data-act="cancelled" data-id="${a.id}">Cancel</button>` : ""}
            <button class="btn ghost sm" data-act="delete" data-id="${a.id}">🗑</button>
          </div></td>
        </tr>`;
      }).join("")}</tbody>`;
    wireRowActions();
  }

  function wireRowActions() {
    main.querySelectorAll("[data-act]").forEach(btn => {
      btn.onclick = async () => {
        const id = btn.dataset.id, act = btn.dataset.act;
        const apt = Store.getAppointment(id);
        if (!apt) return;
        if (act === "delete") {
          const ok = await UI.confirmModal({ title: "Delete appointment?", message: "This permanently removes the record.", okText: "Delete", danger: true });
          if (!ok) return;
          Store.deleteAppointment(id);
          Store.log("delete", `Deleted appointment for ${apt.patientName}`, { apptId: id });
          UI.toast("Appointment deleted", "good");
        } else {
          Store.setAppointmentStatus(id, act === "confirm" ? "confirmed" : act);
          Store.log("status", `${apt.patientName}'s appointment → ${act === "confirm" ? "confirmed" : act}`, { apptId: id });
          UI.toast("Status updated ✓", "good");
        }
        render();
      };
    });
  }

  /* ===================== ANALYTICS (charts) ===================== */
  function renderAnalytics() {
    const all = Store.getAppointments();

    // Bookings over last 7 days (by created date fallback to appt date)
    const days = [];
    for (let i = 6; i >= 0; i--) days.push(addDays(toDateStr(new Date()), -i));
    const perDay = days.map(d => all.filter(a => a.date === d).length);
    const maxDay = Math.max(1, ...perDay);

    // status distribution
    const dist = {};
    STATUSES.forEach(s => dist[s] = all.filter(a => a.status === s).length);
    const distColors = { pending: "#d97706", confirmed: "#2563eb", completed: "#16a34a", cancelled: "#e11d48", "no-show": "#9333ea" };
    const total = all.length || 1;

    // appointments per provider
    const provStats = Store.getProviders().map(p => ({
      name: p.name, color: p.avatarColor,
      count: all.filter(a => a.providerId === p.id && a.status !== "cancelled").length,
    })).sort((a, b) => b.count - a.count);
    const maxProv = Math.max(1, ...provStats.map(p => p.count));

    // service popularity
    const svcStats = Store.getServices().map(s => ({
      name: s.name, color: s.color,
      count: all.filter(a => a.serviceId === s.id && a.status !== "cancelled").length,
    })).sort((a, b) => b.count - a.count);
    const maxSvc = Math.max(1, ...svcStats.map(s => s.count));

    // completion / cancellation rates
    const completed = dist.completed, cancelled = dist.cancelled, noShow = dist["no-show"];
    const completionRate = Math.round((completed / total) * 100);
    const cancelRate = Math.round(((cancelled + noShow) / total) * 100);

    main.innerHTML = `
      <div class="page-head"><div><h1>Analytics</h1><p>Booking trends and clinic performance</p></div></div>
      <div class="kpis">
        ${kpi("Total appointments", all.length, "📋", "#e8f0ff", "#2563eb")}
        ${kpi("Completion rate", completionRate + "%", "✅", "#e9f8ef", "#15803d")}
        ${kpi("Cancel / no-show", cancelRate + "%", "⚠️", "#fdecef", "#be123c")}
        ${kpi("Active patients", Store.getUsers().length, "👥", "#f3eef9", "#7e22ce")}
      </div>

      <div class="cols" style="margin-bottom:18px;">
        <div class="chart-card">
          <h3 class="card-title">Appointments · last 7 days</h3>
          <div class="bars" style="margin-top:10px;">
            ${days.map((d, i) => {
              const h = Math.round((perDay[i] / maxDay) * 100);
              const lbl = new Date(d + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" });
              return `<div class="bar-col"><div class="bar" style="height:${Math.max(h, 3)}%"><span>${perDay[i]}</span></div><div class="lbl">${lbl}</div></div>`;
            }).join("")}
          </div>
        </div>
        <div class="chart-card">
          <h3 class="card-title">Status breakdown</h3>
          <div class="donut-wrap" style="margin-top:14px;">
            <div class="donut" style="background:${donutGradient(dist, distColors, total)}"></div>
            <div class="legend">
              ${STATUSES.map(s => `<div class="li"><span class="dot" style="background:${distColors[s]}"></span>${s}<b>${dist[s]}</b></div>`).join("")}
            </div>
          </div>
        </div>
      </div>

      <div class="cols">
        <div class="chart-card">
          <h3 class="card-title">Appointments per provider</h3>
          <div style="margin-top:14px;">
            ${provStats.map(p => hbar(p.name, p.count, maxProv, p.color)).join("")}
          </div>
        </div>
        <div class="chart-card">
          <h3 class="card-title">Most-booked services</h3>
          <div style="margin-top:14px;">
            ${svcStats.map(s => hbar(s.name, s.count, maxSvc, s.color)).join("")}
          </div>
        </div>
      </div>`;
  }

  function hbar(label, count, max, color) {
    const w = Math.round((count / max) * 100);
    return `<div class="hbar"><div class="top"><span>${esc(label)}</span><b>${count}</b></div>
      <div class="track"><div class="fill" style="width:${Math.max(w, 2)}%;background:${color}"></div></div></div>`;
  }

  function donutGradient(dist, colors, total) {
    let acc = 0;
    const stops = [];
    STATUSES.forEach(s => {
      const val = dist[s];
      if (val <= 0) return;
      const start = (acc / total) * 360;
      acc += val;
      const end = (acc / total) * 360;
      stops.push(`${colors[s]} ${start}deg ${end}deg`);
    });
    if (!stops.length) stops.push("#e4eaf2 0deg 360deg");
    return `conic-gradient(${stops.join(",")}), radial-gradient(closest-side, #fff 62%, transparent 63%)`;
  }

  /* ===================== PROVIDERS ===================== */
  function renderProviders() {
    const providers = Store.getProviders();
    const services = Store.getServices();
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    main.innerHTML = `
      <div class="page-head"><div><h1>Providers</h1><p>Manage staff, services offered and working hours</p></div>
        <button class="btn primary" id="addProv">+ Add provider</button></div>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr));">
        ${providers.map(p => `
          <div class="card">
            <div class="row center" style="gap:12px;">
              <div class="avatar" style="background:${p.avatarColor}">${esc(inits(p.name))}</div>
              <div class="grow"><b>${esc(p.name)}</b><div class="soft small">${esc(p.specialty)}</div></div>
            </div>
            <div class="soft small" style="margin-top:12px;"><b>Services:</b> ${p.serviceIds.map(id => { const s = Store.getService(id); return s ? esc(s.name) : ""; }).filter(Boolean).join(", ") || "—"}</div>
            <div class="soft small" style="margin-top:6px;"><b>Slot:</b> ${p.slotMin} min</div>
            <div class="soft small" style="margin-top:6px;"><b>Hours:</b> ${Object.keys(p.hours || {}).length ? Object.entries(p.hours).map(([d, h]) => `${dayNames[d]} ${fmtTime(h.start)}-${fmtTime(h.end)}`).join("; ") : "—"}</div>
            <div class="row" style="gap:8px;margin-top:14px;">
              <button class="btn ghost sm" data-edit="${p.id}">Edit</button>
              <button class="btn danger sm" data-del="${p.id}">Remove</button>
            </div>
          </div>`).join("")}
      </div>`;

    document.getElementById("addProv").onclick = () => providerModal(null, services, dayNames);
    main.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => providerModal(Store.getProvider(b.dataset.edit), services, dayNames));
    main.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
      const p = Store.getProvider(b.dataset.del);
      const ok = await UI.confirmModal({ title: "Remove provider?", message: `${p.name} will be removed. Existing appointments remain but lose their provider link.`, okText: "Remove", danger: true });
      if (!ok) return;
      Store.deleteProvider(p.id);
      Store.log("provider", `Removed provider ${p.name}`);
      UI.toast("Provider removed", "good");
      renderProviders();
    });
  }

  function providerModal(prov, services, dayNames) {
    const isNew = !prov;
    prov = prov || { name: "", specialty: "", serviceIds: [], slotMin: 30, hours: {}, avatarColor: "#2563eb" };
    const back = document.createElement("div");
    back.className = "modal-backdrop open";
    back.innerHTML = `
      <div class="modal" style="max-width:540px;max-height:90vh;overflow:auto;">
        <h3>${isNew ? "Add provider" : "Edit provider"}</h3>
        <p class="sub">Set details, services and weekly hours.</p>
        <div class="field"><label>Name</label><input id="mName" value="${esc(prov.name)}" /></div>
        <div class="field"><label>Specialty</label><input id="mSpec" value="${esc(prov.specialty)}" /></div>
        <div class="row">
          <div class="field grow"><label>Slot length (min)</label><input id="mSlot" type="number" min="5" step="5" value="${prov.slotMin}" /></div>
          <div class="field"><label>Color</label><input id="mColor" type="color" value="${prov.avatarColor}" style="height:44px;padding:4px;" /></div>
        </div>
        <div class="field"><label>Services offered</label>
          <div class="row wrap" style="gap:8px;">${services.map(s => `
            <label class="btn ghost sm" style="cursor:pointer;"><input type="checkbox" value="${s.id}" ${prov.serviceIds.includes(s.id) ? "checked" : ""} style="width:auto;margin-right:6px;">${esc(s.name)}</label>`).join("")}</div>
        </div>
        <div class="field"><label>Working hours</label>
          <div class="grid" style="gap:8px;">
            ${dayNames.map((dn, d) => {
              const h = (prov.hours || {})[d];
              return `<div class="row center" style="gap:8px;">
                <label style="width:44px;margin:0;"><input type="checkbox" data-day="${d}" ${h ? "checked" : ""} style="width:auto;margin-right:6px;">${dn}</label>
                <input type="time" data-start="${d}" value="${h ? h.start : "09:00"}" ${h ? "" : "disabled"} style="max-width:130px;">
                <span class="muted">–</span>
                <input type="time" data-end="${d}" value="${h ? h.end : "17:00"}" ${h ? "" : "disabled"} style="max-width:130px;">
              </div>`;
            }).join("")}
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn ghost" data-x>Cancel</button>
          <button class="btn primary" data-save>Save provider</button>
        </div>
      </div>`;
    document.body.appendChild(back);

    // toggle time inputs
    back.querySelectorAll("[data-day]").forEach(chk => chk.onchange = () => {
      const d = chk.dataset.day;
      back.querySelector(`[data-start="${d}"]`).disabled = !chk.checked;
      back.querySelector(`[data-end="${d}"]`).disabled = !chk.checked;
    });

    const close = () => back.remove();
    back.addEventListener("click", e => { if (e.target === back || e.target.hasAttribute("data-x")) close(); });
    back.querySelector("[data-save]").onclick = () => {
      const name = back.querySelector("#mName").value.trim();
      if (!name) { UI.toast("Name is required", "bad"); return; }
      prov.name = name;
      prov.specialty = back.querySelector("#mSpec").value.trim();
      prov.slotMin = Math.max(5, parseInt(back.querySelector("#mSlot").value) || 30);
      prov.avatarColor = back.querySelector("#mColor").value;
      prov.serviceIds = [...back.querySelectorAll('.field input[type=checkbox][value]:checked')].map(c => c.value);
      const hours = {};
      back.querySelectorAll("[data-day]").forEach(chk => {
        if (chk.checked) {
          const d = chk.dataset.day;
          hours[d] = { start: back.querySelector(`[data-start="${d}"]`).value, end: back.querySelector(`[data-end="${d}"]`).value };
        }
      });
      prov.hours = hours;
      Store.saveProvider(prov);
      Store.log("provider", `${isNew ? "Added" : "Updated"} provider ${prov.name}`);
      UI.toast("Provider saved ✓", "good");
      close();
      renderProviders();
    };
  }

  /* ===================== PATIENTS ===================== */
  function renderPatients() {
    const users = Store.getUsers();
    const all = Store.getAppointments();
    main.innerHTML = `
      <div class="page-head"><div><h1>Patients</h1><p>${users.length} registered patient(s)</p></div></div>
      <div class="card" style="padding:6px 16px;"><div class="table-scroll">
        <table><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>DOB</th><th>Appointments</th></tr></thead>
        <tbody>${users.length ? users.map(u => {
          const cnt = all.filter(a => a.userId === u.id).length;
          return `<tr>
            <td class="row center" style="gap:10px;border:none;"><div class="avatar" style="width:32px;height:32px;border-radius:9px;font-size:12px;background:linear-gradient(135deg,#2563eb,#0891b2)">${esc(inits(u.name))}</div><b>${esc(u.name)}</b></td>
            <td>${esc(u.email || "—")}</td><td>${esc(u.phone || "—")}</td><td>${esc(u.dob || "—")}</td>
            <td><span class="badge confirmed">${cnt}</span></td>
          </tr>`;
        }).join("") : `<tr><td><div class="empty">No patients yet.</div></td></tr>`}</tbody></table>
      </div></div>`;
  }

  /* ===================== AUDIT LOG ===================== */
  let logFilter = "";
  function renderLogs() {
    const logs = Store.getLogs();
    const icons = { book: "📅", cancel: "❌", reschedule: "🔁", status: "🔄", delete: "🗑️", login: "🔑", logout: "🚪", provider: "🩺", profile: "👤", info: "•" };
    const bgs = { book: "#e8f0ff", cancel: "#fdecef", reschedule: "#fff6e6", status: "#e9f8ef", delete: "#fdecef", login: "#f3eef9", logout: "#f1f5f9", provider: "#e0f2fe", profile: "#eef2ff", info: "#f1f5f9" };
    const filtered = logFilter ? logs.filter(l => l.action === logFilter) : logs;
    const actions = [...new Set(logs.map(l => l.action))];

    main.innerHTML = `
      <div class="page-head"><div><h1>Audit log</h1><p>Every action taken across the system (most recent first)</p></div>
        <button class="btn danger" id="clearLogs">Clear log</button></div>
      <div class="toolbar">
        <select id="logFilter"><option value="">All actions</option>${actions.map(a => `<option value="${a}" ${logFilter === a ? "selected" : ""}>${a}</option>`).join("")}</select>
        <span class="muted small">${filtered.length} of ${logs.length} entries</span>
      </div>
      <div class="card">
        ${filtered.length ? filtered.map(l => `
          <div class="log-item">
            <div class="log-ic" style="background:${bgs[l.action] || "#f1f5f9"}">${icons[l.action] || "•"}</div>
            <div class="grow">
              <div class="msg">${esc(l.message)}</div>
              <div class="meta">${esc(l.actor)} · ${esc(l.role)} · ${esc(new Date(l.ts).toLocaleString())}</div>
            </div>
            <span class="badge ${l.action === "cancel" || l.action === "delete" ? "cancelled" : "confirmed"}" style="font-size:10.5px;">${esc(l.action)}</span>
          </div>`).join("") : `<div class="empty"><div class="big">🧾</div>No log entries.</div>`}
      </div>`;

    document.getElementById("logFilter").onchange = e => { logFilter = e.target.value; renderLogs(); };
    document.getElementById("clearLogs").onclick = async () => {
      const ok = await UI.confirmModal({ title: "Clear audit log?", message: "All log entries will be removed. This cannot be undone.", okText: "Clear", danger: true });
      if (!ok) return;
      Store.clearLogs();
      Store.log("info", "Audit log cleared");
      UI.toast("Log cleared", "good");
      renderLogs();
    };
  }

  /* ---------- helpers ---------- */
  function inits(name) { return (name || "?").split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase(); }

  // initial paint
  render();
})();

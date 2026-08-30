/* ============================================================
   store.js  — Shared data layer (localStorage-backed)
   Used by both the Patient and Admin/Staff interfaces.
   ============================================================ */
(function (global) {
  "use strict";

  const KEYS = {
    providers: "cs_providers",
    services: "cs_services",
    users: "cs_users",
    appointments: "cs_appointments",
    session: "cs_session",
    logs: "cs_logs",
    seeded: "cs_seeded_v1",
  };

  /* ---------- low level helpers ---------- */
  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function write(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
    // Notify listeners in the same tab and others (storage event fires cross-tab)
    global.dispatchEvent(new CustomEvent("store:changed", { detail: { key } }));
  }
  function uid(prefix) {
    return (prefix || "id") + "_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }

  /* ---------- date helpers ---------- */
  function toDateStr(d) {
    const dt = (d instanceof Date) ? d : new Date(d);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const day = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  function addDays(dateStr, n) {
    const d = new Date(dateStr + "T00:00:00");
    d.setDate(d.getDate() + n);
    return toDateStr(d);
  }
  function weekdayOf(dateStr) {
    return new Date(dateStr + "T00:00:00").getDay(); // 0 Sun ... 6 Sat
  }
  function fmtTime(hhmm) {
    const [h, m] = hhmm.split(":").map(Number);
    const ampm = h >= 12 ? "PM" : "AM";
    const hr = ((h + 11) % 12) + 1;
    return `${hr}:${String(m).padStart(2, "0")} ${ampm}`;
  }
  function fmtDateLong(dateStr) {
    return new Date(dateStr + "T00:00:00").toLocaleDateString(undefined, {
      weekday: "short", month: "short", day: "numeric", year: "numeric",
    });
  }

  /* ---------- seed demo data ---------- */
  function seed() {
    if (read(KEYS.seeded, false)) return;

    const services = [
      { id: "svc_gen", name: "General Consultation", duration: 30, color: "#2563eb" },
      { id: "svc_fu",  name: "Follow-up Visit",       duration: 20, color: "#0891b2" },
      { id: "svc_vac", name: "Vaccination",           duration: 15, color: "#16a34a" },
      { id: "svc_lab", name: "Lab / Blood Work",      duration: 20, color: "#9333ea" },
      { id: "svc_den", name: "Dental Check-up",       duration: 40, color: "#e11d48" },
      { id: "svc_the", name: "Physical Therapy",      duration: 45, color: "#ea580c" },
    ];

    // hours: object of weekday(0-6) -> {start, end} in "HH:MM" (24h). Missing = day off.
    const std = { 1: t(9, 17), 2: t(9, 17), 3: t(9, 17), 4: t(9, 17), 5: t(9, 15) };
    function t(sh, eh) { return { start: `${String(sh).padStart(2, "0")}:00`, end: `${String(eh).padStart(2, "0")}:00` }; }

    const providers = [
      { id: "prov_1", name: "Dr. Amelia Hart",    specialty: "Family Medicine", serviceIds: ["svc_gen", "svc_fu", "svc_vac"], slotMin: 30, hours: std, avatarColor: "#2563eb" },
      { id: "prov_2", name: "Dr. Marcus Lee",     specialty: "Internal Medicine", serviceIds: ["svc_gen", "svc_fu", "svc_lab"], slotMin: 20, hours: std, avatarColor: "#0891b2" },
      { id: "prov_3", name: "Dr. Priya Nair",     specialty: "Pediatrics",        serviceIds: ["svc_gen", "svc_vac", "svc_fu"], slotMin: 30, hours: { 1: t(8, 14), 3: t(8, 14), 5: t(8, 14) }, avatarColor: "#16a34a" },
      { id: "prov_4", name: "Dr. Owen Castillo",  specialty: "Dentistry",         serviceIds: ["svc_den"], slotMin: 40, hours: { 2: t(10, 18), 4: t(10, 18) }, avatarColor: "#e11d48" },
      { id: "prov_5", name: "Sofia Reyes, PT",    specialty: "Physical Therapy",  serviceIds: ["svc_the", "svc_fu"], slotMin: 45, hours: std, avatarColor: "#ea580c" },
    ];

    const users = [
      { id: "usr_demo", name: "Jordan Rivera", email: "patient@demo.com", phone: "(555) 100-2000", dob: "1990-05-14", role: "patient" },
    ];

    // A couple of demo appointments for the admin view
    const today = toDateStr(new Date());
    const appointments = [
      { id: uid("apt"), userId: "usr_demo", patientName: "Jordan Rivera", patientPhone: "(555) 100-2000",
        providerId: "prov_1", serviceId: "svc_gen", date: today, time: "10:00", status: "confirmed",
        notes: "Annual check-up.", createdAt: Date.now() },
      { id: uid("apt"), userId: "usr_demo", patientName: "Jordan Rivera", patientPhone: "(555) 100-2000",
        providerId: "prov_2", serviceId: "svc_lab", date: addDays(today, 1), time: "09:20", status: "pending",
        notes: "", createdAt: Date.now() },
    ];

    write(KEYS.services, services);
    write(KEYS.providers, providers);
    write(KEYS.users, users);
    write(KEYS.appointments, appointments);
    write(KEYS.seeded, true);
  }

  /* ---------- entity accessors ---------- */
  const Store = {
    KEYS,
    // events
    onChange(fn) { global.addEventListener("store:changed", fn); global.addEventListener("storage", fn); },

    // utils exposed
    util: { toDateStr, addDays, weekdayOf, fmtTime, fmtDateLong, uid },

    reset() { Object.values(KEYS).forEach(k => localStorage.removeItem(k)); seed(); },

    /* ---------- audit log ---------- */
    getLogs() {
      return read(KEYS.logs, []).sort((a, b) => b.ts - a.ts);
    },
    log(action, message, meta) {
      const sess = this.session.get();
      const entry = {
        id: uid("log"),
        ts: Date.now(),
        action: action || "info",              // e.g. book, cancel, reschedule, status, login, provider, patient
        actor: sess ? (sess.name || sess.role) : "system",
        role: sess ? sess.role : "system",
        message: message || "",
        meta: meta || null,
      };
      const list = read(KEYS.logs, []);
      list.push(entry);
      // keep last 500 to avoid unbounded growth
      const trimmed = list.slice(-500);
      write(KEYS.logs, trimmed);
      return entry;
    },
    clearLogs() { write(KEYS.logs, []); },

    /* services */
    getServices() { return read(KEYS.services, []); },
    getService(id) { return this.getServices().find(s => s.id === id) || null; },

    /* providers */
    getProviders() { return read(KEYS.providers, []); },
    getProvider(id) { return this.getProviders().find(p => p.id === id) || null; },
    saveProvider(prov) {
      const list = this.getProviders();
      if (prov.id) {
        const i = list.findIndex(p => p.id === prov.id);
        if (i >= 0) list[i] = prov; else list.push(prov);
      } else {
        prov.id = uid("prov");
        list.push(prov);
      }
      write(KEYS.providers, list);
      return prov;
    },
    deleteProvider(id) {
      write(KEYS.providers, this.getProviders().filter(p => p.id !== id));
    },

    /* users */
    getUsers() { return read(KEYS.users, []); },
    getUser(id) { return this.getUsers().find(u => u.id === id) || null; },
    getUserByEmail(email) {
      return this.getUsers().find(u => (u.email || "").toLowerCase() === (email || "").toLowerCase()) || null;
    },
    saveUser(user) {
      const list = this.getUsers();
      if (user.id) {
        const i = list.findIndex(u => u.id === user.id);
        if (i >= 0) list[i] = user; else list.push(user);
      } else {
        user.id = uid("usr");
        list.push(user);
      }
      write(KEYS.users, list);
      return user;
    },

    /* appointments */
    getAppointments() { return read(KEYS.appointments, []); },
    getAppointment(id) { return this.getAppointments().find(a => a.id === id) || null; },
    getAppointmentsByUser(userId) {
      return this.getAppointments().filter(a => a.userId === userId)
        .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    },
    saveAppointment(apt) {
      const list = this.getAppointments();
      if (apt.id) {
        const i = list.findIndex(a => a.id === apt.id);
        if (i >= 0) list[i] = apt; else list.push(apt);
      } else {
        apt.id = uid("apt");
        apt.createdAt = Date.now();
        list.push(apt);
      }
      write(KEYS.appointments, list);
      return apt;
    },
    setAppointmentStatus(id, status) {
      const apt = this.getAppointment(id);
      if (apt) { apt.status = status; this.saveAppointment(apt); }
      return apt;
    },
    deleteAppointment(id) {
      write(KEYS.appointments, this.getAppointments().filter(a => a.id !== id));
    },

    /* availability engine */
    // Generate all candidate slots for a provider on a date, minus booked ones.
    getAvailableSlots(providerId, dateStr, ignoreApptId) {
      const prov = this.getProvider(providerId);
      if (!prov) return [];
      const wd = weekdayOf(dateStr);
      const hrs = prov.hours && prov.hours[wd];
      if (!hrs) return []; // provider off that day

      const step = prov.slotMin || 30;
      const startMin = toMin(hrs.start);
      const endMin = toMin(hrs.end);

      const taken = new Set(
        this.getAppointments()
          .filter(a => a.providerId === providerId && a.date === dateStr
            && a.status !== "cancelled" && a.id !== ignoreApptId)
          .map(a => a.time)
      );

      const now = new Date();
      const isToday = dateStr === toDateStr(now);
      const nowMin = now.getHours() * 60 + now.getMinutes();

      const slots = [];
      for (let m = startMin; m + step <= endMin; m += step) {
        const hhmm = fromMin(m);
        if (isToday && m <= nowMin) continue; // no past times today
        slots.push({ time: hhmm, taken: taken.has(hhmm) });
      }
      return slots;
    },
  };

  function toMin(hhmm) { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; }
  function fromMin(min) { return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`; }

  /* ---------- session ---------- */
  Store.session = {
    get() { return read(KEYS.session, null); },
    set(s) { write(KEYS.session, s); },
    clear() { localStorage.removeItem(KEYS.session); global.dispatchEvent(new CustomEvent("store:changed", { detail: { key: KEYS.session } })); },
  };

  // Seed on load
  seed();

  global.Store = Store;
})(window);
